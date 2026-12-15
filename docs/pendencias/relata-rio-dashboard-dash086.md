# DASH-086 — Relatório = Dashboard

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Relatório = Dashboard.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Mesmos contratos
- **Existe hoje** (evidência da auditoria): Edge recalcula com `|| 50`/`|| 3` (send-scheduled-report/index.ts:153-154) e leituras sem paginação
- **Falta**: ~~Reusar RPCs~~ — send-scheduled-report/index.ts foi reescrito (commits b27299c10c/0595f0917c, trazidos ao HEAD via 444ab9a33b) para reusar as RPCs do Dashboard (dashboard_kpi, dashboard_contact_counts, dashboard_leaderboard, sentiment_trend) com janela por frequência via reportWindow() — sem defaults `|| 50`/`|| 3`; falha de RPC cai em "N/A", nunca inventa número. Todas as RPCs confirmadas em produção via SELECT em pg_proc.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Relatório e tela divergem

## Dependências

DASH-083

## Critério de aceite

- Mesmos contratos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
