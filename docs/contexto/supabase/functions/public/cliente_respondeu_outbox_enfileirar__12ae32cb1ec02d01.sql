CREATE OR REPLACE FUNCTION public.cliente_respondeu_outbox_enfileirar()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  -- So resposta de CLIENTE. Mensagem de agente/bot nao e resposta de cliente.
  -- Mensagem apagada/reacao nao interessa: o consumidor precisa da resposta viva.
  if new.sender is distinct from 'contact' then
    return null;
  end if;
  if new.is_deleted is true then
    return null;
  end if;

  insert into public.cliente_respondeu_outbox (
    zapp_mensagem_id, zapp_conversa_id, zapp_conexao_id,
    singu_empresa_id, singu_contato_id,
    canal, recebido_em, sistema
  )
  select
    new.id,
    new.contact_id,
    coalesce(new.whatsapp_connection_id, new.channel_connection_id),
    l.external_company_id,
    l.external_contact_id,
    coalesce(new.channel_type, 'whatsapp'),
    coalesce(new.created_at, now()),
    e.sistema
  from public.cliente_respondeu_endpoints e
  left join public.crm_contact_links l
    on l.zapp_contact_id = new.contact_id
  where e.ativo is true
  on conflict (zapp_mensagem_id, sistema) do nothing;

  return null;
end;
$function$
