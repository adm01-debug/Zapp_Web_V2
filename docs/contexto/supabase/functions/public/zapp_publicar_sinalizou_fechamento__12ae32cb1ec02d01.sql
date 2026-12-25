CREATE OR REPLACE FUNCTION public.zapp_publicar_sinalizou_fechamento()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_tipo   text := 'cliente.sinalizou_fechamento';
  v_chave  text;
begin
  if new.zapp_ultimo_sinal_em is not null then
    return new;
  end if;
  select m.external_id into v_chave
    from public.messages m
   where m.contact_id = new.id and m.external_id is not null and btrim(m.external_id) <> ''
   order by m.created_at desc limit 1;
  if v_chave is null then
    return new;
  end if;
  perform public.eventos_publicar(
    v_tipo, 'zapp',
    jsonb_build_object('gatilho','conversa_encerrada','recebido_em',now(),'canal','whatsapp'),
    jsonb_build_object('zapp_mensagem_id',v_chave,'zapp_conversa_id',new.id::text,'zapp_conexao_id','zapp'),
    'sinal:' || new.id::text || ':' || clock_timestamp()::text,
    1
  );
  new.zapp_ultimo_sinal_em := now();
  return new;
exception
  when others then
    raise warning 'zapp_publicar_sinalizou_fechamento: %', sqlerrm;
    return new;
end;
$function$
