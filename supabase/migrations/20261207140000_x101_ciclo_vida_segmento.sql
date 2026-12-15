-- X101 — ciclo de vida do segmento do Talk X: rascunho -> publicado -> arquivado.
-- Rollback (SQL executavel, na ordem):
--   drop function if exists public.restore_talkx_segment(uuid);
--   drop function if exists public.discard_talkx_segment_draft(uuid);
--   drop function if exists public.archive_talkx_segment(uuid);
--   drop function if exists public.publish_talkx_segment(uuid, integer, text);
--   drop function if exists public.save_talkx_segment_draft(uuid, integer, jsonb);
--
-- Por que esta migration existe agora e nao em 09/10/2026 (quando a estrutura nasceu,
-- 20261009054459_talkx_segments_lifecycle.sql): aquela fatia criou colunas, tabela de
-- versoes e a guarda de uso, mas deixou as RPCs de fora porque `publish_talkx_segment`
-- precisa validar as regras com `talkx_compile_segment_rules`, que nao existia. O
-- compilador chegou em `20261011003001_talkx_segment_fields.sql` (X100) e depois foi
-- reescrito em `20261205220000_x100_motor_le_whitelist.sql`, junto com
-- `talkx_audience_query` (X100) — que e quem conta o publico de verdade. As duas
-- dependencias estao no repo e em producao, entao o ciclo de vida fecha aqui.
--
-- Efeito no negocio: editar um segmento deixa de mudar o publico da campanha que ja
-- esta agendada. O agente salva o rascunho quantas vezes quiser; so o "Publicar" troca
-- as regras que as campanhas leem, sobe a revisao e grava uma versao no historico.

-- 1. Salvar rascunho ----------------------------------------------------------------
-- p_segment_id NULL cria o segmento ja como rascunho (status 'draft'). O segmento
-- existente continua com as regras PUBLICADAS intactas: o rascunho vai para draft_rules.
-- p_expected_revision e a revisao que o cliente leu; divergente = outra aba publicou.
create or replace function public.save_talkx_segment_draft(
  p_segment_id uuid,
  p_expected_revision integer,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $f$
declare
  v_profile_id uuid;
  v_is_admin   boolean;
  v_row        public.talkx_segments%rowtype;
  v_rules      jsonb;
  v_name       text;
  v_description text;
  v_details    text;
  v_icon       text;
  v_color      text;
  v_tags       text[];
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    return jsonb_build_object('ok', false, 'error', 'invalid_payload');
  end if;

  v_rules := p_payload -> 'rules';
  if v_rules is null or jsonb_typeof(v_rules) <> 'object' then
    return jsonb_build_object('ok', false, 'error', 'invalid_rules_payload');
  end if;

  -- O compilador e a autoridade sobre o que e uma regra valida (campo, operador,
  -- valor). Sem este passo o rascunho guardaria lixo que so explodiria na publicacao.
  begin
    perform public.talkx_compile_segment_rules(v_rules);
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'invalid_rules', 'detail', sqlerrm);
  end;

  if p_payload ? 'tags' then
    if jsonb_typeof(p_payload -> 'tags') <> 'array' then
      return jsonb_build_object('ok', false, 'error', 'invalid_tags');
    end if;
    select coalesce(array_agg(t), '{}'::text[])
      into v_tags
      from jsonb_array_elements_text(p_payload -> 'tags') as t;
  end if;

  select p.id into v_profile_id from public.profiles p where p.user_id = auth.uid() limit 1;
  if v_profile_id is null then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;
  v_is_admin := public.is_admin_or_supervisor(auth.uid());

  -- Segmento novo -----------------------------------------------------------------
  if p_segment_id is null then
    v_name := nullif(btrim(coalesce(p_payload ->> 'name', '')), '');
    if v_name is null then
      return jsonb_build_object('ok', false, 'error', 'invalid_name');
    end if;

    insert into public.talkx_segments (
      name, description, details, icon, color, tags,
      status, rules, draft_rules, draft_saved_at, revision, estimated_count, created_by
    ) values (
      v_name,
      nullif(btrim(coalesce(p_payload ->> 'description', '')), ''),
      nullif(btrim(coalesce(p_payload ->> 'details', '')), ''),
      nullif(btrim(coalesce(p_payload ->> 'icon', '')), ''),
      nullif(btrim(coalesce(p_payload ->> 'color', '')), ''),
      coalesce(v_tags, '{}'::text[]),
      'draft',
      '{"groups":[]}'::jsonb,
      v_rules,
      now(),
      0,
      0,
      v_profile_id
    )
    returning * into v_row;

    return jsonb_build_object(
      'ok', true, 'id', v_row.id, 'revision', v_row.revision,
      'draft_saved_at', v_row.draft_saved_at, 'status', v_row.status
    );
  end if;

  -- Segmento existente ------------------------------------------------------------
  select * into v_row from public.talkx_segments where id = p_segment_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'segment_not_found');
  end if;

  if v_row.created_by is distinct from v_profile_id and not coalesce(v_is_admin, false) then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;

  if p_expected_revision is not null and p_expected_revision <> v_row.revision then
    return jsonb_build_object(
      'ok', false, 'error', 'stale_segment',
      'revision', v_row.revision
    );
  end if;

  if p_payload ? 'name' then
    v_name := nullif(btrim(coalesce(p_payload ->> 'name', '')), '');
    if v_name is null then
      return jsonb_build_object('ok', false, 'error', 'invalid_name');
    end if;
  end if;

  update public.talkx_segments s
     set draft_rules    = v_rules,
         draft_saved_at = now(),
         -- Metadados do cartao vao ao vivo: sao rotulo e cor, nao mudam publico.
         name           = coalesce(v_name, s.name),
         description    = case when p_payload ? 'description'
                               then nullif(btrim(coalesce(p_payload ->> 'description', '')), '')
                               else s.description end,
         details        = case when p_payload ? 'details'
                               then nullif(btrim(coalesce(p_payload ->> 'details', '')), '')
                               else s.details end,
         icon           = case when p_payload ? 'icon'
                               then nullif(btrim(coalesce(p_payload ->> 'icon', '')), '')
                               else s.icon end,
         color          = case when p_payload ? 'color'
                               then nullif(btrim(coalesce(p_payload ->> 'color', '')), '')
                               else s.color end,
         tags           = coalesce(v_tags, s.tags)
   where s.id = p_segment_id
  returning * into v_row;

  return jsonb_build_object(
    'ok', true, 'id', v_row.id, 'revision', v_row.revision,
    'draft_saved_at', v_row.draft_saved_at, 'status', v_row.status
  );
