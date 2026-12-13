CREATE OR REPLACE FUNCTION public.notify_team_mentions(p_message_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
