# DASH-088 — Estados de widget padronizados

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3497
  - Feito: `useSLAMetrics` passa a expor `isError`/`error`/`refetch`. `AIQuickAccess` separa erro de vazio nos 5 cards (modelo, análises, alertas, recentes, insights) com "Tentar de novo" ligado ao `refetch` — o erro só aparece sem dado em cache. Equipe em Destaque e Ranking de Performance mostram o aviso "SLA indisponível" quando a consulta de SLA falha (o "—" de falta de amostra continua). `AIStatsWidget` (Visão Geral) também mostra erro + "Tentar de novo" quando `useAIStats` falha sem dado em cache.
  - Mantido: `SLADashboard`/`SLAMetricsDashboard` seguem deduzindo erro de `!data` (um refetch que falha mantém o dado anterior em cache; trocar por `isError` derrubaria o painel nesse caso, com dado válido na tela. Leitura incompleta sem cache — `fetchSLAMetrics` lança, `data` fica vazio — continua caindo no ramo `!data`).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Estados de widget padronizados.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Erro ≠ vazio
- **Existe hoje** (evidência da auditoria): useSLAMetrics não devolve error (useSLAMetrics.ts:154-161); AIQuickAccess trata erro como vazio (AIQuickAccess.tsx:76-77)
- **Falta**: Estado de erro
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Falha parece "sem dados"

## Dependências

Nenhuma registrada.

## Critério de aceite

- Erro ≠ vazio
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3497) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3497
