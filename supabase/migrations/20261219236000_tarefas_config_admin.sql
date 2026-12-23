-- Tela de configuracao do modulo Tarefas: o dono liga os papeis sem SQL na mao.
--
-- Causa: `tarefa_config` e a chave de tudo no modulo (quem configura regra, quem
-- aprova aviso, qual o papel do coordenador, os dois SLAs), mas nao havia como
-- ler nem gravar pela interface. A tabela so tem policy de SELECT condicionada a
-- `tarefas_meu_colaborador_id() IS NOT NULL` -- que e null enquanto o espelho do
-- Departamento Pessoal (`acesso_usuario`) estiver vazio -- e `authenticated` nao
-- tem `insert` nem `update` nela. Resultado medido em producao: as telas de
-- regras, robos e avisos carregam, mas ninguem passa do gate, porque
-- `papeis_configuram_regra` nem existia na tabela e as funcoes caiam no padrao
-- `[]` (fail-closed).
--
-- O que esta migration faz:
--   1. semeia `papeis_configuram_regra` com `[]`, para a chave existir e aparecer
--      na tela (o padrao continua fechado: lista vazia = ninguem configura);
--   2. cria duas RPCs de tela, `tarefas_admin_config_listar` e
--      `tarefas_admin_config_salvar`, com gate no admin do proprio Zapp
--      (`public.is_admin(auth.uid())`) -- e NAO em `tarefas_pode_configurar_algum`,
--      que depende da config que estas funcoes existem para preencher.
--
-- As duas sao `security definer` com `set search_path = ''`, sem acesso de
-- `public`/`anon`, e validam chave e tipo do valor contra uma lista branca: uma
-- chave desconhecida ou um tipo errado nao entra na tabela.

insert into public.tarefa_config (chave, valor, descricao)
values ('papeis_configuram_regra', '[]'::jsonb,
        'Papéis (acesso_papeis.papel) que podem CONFIGURAR regra, robô e modelo de aviso, além do coordenador do time. Vazio = só o coordenador; o dono liga o papel pela tela, sem DDL.')
on conflict (chave) do nothing;

create or replace function public.tarefas_admin_config_listar()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_itens jsonb;
begin
  if not public.is_admin((select auth.uid())) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'chave', c.chave,
           'valor', c.valor,
           'descricao', c.descricao,
           'atualizado_em', c.atualizado_em) order by c.chave), '[]'::jsonb)
    into v_itens
    from public.tarefa_config c;
  return jsonb_build_object('ok', true, 'itens', v_itens);
end;
$$;

revoke all on function public.tarefas_admin_config_listar() from public;
grant execute on function public.tarefas_admin_config_listar() to authenticated, service_role;

create or replace function public.tarefas_admin_config_salvar(p_itens jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item   jsonb;
  v_chave  text;
  v_valor  jsonb;
  v_n      integer := 0;
begin
  if not public.is_admin((select auth.uid())) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    return jsonb_build_object('ok', false, 'error', 'sem_item');
  end if;
  if jsonb_array_length(p_itens) > 50 then
    return jsonb_build_object('ok', false, 'error', 'itens_demais');
  end if;

  for v_item in select * from jsonb_array_elements(p_itens) loop
    v_chave := nullif(btrim(coalesce(v_item->>'chave', '')), '');
    v_valor := v_item->'valor';
    if v_chave is null or v_valor is null then
      return jsonb_build_object('ok', false, 'error', 'item_incompleto');
    end if;

    -- Lista branca: so as chaves que o modulo le de fato, cada uma com o tipo
    -- que as funcoes do kit esperam. Chave nova exige migration, de proposito.
    if v_chave in ('papeis_configuram_regra', 'papeis_aprovam_aviso') then
      if jsonb_typeof(v_valor) <> 'array' then
        return jsonb_build_object('ok', false, 'error', 'valor_invalido', 'chave', v_chave);
      end if;
      if exists (select 1 from jsonb_array_elements(v_valor) e
                  where jsonb_typeof(e) <> 'string'
                     or btrim(e #>> '{}') = '') then
        return jsonb_build_object('ok', false, 'error', 'papel_invalido', 'chave', v_chave);
      end if;
    elsif v_chave = 'papel_coordenador' then
      if jsonb_typeof(v_valor) <> 'string' or btrim(v_valor #>> '{}') = '' then
        return jsonb_build_object('ok', false, 'error', 'valor_invalido', 'chave', v_chave);
      end if;
    elsif v_chave in ('papel_vago_sla_horas_uteis', 'robo_parado_sla_horas_uteis') then
      if jsonb_typeof(v_valor) <> 'number' or (v_valor #>> '{}')::numeric <= 0 then
        return jsonb_build_object('ok', false, 'error', 'valor_invalido', 'chave', v_chave);
      end if;
    else
      return jsonb_build_object('ok', false, 'error', 'chave_desconhecida', 'chave', v_chave);
    end if;

    update public.tarefa_config
       set valor = v_valor, atualizado_em = now()
     where chave = v_chave;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'chave_nao_encontrada', 'chave', v_chave);
    end if;
    v_n := v_n + 1;
  end loop;

  return jsonb_build_object('ok', true, 'salvos', v_n);
end;
$$;

revoke all on function public.tarefas_admin_config_salvar(jsonb) from public;
grant execute on function public.tarefas_admin_config_salvar(jsonb) to authenticated, service_role;
