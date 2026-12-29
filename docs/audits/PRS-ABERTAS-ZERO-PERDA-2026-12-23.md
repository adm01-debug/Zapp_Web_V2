# Auditoria de perda — 224 PRs abertas (23/12/2026)

Verificacao exigida pelo dono: nenhum trabalho de agente pode ser descartado sem
prova byte-a-byte de que ja vive na `main`.

## Metodo

1. `git fetch origin '+refs/heads/*:refs/remotes/origin/*'`.
2. Para cada PR aberta, `git merge-tree --write-tree origin/main origin/<branch>`:
   arvore real de merge, nao o campo `mergeable` da API (que fica `null`/desatualizado).
3. `git diff --name-only --diff-filter=d origin/main...origin/<branch>`: arquivos que a
   branch tem e a `main` nao tem identicos.
4. Onde o diff zerou, comparacao de blob hash
   (`git rev-parse origin/main:<f>`) + branch: igualdade de SHA-1 do blob = igualdade
   byte-a-byte do conteudo.

## Resultado

| Metrica | Antes desta rodada | Depois |
|---|---|---|
| PRs abertas | 224 | 224 |
| PRs em conflito com a `main` | 34 | **0** |
| PRs com conteudo ausente da `main` | 224 | 223 |
| PRs incorporadas byte-a-byte | 0 | **1** |

- **0 conflitos**: 224 de 224 passam na arvore de merge.
- **223 PRs** ainda carregam conteudo que nao esta na `main` — nenhuma pode ser
  fechada. Marcadores de conflito nos arquivos auditados: nenhum (`^<<<<<<<` em
  `src/`, `supabase/`, `scripts/`, `docs/`, `e2e/`).
- **#3884** e a unica incorporada: o blob
  `docs/pendencias/estados-contados-unificados-dash025.md` e
  `f3054594065700738faab774fb323b372a2b22ae` nas duas pontas — mesma SHA-1, logo
  mesmo conteudo. PR fechada sem merge.

## O que foi descartado nesta rodada e por que

Dois arquivos orfaos de `supabase/functions/eventos-inbox/` (pasta do kit
`promo-tarefas`, onde `scripts/check-promo-tarefas.mjs` proibe arquivo fora do
lock):

- `caixa.ts` — `comEspelhoDeColaboradores`. Nenhum codigo de producao o importava
  (`index.ts` usa `criarCaixaSupabase` do kit). O efeito de espelho de
  colaboradores vive na `main` como **gatilho** de `evento_inbox`
  (`supabase/migrations/20261219160300_eventos_inbox_colaborador.sql`), caminho mais
  largo: cobre replay e SQL manual, nao so a edge.
- `index.test.ts` — testava o orfao acima.

Presentes nas branches #4126 e #4107; removidos nas duas.
