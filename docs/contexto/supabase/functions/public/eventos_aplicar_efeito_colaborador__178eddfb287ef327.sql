CREATE OR REPLACE FUNCTION public.eventos_aplicar_efeito_colaborador(p_tipo text, p_ids jsonb, p_dados jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_ids jsonb := coalesce(p_ids, '{}'::jsonb);
  v_dados jsonb := coalesce(p_dados, '{}'::jsonb);
  v_dp text;
  v_email text;
  v_nome text;
  v_fone text;
begin
  if p_tipo not in ('colaborador.criado', 'colaborador.atualizado', 'colaborador.desligado') then
    return;
  end if;

  v_dp := nullif(btrim(coalesce(v_ids ->> 'dp_colaborador_id', v_dados ->> 'colaborador_id', '')), '');
  v_email := nullif(btrim(coalesce(v_dados ->> 'email_corporativo', '')), '');
  if v_dp is null or v_email is null then
    return;  -- evento sem dado suficiente: a caixa fica, o efeito nao age
  end if;

  v_nome := coalesce(
    nullif(btrim(coalesce(v_dados ->> 'nome_social', '')), ''),
    nullif(btrim(coalesce(v_dados ->> 'nome', '')), '')
  );
  v_fone := coalesce(
    v_dados ->> 'telefone', v_dados ->> 'phone', v_dados ->> 'whatsapp',
    v_dados ->> 'celular', v_dados ->> 'telefone_celular'
  );

  perform public.external_sync_colaborador(v_dp, v_email, v_nome, v_fone, p_tipo <> 'colaborador.desligado');
end;
$function$
