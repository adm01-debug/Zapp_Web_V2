-- 20261221210000_crm_outbox_nao_enfileira_lid_como_telefone
-- Conversa encerrada de contato LID legado ia para a fila do Singu com o codigo
-- interno do WhatsApp (14-15 digitos) no lugar do telefone.
--
-- CAUSA (banco oficial, 21/12/2026): `enqueue_crm_sync_from_closure` aceitava de
-- 8 a 15 digitos; o Singu recusa acima de 13 ("deve ter entre 8 e 13 digitos").
-- Cada linha gastava as 20 tentativas e morria como CRM_SYNC: 28 de 28 casos com
-- `contacts.is_lid_legacy = true`.
--
-- O QUE MUDA: so a condicao de telefone valido. Contato LID ou numero fora de
-- 8-13 digitos entra direto como dead_letter/INVALID_PHONE, caminho que a funcao
-- ja tinha: a conversa continua registrada na fila, sem tentativa inutil.
--
-- NATUREZA: DDL (CREATE OR REPLACE), idempotente; nao altera linhas existentes.
-- Rollback: reaplicar a definicao da 20260930500000 (between 8 and 15).

create or replace function public.enqueue_crm_sync_from_closure()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_contact public.contacts%rowtype;
  v_phone text;
  v_phone_valid boolean;
begin
  select * into v_contact from public.contacts where id = NEW.contact_id;
  if not found then return NEW; end if;

  v_phone := regexp_replace(coalesce(v_contact.phone, ''), '[^0-9]', '', 'g');
  -- LID do WhatsApp (14-15 digitos) nao e telefone; o Singu so aceita 8 a 13.
  v_phone_valid := length(v_phone) between 8 and 13
    and not coalesce(v_contact.is_lid_legacy, false);

  insert into public.crm_sync_outbox (
    closure_id, contact_id, idempotency_key, normalized_phone, payload,
    status, last_error_code
  ) values (
    NEW.id,
    NEW.contact_id,
    'closure:' || NEW.id::text,
    case when v_phone_valid then v_phone else null end,
    jsonb_strip_nulls(jsonb_build_object(
      'channel', coalesce(v_contact.channel_type, 'whatsapp'),
      'direction', 'inbound',
      'assunto', left('Conversa encerrada - ' || v_contact.name, 300),
      'resumo', left(coalesce(NEW.notes, NEW.close_reason), 2000),
      -- Ausencia e ausencia: nada e inventado na fronteira com o CRM.
      'sentiment', v_contact.ai_sentiment,
      'zapp_conversation_id', NEW.id::text
    )),
    case when v_phone_valid then 'pending' else 'dead_letter' end,
    case when v_phone_valid then null else 'INVALID_PHONE' end
  ) on conflict (closure_id) do nothing;
  return NEW;
end;
$function$;

revoke all on function public.enqueue_crm_sync_from_closure() from public;
