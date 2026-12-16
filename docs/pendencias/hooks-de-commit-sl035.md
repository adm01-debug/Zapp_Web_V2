# SL-035 — Hooks de commit

- **Estado**: OBSOLETO
- **Prioridade**: P3
- **Anexo**: 07 · **Seção**: 3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos

## Descrição e origem

Hooks de commit.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: husky + lint-staged + commitlint
- **Existe hoje** (evidência da auditoria): .husky/commit-msg → scripts/ci/commit-msg-lint.mjs (sem dependência nova); pre-commit/pre-push existem; sem lint-staged
- **Falta**: Decidir se lint-staged é necessário
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Baixo

## Dependências

regra "sem dependência nova"

## Critério de aceite

- husky + lint-staged + commitlint
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Decisao ? 14/12/2026: lint-staged nao entra

O card pedia decidir se `lint-staged` era necessario. Decidido: **nao**.

- `package.json:140` traz `husky ^9.1.7` e `:37` o `prepare` `husky || true`;
  `.husky/commit-msg` roda `scripts/ci/commit-msg-lint.mjs` e `.husky/pre-commit`
  roda `node scripts/ci/lint-ratchet.mjs --staged`.
- `lint-ratchet --staged` ja e um gate de lint por arquivo em stage, ou seja, a funcao
  que `lint-staged` cumpriria (lint so do que vai ser commitado) esta atendida sem
  dependencia nova ? que e regra explicita do repo.
- O que `lint-staged` acrescentaria e orquestracao de multi-comando por glob (prettier
  + eslint por tipo de arquivo). Este repo nao usa prettier como gate de commit, logo
  o ganho seria zero e o custo seria uma dependencia nova.

Pendencia encerrada por decisao tecnica: husky + commit-msg lint + lint-ratchet no
pre-commit cobrem o criterio; `lint-staged` fica fora por regra "sem dependencia nova".

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
