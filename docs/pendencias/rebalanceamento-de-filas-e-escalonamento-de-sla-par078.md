# PAR-078 — Rebalanceamento de filas e escalonamento de SLA

- **Estado**: PARCIAL (07/12/2026) — a função `run_queue_rebalance()` **funciona em produção** (provado por REST: `{"absent":0,"enabled":true,"overloaded":0,"inactive_minutes":30}`); o que falta é (a) aplicar `20261129210100` + `20261130170000` para o cron parar de falhar com `authentication_required` e (b) acompanhar a execução pelo painel, agora que a RPC `queue_rebalance_cron_runs` e a lista de jobs observados passaram a mostrar a prova
- **Prioridade**: P1
- **Anexo**: 05 · **Seção**: 3.4 Filas, SLA, War Room e Distribuição

## Descrição e origem

Rebalanceamento de filas e escalonamento de SLA.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.4 Filas, SLA, War Room e Distribuição).

## Estado real conferido

> **Aferido em 07/12/2026 contra produção (somente leitura).**
>
> - `POST /rest/v1/rpc/run_queue_rebalance` respondeu `{"absent": 0, "enabled": true, "overloaded": 0, "inactive_minutes": 30}` — a função existe, está ligada e não reatribuiu ninguém (base sem agente parado, comportamento idempotente). `app_settings` confirma `queue_rebalance_auto=true` e `queue_rebalance_inactive_minutes=30`.
> - A falha em 100% das execuções vem do **agendador**, não da função: `20261129210100` faz o job entrar como `service_role` (em vez de `authenticated` sem claims) e `20261130170000` devolve o `EXECUTE` de `resolve_contact_guard_actor` a `service_role`. Nenhuma das duas afrouxa a guarda.
> - **Lacuna de observabilidade fechada**: `run_queue_rebalance` não estava em `admin_cron_jobs_permitidos()`, então o job que falhava não aparecia no painel; e `AgentReassignmentPanel` afirmava "automático a cada 5 minutos" sem checar nada. Agora existe `public.queue_rebalance_cron_runs(p_limit)` (mesmo contrato de papel do `talkx_engine_cron_runs`) e a tela mostra a última execução — sucesso com data, falha com a mensagem do banco, ou "nenhuma execução registrada".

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

- ~~Aplicar a migration em produção~~ — aplicada (ledger `20261129130000`, `cron.job` `run_queue_rebalance` ativo); **o job falha em 100% das execuções** com `authentication_required`.
  - Causa 1 (03/12/2026): o `postgres` do Supabase Cloud não é superusuário, então o cron não passa na guarda de contatos → corrigido trocando o comando do job para entrar como `service_role` (`20261129210100`).
  - Causa 2 (03/12/2026, medida em produção com transação revertida): `resolve_contact_guard_actor()` continua sem `EXECUTE` para `service_role` (o `REVOKE ... FROM service_role` de `20260930460000`) → `permission denied for function resolve_contact_guard_actor`. Com o grant, o caminho completo do cron devolve `{"absent": 0, "enabled": true, "overloaded": 5, "inactive_minutes": 30}` sem erro. Correção: `20261130170000_par078_grant_guard_exec_para_cron.sql`.
  - Depois do apply das duas: conferir `cron.job_run_details` com `status = 'succeeded'` em execuções seguidas.
- Não foi criada a **edge `queue-rebalance`** citada na auditoria: a automação ficou no banco, que é onde as RPCs de reatribuição já vivem. Edge function só se for necessário acionar de fora do banco.
- `sla_history` do critério de aceite: o histórico de reatribuição já está em `conversation_events`; o histórico de SLA está em `sla_alert_events` + `sla_violations` (SLA-ESC). Não há tabela `sla_history` no repositório — decidir se vale criar antes de duplicar dado.

---

## Correcao do tick (07/12/2026) — a tentativa anterior estava errada

**Erro corrigido.** A `20261129210100_par078_cron_rebalance_como_service_role.sql`
(escrita nesta linha de trabalho, **nunca aplicada em producao**) trocava o comando do
job para `DO $$ BEGIN EXECUTE 'SET LOCAL ROLE service_role'; ... PERFORM
public.run_queue_rebalance(); END $$`. Isso **nao funciona**: `run_queue_rebalance()` e
`SECURITY DEFINER` e o Postgres recusa com `cannot set parameter "role" within
security-definer function`. A migration foi **removida**.

**Quem corrige de verdade.** A PR #3726 (`20261204240000_run_queue_rebalance_tick.sql`)
cria um wrapper `SECURITY INVOKER` que declara `service_role` **antes** de entrar na
funcao `SECURITY DEFINER` e aponta o job para ele. O diagnostico dela foi reproduzido em
Postgres 16 descartavel, com a mensagem identica da producao
(`authentication_required` em `resolve_contact_guard_actor()`).

**O que esta linha entrega.** Só a **observabilidade**: `queue_rebalance_cron_runs()`,
que le `cron.job_run_details` do job e alimenta o painel de reatribuicao — antes disso,
o painel dizia "Automatico: a cada 5 minutos" sem nenhuma prova e o `admin_cron_jobs_permitidos`
nem listava o job.

**Ordem de apply em producao:** `20261204240000` (#3726) e depois
`20261207010000` (esta). Até lá o painel mostra "nenhuma execucao registrada".
