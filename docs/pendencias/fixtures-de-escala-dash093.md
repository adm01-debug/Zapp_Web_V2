# DASH-093 — Fixtures de escala

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3499
  - `scripts/db-audit/dashboard-rls-authorization.test.sh` (já roda no CI, db-guard) ganhou o BLOCO E: 650 respostas NPS (600 de A, acima do antigo teto de 500) contra `nps_metrics` e 1.200 análises (1.100 visíveis a A, acima do cap de 1.000) contra `sentiment_trend`, sob papel `authenticated` real, com as policies de SELECT extraídas verbatim e guarda de vigência.
  - Prova de vermelho local: policy de análises `USING (true)` → E8 falha (1200 ≠ 1100); policy NPS sem o ramo do agente → E2 falha (0 ≠ 600).
  - Fora: `supabase/tests/sentiment_trend.sql` e `ai_sentiment_summary.sql` continuam fora do CI (exigiria mexer em workflow).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Fixtures de escala.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: > 1.000 linhas, 500 NPS, 400 análises
- **Existe hoje** (evidência da auditoria): 1.200 contatos no teste RLS
- **Falta**: NPS/análises
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, RLS/permissões

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- > 1.000 linhas, 500 NPS, 400 análises
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3499) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3499
