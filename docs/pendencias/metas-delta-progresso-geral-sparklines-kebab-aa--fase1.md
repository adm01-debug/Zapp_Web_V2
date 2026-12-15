# FASE1 — Metas: delta "Progresso Geral", sparklines, kebab "Ações"

- **Estado**: PARCIAL
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.6 Redesign Dashboard Abas (7 fases)

## Descrição e origem

Metas: delta "Progresso Geral", sparklines, kebab "Ações".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.6 Redesign Dashboard Abas (7 fases)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: KPIs com delta e barras
- **Existe hoje** (evidência da auditoria): delta={null}, bars={null} (src/components/dashboard/GoalsDashboard.tsx:54-55)
- **Falta**: Snapshot de período anterior; menu de ações
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Metas sem tendência

## Dependências

Série histórica

## Critério de aceite

- KPIs com delta e barras
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- secao recuperada de r4073 (consolidacao 2026-12-19): ## Reverificação 12/12/2026 — entregue -->

- **Mini-barras**: `GoalsDashboard.tsx` calcula `riskBars/progressBars/doneBars` com o % real de cada meta (sem série inventada).
- **(1) Snapshot de período anterior** — `previousPeriodRange()` em `useGoalsDashboard.ts` devolve a janela imediatamente anterior do mesmo tamanho (ontem / semana passada / mês passado). A query `goals-previous` refaz as três contagens (mensagens enviadas, atendidos via `dashboard_kpi`, encerramentos via `conversation_closures`) nessa janela e `overallDelta` compara o progresso geral atual com o anterior **nos alvos atuais**, para medir evolução do trabalho e não mudança de régua. Período anterior zerado devolve `null` (a tela não mostra variação inventada).
- **(2) Menu de ações (kebab)** — botão "Ações das metas" com: Configurar metas (abre o `GoalsConfigDialog`, que já contém o histórico), Exportar em CSV (arquivo `metas-<período>-<data>.csv` gerado a partir dos números da tela) e Copiar resumo (texto com período, realizado/alvo e situação).
- **Testes**: `useGoalsDashboard.test.tsx` cobre delta +100% com período anterior pela metade e o caso sem base; `GoalsDashboard.test.tsx` cobre exportação (Blob `text/csv` + download) e cópia do resumo.


<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Estado**: IMPLEMENTADO  <!-- r4073 -->
- **Estado reportado pela auditoria** (12/10/2026): PARCIAL com `delta={null}, bars={null}`.  <!-- r4073 -->
- **Falta reportada**: snapshot de período anterior; menu de ações.  <!-- r4073 -->
## Reverificação 12/12/2026 — entregue  <!-- r4073 -->
- [r4073] UI + hook de analytics (leitura)
- [r4073] Ver `docs/pendencias/_regras-de-negocio.md`. Alvos vigentes vêm de `getGoalTarget` (DASH-056); alvo 0 fica fora da média (DASH-055).
- KPIs com delta e barras — atendido.  <!-- r4073 -->
- Integração de ponta a ponta (banco → hook → UI), sem regressão e sem perder dado.  <!-- r4073 -->