end;
$f$;

comment on function public.save_talkx_segment_draft(uuid, integer, jsonb) is
  'Talk X (X101): grava o rascunho das regras do segmento (draft_rules) sem tocar nas regras publicadas. p_segment_id NULL cria o segmento como draft; revisao divergente devolve stale_segment.';

-- 2. Publicar ------------------------------------------------------------------------
-- Promove o rascunho: compila (valida), conta o publico com o motor real, sobe a
-- revisao, grava a versao no historico e devolve o segmento ao ar (status active).
create or replace function public.publish_talkx_segment(
  p_segment_id uuid,
  p_expected_revision integer,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $f$
declare
  v_profile_id uuid;
  v_is_admin   boolean;
  v_row        public.talkx_segments%rowtype;
  v_rules      jsonb;
  v_revision   integer;
  v_estimated  integer;
  v_version_id uuid;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  select p.id into v_profile_id from public.profiles p where p.user_id = auth.uid() limit 1;
  if v_profile_id is null then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;
  v_is_admin := public.is_admin_or_supervisor(auth.uid());

  select * into v_row from public.talkx_segments where id = p_segment_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'segment_not_found');
  end if;

  if v_row.created_by is distinct from v_profile_id and not coalesce(v_is_admin, false) then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;

  if p_expected_revision is not null and p_expected_revision <> v_row.revision then
    return jsonb_build_object('ok', false, 'error', 'stale_segment', 'revision', v_row.revision);
  end if;

  v_rules := v_row.draft_rules;
  if v_rules is null then
    return jsonb_build_object('ok', false, 'error', 'no_draft_to_publish');
  end if;

  begin
    perform public.talkx_compile_segment_rules(v_rules);
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'invalid_rules', 'detail', sqlerrm);
  end;

  -- Contagem do publico com o motor que a campanha usa (X100), respeitando supressao.
  select count(*)::integer into v_estimated
    from public.talkx_audience_query(v_rules, null, true);

  v_revision := v_row.revision + 1;

  update public.talkx_segments s
     set rules          = v_rules,
         draft_rules    = null,
         draft_saved_at = null,
         revision       = v_revision,
         status         = 'active',
         archived_at    = null,
         published_at   = now(),
         published_by   = v_profile_id,
         estimated_count = v_estimated
   where s.id = p_segment_id
  returning * into v_row;

  insert into public.talkx_segment_versions (
    segment_id, version_no, rules, estimated_count, note, created_by
  ) values (
    p_segment_id, v_revision, v_rules, v_estimated, nullif(btrim(coalesce(p_note, '')), ''), v_profile_id
  )
  returning id into v_version_id;

  return jsonb_build_object(
    'ok', true, 'id', v_row.id, 'revision', v_revision,
    'estimated_count', v_estimated, 'version_id', v_version_id,
    'published_at', v_row.published_at
  );
end;
$f$;

