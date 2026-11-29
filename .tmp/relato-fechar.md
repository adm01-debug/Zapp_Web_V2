- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 52s;OK lint 84s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (09/10 04:41, gerados por máquina: valem mais que números escritos à mão)
```
 src/components/talkx/TalkXSuppression.tsx          | 334 +++++++++++---------
 .../TalkXPaginacao.tamanhoPagina.test.tsx          |  33 +-
 .../__tests__/TalkXSuppression.authoring.test.tsx  |  44 ++-
 .../TalkXSuppression.contactSearch.test.tsx        |   2 +
 .../talkx/__tests__/TalkXSuppression.list.test.tsx | 165 ++++++++++
 .../__tests__/TalkXSuppression.states.test.tsx     |   8 +-
 .../kit/__tests__/talkxStates.matrix.test.tsx      |   4 +
 src/hooks/integrations/useTalkXSuppression.ts      | 348 ++++++++++++++++++---
 8 files changed, 722 insertions(+), 216 deletions(-)
```
- Testes alterados neste cartão (6 arquivo[s]) rodados AGORA no seu commit: Test Files 6 passed (6);Tests 59 passed (59)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — padrão sensível: padrão:\.delete\(\)|\bDELET, padrão:auth\.(uid|role)\(\), padrão:opt_out|optOut

Especialista: worker (telas)
(perfil real: worker (hooks) — Hugo; este cartão cruza as duas áreas: o ponto único de
acesso à supressão mora em `src/hooks/**` e a tela em `src/components/talkx/**`)

## O que mudou e por quê

- `src/hooks/integrations/useTalkXSuppression.ts` (a evidência do cartão) — reescrito como
  **único ponto de acesso**. A leitura virou paginada NO SERVIDOR: a consulta leva
  `count: 'exact'`, os filtros (origem por `eq`, motivo por `ilike`, busca por nome/e-mail/
  dígitos de telefone por `or` no contato vinculado), ordenação determinística (chave pedida +
  `id` como desempate, senão a paginação por offset repete/pula linha empatada) e
  `range(offset, offset + limite - 1)`; devolve `{ rows, total }` com o `count` do servidor.
  As mutações são de adicionar, **editar** e remover — remover é `UPDATE` de
  `removed_at`/`removed_by` (nunca `DELETE`), todas com `onError` que avisa na tela. Os
  contadores dos KPIs saem de `count` no servidor (`fetchSuppressionTotals`), não da página
  carregada. `isSuppressionPermissionError` converte o 42501 do PostgREST no sinal que a tela
  usa, e a busca de contato do modal (`useSuppressionContactSearch`) também saiu da tela: ela
  consulta o servidor com o termo e tira quem já está suprimido **contra o banco** (com a
  tabela paginada, tirar contra a página que está na tela ofereceria de novo um contato
  bloqueado numa página distante).
- `src/components/talkx/TalkXSuppression.tsx` (a evidência do cartão) — deixou de falar com o
  Supabase (zero `supabase.from(`/`fromTable(`) e passou a usar o hook. Colunas reais: avatar de
  2 iniciais, nome com o **e-mail** abaixo (era a empresa), telefone formatado
  (`+55 11 98765-4321`, era um `+` cru) inclusive para registro **sem contato vinculado** (que
  agora diz "Sem contato vinculado" e mostra o telefone gravado), origem com o rótulo/tom do
  cadastro, motivo em chip, **nome da campanha** (era "📢 Campanha" literal), data e status
  derivado (Suprimido/Expirado/Removido — era "Suprimido" fixo). O rodapé usa o **total do
  servidor**; trocar filtro, busca ou tamanho de página volta à página 1; erro de carga mostra
  o estado de erro com "Tentar novamente" e o 42501 mostra o estado **sem permissão** (era
  lista vazia). A ação "Editar" usa a mutação de edição do hook.
