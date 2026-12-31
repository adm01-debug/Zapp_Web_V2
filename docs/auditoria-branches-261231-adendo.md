# Auditoria de branches — adendo de 31/12/2026

Complementa `docs/auditoria-branches-261231.md`. Onde os dois divergem, vale este.

## O que mudou

As 101 branches marcadas **NC** (não conferidas linha a linha) foram classificadas depois do merge do relatório. Cada linha adicionada por elas foi comparada com a `main` em `466b2f035`:

- existe hoje na `main`, no mesmo arquivo ou em outro;
- já passou pelo mesmo arquivo na `main` e foi trocada;
- não existe na `main` (pendente).

A comparação é automática e ignora só diferença de espaço. Ela não julga se um trecho pendente ainda faz sentido; na dúvida, a branch fica.

| Resultado | Branches |
|---|---|
| Mais de 15 linhas pendentes, fora arquivos gerados: MANTIDA | 98 |
| 13 linhas pendentes, correção real que falta na `main`: MANTIDA | 1 (`resgate/20261223/yb4036-e6a2948`) |
| Nada pendente: EXCLUÍDA | 2 |

A `yb4036` traz `escaparRegex` em `scripts/ci/ci-local-lib.mjs` (alerta 72 do CodeQL) e a ficha `fechar-alerta-codeql-13-e33.md`. Mexe em script de CI, por isso não foi portada.

## Excluídas neste adendo

|Branch|SHA|PR|Prova|
|---|---|---|---|
|copilot/validacao-local-front-261226-0050|cee4143359df509ae9f55929107dc71937298f41|-|testes E2E já corrigidos em bf8cd9286 e 6c6e2840d; teto de 4350 KB recusado de propósito na #4558 (`performance-budget.json` segue em 4280); resto é gerado (`ESTADO.md`, `inventario/`, manifesto de deploy)|
|resgate/20261223/NAO-COMMITADO-b4b1289|b4b1289c1e49a079430df77cd12893b334ea3881|-|0 linhas pendentes fora de `scripts/ci/deno.lock`; as 2 linhas da lock são de `npm:@types/node`, que nenhum código importa; os 23 arquivos "excluídos" são cópia atrasada e existem na `main`|

Restaurar: `git push origin <SHA>:refs/heads/<nome>`.

## Contagem final

| Veredito | Branches |
|---|---|
| EXCLUÍDA (inventário) | 149 |
| MANTIDA | 218 |
| ATIVA | 11 |

As 11 ativas são as 10 do relatório e `claude/feat-historico-sem-contato-261231` (#4721), criada por outro agente durante a auditoria.

A `copilot/chore-migrations-restantes-261231-0950` (#4723, ponta `dfb531c33af08ecfd481acea5f499dd2936e9147`) também surgiu nesse intervalo. Outro agente a fechou e apagou às 13:18 UTC, com a nota de que duplicava as #4709 e #4719. A auditoria não tocou nela.

## PRs das excluídas

As 102 PRs ligadas às branches excluídas já estavam fechadas ou mescladas antes de 31/12. Nenhuma PR aberta precisou ser fechada pela auditoria.
