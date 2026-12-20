CREATE OR REPLACE FUNCTION public.eventos_reaplicar_colaboradores(p_limite integer DEFAULT 500)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r record;
  n int := 0;
begin
  for r in
    select tipo, ids, dados
      from public.evento_inbox
     where tipo in ('colaborador.criado', 'colaborador.atualizado', 'colaborador.desligado')
     order by recebido_em desc
     limit greatest(1, least(coalesce(p_limite, 500), 5000))
  loop
    perform public.eventos_aplicar_efeito_colaborador(r.tipo, r.ids, r.dados);
    n := n + 1;
  end loop;
  return n;
end;
$function$
