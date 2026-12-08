-- x103_historico_contagem_segmento
-- Rollback (SQL executavel, na ordem):
--   DO $$ BEGIN IF to_regclass('cron.job') IS NOT NULL THEN IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'talkx-segment-counts-daily') THEN PERFORM cron.unschedule('talkx-segment-counts-daily'); END IF; END IF; END $$;
--   drop function if exists public.talkx_segment_count_history(uuid, integer);
--   drop function if exists public.talkx_snapshot_segment_counts(integer);
--   drop table if exists public.talkx_segment_count_history;
--
-- Rollback (por que ele e completo): a tabela, a policy, os GRANT/REVOKE, as duas
-- funcoes e o job do pg_cron nascem TODOS nesta migration. Nenhum objeto existente e
-- alterado, nenhuma coluna e adicionada, nenhuma linha de talkx_segments e escrita.
-- Derrubar a tabela leva junto as linhas, a policy e os GRANTs.
--
-- X103 (Fase 9 · telas 02/03 · camadas banco + front) — historico DIARIO do tamanho
-- do publico de cada segmento. Era o "Sem tendencia do segmento" do anexo 01: a
-- contagem existia so no navegador, no instante do clique, e nao sobrava registro —
-- entao nao havia como saber se o publico de um segmento cresceu ou murchou desde a
-- ultima campanha.
--
--   (1) public.talkx_segment_count_history — um ponto por segmento por dia
--       (chave segment_id + counted_on). Leitura espelha a policy de leitura de
--       talkx_segments (dono da linha ou admin/supervisor); escrita so pela rotina.
--   (2) public.talkx_snapshot_segment_counts(p_lookback_days) — rotina IDEMPOTENTE
--       (ON CONFLICT DO UPDATE) que conta o publico elegivel de cada segmento ATIVO e
--       NAO arquivado e grava o ponto do dia (fuso America/Sao_Paulo). Chamada no fim
--       desta migration para a serie nascer com o dia de hoje.
--   (3) public.talkx_segment_count_history(p_segment_id, p_days) -> jsonb — a serie do
--       segmento (ate p_days dias, padrao 90), com first/last/delta ja calculados no
--       servidor. Exige admin/supervisor, como as outras RPCs de audiencia.
--   (4) job do pg_cron `talkx-segment-counts-daily` (04:37 BRT), tolerando banco sem
--       pg_cron — mesmo padrao de 20261010063527_user_sessions_expire_diario.
--
-- COMO A CONTAGEM E FEITA (e por que nao pela RPC da tela): talkx_audience_query —
-- a funcao interna que a RPC talkx_resolve_audience usa — exige auth.uid() de
-- admin/supervisor (42501 sem JWT), e no cron nao existe usuario. A rotina então mede
-- como ADMIN: escolhe um perfil admin/supervisor real, publica as claims do JWT so na
-- transacao (set_config ... is_local) e chama a MESMA talkx_audience_query. Como
-- admin/supervisor enxerga a base inteira (is_contact_visible_to_user devolve true),
-- o ponto gravado e o numero do SISTEMA, nao o de um operador — e isso e o que torna a
-- serie comparavel de um dia para o outro. Elegibilidade identica a do snapshot: fora
-- deletados/legado, telefone invalido e suprimidos (a funcao ja cuida do consentimento
-- revogado e do setting require_granted_consent).
--
-- Sem nenhum admin/supervisor ativo a rotina nao mede (devolve 0 e nao grava ponto):
-- inventar numero de 0 contatos poluiria a serie para sempre.

-- ============================================================================
-- (1) o ponto diario por segmento
-- ============================================================================
create table if not exists public.talkx_segment_count_history (
  id             uuid        primary key default gen_random_uuid(),
  segment_id     uuid        not null,
  counted_on     date        not null,
  contact_count  integer     not null default 0,
  revision       integer,
  captured_at    timestamptz not null default now(),
  constraint talkx_segment_count_history_segment_day_key unique (segment_id, counted_on),
  constraint talkx_segment_count_history_segment_id_fkey
    foreign key (segment_id) references public.talkx_segments(id) on delete cascade,
  constraint talkx_segment_count_history_contact_count_check check (contact_count >= 0)
);

comment on table public.talkx_segment_count_history is
  'Talk X (X103): tamanho do publico elegivel de cada segmento, um ponto por dia (segment_id + counted_on). Gravado pela rotina talkx_snapshot_segment_counts; o cliente so le.';
comment on column public.talkx_segment_count_history.contact_count is
  'Talk X (X103): contatos elegiveis do segmento no dia (mesmo criterio do snapshot de campanha: fora deletados/legado, telefone invalido e suprimidos).';
comment on column public.talkx_segment_count_history.revision is
  'Talk X (X103): revisao publicada do segmento no dia da medicao (null quando ainda nao havia publicacao).';
comment on column public.talkx_segment_count_history.captured_at is
  'Talk X (X103): instante em que a medicao rodou (o dia e o de counted_on, fuso America/Sao_Paulo).';

create index if not exists idx_talkx_segment_count_history_segment_day
  on public.talkx_segment_count_history (segment_id, counted_on desc);

alter table public.talkx_segment_count_history enable row level security;

drop policy if exists talkx_segment_count_history_select on public.talkx_segment_count_history;
create policy talkx_segment_count_history_select
  on public.talkx_segment_count_history for select to authenticated
  using (
    exists (
      select 1 from public.talkx_segments s
       where s.id = talkx_segment_count_history.segment_id
         and (
           s.created_by = (select p.id from public.profiles p where p.user_id = auth.uid() limit 1)
           or public.is_admin_or_supervisor(auth.uid())
         )
    )
  );

