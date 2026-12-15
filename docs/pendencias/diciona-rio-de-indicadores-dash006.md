# DASH-006 — Dicionário de indicadores

- **Estado**: ENTREGUE — IMPLEMENTADO (06/12/2026) — PR #3713
  - `src/lib/dashboard-kpi-dictionary.ts`: 26 indicadores em 7 grupos (Visão geral, SLA, Satisfação, Atendentes, Fila/War Room, Sentimento, Metas), cada um com unidade, numerador, denominador e nota de leitura quando o número engana sozinho (pendente não é sucesso no SLA; "—" no CSAT não é 0%). Definições escritas a partir do que o código realmente calcula (`useCSAT.csatPercentFromRatings`, `useDailyMetricsKpis`, `useSLAMetrics`), não de manual genérico.
  - `KpiDefinitionHelp`: ícone "i" + tooltip ao lado do rótulo, alimentado pelo dicionário; não renderiza nada quando o rótulo não tem definição.
  - `KpiDictionaryDialog`: botão "Dicionário" na toolbar do dashboard abre a lista completa com busca livre por nome, unidade, numerador e denominador.
  - Ligado nos cartões de SLA (`SLAMetricsDashboard`, substituindo o `KPI_HELP` local que só tinha texto solto) e na faixa do topo (`DashboardKpiRow`).
  - Testes: `src/lib/__tests__/dashboard-kpi-dictionary.test.ts` (7) e `src/components/dashboard/__tests__/KpiDictionary.test.tsx` (4); typecheck limpo e 331 testes de `src/components/dashboard` verdes.
  - Fora: Metas e Sentimento aparecem no dicionário, mas os cartões dessas telas ainda não exibem o ícone.
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Dicionário de indicadores.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Unidade, numerador, denominador por KPI
- **Existe hoje** (evidência da auditoria): Nada — hoje: `src/lib/dashboard-kpi-dictionary.ts` + `KpiDefinitionHelp` + `KpiDictionaryDialog`
- **Falta**: Dicionário
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Cada tela calcula "atendimento" de um jeito

## Dependências

Nenhuma registrada.

## Critério de aceite

- Unidade, numerador, denominador por KPI
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3713) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (06/12/2026) — PR #3713
