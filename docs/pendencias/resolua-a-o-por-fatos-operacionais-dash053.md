# DASH-053 — Resolução por fatos operacionais

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3484
  - "Taxa de Resolução" (painel e aviso de meta, mesma regra em `src/hooks/analytics/goalCounts.ts`) = encerramentos feitos pelo perfil no período (`conversation_closures.closed_by`, contagem no servidor) sobre as conversas atendidas no período (DASH-054), com teto de 100%. Contato antigo encerrado no período conta; erro na leitura deixa a taxa "sem dado" em vez de 0%.
  - Fora: encerramentos antigos com `closed_by` nulo (antes da migration 20261113130300) e o auto-close (sem `closed_by`) não creditam ninguém; a RLS pode esconder encerramento de contato transferido depois. Numerador e denominador são grupos diferentes — o teto esconde o excesso; outra definição é decisão do dono (DASH-006).
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Resolução por fatos operacionais.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Meta de resolução por encerramentos
- **Existe hoje** (evidência da auditoria): "Taxa de Resolução" = análises de IA com status resolvido (useGoalsDashboard.ts:130,154-155)
- **Falta**: Usar encerramentos
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Meta do agente depende de ele rodar análise de IA

## Dependências

Nenhuma registrada.

## Critério de aceite

- Meta de resolução por encerramentos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3484) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3484
