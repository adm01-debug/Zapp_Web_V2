Especialista: worker (testes) (area-testes-do-produto)

## O que mudou e por quê
- Nesta rodada NÃO alterei arquivo nenhum: a entrega já está commitada nesta branch
  (v2/teste-save-talkx-template-261013113163c8 @ b2b5944008) e o arquivo no commit é idêntico ao
  que foi provado (sha256 do blob == sha256 do disco).
- tests/talkx/save_talkx_template.test.ts (novo, 527 linhas, 21.235 caracteres): teste de integração
  real da RPC public.save_talkx_template, pelo caminho dos testes de banco do produto (psql do
  conjunto local via zapp-db-local), com SET LOCAL ROLE authenticated + request.jwt.claims, cada caso
  numa transação própria que termina em ROLLBACK. Cobre: versão anterior gravada em
  talkx_template_versions com a note do usuário + linha viva atualizada; optimistic locking
  (updated_at velho -> exception optimistic_lock_failed, sem gravar nada); template inexistente ->
  talkx_template_not_found; negativa de quem não é authenticated/sem perfil; e o guard canônico
  recusando mudança de conteúdo fora da RPC. Sem mock de auth/RPC, sem dependência nova, sem dado
  real, sem produção.

## Prova (o que rodei AGORA)
- `zapp-verify . --rapido` -> VERDE SEM BANCO (106s): db_guard OK, tipos OK (102s), lint OK,
  migrations OK. O VERMELHO em tipos da tentativa anterior era OOM do host (tsc 137); nesta rodada passou.
- Árvore limpa (`git status --short` vazio); `git show --numstat HEAD` = 1 arquivo, 527 insertions,
  0 deletions.
- Causa do bloqueio reproduzida isolada, sem tocar em git/migration:
  `npx --no-install vitest run --reporter=dot tests/talkx/save_talkx_template.test.ts` -> rc=1,
  "No test files found" (include: src/**); depois
  `grep -E '^\s*(Test Files|Tests)\s' .tmp/vitest-fechar.log` -> rc=1.

## O que NÃO fiz e por quê
- Não refiz o red->green: o banco local desta tarefa está desmontado e o host está com ~5 Gi livres e
  swap cheia (subir a stack levava ~30 min). A prova é do MESMO commit, de antes: sem a migration ->
  `function public.save_talkx_template(...) does not exist` (42893/42883) e 5/5 falham; com a migration
  no banco LOCAL -> tests 5, pass 5, fail 0.
- Não editei o teste nem a migration (somente leitura).

## Por que este cartão não fecha (defeito de FERRAMENTA, fora do escopo permitido)
`~/.local/bin/hermes-tarefa-fechar` linha 94:
`RES_HEAD="$(sed ... "$VT" | grep -E '^\s*(Test Files|Tests)\s' | tr -s ' ' | sed 's/^ //' | paste -sd ';' -)"`.
O `~/arquitetura-v2/integrador/vitest_alterados.sh` converte de propósito "No test files found" em exit 0
(teste em tests/** fora de tests/contracts/** não é coletado pelo include src/**), mas então o log não
tem linha `Test Files|Tests`: o grep sai 1 e, com `set -euo pipefail`, a própria atribuição encerra o
script -> exit 1, sem ERRO e sem FECHADO. Correção mínima: `|| true` no fim daquela atribuição
(arquivo do Joaquim; agente não toca nesse caminho).
