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
  -- Encerramento repetido (ou reaberto sem novo encerramento) nao gera evento novo.
  if new.zapp_ultimo_sinal_em is not null then
    return new;
  end if;

  -- Identificadores do contrato v1: zapp_mensagem_id/zapp_conversa_id/
  -- zapp_conexao_id sao obrigatorios no schema do evento (v1.json). Neste sistema
  -- contato e conversa sao a mesma linha (`contacts`), e a mensagem que levou ao
  -- encerramento e a ultima da conversa. Sem nenhuma mensagem com external_id nao
  -- ha identificador de WhatsApp para citar: nao publica (e nao inventa).
  select m.external_id
    into v_chave
    from public.messages m
   where m.contact_id = new.id
     and m.external_id is not null
     and btrim(m.external_id) <> ''
   order by m.created_at desc
   limit 1;

  if v_chave is null then
    return new;
  end if;

  perform public.eventos_publicar(
    v_tipo,
    'zapp',
    jsonb_build_object(
      'gatilho',      'conversa_encerrada',
      'recebido_em',  now(),
      'canal',        'whatsapp'
    ),
    jsonb_build_object(
      'zapp_mensagem_id',  v_chave,
      'zapp_conversa_id',  new.id::text,
      'zapp_conexao_id',   'zapp',
      'singu_contato_id',  new.id::text
    ),
    -- Chave por ENCERRAMENTO, nao por contato: encerrar ? reabrir ? encerrar de novo e
    -- um sinal novo. clock_timestamp() e o relogio da transacao em curso; agora
    -- (nao conversation_status_changed_at, que so a RPC atualiza e fica NULL em
    -- UPDATE direto de service_role). zapp_ultimo_sinal_em evita repetir dentro do
    -- MESMO encerramento.
    'sinal:' || new.id::text || ':' || clock_timestamp()::text,
    1
  );

  -- Marca gravada por OLD: o gatilho de publicacao e BEFORE UPDATE e devolve NEW
  -- ja marcado. Um UPDATE separado aqui colidiria com a linha que esta sendo
  -- atualizada ("tuple to be updated was already modified by an operation triggered
  -- by the current command").
  new.zapp_ultimo_sinal_em := now();
  return new;
exception
  when others then
    raise warning 'zapp_publicar_sinalizou_fechamento: %', sqlerrm;
    return new;
end;
$function$
