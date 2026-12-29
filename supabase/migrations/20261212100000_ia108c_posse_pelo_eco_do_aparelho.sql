-- IA-108c — a conversa passa a ter DONO quando um humano responde pelo aparelho.
--
-- Furo documentado em docs/pendencias/disputa-bot-a-atendente-ia108.md: a posse
-- (conversation_ownership, 20261129160000/162000) só nascia de ação explícita
-- na tela — "Assumir", transferir ou "Pausar o robô". Quando o atendente
-- respondia DIRETO no WhatsApp do celular/Web, em conversa sem `assigned_to`,
-- nada registrava a intervenção e o robô L1 continuava respondendo por cima.
-- O guard de `assigned_to` do trigger do bot (evolution-webhook-messages.ts)
-- não cobre esse caso: não há atendente atribuído.
--
-- O webhook reconhece esse caminho com precisão: `messages` FROM_ME que NÃO
-- casa uma linha 'sending' nossa nem uma linha já gravada é mensagem digitada
-- no aparelho (envio nosso sempre deixa a linha antes do eco). Para ele,
-- `handleOutgoingWhatsAppMessage` chama esta RPC — service_role only, porque é
-- o único chamador e não há usuário autenticado numa chamada de webhook.
--
-- Diferença em relação a hold_conversation(uuid, integer): aqui a conexão e o
-- dono vêm do evento (o webhook já resolveu os dois), e não de auth.uid(). O
-- prazo é o mesmo (30 min, teto 720).

create or replace function public.hold_conversation_from_device(
  p_contact_id uuid,
  p_connection_id uuid,
  p_owner_user_id uuid default null,
  p_minutes integer default 30
)
returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_until timestamptz;
begin
  if p_contact_id is null or p_connection_id is null then
    raise exception 'hold_conversation_from_device: contato e conexao obrigatorios' using errcode = '22023';
  end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 720 then
    raise exception 'hold_conversation_from_device: p_minutes fora de 1..720' using errcode = '22023';
  end if;

  v_until := now() + make_interval(mins => p_minutes);

  insert into public.conversation_ownership
    (contact_id, whatsapp_connection_id, owner_kind, owner_user_id, held_until, updated_at)
  values (p_contact_id, p_connection_id, 'agent', p_owner_user_id, v_until, now())
  on conflict (contact_id, whatsapp_connection_id) do update
    set owner_kind = 'agent',
        -- Dono desconhecido no evento não apaga o dono que já estava gravado.
        owner_user_id = coalesce(excluded.owner_user_id, public.conversation_ownership.owner_user_id),
        -- Nunca encurta uma posse de atendente já mais longa.
        held_until = greatest(public.conversation_ownership.held_until, excluded.held_until),
        updated_at = now();

  return v_until;
end;
$$;

revoke all on function public.hold_conversation_from_device(uuid, uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.hold_conversation_from_device(uuid, uuid, uuid, integer) to service_role;