-- Declara as duas unicas tabelas de public sem COMMENT ON e sem consumidor no repositorio.
--
-- CAUSA
-- A varredura de cobertura de 26/12/2026 sobre a main 5fa7b86f8 classificou 271
-- tabelas (docs/DB-INVENTORY.md, gerado por scripts/db/gen-db-inventory.mjs):
-- 244 `ativo`, 13 `parcial`, 14 `roadmap`. Das 14 `roadmap`:
--
--   * 3 tem consumo real por RPC e so aparecem como `roadmap` porque a varredura
--     do inventario e TEXTUAL e nao segue chamada indireta, limite que o proprio
--     documento declara: `acesso_usuario` (6 RPCs com EXECUTE para authenticated),
--     `acesso_papeis` (3) e `team_message_mentions` (notify_team_mentions);
--   * 1 so aparece em lista de documentacao (`mfa_sessions`, em
--     src/components/docs/featuresSectionsData.ts:356);
--   * 8 ja trazem COMMENT ON explicando por que nao tem tela, 7 delas com o
--     prefixo [RLS-sem-policy: intencional] posto pela migration 20261221160000;
--   * sobram ESTAS DUAS, sem COMMENT nenhum. Sem a declaracao, toda varredura
--     futura volta a sinaliza-las como pendencia e gasta o mesmo tempo de novo.
--
-- A mesma varredura cobriu as FUNCOES com EXECUTE para `authenticated` (347
-- assinaturas, 298 nomes distintos). 250 nomes sao citados em src/ ou
-- supabase/functions/. Dos 48 restantes:
--
--   * 26 sao usadas por policy RLS, por outra funcao ou sao funcao de trigger
--     (ex.: get_profile_id_for_user aparece em 31 policies e 39 funcoes;
--     tarefas_meu_colaborador_id em 10 policies);
--   * 4 sao validadores usados em CHECK constraint (ai_is_canonical_churn_risk,
--     ai_is_canonical_urgency, ai_provider_endpoint_is_safe,
--     ai_provider_secret_name_is_safe);
--   * 8 ja tem COMMENT declarando a orfa, no padrao "ORFA em 2026-08-27" do
--     achado A-06 de docs/audits/AUDITORIA_MIGRACAO_DB_2026-08-27.md;
--   * 4 tem sucessora em uso: get_department_whatsapp_mode ->
--     get_department_whatsapp_config, release_conversation ->
--     release_conversation_ownership, talkx_template_library_kpis e
--     talkx_template_metrics -> talkx_template_library_stats / talkx_template_stats;
--   * sobram DUAS sem uso e sem sucessora, declaradas aqui no mesmo padrao.
--
-- A varredura cobriu ainda VIEWS (17) e EDGE FUNCTIONS (102).
--   views: 15 citadas em src/ ou supabase/functions/. Das 2 restantes,
--     talkx_campaign_optouts ja tem COMMENT e e usada por 1 funcao; sobra
--     pode_fechar_sinais_pendentes, sem comentario, sem funcao, sem view e sem
--     citacao no codigo — declarada aqui.
--   edges: 79 citadas em src/. Das 23 restantes, 20 tem chamador identificado
--     (cron por URL, cron por RPC intermediaria como csat-dispatch-tick ->
--     trigger_csat_dispatch(), outra edge, workflow ou rewrite do vercel.json
--     no caso de csp-report). Sobram elevenlabs-agent-token,
--     send-rate-limit-alert e external-db-bridge, as tres sem cron e sem funcao
--     do banco que as chame; sao pendencias ja registradas e nao se resolvem
--     com COMMENT em objeto de banco.
--
-- Esta migration nao cria, altera nem remove objeto: so grava a declaracao.
--
-- MEDIDO EM PRODUCAO (tnnnlkbymytvtqngbbqh, so leitura, 26/12/2026)
--
--   automation_executions ... 0 linhas | RLS on | 1 policy
--     policy: "Authenticated can view automation executions" (SELECT, authenticated)
--             USING is_admin_or_supervisor(auth.uid())
--     escrita: public.run_automations (SECURITY DEFINER) -- confirmado por
--              pg_get_functiondef ~ 'INSERT INTO automation_executions';
--              run_automation_time_inactive NAO insere.
--     esta vazia porque public.automations tem 0 linhas: nao ha automacao
--     cadastrada. O cron automations-time-inactive-15min ([5,20,35,50 * * * *],
--     active=true) roda a cada 15 min sem ter o que executar.
--
--   tarefa_times_dp ......... 0 linhas | RLS on | 1 policy
--     policy: tarefa_times_dp_ler (SELECT, authenticated)
--             USING (tarefas_meu_colaborador_id() IS NOT NULL)
--     leitura: public.tarefas_aplicar_colaborador (SECURITY DEFINER), que NAO tem
--             EXECUTE para authenticated — quem chama e o service_role (webhook do DP).
--     e de-para OPCIONAL: sem a linha, a funcao cai no coalesce e usa o
--     departamento cru (u.departamento_id ou o do payload) e devolve
--     'aviso': 'departamento_sem_de_para'. Nada quebra por falta de mapeamento.
--     o outro lado do de-para esta VAZIO: time_id e texto livre (so
--     CHECK length(btrim(time_id)) > 0, sem FK) e public.tarefa_quadros, onde
--     moram os time_id, tem 0 linhas. Ha 7 departamentos distintos entre os 12
--     colaboradores com departamento em acesso_usuario, os 7 sem de-para.
--
-- POR QUE NAO GANHAM TELA AGORA
--   * automation_executions: o leitor natural e um painel de historico dentro de
--     src/components/automations/AutomationsManager.tsx, que ja existe e ja le
--     `automations`. Enquanto nao houver automacao cadastrada, esse painel abre
--     vazio — dar tela antes do primeiro cadastro nao entrega informacao nenhuma.
--   * tarefa_times_dp: a UI do Tarefas vive em src/vendor/promo-tarefas/, que o
--     guard scripts/check-promo-tarefas.mjs reprova editar. A tela dessa tabela
--     pertence ao repositorio do vendor, nao a este.
--
-- ROLLBACK
-- COMMENT ON TABLE public.automation_executions IS NULL;
-- COMMENT ON TABLE public.tarefa_times_dp IS NULL;
-- COMMENT ON FUNCTION public.conversation_closure_day(timestamptz) IS NULL;
-- COMMENT ON FUNCTION public.register_conversation_ownership(uuid, uuid) IS NULL;
-- COMMENT ON VIEW public.pode_fechar_sinais_pendentes IS NULL;

