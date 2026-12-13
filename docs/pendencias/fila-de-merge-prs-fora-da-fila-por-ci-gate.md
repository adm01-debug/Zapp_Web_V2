# Fila de merge: 18 PRs fora da fila por check obrigatorio vermelho

- **Estado**: PARCIAL
- **Prioridade**: P1
- **Anexo**: 08, secao "Achados fora dos planos"

## Diagnostico (13/12/2026)

O `auto-update-pr-branch.yml` roda `scripts/ci/fila-merge.mjs` a cada push na main e a cada 30 min. O log do run `49055487806` (13/12 04:08 UTC) mostra a fila dividida em duas listas:

- **Em voo (26)**: #3915, #3912, #3911, #3910, #3909, #3875, #3870, #3868, #3863, #3862, #3859, #3858, #3856, #3855, #3854, #3853, #3851, #3850, #3849, #3847, #3844, #3843, #3841, #3839, #3838, #3836
- **Fora da fila ate corrigir check obrigatorio (18)**: #3902, #3896, #3895, #3894, #3892, #3882, #3876, #3873, #3869, #3867, #3866, #3852, #3842, #3835, #3832, #3820, #3813, #3807, #3794

Enquanto houver PR "em voo", ninguem mais e atualizado (regra R1 de serializacao). Logo, os 18 nao recebem atualizacao de branch e nao mergeiam nunca ate alguem corrigir o check.

### Causa 1: CI Gate trata job cancelado como falha

`✅ CI Gate (required check)` falha quando qualquer job da matriz foi cancelado ou pulado por um push posterior. Exemplos medidos:

| PR | Sintoma |
|---|---|
| #3866 | `🏗️ Build = SKIPPED`, `CI Gate = FAILURE` |
| #3794 | `🏗️ Build = CANCELLED`, `CI Gate = FAILURE` |
| #3867 | `🧩 Node CI Scripts = failure` (falha real, ver abaixo) |

Como `ci.yml` usa `cancel-in-progress: true` por PR, todo push no mesmo branch cancela o run anterior; o run cancelado deixa o gate vermelho no rollup e o `fila-merge.mjs` marca a PR como "fora da fila" mesmo quando o commit atual nao tem falha real.

**Destrave sem mudar codigo**: atualizar a branch (`gh pr update-branch`) gera novo run limpo, o gate volta a verde e a PR entra na fila.

Nao confundir com o `fila-merge.mjs`: na linha 51 `PASSOU = new Set(['SUCCESS','SKIPPED','NEUTRAL'])` e `ENCERRADO = new Set(['CANCELLED','ACTION_REQUIRED','STALE'])` classificam o check *obrigatorio* lido no rollup, e `CANCELLED` ja cai em `encerrado`, nao em `falhou`. O que envenena a classificacao e o rollup do proprio `CI Gate`: como ele roda com `if: always()` e exige `success` de todos os `needs`, um job cancelado pelo `cancel-in-progress` vira `CI Gate = FAILURE` — e isso o script le como `falhou`, corretamente. Ou seja: **o defeito esta no `ci.yml`, nao no script da fila**; "corrigir" o `fila-merge.mjs` para aceitar `CI Gate = FAILURE` seria liberar merge de commit nao verificado.

Evidencia do destrave (rodada desta auditoria): #3817 tinha os 4 required verdes e estava `BEHIND`; depois de `gh pr update-branch` o head passou a `a3b8100956c` e os 15 checks do novo run entraram na fila, sem nenhuma alteracao de codigo.

### Causa 2: contrato de workflow desatualizado (falha real)

#3867 falha em `scripts/ci/e2e-isolated-workflow.unit.mjs:189` (e no gemeo `e2e-isolated-legacy-workflow.unit.mjs:150`):

```
assert.match(runOf(tls), /sudo apt-get update\n.*sudo apt-get install --no-install-recommends -y openssl libnss3-tools/);
```

O branch passou a usar `sudo apt-get update -o Acquire::Retries=3 ||\necho "::warning::..."`, entao o `\n` literal do regex nao casa mais. A correcao e alinhar o regex (aceitar flags depois de `update`) no branch que introduziu o retry, nao encurtar o workflow.

### Causa 3: workflows de vigilancia desligados

`gh api repos/.../actions/workflows` mostra `disabled_manually` em seis workflows, incluindo `branch-hygiene-audit.yml` (vigia de branch morta) e `e2e-logado-isolado.yml` (suite logada isolada). Se o desligamento foi para economizar runner, precisa de decisao explicita: o `github-settings-guard` continua conferindo `delete_branch_on_merge`, mas o relatorio semanal de branch morta nao roda mais.

## O que fazer, em ordem

1. Atualizar branch das PRs cujo unico vermelho e `CI Gate` com dependencia cancelada/pulada (#3866, #3794, #3807, #3813, #3835 e as demais do lote) - feito para #3817 em 13/12 07:0x UTC, novo head `a3b81009`.
2. Alinhar o regex do contrato e2e no branch de #3867.
3. Decidir sobre os seis workflows desligados.

## Criterio de aceite

- `fila-merge.mjs` sem PRs na lista "fora da fila" por motivo que nao seja falha real de codigo.
- Nenhum workflow de vigilancia desligado sem registro da razao.