comment on function public.publish_talkx_segment(uuid, integer, text) is
  'Talk X (X101): publica o rascunho do segmento — valida com talkx_compile_segment_rules, conta o publico com talkx_audience_query, sobe a revisao e grava a versao no historico. Sem rascunho devolve no_draft_to_publish.';

-- 3. Descartar rascunho --------------------------------------------------------------
-- Segmento que nunca foi publicado (revision 0) deixa de existir: nao ha nada a perder.
create or replace function public.discard_talkx_segment_draft(p_segment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $f$
declare
  v_profile_id uuid;
  v_is_admin   boolean;
  v_row        public.talkx_segments%rowtype;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  select p.id into v_profile_id from public.profiles p where p.user_id = auth.uid() limit 1;
  v_is_admin := public.is_admin_or_supervisor(auth.uid());

  select * into v_row from public.talkx_segments where id = p_segment_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'segment_not_found');
  end if;

  if v_row.created_by is distinct from v_profile_id and not coalesce(v_is_admin, false) then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;

  if v_row.revision = 0 then
    delete from public.talkx_segments where id = p_segment_id;
    return jsonb_build_object('ok', true, 'deleted', true);
  end if;

  update public.talkx_segments
     set draft_rules = null, draft_saved_at = null
   where id = p_segment_id;

  return jsonb_build_object('ok', true, 'deleted', false);
end;
$f$;

comment on function public.discard_talkx_segment_draft(uuid) is
  'Talk X (X101): descarta o rascunho. Segmento nunca publicado (revision 0) e removido; os demais voltam a mostrar so a revisao publicada.';

-- 4. Arquivar e restaurar ------------------------------------------------------------
-- N22: sair de cena e arquivar, nao excluir. A guarda de uso (trigger
-- talkx_segments_usage_guard, 20261009054459) recusa arquivar segmento de campanha
-- scheduled/sending/paused; aqui o erro e traduzido em jsonb com o nome da campanha.
create or replace function public.archive_talkx_segment(p_segment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $f$
declare
  v_profile_id uuid;
  v_is_admin   boolean;
  v_row        public.talkx_segments%rowtype;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  select p.id into v_profile_id from public.profiles p where p.user_id = auth.uid() limit 1;
  v_is_admin := public.is_admin_or_supervisor(auth.uid());

  select * into v_row from public.talkx_segments where id = p_segment_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'segment_not_found');
  end if;

  if v_row.created_by is distinct from v_profile_id and not coalesce(v_is_admin, false) then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;

  begin
    update public.talkx_segments
       set archived_at = now(), status = 'inactive'
     where id = p_segment_id;
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'segment_in_use', 'detail', sqlerrm);
  end;

  return jsonb_build_object('ok', true, 'archived', true);
end;
$f$;

comment on function public.archive_talkx_segment(uuid) is
  'Talk X (X101/N22): arquiva o segmento (reversivel). Segmento em campanha scheduled/sending/paused devolve segment_in_use com o nome da campanha.';

create or replace function public.restore_talkx_segment(p_segment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $f$
declare
  v_profile_id uuid;
  v_is_admin   boolean;
  v_row        public.talkx_segments%rowtype;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  select p.id into v_profile_id from public.profiles p where p.user_id = auth.uid() limit 1;
  v_is_admin := public.is_admin_or_supervisor(auth.uid());

  select * into v_row from public.talkx_segments where id = p_segment_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'segment_not_found');
  end if;

  if v_row.created_by is distinct from v_profile_id and not coalesce(v_is_admin, false) then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;

  update public.talkx_segments
     set archived_at = null,
         status = case when revision > 0 then 'active' else 'draft' end
   where id = p_segment_id;

  return jsonb_build_object('ok', true, 'archived', false);
end;
$f$;

comment on function public.restore_talkx_segment(uuid) is
  'Talk X (X101): tira o segmento do arquivo. Volta a active quando ja foi publicado; volta a draft quando nunca teve revisao publicada.';

-- 5. Permissoes ---------------------------------------------------------------------
revoke execute on function public.save_talkx_segment_draft(uuid, integer, jsonb) from public, anon;
revoke execute on function public.publish_talkx_segment(uuid, integer, text) from public, anon;
revoke execute on function public.discard_talkx_segment_draft(uuid) from public, anon;
revoke execute on function public.archive_talkx_segment(uuid) from public, anon;
revoke execute on function public.restore_talkx_segment(uuid) from public, anon;

grant execute on function public.save_talkx_segment_draft(uuid, integer, jsonb) to authenticated, service_role;
grant execute on function public.publish_talkx_segment(uuid, integer, text) to authenticated, service_role;
grant execute on function public.discard_talkx_segment_draft(uuid) to authenticated, service_role;
grant execute on function public.archive_talkx_segment(uuid) to authenticated, service_role;
grant execute on function public.restore_talkx_segment(uuid) to authenticated, service_role;
