# E-10 — Eliminar componentes duplicados

- **Estado**: ✅ ENTREGUE (reverificado em 04/12/2026)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.10 Engenharia (100 etapas Cline, REFACTORING_REPORT, ADRs, audit_report)

## Descrição e origem

Eliminar componentes duplicados.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.10 Engenharia (100 etapas Cline, REFACTORING_REPORT, ADRs, audit_report)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: REFACTORING #5
- **Existe hoje** (evidência da auditoria): Persistem pares MetricComparison, TrendIndicator, MiniSparkline (raiz × metrics/), FloatingParticles (dashboard × voice), ConversationHeatmap e ScheduledReportsManager (dashboard × reports; o de reports é órfão), BulkActionsBar (raiz órfão × contacts)
- **Falta**: remover cópias
- **Verificação byte-a-byte**: feita em 04/12/2026, par a par, contra `origin/main`.

## Veredicto par a par (04/12/2026)

| Par | Situação real | Ação |
|---|---|---|
| `TrendIndicator` / `MetricComparison` / `MiniSparkline` raiz × `dashboard/metrics/` | As 3 cópias da raiz **não existem mais**. Ficaram só as de `metrics/`, que são as vivas: `GamificationEffects.tsx:6` importa `./metrics/MiniSparkline`; `SLAHistoryDashboard.tsx:20` define a sua e `MetricComponents.tsx` re-exporta. | Já resolvido |
| `BulkActionsBar` raiz × `contacts/` | Cópia da raiz **removida**. Vive só `contacts/BulkActionsBar.tsx`, usado por `ContactsView.tsx` e coberto por 3 testes. | Já resolvido |
| `FloatingParticles` dashboard × voice | **Não é duplicata.** O cabeçalho do arquivo documenta *"Do NOT merge these"*: o de `dashboard/` é DOM + framer-motion numa camada fixa (15+ telas), o de `voice/` é Canvas + `requestAnimationFrame`, recebe `phase: VoiceAgentPhase` e respeita `prefers-reduced-motion` (só em `VoiceSearchOverlay`). | Falso positivo, mantido de propósito |
| `ConversationHeatmap` dashboard × reports | **Ambos legítimos e vivos**: `DashboardView.tsx` usa o de `dashboard/`; `AdvancedReportsView.tsx` usa o de `reports/` (que tem paginação própria, coberta por teste). Telas diferentes, recortes diferentes. | Falso positivo, mantido |
| `ScheduledReportsManager` dashboard × reports | **Não é duplicata de código**: são dois schemas distintos. O do dashboard lê `scheduled_report_configs` (via `useScheduledReportConfigs`) e é o widget da home. O de `reports/` lê a tabela **legada** `scheduled_reports` (via `useScheduledReports`) com CRUD completo e formato PDF/Excel. A edge `send-scheduled-report` **suporta as duas** (`index.ts:218`, `usingConfig ? "scheduled_report_configs" : "scheduled_reports"`), por DASH-083. Ambas as tabelas existem no banco e estão vazias em 04/12/2026. Nenhuma tela monta a versão de `reports/`. | Sem perda de dado; o caminho legado segue suportado pela edge |

## Conclusão

A duplicação que a auditoria descrevia **não existe mais no código**: as 4 cópias sem importador foram removidas e há guarda de regressão em
`src/components/__tests__/componentesDuplicados.test.ts` (SL-175), que falha se qualquer uma voltar ou se algum módulo de `src` voltar a apontá-las.
Os 3 pares restantes são componentes distintos por propósito, documentados acima — unificá-los seria regressão.

## Camadas afetadas

UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Baixo

## Dependências

Nenhuma registrada.

## Critério de aceite

- REFACTORING #5
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
| `ScheduledReportsManager` dashboard × reports | **Não é duplicata de código**: são dois schemas distintos. O do dashboard lê `scheduled_report_configs` (via `useScheduledReportConfigs`) e é o widget da home. O de `reports/` lê a tabela **legada** `scheduled_reports` (via `useScheduledReports`) com CRUD completo e formato PDF/Excel. A edge `send-scheduled-report` **suporta as duas** (`index.ts:218`, `usingConfig é "scheduled_report_configs" : "scheduled_reports"`), por DASH-083. Ambas as tabelas existem no banco e estão vazias em 04/12/2026. Nenhuma tela monta a versão de `reports/`. | Sem perda de dado; o caminho legado segue suportado pela edge |  <!-- r4062 -->
