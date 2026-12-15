# DASH-022 — Autoria e fila do momento do fato

- **Estado**: PARCIAL — autoria entregue; resta visao por fila (decisao de produto)
- **Reverificado (09/12/2026)**: `src/hooks/sla/useSLAMetrics.ts:103,129` já usa a RPC `sla_first_response_metrics` (`supabase/migrations/20261204091000_dash031_sla_metricas_agregadas.sql`) e não lê mais `contacts.assigned_to`; migrations `20261129170000`, `20261204091000` e `20261206234500` estão no ledger.
  Defeito: o filtro de evento (`20261204091000...sql:53`, `20261129170000...sql:55`, `20261206234500...sql:54`) usa `('agent','transfer','queue_transfer','transfer_to_human')`, mas `trg_log_assignment_change` (`20260409100431_b1be1682-6494-4659-a9f4-6290237840fc.sql:43-60`) grava `assign`, `unassign`, `transfer` e `queue_transfer`; `agent` e `transfer_to_human` não existem e `assign` fica de fora, então a autoria cai no dono atual. Coberto por outra PR.
  Eixo fila: `sla_first_response_by_actor` devolve `queue_id`, mas nenhuma tela o consome. O texto abaixo é o da auditoria original e pode estar defasado em relação a este parágrafo.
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

## Conferencia de 14/12/2026

**Eixo autoria: ENTREGUE na `main`.** `supabase/migrations/20261209180000_sla_autoria_pelo_evento_de_atribuicao.sql`
substitui a lista de eventos defeituosa: `:55` passa a aceitar `assign`, `transfer`,
`overload_reassign` e `absence_reassign` (o `assign` era ignorado e zerava a autoria), e `:60-63`
resolve `queue_transfer`/`transfer` com `coalesce(to_queue_id, from_queue_id)`. O comentario da
migration traz a contagem real de producao (assign=1458, queue_transfer=1050, agent=0,
transfer_to_human=0) que provou o defeito. `src/hooks/sla/useSLAMetrics.ts:129-130` documenta
"DASH-022: a autoria e a do instante do fato".

**Eixo fila: PARCIAL.** A RPC `sla_first_response_by_actor` devolve `queue_id` do fato
(`20261209180000...sql:25,74`), mas nenhuma tela consome: `src/components/dashboard/SLAMetricsDashboard.tsx:26`
usa `sla_first_response_metrics`, que agrega por agente (`useSLAMetrics.ts:103`) e nao por fila.
Falta uma visao "SLA por fila" no dashboard — decisao de produto (qual eixo a tela deve mostrar),
nao trabalho de codigo pendente.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL (reverificado em 09/12/2026)
<!-- origem 3883 --> - **Estado**: IMPLEMENTADO (reverificado em 12/12/2026)
<!-- origem 3883 --> - **Existe hoje** (evidência da auditoria): SLA por agente usa contacts.assigned_to atual (useSLAMetrics.ts:93,128) — **desatualizado**: a tela não lê mais `assigned_to`; `useSLAMetrics.ts:129` documenta que a autoria vem da RPC, resolvida no instante do fato.
<!-- origem 3883 --> - **Falta**: nada. Autoria pelo evento entregue (`20261209180000_sla_autoria_pelo_evento_de_atribuicao.sql`, aplicada em produção) e o eixo fila tem consumidor na PR #3841 (`useSLAMetrics.byQueue` + `SLAQueueTable`).
<!-- origem 3970 --> - **Em andamento**: PR #3883 + PR #3946 + PR #3953 (trata deste item; conferir o estado antes de refazer)
