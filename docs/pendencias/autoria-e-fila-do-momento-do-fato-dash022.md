# DASH-022 — Autoria e fila do momento do fato

- **Estado**: ENTREGUE (13/12/2026) — autoria corrigida e eixo fila ligado na tela
- **Reverificado (13/12/2026)**: os dois lados do card estão fechados.
  - **Autoria**: `supabase/migrations/20261209180000_sla_autoria_pelo_evento_de_atribuicao.sql:22,91` recria `sla_first_response_by_actor` e `sla_first_response_metrics` creditando pelo último evento aplicável (`assign`, `transfer`, `overload_reassign`, `absence_reassign`, `agent`, `transfer_to_human`) com `to_agent_id` não nulo, ignorando `unassign`/`queue_transfer` (que gravam `to_agent_id` nulo). Contrato `scripts/ci/sla-autoria-evento.unit.mjs` verde.
  - **Eixo fila**: `supabase/migrations/20261213150000_dash022_eixo_fila_por_fila.sql` passa `queue_id` ao `fato` (mesma regra: último `queue_transfer`/`transfer`, `coalesce(to_queue_id, from_queue_id)`) e devolve `byQueue` no jsonb; `src/hooks/sla/useSLAMetrics.ts` expõe `byQueue: QueueSLAMetric[]` (nome vindo de `queues`); `src/components/queues/SLAQueueTable.tsx` renderiza no `SLADashboard`.
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Autoria e fila do momento do fato.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Não usar assigned_to atual
- **Existe hoje** (evidência da auditoria): SLA por agente usa contacts.assigned_to atual (useSLAMetrics.ts:93,128)
- **Falta**: Fatos com autor/fila do evento
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Transferência reescreve produtividade passada

## Dependências

Nenhuma registrada.

## Critério de aceite

- Não usar assigned_to atual
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

---

## Implementado (29/11/2026)

Causa: `useSLAMetrics` agrupava a 1ª resposta por `contacts.assigned_to` — o dono
**atual** do contato. Transferir a conversa zerava a métrica do atendente anterior
e dava ao novo uma conversa que ele nunca atendeu.

- `supabase/migrations/20261129170000_dash022_sla_autoria_do_fato.sql` — RPC
  `sla_first_response_by_actor(p_since timestamptz)` devolve
  `agent_id, queue_id, evaluated, on_time, breached, pending` resolvendo a autoria
  pelo último evento de atribuição em `conversation_events`
  (`agent|transfer|queue_transfer|transfer_to_human`) com
  `created_at <= first_response_at`. Sem evento → dono atual (para o registro não
  sumir); sem nenhum dos dois → sem agente. `SECURITY INVOKER` (as RLS de
  `conversation_sla`/`conversation_events` já filtram), `anon` sem EXECUTE.
- `useSLAMetrics.ts` passa a chamar a RPC; se ela não estiver no banco
  (`PGRST202`) cai no agrupamento antigo, sem quebrar tela.
- Tipo novo em `src/integrations/supabase/types.ts`.

**Validado em Postgres 16** (`docker`): migration aplicada e reaplicada;
contato com Ana atendendo e depois transferido para Bia → 1ª resposta creditada a
**Ana** (`on_time=1`), Bia ausente; contato nunca atribuído caiu no dono atual;
`anon` sem EXECUTE, `authenticated` com EXECUTE.

**Testes**: `useSLAMetrics.test.tsx` 10/10 (novo caso prova que a 1ª resposta vai
para o agente do fato, não para o dono atual); `dashboard`+`sla`+`business` →
**401/401**; `tsc` limpo; `lint-ratchet` 0 dívida nova.

---

## Implementado (13/12/2026) — eixo fila na tela

**Eixo fila: RESOLVIDO (20/12/2026).** A RPC `sla_first_response_by_actor` devolvia `queue_id`
do fato (`20261209180000...sql:25,74`), mas nenhuma tela consumia: `SLAMetricsDashboard.tsx:26`
usa `sla_first_response_metrics`, que agregava por agente (`useSLAMetrics.ts:103`). A visao
SLA por fila foi implementada (decisao de produto tomada: entra no dashboard como card proprio,
ao lado do eixo agente).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL (reverificado em 09/12/2026)
<!-- origem 3883 --> - **Estado**: IMPLEMENTADO (reverificado em 12/12/2026)
<!-- origem 3883 --> - **Existe hoje** (evidência da auditoria): SLA por agente usa contacts.assigned_to atual (useSLAMetrics.ts:93,128) — **desatualizado**: a tela não lê mais `assigned_to`; `useSLAMetrics.ts:129` documenta que a autoria vem da RPC, resolvida no instante do fato.
<!-- origem 3883 --> - **Falta**: nada. Autoria pelo evento entregue (`20261209180000_sla_autoria_pelo_evento_de_atribuicao.sql`, aplicada em produção) e o eixo fila tem consumidor na PR #3841 (`useSLAMetrics.byQueue` + `SLAQueueTable`).
<!-- origem 3970 --> - **Em andamento**: PR #3883 + PR #3946 + PR #3953 (trata deste item; conferir o estado antes de refazer)

**O que foi feito (20/12/2026).** A RPC `sla_first_response_by_actor` já devolvia `queue_id` por linha, mas não tinha
chamador: o painel de SLA consome `sla_first_response_metrics`, que só agregava por
agente. O eixo fila do card, portanto, nunca chegou ao usuário.

- `supabase/migrations/20261213150000_dash022_eixo_fila_por_fila.sql` — recria
  `sla_first_response_metrics` adicionando `queueId` ao `fato` com a **mesma** regra do
  eixo agente (último evento de atribuição de fila anterior à 1ª resposta; sem evento,
  `contacts.queue_id` atual) e uma chave `byQueue` no jsonb. `overall` e `byAgent`
  ficam byte-equivalentes; `SECURITY`/`search_path`/grants preservados.
- `src/hooks/sla/useSLAMetrics.ts` — `byQueue: QueueSLAMetric[]`, fila sem conversa
  avaliada nem pendente não aparece (não vira "0% de SLA"), ordenado por taxa e
  nomeado por `queues.name`. Base sem a migration → lista vazia, eixo agente intacto.
- `src/components/queues/SLAQueueTable.tsx` — card "SLA por Fila" com taxa, razão
  `onTime/total` de 1ª resposta e pendentes; `getRateBadge` exportado de
  `SLAAgentTable` para não duplicar a decisão de contraste (Y17-5).
- `src/components/queues/SLADashboard.tsx` — renderiza o card abaixo do de agentes.

**Testes**: `useSLAMetrics.test.tsx` **10/10** (2 casos novos: eixo fila com nome e
ordenação; resposta sem `byQueue` → lista vazia sem quebrar `byAgent`);
`src/components/queues/__tests__` **56/56**; `slaDenominadores` 5/5;
`sla-autoria-evento.unit.mjs` 3/3; `tsc -b --force` limpo.

**Pendente**: a migration não está em produção (regra 8) — o card fecha quando ela for
aplicada; até lá a tela mostra "Sem dados de filas".