-- Sem policy de escrita de proposito: quem grava e a rotina (dono da tabela).
revoke all on public.talkx_segment_count_history from public, anon, authenticated;
grant select on public.talkx_segment_count_history to authenticated;
grant select, insert, update, delete on public.talkx_segment_count_history to service_role;

-- ============================================================================
-- (2) a rotina diaria
-- ============================================================================
create or replace function public.talkx_snapshot_segment_counts(p_lookback_days integer default 1)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_day    date := (now() at time zone 'America/Sao_Paulo')::date;
  v_points integer := 0;
  v_seg    record;
  v_count  bigint;
  v_uid    uuid;
  v_claims text;
begin
  -- Quem mede: um admin/supervisor real, porque talkx_audience_query exige esse papel.
  select ur.user_id
    into v_uid
    from public.user_roles ur
   where ur.role in ('admin', 'supervisor')
   order by ur.user_id
   limit 1;

  if v_uid is null then
    return 0;
  end if;

  v_claims := jsonb_build_object('sub', v_uid::text, 'role', 'authenticated')::text;
  perform set_config('request.jwt.claim.sub', v_uid::text, true);
  perform set_config('request.jwt.claims', v_claims, true);

  for v_seg in
    select s.id, s.rules, s.revision
      from public.talkx_segments s
     where s.archived_at is null
       and coalesce(s.status, 'active') = 'active'
       and s.rules is not null
  loop
    -- Conta do mesmo jeito que a campanha conta. rules ja e um objeto {groups: […]},
    -- que e o formato aceito por talkx_audience_query.
    begin
      select count(*)
        into v_count
        from public.talkx_audience_query(v_seg.rules, null, true) q
       where not q.legacy_or_deleted
         and not q.invalid_phone
         and not q.is_suppressed;
    exception when others then
      -- Regra que a funcao nao consegue resolver (ex.: condicao de campo que ainda nao
      -- existe no banco) nao pode derrubar a serie dos outros segmentos: pula o ponto.
      continue;
    end;

    insert into public.talkx_segment_count_history as h
      (segment_id, counted_on, contact_count, revision)
    values (v_seg.id, v_day, coalesce(v_count, 0)::int, v_seg.revision)
    on conflict (segment_id, counted_on) do update
      set contact_count = excluded.contact_count,
          revision      = excluded.revision,
          captured_at   = now();

    v_points := v_points + 1;
  end loop;

  return v_points;
end;
$fn$;

comment on function public.talkx_snapshot_segment_counts(integer) is
  'Talk X (X103): grava o ponto do dia (fuso America/Sao_Paulo) com o publico elegivel de cada segmento ativo e nao arquivado. Idempotente (ON CONFLICT DO UPDATE). Devolve quantos segmentos mediu. So service_role/cron executam.';

revoke all on function public.talkx_snapshot_segment_counts(integer) from public, anon, authenticated;
grant execute on function public.talkx_snapshot_segment_counts(integer) to service_role;

-- ============================================================================
-- (3) a serie do segmento (leitura para a tela)
-- ============================================================================
create or replace function public.talkx_segment_count_history(
  p_segment_id uuid,
  p_days       integer default 90
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_uid    uuid := auth.uid();
  v_days   integer := least(greatest(coalesce(p_days, 90), 2), 365);
  v_points jsonb := '[]'::jsonb;
  v_first  integer;
  v_last   integer;
begin
  if v_uid is null or coalesce(public.is_admin_or_supervisor(v_uid), false) is not true then
    raise exception 'talkx_segment_role_required' using errcode = '42501';
  end if;

  if p_segment_id is null then
    raise exception 'invalid_talkx_segment_id' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('counted_on', d.counted_on, 'contact_count', d.contact_count, 'revision', d.revision) order by d.counted_on), '[]'::jsonb)
    into v_points
    from (
      select h.counted_on, h.contact_count, h.revision
        from public.talkx_segment_count_history h
       where h.segment_id = p_segment_id
         and h.counted_on >= ((now() at time zone 'America/Sao_Paulo')::date - (v_days - 1))
       order by h.counted_on
    ) d;

  if jsonb_array_length(v_points) > 0 then
    v_first := (v_points -> 0 ->> 'contact_count')::int;
    v_last  := (v_points -> -1 ->> 'contact_count')::int;
  end if;

  return jsonb_build_object(
    'segment_id', p_segment_id,
    'window_days', v_days,
    'points', v_points,
    'first', v_first,
    'last', v_last,
    'delta', case when v_first is null then null else v_last - v_first end
  );
end;
$fn$;

comment on function public.talkx_segment_count_history(uuid, integer) is
  'Talk X (X103): serie diaria do publico de um segmento (ate p_days dias, 90 padrao) com first/last/delta calculados no servidor. Exige admin/supervisor (42501).';

revoke all on function public.talkx_segment_count_history(uuid, integer) from public, anon;
grant execute on function public.talkx_segment_count_history(uuid, integer) to authenticated;

-- ============================================================================
-- (4) o ponto de hoje (a serie nasce preenchida) e o job diario
-- ============================================================================
select public.talkx_snapshot_segment_counts(1);

do $$
begin
  if to_regclass('cron.job') is not null then
    if exists (select 1 from cron.job where jobname = 'talkx-segment-counts-daily') then
      perform cron.unschedule('talkx-segment-counts-daily');
    end if;
    -- 04:37 BRT (07:37 UTC): depois da rotina de sessoes (03:17) e antes do inicio do
    -- expediente, sem competir com os envios de campanha.
    perform cron.schedule('talkx-segment-counts-daily', '37 7 * * *', 'select public.talkx_snapshot_segment_counts(1)');
  end if;
end
$$;
