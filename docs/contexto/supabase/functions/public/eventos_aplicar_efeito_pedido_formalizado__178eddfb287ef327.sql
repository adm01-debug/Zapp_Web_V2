CREATE OR REPLACE FUNCTION public.eventos_aplicar_efeito_pedido_formalizado(p_tipo text, p_ids jsonb, p_dados jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_ids   jsonb := coalesce(p_ids, '{}'::jsonb);
  v_dados jsonb := coalesce(p_dados, '{}'::jsonb);
  v_pedido text;
  v_valor numeric;
begin
  if p_tipo <> 'pedido.formalizado' then
    return;
  end if;
  v_pedido := nullif(btrim(coalesce(v_ids ->> 'champions_pedido_id', v_dados ->> 'pedido_id', '')), '');
  if v_pedido is null then
    return;  -- sem id do pedido nao ha chave de idempotencia: a caixa fica, o efeito nao age
  end if;
  -- valor_total e numero no contrato; aceitar texto numerico evita perder venda por
  -- produtor que serializa decimal como string.
  begin
    v_valor := nullif(btrim(coalesce(v_dados ->> 'valor_total', v_dados ->> 'valor', '')), '')::numeric;
  exception when others then
    v_valor := null;
  end;
  perform public.talkx_registrar_venda_pedido(
    v_pedido,
    v_ids ->> 'singu_contato_id',
    v_ids ->> 'singu_empresa_id',
    case
      when nullif(btrim(coalesce(v_dados ->> 'formalizado_em', '')), '') is null then null
      else (v_dados ->> 'formalizado_em')::timestamptz
    end,
    v_valor,
    'champions',
    jsonb_build_object(
      'evento_id', v_dados ->> 'evento_id',
      'numero',    v_dados ->> 'numero',
      'meio',      v_dados ->> 'meio'
    )
  );
end;
$function$
