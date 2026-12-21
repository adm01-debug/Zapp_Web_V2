CREATE OR REPLACE FUNCTION public.evento_inbox_efeito_pedido_formalizado()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.tipo <> 'pedido.formalizado' then
    return new;
  end if;
  begin
    perform public.eventos_aplicar_efeito_pedido_formalizado(
      new.tipo,
      new.ids || jsonb_build_object('champions_pedido_id',
        coalesce(new.ids ->> 'champions_pedido_id', new.dados ->> 'champions_pedido_id')),
      new.dados || jsonb_build_object('evento_id', new.evento_id::text)
    );
  exception when others then
    -- A caixa e a fonte da verdade: falha de efeito vira aviso e o evento pode ser
    -- reaplicado por `eventos_reaplicar_pedidos`.
    raise warning 'evento_inbox_efeito_pedido_formalizado: % falhou para %: %',
      new.tipo, new.evento_id, sqlerrm;
  end;
  return new;
end;
$function$
