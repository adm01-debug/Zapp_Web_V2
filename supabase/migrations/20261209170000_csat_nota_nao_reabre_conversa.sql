-- csat_nota_nao_reabre_conversa
-- Rollback: recriar public.handle_inbound_message_reopen() com o corpo de
-- 20261013210003_reabre_conversa_com_nova_mensagem.sql (sem o desvio da seção abaixo).
--
-- PROBLEMA: o gatilho trg_conversation_reopen_on_inbound reabre toda conversa
-- resolved/archived quando o contato escreve. A pesquisa de satisfação (CSAT) é enviada
-- DEPOIS do encerramento e o cliente responde "1".."5": sem este desvio, a nota reabriria
-- a conversa que acabou de ser encerrada e mandaria o atendimento de volta à fila.
--
-- DECISÃO (dono, 09/12/2026): a resposta ao CSAT só fica registrada, não reabre a conversa.
--
-- REGRA: mesma definição de resposta que fn_capture_csat_replies (20261015210626): mensagem
-- ENTRANTE de um único dígito 1..5, dentro da janela de 72 h do convite, para um convite
-- ainda 'sent' e sem nota. Só esse caso é pulado; qualquer outra mensagem (texto livre,
-- número fora de 1..5, nota depois das 72 h, contato sem convite) reabre como antes.
-- Se o cliente mandar depois uma mensagem de verdade, o gatilho reabre normalmente.
--
-- Corpo igual ao de 20261013210003; único desvio = o bloco "resposta de CSAT".

create or replace function public.handle_inbound_message_reopen()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_status text;
  v_deleted timestamptz; begin
  -- Leitura sem trava (barata) só para evitar chamar o núcleo em todo inbound.
  select contact.conversation_status, contact.deleted_at
    into v_status, v_deleted
  from public.contacts as contact
  where contact.id = new.contact_id;

  if not found or v_deleted is not null or v_status not in ('resolved', 'archived') then
    return new;
  end if;

  -- Resposta de CSAT (nota 1..5 a um convite aberto): registra, não reabre.
  if btrim(coalesce(new.content, '')) ~ '^[1-5]$' and exists (
    select 1
      from public.csat_surveys as survey
     where survey.contact_id = new.contact_id
       and survey.status = 'sent'
       and survey.rating is null
       and survey.responded_at is null
       and new.created_at >= survey.send_at
       and new.created_at <= survey.send_at + interval '72 hours'
  ) then
    return new;
  end if;

  -- O núcleo é autoritativo e trava a linha: corrida entre dois inbound reabre uma só vez.
  perform * from public.reopen_conversation_core(new.contact_id, null);
  return new;
end;
$function$;

revoke all on function public.handle_inbound_message_reopen() from public, anon, authenticated;