COMMENT ON TABLE public.automation_executions IS
  'Trilha de execucao das automacoes: uma linha por disparo, com trigger_type, event_key, matched_keyword e o que foi planejado, aplicado e pulado (actions_planned/applied/skipped em jsonb) mais o erro, quando houve. Escrita por run_automations (SECURITY DEFINER); leitura so de admin ou supervisor, pela policy "Authenticated can view automation executions". [SEM TELA: intencional por ora] O historico tem leitor natural em src/components/automations/AutomationsManager.tsx, mas em 26/12/2026 public.automations tem 0 linhas — sem automacao cadastrada o painel abriria vazio. Rever quando a primeira automacao for cadastrada.';

COMMENT ON TABLE public.tarefa_times_dp IS
  'De-para OPCIONAL entre departamento do Departamento Pessoal e time do Tarefas (dp_departamento, time_id, atualizado_em). Lida por tarefas_aplicar_colaborador (SECURITY DEFINER, sem EXECUTE para authenticated: quem chama e o service_role do webhook do DP); sem a linha a funcao usa o departamento cru e devolve aviso departamento_sem_de_para, entao a ausencia de mapeamento nao quebra nada. [SEM TELA: intencional] Dois motivos, o segundo decisivo: a UI do Tarefas vive em src/vendor/promo-tarefas/, imutavel aqui pelo guard check-promo-tarefas.mjs; e, mesmo fora do vendor, a tela nao teria o que oferecer — time_id e texto livre sem FK e tarefa_quadros, a fonte dos times, tem 0 linhas em 26/12/2026. Primeiro cadastrar time, depois o de-para.';

-- As duas funcoes sem uso e sem sucessora, no padrao do achado A-06.
DO $$
DECLARE
  alvo record;
BEGIN
  FOR alvo IN
    SELECT p.oid::regprocedure AS assinatura, p.proname
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname IN ('conversation_closure_day', 'register_conversation_ownership')
       AND obj_description(p.oid, 'pg_proc') IS NULL
  LOOP
    EXECUTE format(
      'COMMENT ON FUNCTION %s IS %L',
      alvo.assinatura,
      'ORFA em 2026-12-26: sem .rpc() no app, sem trigger, policy, cron, view ou CHECK'
      || ' constraint que a chame, e sem sucessora em uso (ao contrario de'
      || ' release_conversation -> release_conversation_ownership e de'
      || ' talkx_template_metrics -> talkx_template_stats). Mesmo padrao do achado A-06'
      || ' de docs/audits/AUDITORIA_MIGRACAO_DB_2026-08-27.md. [SEM TELA: e funcao'
      || ' auxiliar, nao funcionalidade] Nao remover sem aprovacao.'
    );
    RAISE NOTICE 'declarada orfa: public.%', alvo.proname;
  END LOOP;
END
$$;

-- A unica view sem comentario e sem consumidor.
COMMENT ON VIEW public.pode_fechar_sinais_pendentes IS
  'Sinais de "pode fechar" ainda pendentes, derivados de pode_fechar_sinais. Recebeu security_invoker=on pela migration 20261221170000, entao a RLS de quem consulta continua valendo. [SEM TELA: sem consumidor em 2026-12-26] Nenhuma funcao, view, policy ou arquivo de src/ e supabase/functions/ a le; a tabela de origem pode_fechar_sinais e declarada [RLS-sem-policy: intencional] pela migration 20261221160000. Nao remover sem aprovacao.';
