CREATE OR REPLACE FUNCTION public.eventos_reaplicar_pedidos(p_limite integer DEFAULT 500)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_evento  record;
  v_total   integer := 0;
  v_falhas  integer := 0;
begin
  if p_limite is null or p_limite <= 0 then
    raise exception 'talkx_replay_limite_invalido' using errcode = '22023';
  end if;
  for v_evento in
    select e.evento_id, e.tipo, e.ids, e.dados
      from public.evento_inbox e
     where e.tipo = 'pedido.formalizado'
       and e.processado_em is null
     order by e.recebido_em
     limit p_limite
  loop
    begin
      perform public.eventos_aplicar_efeito_pedido_formalizado(
        v_evento.tipo,
        v_evento.ids || jsonb_build_object('champions_pedido_id',
          coalesce(v_evento.ids ->> 'champions_pedido_id', v_evento.dados ->> 'champions_pedido_id')),
        v_evento.dados || jsonb_build_object('evento_id', v_evento.evento_id::text)
      );
      update public.evento_inbox set processado_em = now() where evento_id = v_evento.evento_id;
      v_total := v_total + 1;
    exception when others then
      v_falhas := v_falhas + 1;
      raise warning 'eventos_reaplicar_pedidos: % falhou: %', v_evento.evento_id, sqlerrm;
    end;
  end loop;
  return jsonb_build_object('reaplicados', v_total, 'falhas', v_falhas);
end;
$function$
