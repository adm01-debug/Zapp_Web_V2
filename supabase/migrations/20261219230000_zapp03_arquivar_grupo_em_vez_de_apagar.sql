-- ZAPP-03 — arquivar grupo do Team Chat em vez de apagar.
--
-- Hoje `useDeleteConversation` faz `DELETE FROM team_conversations` direto do
-- cliente: some o grupo e, por CASCADE, todas as mensagens e anexos. Não há
-- caminho de volta. O arquivamento que já existe (`team_conversation_members
-- .is_archived`, migration 20260927270006) é PESSOAL — cada membro esconde a
-- conversa da própria lista; não é "guardar o grupo para todo mundo".
--
-- As PRs #4132 e #4162 entregaram este desenho e fecharam sem merge; a #4162
-- dizia ter sido "integrada na #4236", mas a #4236 não tem nenhum arquivo de
-- team-chat (conferido em `gh api .../pulls/4236/files`). Nada disto está na main.
--
-- Autorização: quem criou o grupo, quem é `owner` dele, ou admin/supervisor.
-- Conversa direta não arquiva por aqui (não é grupo, e o membro já tem o
-- `is_archived` pessoal para isso).
alter table public.team_conversations
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null;

create index if not exists team_conversations_archived_at_idx
  on public.team_conversations (archived_at)
  where archived_at is not null;

comment on column public.team_conversations.archived_at is
  'ZAPP-03: quando o grupo foi arquivado (NULL = ativo). Arquivar substitui o DELETE: o histórico fica.';
comment on column public.team_conversations.archived_by is
  'ZAPP-03: perfil que arquivou. NULL quando o perfil é removido depois.';

/** Quem pode arquivar/desarquivar: criador, owner do grupo, ou admin/supervisor. */
create or replace function public.pode_arquivar_team_conversation(
  p_conversation_id uuid,
  p_profile_id uuid
)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select exists (
    select 1
    from public.team_conversations as conv
    where conv.id = p_conversation_id
      and (
        conv.created_by = p_profile_id
        or exists (
          select 1
          from public.team_conversation_members as m
          where m.conversation_id = conv.id
            and m.profile_id = p_profile_id
            and m.member_role = 'owner'
        )
      )
  )
  or public.is_admin_or_supervisor(auth.uid());
$function$;

create or replace function public.archive_team_conversation(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_profile_id uuid := public.current_profile_id();
  v_conv record;
begin
  if v_profile_id is null then raise exception 'not_authenticated'; end if;

  select id, type, archived_at into v_conv
  from public.team_conversations
  where id = p_conversation_id
  for update;
  if v_conv.id is null then raise exception 'conversation_not_found'; end if;
  if v_conv.type not in ('group', 'department') then
    raise exception 'not_a_group_conversation';
  end if;
  if not public.pode_arquivar_team_conversation(p_conversation_id, v_profile_id) then
    raise exception 'not_authorized';
  end if;
  -- Idempotente: arquivar de novo não troca quem arquivou nem a data.
  if v_conv.archived_at is not null then
    return jsonb_build_object('already_archived', true, 'archived_at', v_conv.archived_at);
  end if;

  update public.team_conversations
     set archived_at = now(),
         archived_by = v_profile_id,
         updated_at = now()
   where id = p_conversation_id;

  return jsonb_build_object('already_archived', false, 'archived_at', now());
end;
$function$;

create or replace function public.unarchive_team_conversation(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_profile_id uuid := public.current_profile_id();
  v_conv record;
begin
  if v_profile_id is null then raise exception 'not_authenticated'; end if;

  select id, type, archived_at into v_conv
  from public.team_conversations
  where id = p_conversation_id
  for update;
  if v_conv.id is null then raise exception 'conversation_not_found'; end if;
  if v_conv.type not in ('group', 'department') then
    raise exception 'not_a_group_conversation';
  end if;
  if not public.pode_arquivar_team_conversation(p_conversation_id, v_profile_id) then
    raise exception 'not_authorized';
  end if;
  if v_conv.archived_at is null then
    return jsonb_build_object('already_active', true);
  end if;

  update public.team_conversations
     set archived_at = null,
         archived_by = null,
         updated_at = now()
   where id = p_conversation_id;

  return jsonb_build_object('already_active', false);
end;
$function$;

revoke all on function public.pode_arquivar_team_conversation(uuid, uuid) from public, anon;
revoke all on function public.archive_team_conversation(uuid) from public, anon;
revoke all on function public.unarchive_team_conversation(uuid) from public, anon;
grant execute on function public.archive_team_conversation(uuid) to authenticated;
grant execute on function public.unarchive_team_conversation(uuid) to authenticated;
