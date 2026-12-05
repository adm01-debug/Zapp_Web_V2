# PAR-078 — Rebalanceamento de filas e escalonamento de SLA

- **Estado**: PARCIAL (01/12/2026) — migration aplicada em produção, mas o cron falhava 100%; correção em `20261129210100_par078_cron_rebalance_como_service_role.sql` aguarda apply
- **Prioridade**: P1
- **Anexo**: 05 · **Seção**: 3.4 Filas, SLA, War Room e Distribuição

## Descrição e origem

Rebalanceamento de filas e escalonamento de SLA.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.4 Filas, SLA, War Room e Distribuição).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Edge queue-rebalance, cron de 5 min, sla_history
- **Existe hoje** (evidência da auditoria): Só RPCs manuais reassign_absent_agents/reassign_overloaded_agents (src/hooks/crm/useAgentReassignment.ts:13,31)
- **Falta**: Automação
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Ticket com SLA estourado não é redistribuído

## Dependências

Nenhuma registrada.

## Critério de aceite

- Edge queue-rebalance, cron de 5 min, sla_history
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## O que foi feito (29/11/2026)

### Banco — `supabase/migrations/20261129130000_par078_rebalanceamento_automatico.sql`

- **`run_queue_rebalance()`** (`jsonb`): chama, na ordem certa, `reassign_absent_agents(minutos)` e depois `reassign_overloaded_agents()` — **as duas RPCs existentes continuam sendo a única regra de negócio**, não foram reescritas. Devolve `{enabled, absent, overloaded, inactive_minutes}`.
- **Liga/desliga em `app_settings`**: `queue_rebalance_auto` (ausente = ligado, mesma falha segura do banco) e `queue_rebalance_inactive_minutes` (padrão 30, mínimo 5, valor inválido cai no padrão em vez de derrubar a rodada).
- **Cron `*/5`** (`run_queue_rebalance`), em bloco com `EXCEPTION` que só emite `NOTICE` quando `pg_cron` não existe.
- **Execução só pelo cron**: `REVOKE ALL ... FROM PUBLIC, anon, authenticated`. O painel manual continua usando as RPCs individuais — a automação não vira um botão "rebalanceie tudo" para qualquer usuário.
- Rastreabilidade: cada conversa movida já gera `conversation_events` (`absent_reassign` / `overload_reassign`) pelas RPCs de origem.

### Frontend

- `src/hooks/crm/useQueueRebalanceAuto.ts` — lê as duas chaves de `app_settings`, aplica a mesma regra de interpretação do banco e devolve `{ enabled, inactiveMinutes }`. Erro de leitura vira estado de erro (não inventa "ligado").
- `src/components/inbox/AgentReassignmentPanel.tsx` (War Room) — linha de status acima dos botões: "Automático: a cada 5 minutos…", "Automático desligado — só o botão abaixo redistribui" ou "Verificando a automação…". `data-testid="rebalanceamento-automatico-status"`.
- `src/integrations/supabase/types.ts` — tipo de `run_queue_rebalance`.

### Validação feita de verdade

- Migration aplicada em **Postgres 16 real** com stubs das tabelas e das duas RPCs de produção: aplica limpa e **reaplicar não muda nada** (idempotente).
- Comportamento provado com dados no banco de teste:
  - ligado → moveu as 2 conversas do agente inativo e gravou `absent_reassign`;
  - rodar de novo → `absent: 0`, nada se moveu;
  - `queue_rebalance_auto=false` → `enabled: false`, conversa do inativo **continuou parada** (não mexeu);
  - religando → moveu a que sobrou;
  - `queue_rebalance_inactive_minutes='abc'` → rodou com 30 e **não quebrou**;
  - agente com 3 conversas e teto 1 → `overloaded: 1`, carga caiu de 3 para 2;
  - rollback (`DROP FUNCTION` + `DELETE` das chaves) funciona.
- `npx tsc --noEmit` limpo; `eslint` nos arquivos tocados **sem erro nem warning**; `vitest` em `src/hooks/crm` + `src/components/inbox` → **368 arquivos, 2842 testes verdes**; `check-test-inventory.mjs` OK.

### O que falta para considerar 100%

- ~~Aplicar a migration em produção~~ — aplicada (ledger `20261129130000`, `cron.job` `run_queue_rebalance` ativo, conferido em 01/12/2026).
- **Defeito achado em 01/12/2026:** o job falhou em 288/288 execuções das 24h anteriores com `authentication_required` (`resolve_contact_guard_actor()` ← gatilho `prevent_contact_assignee_hijack` ← `UPDATE contacts` em `reassign_overloaded_agents()`). No Supabase Cloud o `postgres` não é superusuário, então o cron não passa na guarda de contatos. Correção: `supabase/migrations/20261129210100_par078_cron_rebalance_como_service_role.sql` (o comando do job entra como `service_role`). Depois do apply, conferir `cron.job_run_details` com `status = 'succeeded'`.
- Não foi criada a **edge `queue-rebalance`** citada na auditoria: a automação ficou no banco, que é onde as RPCs de reatribuição já vivem. Edge function só se for necessário acionar de fora do banco.
- `sla_history` do critério de aceite: o histórico de reatribuição já está em `conversation_events`; o histórico de SLA está em `sla_alert_events` + `sla_violations` (SLA-ESC). Não há tabela `sla_history` no repositório — decidir se vale criar antes de duplicar dado.
