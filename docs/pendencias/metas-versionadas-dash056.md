# DASH-056 — Metas versionadas

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO (verificado em 2026-12-09)
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Metas versionadas.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Vigência por meta
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Mudar meta reescreve histórico

## Dependências

Nenhuma registrada.

## Critério de aceite

- Vigência por meta
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Verificação (2026-12-09)

O estado acima ("NÃO IMPLEMENTADO") vinha da auditoria de 12/10 e não foi reverificado. A vigência existe:
`goals_configuration_history` fecha a versão anterior (`valid_to`) e abre a nova (`valid_from`) por trigger
(migration `20261204120000_dash056_vigencia_metas.sql`); o dashboard mede o progresso contra o alvo vigente na data
de referência via `goal_target_at_period(uuid[], timestamptz)` (`src/hooks/analytics/useGoalsDashboard.ts:197`,
teste `useGoalsDashboard.vigencia.test.tsx`); o histórico tem tela (`GoalsHistoryCard.tsx`, `GoalsConfigDialog.tsx`,
`useGoalsHistory.ts`). `goal_target_at(uuid, timestamptz)` é a forma unitária da mesma regra, mantida no banco sem
chamador: a variante em lote atende o dashboard sem N consultas.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO (verificado em 2026-12-09)
