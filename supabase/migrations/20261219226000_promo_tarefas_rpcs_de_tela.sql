-- RPCs de tela do promo-tarefas 0.19.26: regras, robôs e modelos de aviso.
--
-- Por que esta migration existe: `regras_tarefa`, `tarefa_robos` e
-- `tarefa_modelos_aviso` entraram pela 20261219150000 com RLS, checks, triggers,
-- versionamento e pg_cron — mas só com GRANT de `select` para `authenticated`.
-- A única via de cadastro era `service_role`, então as três estão VAZIAS em
-- produção e o motor de robôs roda de minuto em minuto sobre tabela vazia.
--
-- São só funções novas (nenhum DROP, REVOKE de objeto em uso ou mudança de
-- contrato de função que o front/edges já chamem). Todas `security definer` com
-- `set search_path = ''`, `revoke all ... from public` e `grant execute` apenas
-- para `authenticated` e `service_role`: a escrita entra por RPC, não por GRANT
-- nas tabelas.
--
-- Duas permissões, de propósito:
--   - configurar regra/robô/modelo: coordenador do time
--     (`tarefas_pode_configurar`, `tarefas_pode_configurar_algum`);
--   - APROVAR texto de aviso: só quem o dono listar em
--     `tarefa_config('papeis_aprovam_aviso')` — padrão `[]`, fail-closed,
--     porque o texto aprovado sai da empresa por WhatsApp ou e-mail.
--
-- Fonte: adm01-debug/promo_tarefas_integra-o_sistemas, `sql/promo_tarefas_modelo.sql`
-- 0.19.26 (PRs #69, #70 e #71). Este arquivo é o recorte aplicável deste
-- repositório; a cópia de referência em `supabase/promo-tarefas/` ainda está na
-- 0.19.8 e sobe junto com a cópia do front, em PR separada.

-- -----------------------------------------------------------------------------
-- Configurar regra pela tela (RG-01)
--
-- Até aqui `regras_tarefa` só tinha SELECT: a escrita era "TI via service_role"
-- (comentário acima), e sem nenhuma linha o motor fica inerte — a edge
-- `tarefas-inbox` grava o evento em `tarefa_inbox` e `tarefas_processar_evento`
-- não acha regra para casar, então nenhuma tarefa nasce.
--
-- O desenho já diz de quem é a ação: "do coordenador do time pela ação
-- Robôs/Configurar do promo-acessos". Como `acesso_pode(...)` ainda não existe,
-- o gancho abaixo deriva coordenador do dado que já existe (`acesso_usuario.chefe_id`)
-- e aceita, além dele, os papéis que o dono listar em `tarefa_config` — padrão
-- `[]`, fail-closed, para ligar papel novo sem DDL. Quando `acesso_pode` existir,
-- o corpo vira `select public.acesso_pode('tarefa_regra', 'configurar', p_time_id)`.
--
-- A escrita entra por RPC `security definer`, não por GRANT em `authenticated`:
-- assim a tabela continua fechada e a validação roda num lugar só.
create or replace function public.tarefas_pode_configurar(p_time_id text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();
  v_papeis text[];
begin
  if v_eu is null or p_time_id is null then
    return false;                                   -- sem login, inativo, vencido ou sem time
  end if;
  -- Coordenador do time: chefia ao menos uma pessoa lotada nesse departamento.
  if exists (
       select 1
         from public.acesso_usuario u
        where u.chefe_id = v_eu
          and u.departamento_id = p_time_id) then
    return true;
  end if;
  -- Papel administrativo, se o dono tiver ligado algum.
  select array(select jsonb_array_elements_text(
           public.tarefas_config('papeis_configuram_regra', '[]'::jsonb)))
    into v_papeis;
  if array_length(v_papeis, 1) is null then
    return false;
  end if;
  return exists (
    select 1
      from public.acesso_papeis p
     where p.colaborador_id = v_eu
       and p.ativo
       and (p.valido_ate is null or p.valido_ate > now())
       and p.papel = any (v_papeis));
end;
$$;

revoke all on function public.tarefas_pode_configurar(text) from public;
grant execute on function public.tarefas_pode_configurar(text) to authenticated, service_role;

-- Grava (cria ou altera) uma regra. Devolve {ok, id} ou {ok:false, error}, o
-- mesmo contrato das outras RPCs de tela. Valida com as MESMAS funções que os
-- checks da tabela usam (`tarefas_condicao_valida`, `tarefas_responsavel_valido`),
-- para a tela nunca gravar algo que o check da tabela recusaria depois.
create or replace function public.tarefas_regra_salvar(p_regra jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := nullif(p_regra->>'id', '')::uuid;
  v_time text := nullif(btrim(coalesce(p_regra->>'time_id', '')), '');
  v_time_atual text;
  v_cond jsonb := coalesce(p_regra->'condicao', '[]'::jsonb);
  v_resp jsonb := coalesce(p_regra->'responsavel', '{"tipo":"fila"}'::jsonb);
  v_check jsonb := coalesce(p_regra->'checklist_modelo', '[]'::jsonb);
  v_concl text := coalesce(nullif(p_regra->>'conclusao', ''), 'manual');
  v_evento_concl text := nullif(btrim(coalesce(p_regra->>'evento_conclusao', '')), '');
  v_chave text := nullif(btrim(coalesce(p_regra->>'chave_negocio', '')), '');
  v_sla numeric := nullif(p_regra->>'sla_horas_uteis', '')::numeric;
begin
  if v_time is null then
    return jsonb_build_object('ok', false, 'error', 'time_obrigatorio');
  end if;
  -- Alterar regra existente exige poder no time ATUAL dela e no time de destino:
  -- sem isso um coordenador moveria a regra de outro time para o seu.
  if v_id is not null then
    select r.time_id into v_time_atual from public.regras_tarefa r where r.id = v_id;
    if v_time_atual is null then
      return jsonb_build_object('ok', false, 'error', 'regra_nao_encontrada');
    end if;
    if not public.tarefas_pode_configurar(v_time_atual) then
      return jsonb_build_object('ok', false, 'error', 'sem_permissao');
    end if;
  end if;
  if not public.tarefas_pode_configurar(v_time) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;

  if length(btrim(coalesce(p_regra->>'sistema', ''))) = 0
     or length(btrim(coalesce(p_regra->>'nome', ''))) = 0
     or length(btrim(coalesce(p_regra->>'evento', ''))) = 0
     or length(btrim(coalesce(p_regra->>'tipo', ''))) = 0
     or length(btrim(coalesce(p_regra->>'titulo_modelo', ''))) = 0 then
    return jsonb_build_object('ok', false, 'error', 'campo_obrigatorio_vazio');
  end if;
  if not public.tarefas_condicao_valida(v_cond) then
    return jsonb_build_object('ok', false, 'error', 'condicao_invalida');
  end if;
  if not public.tarefas_responsavel_valido(v_resp) then
    return jsonb_build_object('ok', false, 'error', 'responsavel_invalido');
  end if;
  if jsonb_typeof(v_check) <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'checklist_invalido');
  end if;
  if v_concl not in ('manual', 'por_evento', 'no_dono') then
    return jsonb_build_object('ok', false, 'error', 'conclusao_invalida');
  end if;
  if coalesce(nullif(p_regra->>'prioridade', ''), 'medium')
       not in ('low', 'medium', 'high', 'urgent') then
    return jsonb_build_object('ok', false, 'error', 'prioridade_invalida');
  end if;
  if v_sla is not null and v_sla <= 0 then
    return jsonb_build_object('ok', false, 'error', 'sla_invalido');
  end if;
  -- Os dois checks de coerência da tabela, antecipados com nome de erro legível.
  if v_concl = 'por_evento' and v_evento_concl is null then
    return jsonb_build_object('ok', false, 'error', 'evento_conclusao_obrigatorio');
  end if;
  if v_evento_concl is not null and v_chave is null then
    return jsonb_build_object('ok', false, 'error', 'chave_negocio_obrigatoria');
  end if;

  if v_id is null then
    insert into public.regras_tarefa (
      sistema, nome, evento, condicao, tipo, titulo_modelo, descricao_modelo, time_id,
      quadro_id, coluna_id, responsavel, sla_horas_uteis, prazo_campo, checklist_modelo,
      chave_negocio, conclusao, evento_conclusao, prioridade, campos_travados, ativa)
    values (
      btrim(p_regra->>'sistema'), btrim(p_regra->>'nome'), btrim(p_regra->>'evento'),
      v_cond, btrim(p_regra->>'tipo'), btrim(p_regra->>'titulo_modelo'),
      nullif(btrim(coalesce(p_regra->>'descricao_modelo', '')), ''), v_time,
      nullif(p_regra->>'quadro_id', '')::uuid, nullif(p_regra->>'coluna_id', '')::uuid,
      v_resp, v_sla, nullif(btrim(coalesce(p_regra->>'prazo_campo', '')), ''), v_check,
      v_chave, v_concl, v_evento_concl,
      coalesce(nullif(p_regra->>'prioridade', ''), 'medium'),
      coalesce((select array(select jsonb_array_elements_text(p_regra->'campos_travados'))), '{}'),
      coalesce((p_regra->>'ativa')::boolean, true))
    returning id into v_id;
  else
    update public.regras_tarefa set
      sistema = btrim(p_regra->>'sistema'),
      nome = btrim(p_regra->>'nome'),
      evento = btrim(p_regra->>'evento'),
      condicao = v_cond,
      tipo = btrim(p_regra->>'tipo'),
      titulo_modelo = btrim(p_regra->>'titulo_modelo'),
      descricao_modelo = nullif(btrim(coalesce(p_regra->>'descricao_modelo', '')), ''),
      time_id = v_time,
      quadro_id = nullif(p_regra->>'quadro_id', '')::uuid,
      coluna_id = nullif(p_regra->>'coluna_id', '')::uuid,
      responsavel = v_resp,
      sla_horas_uteis = v_sla,
      prazo_campo = nullif(btrim(coalesce(p_regra->>'prazo_campo', '')), ''),
      checklist_modelo = v_check,
      chave_negocio = v_chave,
      conclusao = v_concl,
      evento_conclusao = v_evento_concl,
      prioridade = coalesce(nullif(p_regra->>'prioridade', ''), 'medium'),
      campos_travados =
        coalesce((select array(select jsonb_array_elements_text(p_regra->'campos_travados'))), '{}'),
      ativa = coalesce((p_regra->>'ativa')::boolean, true),
      atualizado_em = now()
    where id = v_id;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

revoke all on function public.tarefas_regra_salvar(jsonb) from public;
grant execute on function public.tarefas_regra_salvar(jsonb) to authenticated, service_role;

-- Desligar é o caminho normal (`ativa=false`): a regra fica no histórico e as
-- tarefas que ela gerou continuam apontando para ela (`tarefas.regra_id`).
-- Apagar de verdade só quando a regra nunca gerou tarefa — senão o FK barraria
-- e o histórico perderia a origem.
create or replace function public.tarefas_regra_remover(p_id uuid, p_apagar boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_time text;
  v_usos integer;
begin
  select r.time_id into v_time from public.regras_tarefa r where r.id = p_id;
  if v_time is null then
    return jsonb_build_object('ok', false, 'error', 'regra_nao_encontrada');
  end if;
  if not public.tarefas_pode_configurar(v_time) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  if not p_apagar then
    update public.regras_tarefa set ativa = false, atualizado_em = now() where id = p_id;
    return jsonb_build_object('ok', true, 'desligada', true);
  end if;
  select count(*) into v_usos from public.tarefas t where t.regra_id = p_id;
  if v_usos > 0 then
    return jsonb_build_object('ok', false, 'error', 'regra_com_tarefas', 'tarefas', v_usos);
  end if;
  delete from public.regras_tarefa where id = p_id;
  return jsonb_build_object('ok', true, 'apagada', true);
end;
$$;

revoke all on function public.tarefas_regra_remover(uuid, boolean) from public;
grant execute on function public.tarefas_regra_remover(uuid, boolean) to authenticated, service_role;

-- RG-02 — configurar robô pela tela. A tabela só tem policy de SELECT (o comentário
-- acima diz "quem grava é o servidor: configuração do coordenador passa por
-- função/edge"), então a escrita vem por estas funções, com a mesma permissão das
-- regras (`tarefas_pode_configurar`, seção 7). Robô NÃO se apaga — o desenho do
-- motor (comentário da seção 8) manda desligar, para o histórico de versões e de
-- execuções continuar fazendo sentido; por isso aqui só há ligar/desligar.
create or replace function public.tarefas_robo_salvar(p_robo jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id        uuid  := nullif(btrim(coalesce(p_robo->>'id', '')), '')::uuid;
  v_quadro    uuid  := nullif(btrim(coalesce(p_robo->>'quadro_id', '')), '')::uuid;
  v_gatilho   text  := btrim(coalesce(p_robo->>'gatilho', ''));
  v_acoes     jsonb := coalesce(p_robo->'acoes', '[]'::jsonb);
  v_condicao  jsonb := coalesce(p_robo->'condicao', '[]'::jsonb);
  v_coluna    uuid  := nullif(btrim(coalesce(p_robo->>'coluna_id', '')), '')::uuid;
  v_campo     text  := nullif(btrim(coalesce(p_robo->>'campo', '')), '');
  v_evento    text  := nullif(btrim(coalesce(p_robo->>'evento', '')), '');
  v_regra     uuid  := nullif(btrim(coalesce(p_robo->>'regra_id', '')), '')::uuid;
  v_chave     text  := nullif(btrim(coalesce(p_robo->>'chave_negocio', '')), '');
  v_time      text;
  v_time_atual text;
  v_acao      jsonb;
  v_modelo    uuid;
begin
  if v_quadro is null then
    return jsonb_build_object('ok', false, 'error', 'quadro_obrigatorio');
  end if;
  select q.time_id into v_time from public.tarefa_quadros q where q.id = v_quadro;
  if v_time is null then
    return jsonb_build_object('ok', false, 'error', 'quadro_nao_encontrado');
  end if;

  -- Alterar confere o time ATUAL e o de destino: sem isso, quem manda num quadro
  -- puxaria para ele o robô de outro time só trocando o `quadro_id`.
  if v_id is not null then
    select q.time_id into v_time_atual
      from public.tarefa_robos r join public.tarefa_quadros q on q.id = r.quadro_id
     where r.id = v_id;
    if v_time_atual is null then
      return jsonb_build_object('ok', false, 'error', 'robo_nao_encontrado');
    end if;
    if not public.tarefas_pode_configurar(v_time_atual) then
      return jsonb_build_object('ok', false, 'error', 'sem_permissao');
    end if;
  end if;
  if not public.tarefas_pode_configurar(v_time) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;

  if length(btrim(coalesce(p_robo->>'sistema', ''))) = 0
     or length(btrim(coalesce(p_robo->>'nome', ''))) = 0 then
    return jsonb_build_object('ok', false, 'error', 'campo_obrigatorio_vazio');
  end if;
  if v_gatilho not in ('entrar_coluna', 'sair_coluna', 'criada', 'comentario',
                       'campo_mudou', 'prazo_vencido', 'evento') then
    return jsonb_build_object('ok', false, 'error', 'gatilho_invalido');
  end if;
  if v_gatilho in ('entrar_coluna', 'sair_coluna') and v_coluna is null then
    return jsonb_build_object('ok', false, 'error', 'coluna_obrigatoria');
  end if;
  if v_coluna is not null and not exists (
       select 1 from public.tarefa_colunas c where c.id = v_coluna and c.quadro_id = v_quadro) then
    return jsonb_build_object('ok', false, 'error', 'coluna_de_outro_quadro');
  end if;
  if v_gatilho = 'campo_mudou' and coalesce(v_campo, '') not in
       ('status', 'prioridade', 'responsavel_id', 'prazo', 'etiquetas',
        'titulo', 'descricao', 'coluna_id', 'motivo_espera', 'resultado') then
    return jsonb_build_object('ok', false, 'error', 'campo_invalido');
  end if;
  -- O gatilho `evento` exige a regra e a chave que casam o evento com a tarefa.
  if v_gatilho = 'evento' and (v_evento is null or v_regra is null or v_chave is null) then
    return jsonb_build_object('ok', false, 'error', 'evento_incompleto');
  end if;
  if v_regra is not null and not exists (select 1 from public.regras_tarefa g where g.id = v_regra) then
    return jsonb_build_object('ok', false, 'error', 'regra_nao_encontrada');
  end if;
  if not public.tarefas_condicao_valida(v_condicao) then
    return jsonb_build_object('ok', false, 'error', 'condicao_invalida');
  end if;
  if jsonb_typeof(v_acoes) <> 'array' or jsonb_array_length(v_acoes) < 1 then
    return jsonb_build_object('ok', false, 'error', 'sem_acao');
  end if;
  if jsonb_array_length(v_acoes) > 10 then
    return jsonb_build_object('ok', false, 'error', 'acoes_demais');
  end if;

  for v_acao in select * from jsonb_array_elements(v_acoes) loop
    if not public.tarefas_robo_acao_valida(v_acao) then
      return jsonb_build_object('ok', false, 'error', 'acao_invalida', 'acao', v_acao->>'acao');
    end if;
    -- "mover" para coluna de outro quadro passa no check da ação (que só olha o
    -- formato do id) e só quebraria ao rodar, com a tarefa já parada.
    if v_acao->>'acao' = 'mover' and not exists (
         select 1 from public.tarefa_colunas c
          where c.id = (v_acao->>'coluna_id')::uuid and c.quadro_id = v_quadro) then
      return jsonb_build_object('ok', false, 'error', 'coluna_de_outro_quadro');
    end if;
    -- "avisar" com modelo não aprovado monta um robô que nunca avisa: o motor
    -- exige modelo aprovado na hora de executar.
    if v_acao->>'acao' = 'avisar' then
      v_modelo := (v_acao->>'modelo_id')::uuid;
      if not exists (select 1 from public.tarefa_modelos_aviso m
                      where m.id = v_modelo and m.ativo and m.aprovado_em is not null) then
        return jsonb_build_object('ok', false, 'error', 'modelo_nao_aprovado');
      end if;
    end if;
  end loop;

  if v_id is null then
    insert into public.tarefa_robos
      (sistema, quadro_id, nome, gatilho, coluna_id, campo, evento, regra_id,
       chave_negocio, condicao, acoes, ativo)
    values
      (btrim(p_robo->>'sistema'), v_quadro, btrim(p_robo->>'nome'), v_gatilho, v_coluna,
       v_campo, v_evento, v_regra, v_chave, v_condicao, v_acoes,
       coalesce((p_robo->>'ativo')::boolean, true))
    returning id into v_id;
  else
    update public.tarefa_robos set
      sistema       = btrim(p_robo->>'sistema'),
      quadro_id     = v_quadro,
      nome          = btrim(p_robo->>'nome'),
      gatilho       = v_gatilho,
      coluna_id     = v_coluna,
      campo         = v_campo,
      evento        = v_evento,
      regra_id      = v_regra,
      chave_negocio = v_chave,
      condicao      = v_condicao,
      acoes         = v_acoes,
      ativo         = coalesce((p_robo->>'ativo')::boolean, ativo)
    where id = v_id;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;
revoke all on function public.tarefas_robo_salvar(jsonb) from public;
grant execute on function public.tarefas_robo_salvar(jsonb) to authenticated, service_role;

-- Ligar/desligar. Não há apagar de propósito: ver o comentário acima.
create or replace function public.tarefas_robo_ligar(p_id uuid, p_ativo boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_time text;
begin
  select q.time_id into v_time
    from public.tarefa_robos r join public.tarefa_quadros q on q.id = r.quadro_id
   where r.id = p_id;
  if v_time is null then
    return jsonb_build_object('ok', false, 'error', 'robo_nao_encontrado');
  end if;
  if not public.tarefas_pode_configurar(v_time) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  update public.tarefa_robos set ativo = p_ativo where id = p_id;
  return jsonb_build_object('ok', true, 'ativo', p_ativo);
end;
$$;
revoke all on function public.tarefas_robo_ligar(uuid, boolean) from public;
grant execute on function public.tarefas_robo_ligar(uuid, boolean) to authenticated, service_role;

-- Configura robô/regra em ALGUM time: o modelo de aviso é por sistema, não por
-- time, então não há `p_time_id` para perguntar.
create or replace function public.tarefas_pode_configurar_algum()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();
  v_papeis text[];
begin
  if v_eu is null then
    return false;
  end if;
  -- Coordenador de qualquer time: chefia ao menos uma pessoa lotada em algum.
  if exists (select 1 from public.acesso_usuario u
              where u.chefe_id = v_eu and u.departamento_id is not null) then
    return true;
  end if;
  select array(select jsonb_array_elements_text(
           public.tarefas_config('papeis_configuram_regra', '[]'::jsonb)))
    into v_papeis;
  if array_length(v_papeis, 1) is null then
    return false;
  end if;
  return exists (
    select 1 from public.acesso_papeis p
     where p.colaborador_id = v_eu
       and p.ativo
       and (p.valido_ate is null or p.valido_ate > now())
       and p.papel = any (v_papeis));
end;
$$;
revoke all on function public.tarefas_pode_configurar_algum() from public;
grant execute on function public.tarefas_pode_configurar_algum() to authenticated, service_role;

-- Aprova texto de aviso. Fail-closed: sem papel listado pelo dono, ninguém.
create or replace function public.tarefas_pode_aprovar_aviso()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();
  v_papeis text[];
begin
  if v_eu is null then
    return false;
  end if;
  select array(select jsonb_array_elements_text(
           public.tarefas_config('papeis_aprovam_aviso', '[]'::jsonb)))
    into v_papeis;
  if array_length(v_papeis, 1) is null then
    return false;                                   -- o dono ainda não ligou ninguém
  end if;
  return exists (
    select 1 from public.acesso_papeis p
     where p.colaborador_id = v_eu
       and p.ativo
       and (p.valido_ate is null or p.valido_ate > now())
       and p.papel = any (v_papeis));
end;
$$;
revoke all on function public.tarefas_pode_aprovar_aviso() from public;
grant execute on function public.tarefas_pode_aprovar_aviso() to authenticated, service_role;

-- Grava (cria ou altera) um modelo de aviso. Valida com os MESMOS limites dos
-- checks da tabela, para a tela nunca gravar o que o check recusaria depois.
-- Mexer no texto ou no canal de um modelo JÁ APROVADO derruba a aprovação: do
-- contrário bastaria aprovar "oi" e depois trocar o texto por qualquer coisa.
create or replace function public.tarefas_modelo_aviso_salvar(p_modelo jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id      uuid := nullif(p_modelo->>'id', '')::uuid;
  v_sistema text := btrim(coalesce(p_modelo->>'sistema', ''));
  v_nome    text := btrim(coalesce(p_modelo->>'nome', ''));
  v_canal   text := coalesce(nullif(btrim(coalesce(p_modelo->>'canal', '')), ''), 'interno');
  v_texto   text := btrim(coalesce(p_modelo->>'texto', ''));
  v_ativo   boolean := coalesce((p_modelo->>'ativo')::boolean, true);
  v_antes   public.tarefa_modelos_aviso%rowtype;
  v_caiu    boolean := false;
begin
  if not public.tarefas_pode_configurar_algum() then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  if v_sistema = '' or v_nome = '' or v_texto = '' then
    return jsonb_build_object('ok', false, 'error', 'campo_obrigatorio_vazio');
  end if;
  if v_canal not in ('interno', 'whatsapp', 'email') then
    return jsonb_build_object('ok', false, 'error', 'canal_invalido');
  end if;
  if length(v_texto) > 2000 then
    return jsonb_build_object('ok', false, 'error', 'texto_longo_demais');
  end if;

  if v_id is null then
    insert into public.tarefa_modelos_aviso (sistema, nome, canal, texto, ativo)
    values (v_sistema, v_nome, v_canal, v_texto, v_ativo)
    returning id into v_id;
    -- Nasce sem aprovação: o robô não pode usá-lo ainda, e a tela diz isso.
    return jsonb_build_object('ok', true, 'id', v_id, 'aprovado', false);
  end if;

  select * into v_antes from public.tarefa_modelos_aviso where id = v_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'modelo_nao_encontrado');
  end if;
  v_caiu := v_antes.aprovado_em is not null
            and (v_antes.texto is distinct from v_texto or v_antes.canal is distinct from v_canal);

  update public.tarefa_modelos_aviso
     set sistema = v_sistema,
         nome    = v_nome,
         canal   = v_canal,
         texto   = v_texto,
         ativo   = v_ativo,
         aprovado_em     = case when v_caiu then null else aprovado_em end,
         aprovado_por_id = case when v_caiu then null else aprovado_por_id end
   where id = v_id;

  return jsonb_build_object('ok', true, 'id', v_id, 'aprovacao_caiu', v_caiu,
                            'aprovado', not v_caiu and v_antes.aprovado_em is not null);
end;
$$;
revoke all on function public.tarefas_modelo_aviso_salvar(jsonb) from public;
grant execute on function public.tarefas_modelo_aviso_salvar(jsonb) to authenticated, service_role;

-- Aprova ou tira a aprovação. Guarda QUEM aprovou, que é o ponto da coluna
-- `aprovado_por_id`: o texto sai para fora da empresa com um nome por trás.
create or replace function public.tarefas_modelo_aviso_aprovar(p_id uuid, p_aprovar boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();
begin
  if not public.tarefas_pode_aprovar_aviso() then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao_aprovar');
  end if;
  if not exists (select 1 from public.tarefa_modelos_aviso where id = p_id) then
    return jsonb_build_object('ok', false, 'error', 'modelo_nao_encontrado');
  end if;
  update public.tarefa_modelos_aviso
     set aprovado_em     = case when p_aprovar then now() end,
         aprovado_por_id = case when p_aprovar then v_eu end
   where id = p_id;
  return jsonb_build_object('ok', true, 'aprovado', p_aprovar);
end;
$$;
revoke all on function public.tarefas_modelo_aviso_aprovar(uuid, boolean) from public;
grant execute on function public.tarefas_modelo_aviso_aprovar(uuid, boolean) to authenticated, service_role;

-- Liga/desliga sem mexer no texto (um clique na lista). Desligar NÃO derruba a
-- aprovação: o modelo volta a valer ao ser religado.
create or replace function public.tarefas_modelo_aviso_ligar(p_id uuid, p_ativo boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.tarefas_pode_configurar_algum() then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  if not exists (select 1 from public.tarefa_modelos_aviso where id = p_id) then
    return jsonb_build_object('ok', false, 'error', 'modelo_nao_encontrado');
  end if;
  update public.tarefa_modelos_aviso set ativo = p_ativo where id = p_id;
  return jsonb_build_object('ok', true, 'ativo', p_ativo);
end;
$$;
revoke all on function public.tarefas_modelo_aviso_ligar(uuid, boolean) from public;
grant execute on function public.tarefas_modelo_aviso_ligar(uuid, boolean) to authenticated, service_role;

-- Quem aprova texto de aviso é decisão do dono: entra vazio e ele liga o papel
-- sem DDL (`update public.tarefa_config set valor = '["<papel>"]' ...`).
insert into public.tarefa_config (chave, valor, descricao)
values ('papeis_aprovam_aviso', '[]'::jsonb,
        'Papéis (acesso_papeis.papel) que podem APROVAR texto de aviso do robô. Vazio = ninguém aprova pela tela; o dono liga o papel sem DDL.')
on conflict (chave) do nothing;
