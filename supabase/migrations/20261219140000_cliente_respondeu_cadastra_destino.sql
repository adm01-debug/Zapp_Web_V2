-- cliente.respondeu v1 ? CADASTRO do consumidor numa chamada so.
--
-- PROBLEMA QUE ESTA MIGRATION RESOLVE
--   Ativar Champions ou Gifts exigia DUAS escritas a mao (`vault.create_secret` +
--   `insert into cliente_respondeu_endpoints`) e um segredo combinado fora do sistema.
--   Enquanto ninguem fazia isso, `cliente_respondeu_outbox` nascia vazia e NENHUMA
--   resposta de cliente chegava ao CRM: a cadencia automatica continuava e o vendedor
--   seguia interrompendo na mao.
--
-- O QUE ESTA MIGRATION FAZ
--   `public.cadastrar_cliente_respondeu_destino(p_sistema, p_url, p_segredo_vault_nome, p_segredo)`
--   grava o segredo no Vault (cria na primeira vez, atualiza depois) e faz upsert do
--   destino em `cliente_respondeu_endpoints`, devolvendo sistema/url/ativo/segredo_atualizado.
--   Idempotente: chamar de novo com a mesma URL e o mesmo segredo nao duplica nada e
--   reativa o destino se ele estiver desligado.
--
-- SEGURANCA
--   SECURITY DEFINER com search_path fixo; execute so para `service_role` (a edge
--   `cliente-respondeu-despachar`, que ja exige `x-cron-secret`). O segredo entra como
--   parametro e nunca e lido de volta por esta RPC ? a leitura para entrega continua
--   em `get_cliente_respondeu_secret`.
--
-- NATUREZA: aditiva. Nenhuma tabela existente e alterada; nenhum dado e apagado.

create or replace function public.cadastrar_cliente_respondeu_destino(
  p_sistema text,
  p_url text,
  p_segredo_vault_nome text,
  p_segredo text
)
returns table (
  sistema text,
  url text,
  ativo boolean,
  segredo_atualizado boolean
)
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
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
$function$;

comment on function public.cadastrar_cliente_respondeu_destino(text, text, text, text) is
  'Ativa/atualiza um consumidor de cliente.respondeu numa chamada: segredo no Vault + upsert em '
  'cliente_respondeu_endpoints. Idempotente. Execute apenas para service_role.';

revoke all on function public.cadastrar_cliente_respondeu_destino(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.cadastrar_cliente_respondeu_destino(text, text, text, text)
  to service_role;