-- IA-108 — a transferência de conversa registra a posse (lease bot × atendente).
--
-- `transfer_conversation` já era a ÚNICA porta de "assumir/transferir" usada por
-- chat, lista, lote e handoff. Ela mudava `contacts.assigned_to`, mas o bot L1
-- não tinha como saber disso: continuava respondendo a conversa que um humano
-- acabara de assumir. Esta migration reemite a função (mesma assinatura, mesmo
-- retorno, mesmas validações) acrescentando o registro em
-- `conversation_ownership` (criada na 20261129160000):
--   - destino é ATENDENTE → posse 'agent' por 30 min;
--   - destino é FILA      → posse liberada, o bot volta a poder responder.
--
-- Nada mais da função muda: o compare-and-set (40001), as permissões
-- (`can_edit_contact`) e o evento em `conversation_events` continuam iguais.

CREATE OR REPLACE FUNCTION public.transfer_conversation(
  p_contact_id uuid,
  p_to_agent_id uuid default null,
  p_to_queue_id uuid default null,
  p_note text default null,
  p_expected_agent_id uuid default null,
  p_expect_unassigned boolean default false
)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_from_agent uuid;
  v_from_queue uuid;
  v_from_status text;
  v_next_status text;
  v_event_id uuid;
  v_jwt_role text;
begin
  v_jwt_role := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');

  if v_jwt_role <> 'service_role' and auth.uid() is null then
    raise exception 'Sem sessao autenticada.' using errcode = 'insufficient_privilege';
  end if;

  if p_contact_id is null then
    raise exception 'transfer_conversation: p_contact_id obrigatorio' using errcode = '22023';
  end if;
  if p_expect_unassigned and p_expected_agent_id is not null then
    raise exception 'transfer_conversation: use p_expected_agent_id OU p_expect_unassigned, nao os dois.'
      using errcode = '22023';
  end if;
  if (p_to_agent_id is null) = (p_to_queue_id is null) then
    raise exception 'transfer_conversation: informe exatamente um destino (p_to_agent_id ou p_to_queue_id).'
      using errcode = '22023';
  end if;

  select c.assigned_to, c.queue_id, c.conversation_status
    into v_from_agent, v_from_queue, v_from_status
    from public.contacts c
   where c.id = p_contact_id
   for update;

  if not found then
    raise exception 'Contato nao encontrado ou sem permissao para transferir.'
      using errcode = 'insufficient_privilege';
  end if;

  if v_jwt_role <> 'service_role'
     and not public.can_edit_contact(v_from_agent, v_from_queue) then
    raise exception 'Contato nao encontrado ou sem permissao para transferir.'
      using errcode = 'insufficient_privilege';
  end if;

  if p_expected_agent_id is not null
     and v_from_agent is distinct from p_expected_agent_id then
    raise exception 'Contato ja foi transferido por outro atendente.'
      using errcode = '40001';
  end if;
  -- Compare-and-set de "sem dono": a tela viu a conversa SEM atendente; se alguém
  -- assumiu nesse meio-tempo, aborta em vez de tirar a conversa dessa pessoa.
  if p_expect_unassigned and v_from_agent is not null then
    raise exception 'Contato ja foi assumido por outro atendente.'
      using errcode = '40001';
  end if;

  -- P1-3: status acompanha o dono. Fila sem dono = aguardando; agente = em atendimento.
  v_next_status := case
    when p_to_queue_id is not null and v_from_status = 'open' then 'waiting'
    when p_to_agent_id is not null and v_from_status = 'waiting' then 'open'
    else v_from_status
  end;

  update public.contacts c
     set assigned_to         = p_to_agent_id,
         queue_id            = coalesce(p_to_queue_id, c.queue_id),
         conversation_status = v_next_status
   where c.id = p_contact_id;

  insert into public.conversation_events
    (contact_id, event_type, from_agent_id, from_queue_id,
     to_agent_id, to_queue_id, performed_by, metadata)
  values
    (p_contact_id, 'transfer', v_from_agent, v_from_queue,
     p_to_agent_id, p_to_queue_id,
     public.get_profile_id_for_user(auth.uid()),
     jsonb_build_object('note', p_note,
                        'from_status', v_from_status,
                        'to_status', v_next_status))
  returning id into v_event_id;

  -- IA-108 — posse da conversa. Antes, assumir por transferência não avisava o
  -- bot L1: ele continuava respondendo por cima do atendente. Agora a
  -- transferência registra quem responde: agente recebe a posse por 30 min, e
  -- devolver para a fila libera o bot.
  if p_to_agent_id is not null then
    insert into public.conversation_ownership
      (contact_id, whatsapp_connection_id, owner_kind, owner_user_id, held_until, updated_at)
    select p_contact_id, c.whatsapp_connection_id, 'agent', p_to_agent_id,
           now() + interval '30 minutes', now()
      from public.contacts c
     where c.id = p_contact_id
       and c.whatsapp_connection_id is not null
    on conflict (contact_id, whatsapp_connection_id) do update
      set owner_kind = 'agent',
          owner_user_id = excluded.owner_user_id,
          held_until = excluded.held_until,
          updated_at = now();
  else
    update public.conversation_ownership o
       set held_until = now(), updated_at = now()
      from public.contacts c
     where c.id = p_contact_id
       and o.contact_id = p_contact_id
       and o.whatsapp_connection_id = c.whatsapp_connection_id;
  end if;

  return v_event_id;
end;
$function$;

revoke all on function public.transfer_conversation(uuid, uuid, uuid, text, uuid, boolean) from public, anon;
grant execute on function public.transfer_conversation(uuid, uuid, uuid, text, uuid, boolean) to authenticated, service_role;

comment on function public.transfer_conversation(uuid, uuid, uuid, text, uuid, boolean) is
  'R2-INB-009 item 88 + PK-03 + P0-3/P1-3 + revisão #3037 + IA-108: ÚNICA versão. Transferência atômica (UPDATE contacts + INSERT conversation_events + posse em conversation_ownership). Fila libera o contato, devolve ao bot e open->waiting; agente mantém a fila, ganha a posse por 30 min e waiting->open. Compare-and-set: p_expected_agent_id (dono esperado) ou p_expect_unassigned (esperava sem dono) -> 40001 se mudou. SECURITY DEFINER com can_edit_contact; service_role livre.';
