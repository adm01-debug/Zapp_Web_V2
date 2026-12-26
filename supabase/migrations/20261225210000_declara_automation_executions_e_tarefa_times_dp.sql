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
--     leitura: public.tarefas_aplicar_colaborador (SECURITY DEFINER)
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

COMMENT ON TABLE public.automation_executions IS
  'Trilha de execucao das automacoes: uma linha por disparo, com trigger_type, event_key, matched_keyword e o que foi planejado, aplicado e pulado (actions_planned/applied/skipped em jsonb) mais o erro, quando houve. Escrita por run_automations (SECURITY DEFINER); leitura so de admin ou supervisor, pela policy "Authenticated can view automation executions". [SEM TELA: intencional por ora] O historico tem leitor natural em src/components/automations/AutomationsManager.tsx, mas em 26/12/2026 public.automations tem 0 linhas — sem automacao cadastrada o painel abriria vazio. Rever quando a primeira automacao for cadastrada.';

COMMENT ON TABLE public.tarefa_times_dp IS
  'Mapa departamento do Departamento Pessoal -> time do Tarefas (dp_departamento, time_id, atualizado_em). Lida por tarefas_aplicar_colaborador (SECURITY DEFINER) para decidir o time do colaborador; leitura direta so para quem tem colaborador vinculado, pela policy tarefa_times_dp_ler. [SEM TELA: intencional] A UI do Tarefas vive em src/vendor/promo-tarefas/, imutavel neste repositorio pelo guard scripts/check-promo-tarefas.mjs — a tela desta tabela pertence ao repositorio do vendor.';
