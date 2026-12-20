CREATE OR REPLACE FUNCTION public.evento_inbox_efeito_colaborador()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  begin
    perform public.eventos_aplicar_efeito_colaborador(new.tipo, new.ids, new.dados);
  exception when others then
    -- A caixa e a fonte da verdade: falha de efeito vira aviso e o evento pode ser
    -- reaplicado por `eventos_reaplicar_colaboradores` (ou pelo proximo replay).
    raise warning 'evento_inbox_efeito_colaborador: % falhou para %: %',
      new.tipo, new.evento_id, sqlerrm;
  end;
  return new;
end;
$function$
