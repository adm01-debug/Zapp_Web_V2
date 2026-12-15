# PAR-078 — Rebalanceamento de filas e escalonamento de SLA

- **Estado**: ✅ IMPLEMENTADO (verificado em produção em 08/12/2026) — `run_queue_rebalance()` funciona e o **cron parou de falhar**: `cron.job_run_details` mostra 1022 falhas entre 01/12 00h e 05/12 20h e, depois disso, **1235 execuções `succeeded` seguidas** (a última em 08/12 20h), sem nenhuma nova falha. A `authentication_required` foi eliminada pela `20261204240000_run_queue_rebalance_tick.sql` (wrapper `SECURITY INVOKER`), não pela `20261129210100` — ver a seção "Correcao do tick" abaixo; a `20261129210100` **nunca foi aplicada e não é necessária**. As quatro migrations do item estão no ledger (`20261129130000`, `20261130170000`, `20261204240000`, `20261207010000`) e a RPC `queue_rebalance_cron_runs()` responde sob o gate `admin_required`, alimentando o painel de reatribuição
- **Em andamento**: PR #3838 (trata deste item; conferir o estado antes de refazer)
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

~~**Nada.**~~ Fechado em 08/12/2026 com leitura direta de `cron.job_run_details`.

- ~~Aplicar a migration em produção~~ — aplicada (ledger `20261129130000`, `20261130170000`, `20261204240000`, `20261207010000`); `cron.job` `run_queue_rebalance` (jobid 43) ativo a cada 5 min, **sem falha desde 05/12 20h**.
  - Causa 1 (03/12/2026): o `postgres` do Supabase Cloud não é superusuário, então o cron não passa na guarda de contatos.
  - Causa 2 (03/12/2026, medida em produção com transação revertida): `resolve_contact_guard_actor()` continua sem `EXECUTE` para `service_role` (o `REVOKE ... FROM service_role` de `20260930460000`). Correção: `20261130170000_par078_grant_guard_exec_para_cron.sql` — aplicada.
  - **Fechamento**: `20261204240000` (wrapper `SECURITY INVOKER` + `cron.alter_job`) é o que eliminou a `authentication_required`; o job passou a `succeeded` de forma contínua e o painel lê a prova por `queue_rebalance_cron_runs()`.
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

---

## Fechamento (08/12/2026) — o job esta verde em producao

Leitura direta de `cron.job_run_details` (somente leitura) em 08/12/2026 20h:

| Medida | Valor |
|---|---|
| Job | `run_queue_rebalance` — jobid 43, `*/5 * * * *`, comando `SELECT public.run_queue_rebalance_tick()` |
| Falhas | 1022, janela de 01/12 00h a 05/12 20h (todas `authentication_required` / `connection failed`) |
| Sucessos | **1235, de 04/12 13h ate 08/12 20h**, sem nenhuma falha depois de 05/12 20h |
| Migrations no ledger | `20261129130000`, `20261130170000`, `20261204240000`, `20261207010000` |
| Painel | `public.queue_rebalance_cron_runs(p_limit)` existe e responde sob `admin_required` |

O que **nao** foi feito e nao e necessario: a `20261129210100_par078_cron_rebalance_como_service_role.sql`. Ela foi substituida pela `20261204240000` e nunca entrou no ledger — o motivo esta na secao "Correcao do tick".

Pendencia residual, fora do escopo deste item: criar uma tabela `sla_history` continua em aberto (o dado ja vive em `conversation_events` + `sla_alert_events` + `sla_violations`); nao duplicar sem decisao de produto.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO (verificado em produção em 08/12/2026) — `run_queue_rebalance()` funciona e o **cron parou de falhar**: `cron.job_run_details` mostra 1022 falhas entre 01/12 00h e 05/12 20h e, depois disso, **1235 execuções `succeeded` seguidas** (a última em 08/12 20h), sem nenhuma nova falha. A `authentication_required` foi eliminada pela `20261204240000_run_queue_rebalance_tick.sql` (wrapper `SECURITY INVOKER`), não pela `20261129210100` — ver a seção "Correcao do tick" abaixo; a `20261129210100` **nunca foi aplicada e não é necessária**. As quatro migrations do item estão no ledger (`20261129130000`, `20261130170000`, `20261204240000`, `20261207010000`) e a RPC `queue_rebalance_cron_runs()` responde sob o gate `admin_required`, alimentando o painel de reatribuição
<!-- origem 3970 --> - **Em andamento**: PR #3838 (trata deste item; conferir o estado antes de refazer)
