# SLA-ESC — Escalonamento automático de SLA (DOC-CRON-001)
- **Estado**: ENTREGUE — ✅ IMPLEMENTADO e aplicado (conferido em 01/12/2026: ledger `20261129120000`; job `sla-escalation-5min` rodando, 288/288 execuções com sucesso nas 24h)
- **Prioridade**: P1
- **Anexo**: 05 · **Seção**: 3.4 Filas, SLA, War Room e Distribuição
## Descrição e origem
Escalonamento automático de SLA (DOC-CRON-001).
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.4 Filas, SLA, War Room e Distribuição).
## Estado real conferido
- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Tabela sla_violations, check_sla_violations(), cron /5, matriz 150/200/300%, webhook n8n
- **Existe hoje** (evidência da auditoria): grep = 0 em migrations, edges e src; só metadata.escalation_notes como texto livre (src/hooks/sla/useSLARules.ts:8)
- **Falta**: Tudo
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Camadas afetadas
banco, functions, integrações, UI, jobs
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
Supervisor/gerente não é acionado quando o cliente espera demais
## Dependências
Nenhuma registrada.
## Critério de aceite
- Tabela sla_violations, check_sla_violations(), cron /5, matriz 150/200/300%, webhook n8n
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## O que foi feito (29/11/2026)
### Banco — `supabase/migrations/20261129120000_slaesc_escalonamento_automatico.sql`
- **Tabela `sla_violations`**: `contact_id`, `queue_id`, `assigned_to`, `violation_type` (`first_response` | `resolution`), `escalation_pct` (150/200/300), `target_minutes`, `elapsed_minutes`, `detected_at`, `resolved_at`, `notified_at`, `metadata`. Índice único parcial garante **uma faixa aberta por conversa+tipo** (`WHERE resolved_at IS NULL`), mais índices de leitura por faixa e por contato.
- **`resolve_applicable_resolution_minutes(uuid)`**: precedência de escopo contato > fila > padrão, com fallback pelo mesmo modelo de `resolve_applicable_first_response_minutes` (`supabase/migrations/20261005151753_sla_first_response_granular.sql:19-96`). `conversation_sla` não guarda `resolution_minutes`, daí a função.
- **`check_sla_violations()`** devolve `integer` (quantas faixas novas abriu). Percorre as conversas com SLA em aberto, calcula `elapsed / target` e grava a faixa atingida; quando o relógio pula de 150 para 300 sem passar por 200, **fecha a faixa anterior e abre a nova**. Também **fecha** as violações ativas de conversa já resolvida. Idempotente: rodar duas vezes seguidas não duplica nada.
- **RLS**: habilitada; `SELECT` para `authenticated` restrito a `is_contact_visible_to_user(contact_id)`; escrita só por service role (a função é a única autora).
- **Cron**: `cron.schedule('sla-escalation-5min', '*/5 * * * *', 'SELECT public.check_sla_violations()')`, em bloco com `EXCEPTION` que só emite `NOTICE` quando `pg_cron` não existe (ambientes de teste/CI não quebram a migration).
### Frontend
- `src/hooks/sla/useSlaViolations.ts` — leitura das violações ativas (da mais grave para a mais branda), junta nomes de contato, fila e agente; descarta linha com `violation_type` ou `escalation_pct` fora do contrato. `staleTime: 60s`. Exporta também `useRunSlaViolationCheck()` — a varredura manual usa **a mesma função do cron** e invalida a lista.
- `src/components/sla/SLAEscalationPanel.tsx` — painel com contagem de graves no cabeçalho, selo por faixa (Atenção/Crítico/Grave), prazo × decorrido, fila e responsável. Estados de carregando (`role="status"`), erro com "Tentar de novo" e vazio. Botão "Rodar agora" **só para supervisão**.
- `src/pages/SLAHistory.tsx` — painel renderizado entre o resumo e o grid de alertas.
- `src/integrations/supabase/types.ts` — `sla_violations` (Row/Insert/Update/Relationships) e `check_sla_violations`.
### Validação feita de verdade
- Migration aplicada em **Postgres 16 real** (container `postgres:16`) com stubs de `authenticated`/`anon`: aplica limpa, é **idempotente** (reaplicar não muda nada) e o rollback funciona.
- Comportamento provado com dados reais no banco de teste: rodar 2× → 1 linha e `novas=0` na repetição; salto 150→200→300 fecha a faixa anterior e abre a seguinte; conversa resolvida fecha as ativas; precedência contato(15) > fila(30) > padrão(60) e volta ao desativar a regra.
- `npx tsc --noEmit` limpo; `eslint` nos arquivos tocados **sem erros nem warnings**; `vitest` em `useSlaViolations` (4) + `SLAEscalationPanel` (8) = **12/12 verdes**; `check-test-inventory.mjs` OK.
### O que falta para considerar 100%
- ~~Aplicar a migration em produção e confirmar o job~~ — feito (job `sla-escalation-5min`, jobid 42, ativo).
- Webhook n8n do critério de aceite **não** foi criado: a lista de notificações externas hoje é feita pela tabela `sla_alert_events` + preferências já existentes. Decidir se o escalonamento reusa esse mesmo canal (recomendado) antes de criar integração nova.
## Conferencia de 13/12/2026
Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO e aplicado (conferido em 01/12/2026: ledger `20261129120000`; job `sla-escalation-5min` rodando, 288/288 execuções com sucesso nas 24h)
<!-- origem 4080 --> ## Aplicado em produção (12/12/2026)
<!-- origem 4080 --> `20261209110500_slaesc_aviso_ao_escalonar.sql` estava mergeada e **não aplicada** (drift). Aplicada via
<!-- origem 4080 --> MCP: coluna `sla_violations.notified_at` e RPC `notify_sla_violations()` (grant só para `service_role`,
<!-- origem 4080 --> `PUBLIC` revogado). Conferido em produção: coluna presente e função com `prosecdef`.
<!-- origem 3839 --> - Webhook n8n do critério de aceite **não** foi criado: a lista de notificações externas hoje é feita pela tabela `sla_alert_events` + preferências já existentes. Decidir se o escalonamento reusa esse mesmo canal (recomendado) antes de criar integração nova.
<!-- origem 3839 --> ## Aplicado em produção (12/12/2026)
<!-- origem 3839 --> `20261209110500_slaesc_aviso_ao_escalonar.sql` estava mergeada e **não aplicada** (drift). Aplicada via
<!-- origem 3839 --> MCP: coluna `sla_violations.notified_at` e RPC `notify_sla_violations()` (grant só para `service_role`,
<!-- origem 3839 --> `PUBLIC` revogado). Conferido em produção: coluna presente e função com `prosecdef`.
<!-- Uniao sem perda: linhas que existiam na PR #3963 e nao estavam no topo. -->
<!-- origem 3963 --> - **Estado**: ✅ IMPLEMENTADO e aplicado (conferido em 01/12/2026: ledger `20261129120000`; job `sla-escalation-5min` rodando, 288/288 execuções com sucesso nas 24h)
