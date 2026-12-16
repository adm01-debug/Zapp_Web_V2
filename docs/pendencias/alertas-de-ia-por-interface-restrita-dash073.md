# DASH-073 — Alertas de IA por interface restrita

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3497
  - Feito: `useAIStats` troca as duas leituras diretas de `audit_logs` (policy só-admin: o supervisor via 0 em silêncio) pela RPC `dashboard_sentiment_alerts(p_since)` já em produção; erro da RPC deixa a query em erro (não vira "0 alertas"); lista = 5 primeiros, total = linhas da RPC. Testes reescritos em `useAIStats.test.tsx`.
  - Efeito aceito: falha da RPC derruba o widget de IA inteiro (como já acontece com erro em `conversation_analyses`); o `AIQuickAccess` e o `AIStatsWidget` agora mostram estado de erro com "Tentar de novo" nesse caso (DASH-088), em vez de zeros. Volume da RPC (sem LIMIT, 24 h) não verificado em produção.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Alertas de IA por interface restrita.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Usar dashboard_sentiment_alerts
- **Existe hoje** (evidência da auditoria): Leitura direta de audit_logs, erro ignorado (useAIStats.ts:142-144)
- **Falta**: Trocar pela RPC
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Falha vira "0 alertas"

## Dependências

Nenhuma registrada.

## Critério de aceite

- Usar dashboard_sentiment_alerts
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3497) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3497
