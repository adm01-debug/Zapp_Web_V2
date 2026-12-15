# SL-035 — Hooks de commit

- **Estado**: ✅ IMPLEMENTADO (13/12/2026)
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

## Conferência de 13/12/2026 — fechado

- `.husky/` tem os três ganchos: `commit-msg`, `pre-commit` e `pre-push`.
- `commit-msg` chama `scripts/ci/commit-msg-lint.mjs "$1"` — a função do commitlint **sem dependência nova** (o próprio hook documenta: "as regras da 2ª leva proíbem instalar lint-staged/commitlint").
- `pre-commit` já faz o papel do lint-staged: `node scripts/ci/lint-ratchet.mjs --staged` **só nos arquivos do commit** (segundos), e o ratchet do repositório inteiro continua no `pre-push` e no job de CI — registrado no comentário do hook ("rodar tudo a cada commit levava 10-17 min sob carga").
- **Decisão sobre o "Falta: decidir se lint-staged é necessário"**: **não é**. O `lint-staged` faria exatamente `lint-ratchet --staged` sobre os arquivos staged, que o `pre-commit` já executa; adicioná-lo traria dependência nova com zero ganho, contra a regra da 2ª leva.
- `grep -n "lint-staged" package.json` → **zero ocorrências** (intencional).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
<!-- origem 3982 --> - **Estado**: OBSOLETO
<!-- origem 3982 --> ## Decisao ? 14/12/2026: lint-staged nao entra
<!-- origem 3982 --> O card pedia decidir se `lint-staged` era necessario. Decidido: **nao**.
<!-- origem 3982 --> - `package.json:140` traz `husky ^9.1.7` e `:37` o `prepare` `husky || true`;
<!-- origem 3982 -->   `.husky/commit-msg` roda `scripts/ci/commit-msg-lint.mjs` e `.husky/pre-commit`
<!-- origem 3982 -->   roda `node scripts/ci/lint-ratchet.mjs --staged`.
<!-- origem 3982 --> - `lint-ratchet --staged` ja e um gate de lint por arquivo em stage, ou seja, a funcao
<!-- origem 3982 -->   que `lint-staged` cumpriria (lint so do que vai ser commitado) esta atendida sem
<!-- origem 3982 -->   dependencia nova ? que e regra explicita do repo.
<!-- origem 3982 --> - O que `lint-staged` acrescentaria e orquestracao de multi-comando por glob (prettier
<!-- origem 3982 -->   + eslint por tipo de arquivo). Este repo nao usa prettier como gate de commit, logo
<!-- origem 3982 -->   o ganho seria zero e o custo seria uma dependencia nova.
<!-- origem 3982 --> Pendencia encerrada por decisao tecnica: husky + commit-msg lint + lint-ratchet no
<!-- origem 3982 --> pre-commit cobrem o criterio; `lint-staged` fica fora por regra "sem dependencia nova".
