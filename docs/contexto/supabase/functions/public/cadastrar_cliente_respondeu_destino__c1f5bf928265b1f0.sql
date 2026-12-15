CREATE OR REPLACE FUNCTION public.cadastrar_cliente_respondeu_destino(p_sistema text, p_url text, p_segredo_vault_nome text, p_segredo text)
 RETURNS TABLE(sistema text, url text, ativo boolean, segredo_atualizado boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_existente uuid;
  v_atualizou boolean := false;
begin
  if p_sistema is null or p_sistema !~ '^[a-z][a-z0-9_-]{1,40}$' then
    raise exception 'sistema invalido: %', p_sistema using errcode = 'invalid_parameter_value';
  end if;
  if p_url is null or p_url !~ '^https://' then
    raise exception 'url precisa comecar com https://' using errcode = 'invalid_parameter_value';
  end if;
  if p_segredo is null or length(p_segredo) < 32 then
    raise exception 'segredo precisa de ao menos 32 caracteres' using errcode = 'invalid_parameter_value';
  end if;
  if p_segredo_vault_nome is null or btrim(p_segredo_vault_nome) = '' then
    raise exception 'segredo_vault_nome obrigatorio' using errcode = 'invalid_parameter_value';
  end if;

  select s.id into v_existente
  from vault.secrets s
  where s.name = p_segredo_vault_nome
  limit 1;

  if v_existente is null then
    perform vault.create_secret(p_segredo, p_segredo_vault_nome);
    v_atualizou := true;
  else
    perform vault.update_secret(v_existente, p_segredo);
    v_atualizou := true;
  end if;

  insert into public.cliente_respondeu_endpoints as d (sistema, url, segredo_vault_nome, ativo)
  values (p_sistema, p_url, p_segredo_vault_nome, true)
  on conflict on constraint cliente_respondeu_endpoints_sistema_key do update
    set url = excluded.url,
        segredo_vault_nome = excluded.segredo_vault_nome,
        ativo = true,
        updated_at = now();

  return query
  select e.sistema, e.url, e.ativo, v_atualizou
  from public.cliente_respondeu_endpoints e
  where e.sistema = p_sistema;
end;
$function$
