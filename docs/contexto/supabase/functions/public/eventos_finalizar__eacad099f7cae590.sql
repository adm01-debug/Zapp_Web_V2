CREATE OR REPLACE FUNCTION public.eventos_finalizar(p_evento_id uuid, p_destino text, p_ok boolean, p_erro text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_status text;
begin
  update public.outbox_entregas e
     set status = case when p_ok then 'entregue'
                       when e.tentativas >= d.max_tentativas then 'morto'
                       else 'erro' end,
         entregue_em = case when p_ok then now() else e.entregue_em end,
         ultimo_erro = case when p_ok then null else left(coalesce(p_erro, 'desconhecido'), 1000) end,
         proxima_tentativa_em = case when p_ok or e.tentativas >= d.max_tentativas then e.proxima_tentativa_em
                                     else now() + least(power(2, greatest(e.tentativas, 1) - 1)::int, 32) * interval '1 minute' end,
         reservado_em = null
    from public.evento_destinos d
   where d.nome = e.destino and e.evento_id = p_evento_id and e.destino = p_destino
     and e.status = 'enviando'                         -- só quem reservou finaliza
  returning e.status into v_status;
  return v_status;                                     -- null = não estava reservada
end;
$function$
