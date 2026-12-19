-- IA-108c — bot pausa quando o atendente responde sem posse explícita.
--
-- Retroativo: aplicado diretamente em produção fora do fluxo documentado em
-- docs/agentes/banco.md (DDL não passou por PR → merge → deploy → apply); este
-- arquivo só registra no repositório o que já está ao vivo, confirmado byte a
-- byte contra `pg_get_functiondef`/`pg_get_triggerdef` do banco oficial
-- tnnnlkbymytvtqngbbqh em 18/12/2026. Nenhuma DDL nova é aplicada por este PR.
create or replace function public.messages_pausa_bot_quando_humano_responde()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
begin
  -- Sem usuário na sessão = bot, ausência, automação ou webhook: não é humano.
  if v_uid is null then
    return new;
  end if;
  -- Só vale a mensagem que o próprio usuário da sessão assina.
  if new.agent_id is distinct from public.get_profile_id_for_user(v_uid) then
    return new;
  end if;

  perform public.hold_conversation(new.contact_id, 30);
  return new;
exception when others then
  raise warning 'messages_pausa_bot_quando_humano_responde: posse não registrada (%): %',
    sqlstate, sqlerrm;
  return new;
end;
$function$;

drop trigger if exists trg_messages_pausa_bot_humano on public.messages;
create trigger trg_messages_pausa_bot_humano
  after insert on public.messages
  for each row
  when (new.sender = 'agent' and new.agent_id is not null and new.contact_id is not null)
  execute function public.messages_pausa_bot_quando_humano_responde();

revoke all on function public.messages_pausa_bot_quando_humano_responde() from public, anon, authenticated;
