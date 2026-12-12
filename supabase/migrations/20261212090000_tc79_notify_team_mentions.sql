-- TC-79 / F-86 — mencionar alguém no Team Chat passa a notificar a pessoa.
--
-- Antes: o autocomplete inseria só o texto "@Nome" (sem guardar o id) e a RPC
-- `notify_team_mentions` não existia — quem era mencionado nunca recebia aviso, e nem dava para
-- saber quem tinha sido mencionado em cada mensagem.
--
-- Depois:
--  * `team_messages.metadata.mentioned_profile_ids` guarda os ids escolhidos no compositor;
--  * `team_message_mentions` materializa quem foi mencionado (append-only, cascata com a mensagem);
--  * `notify_team_mentions(message_id)` cria a notificação para cada mencionado que seja membro da
--    conversa e não seja o próprio autor. Idempotente por mensagem/destinatário.

create table if not exists public.team_message_mentions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.team_messages(id) on delete cascade,
  conversation_id uuid not null references public.team_conversations(id) on delete cascade,
  mentioned_profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (message_id, mentioned_profile_id)
);

comment on table public.team_message_mentions is
  'TC-79/F-86: quem foi mencionado em cada mensagem do Team Chat (append-only; a cascata leva consigo a mensagem excluída).';

create index if not exists team_message_mentions_profile_idx
  on public.team_message_mentions (mentioned_profile_id, created_at desc);

alter table public.team_message_mentions enable row level security;

grant select on public.team_message_mentions to authenticated;
revoke insert, update, delete on public.team_message_mentions from authenticated, anon;

drop policy if exists "team_message_mentions_membro_ou_mencionado" on public.team_message_mentions;
create policy "team_message_mentions_membro_ou_mencionado" on public.team_message_mentions
  for select to authenticated
  using (
    exists (
      select 1
      from public.team_conversation_members m
      join public.profiles p on p.id = m.profile_id
      where m.conversation_id = team_message_mentions.conversation_id
        and p.user_id = auth.uid()
    )
    or exists (
      select 1
      from public.profiles p2
      where p2.id = team_message_mentions.mentioned_profile_id
        and p2.user_id = auth.uid()
    )
    or public.is_admin_or_supervisor(auth.uid())
  );

create or replace function public.notify_team_mentions(p_message_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_uid uuid := auth.uid();
  v_msg public.team_messages%rowtype;
  v_autor uuid;
  v_autor_nome text;
  v_ids jsonb;
  v_alvo uuid;
  v_destinatario uuid;
  v_linhas integer;
  v_criadas integer := 0;
begin
  select * into v_msg from public.team_messages where id = p_message_id;
  if not found then
    raise exception 'Mensagem % não encontrada', p_message_id using errcode = 'P0002';
  end if;

  select p.id, coalesce(nullif(btrim(p.name), ''), p.email, 'Alguém')
    into v_autor, v_autor_nome
  from public.profiles p
  where p.user_id = v_uid;

  -- Só o autor notifica as próprias menções: sem isto qualquer usuário logado poderia disparar
  -- notificação a partir de mensagem alheia.
  if v_autor is null or v_autor <> v_msg.sender_id then
    raise exception 'Só o autor da mensagem pode notificar as menções' using errcode = '42501';
  end if;

  v_ids := v_msg.metadata -> 'mentioned_profile_ids';
  if v_ids is null or jsonb_typeof(v_ids) <> 'array' or jsonb_array_length(v_ids) = 0 then
    return 0;
  end if;

  for v_alvo in
    select distinct (valor #>> '{}')::uuid
    from jsonb_array_elements(v_ids) as valor
    where jsonb_typeof(valor) = 'string'
      and pg_input_is_valid(valor #>> '{}', 'uuid')
  loop
    -- Mencionar a si mesmo não gera aviso.
    continue when v_alvo = v_msg.sender_id;

    -- Só notifica quem participa da conversa: mencionar um estranho não vaza o conteúdo da mensagem.
    continue when not exists (
      select 1
      from public.team_conversation_members m
      where m.conversation_id = v_msg.conversation_id
        and m.profile_id = v_alvo
    );

    insert into public.team_message_mentions (message_id, conversation_id, mentioned_profile_id)
    values (p_message_id, v_msg.conversation_id, v_alvo)
    on conflict (message_id, mentioned_profile_id) do nothing;

    insert into public.notifications (user_id, title, message, type, metadata, dedupe_key)
    select pr.user_id,
           left(v_autor_nome || ' mencionou você no Team Chat', 200),
           left(coalesce(nullif(btrim(v_msg.content), ''), 'Mensagem com menção a você'), 1000),
           'mention',
           jsonb_build_object(
             'conversation_id', v_msg.conversation_id,
             'message_id', p_message_id,
             'sender_profile_id', v_msg.sender_id,
             'sender_name', v_autor_nome
           ),
           'mention:v1:' || p_message_id::text || ':' || v_alvo::text
    from public.profiles pr
    where pr.id = v_alvo
      and pr.user_id is not null
      and not exists (
        select 1
        from public.notifications n
        where n.user_id = pr.user_id
          and n.dedupe_key = 'mention:v1:' || p_message_id::text || ':' || v_alvo::text
      );

    get diagnostics v_linhas = row_count;
    v_criadas := v_criadas + v_linhas;
  end loop;

  return v_criadas;
end
$function$;

comment on function public.notify_team_mentions(uuid) is
  'TC-79/F-86: cria a notificação das menções de uma mensagem do Team Chat para os membros mencionados da conversa. Idempotente; só o autor da mensagem pode chamar.';

revoke all on function public.notify_team_mentions(uuid) from public, anon;
grant execute on function public.notify_team_mentions(uuid) to authenticated;
