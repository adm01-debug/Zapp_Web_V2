# E46 — Smoke E2E do Dashboard

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3500
  `e2e/dashboard-smoke.spec.ts` no projeto deslogado `chromium` (já no job E2E da PR em `ci.yml`; 4/4 verdes local em 01/12/2026): `?view=dashboard` carrega `dash-header`, `dash-tabs` e `dash-kpis` com o valor de `dashboard_kpi` do mock ("Resolvidas Hoje" = 37); troca de aba sem erro de página e sem seção no fallback do `SectionErrorBoundary` depois que as requisições da aba terminam; `dashboard_contact_counts` negada (403/42501) mostra `dash-error` e "Tentar de novo" recupera os KPIs. A spec afirma que nenhuma requisição escapou para a rede real.
  Fora: backend mockado — não prova dados reais nem RLS (suíte logada).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.8 Resíduos/débitos do Dashboard e auditoria A11Y

## Descrição e origem

Smoke E2E do Dashboard.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.8 Resíduos/débitos do Dashboard e auditoria A11Y).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Spec Playwright
- **Existe hoje** (evidência da auditoria): Nenhum
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Spec Playwright
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026
Censo automatico do ledger contra a `main`: a PR citada no estado (#3500) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3500
<!-- origem 4062 -->   `e2e/dashboard-smoke.spec.ts` no projeto deslogado `chromium` (já no job E2E da PR em `ci.yml`; 4/4 verdes local em 01/12/2026): `éview=dashboard` carrega `dash-header`, `dash-tabs` e `dash-kpis` com o valor de `dashboard_kpi` do mock ("Resolvidas Hoje" = 37); troca de aba sem erro de página e sem seção no fallback do `SectionErrorBoundary` depois que as requisições da aba terminam; `dashboard_contact_counts` negada (403/42501) mostra `dash-error` e "Tentar de novo" recupera os KPIs. A spec afirma que nenhuma requisição escapou para a rede real.