- `src/components/talkx/__tests__/TalkXSuppression.list.test.tsx` (novo) — a prova do cartão:
  rodapé com o total do SERVIDOR (maior que as linhas da página), 2ª página pedindo
  `range(10, 19)`, "20 por página" pedindo `range(0, 19)` e voltando à página 1, registro sem
  contato mostrando o telefone gravado e 42501 mostrando o estado sem permissão.
- `TalkXSuppression.authoring.test.tsx`, `TalkXSuppression.contactSearch.test.tsx`,
  `TalkXSuppression.states.test.tsx`, `TalkXPaginacao.tamanhoPagina.test.tsx` e
  `kit/__tests__/talkxStates.matrix.test.tsx` — são os testes DAS duas evidências; o mock de
  cada um passou a emular a fatia e o `count` do servidor (`.range`/`in`/`gte`), que é o que o
  componente novo realmente chama. As asserções de contrato de cada arquivo seguem as mesmas
  (autoria por `profiles.id`, erro vence o vazio, busca de contato no servidor, tamanho de
  página com efeito).

## Prova

- **vermelho antes** (executado agora, com as versões da BASE
  `HEAD:src/components/talkx/TalkXSuppression.tsx` e
  `HEAD:src/hooks/integrations/useTalkXSuppression.ts` copiadas por cima das minhas e
  restauradas em seguida, conferidas por `md5sum`):
  `npx vitest run src/components/talkx/__tests__/TalkXSuppression.list.test.tsx`
  → `Test Files 1 failed (1); Tests 5 failed (5)` — as cinco, inclusive
  "mostra no rodapé o total DO SERVIDOR, não o da página" e "erro 42501 mostra o estado
  \"sem permissão\"": nenhuma chamada tinha `.range(...)` e o 42501 caía no erro genérico.
- **verde depois** (a mesma asserção, com o meu commit):
  `npx vitest run src/components/talkx src/hooks` →
  `Test Files 320 passed (320); Tests 2699 passed | 9 expected fail | 3 todo (2711)`.
- **tipos**: `npx tsc -b` sem saída (0 erros).
- **lint** (`npx eslint` nos arquivos do diff): 0 problemas; o ratchet do commit não acusou
  dívida nova.
- **outros caminhos do mesmo defeito** `git grep -nE "fromTable\(|supabase\.from\(" -- src/components/talkx/TalkXSuppression.tsx`
  = 0 e `git grep -n "\.delete()" -- src/hooks/integrations/useTalkXSuppression.ts` = 0.
  `git grep -n "talkx_blacklist" -- src` só acha este hook (e `useCatalogSendReadiness`, que é
  outro fluxo, de prontidão do catálogo) — não há segunda tela lendo a tabela direto.

## O que NÃO fiz e por quê

- **Não escrevi a RPC `talkx_suppression_list` (X176, camada banco).** Ela ainda não está no
  banco vivo: a migration mora na branch do cartão `v2/tl-164-talkx-supressao-rpcs-...`, que
  **não** está na ponta `dia/2026-10-09` (`git merge-base --is-ancestor` = não), e o nome não
  aparece em `supabase/migrations`, no catálogo nem nos tipos gerados. DDL está fora deste
  cartão e é da trilha de banco (TL-164). Como em X152/TL-159, a leitura saiu da tabela que o
  servidor já grava, `talkx_blacklist`; quando a RPC entrar, o único ponto a trocar é
  `fetchSuppressionPage` — a tela não sabe de onde a linha vem.
- **Não mexi no kit** (`kit/table.tsx`): o `TalkXPagination` existente oferece 10/20/50 e a
  paginação server-side entra nele sem alteração.
- **Não toquei nos KPIs** do plano X179 (delta, série, "Campanhas protegidas" sem dados,
  medidor do Centro de proteção): aqui os contadores passam a vir do servidor, mas o desenho
  novo dos quatro cards é daquele cartão. Pelo mesmo motivo, a coluna Status cobre
  Suprimido/Expirado/Removido a partir das datas da própria linha e a visão de histórico com
  autor (E58) não foi remontada aqui.
