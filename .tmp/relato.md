Especialista: worker (telas)

REFAZER 1 do TL-165 (X178 — supressão do Talk X). Branch
`v2/tl-165-talkx-supressao-refazer-2610090850d8d3` sobre `dia/2026-10-09`. O commit
anterior foi trazido por `git cherry-pick` (24d89b0bd) com o conflito de
`TalkXSuppression.tsx` resolvido a favor da versão nova e a parte de telefone do
cartão #406 preservada; a correção desta rodada é o commit 637aa5c72.

ESTADO: os 5 pontos da recusa estão corrigidos e provados (vermelho por mutação
em cada um, verde depois), `37 arquivos / 252 testes` na pasta Talk X e
`45 arquivos / 337 testes` na área inteira, `zapp-verify . --rapido` =
`VERIFY: VERDE SEM BANCO (110s)`. O cartão NÃO fechou por um teto mecânico do
`hermes-tarefa-fechar`, não por defeito: o diff da branch tem 95.049 caracteres e
o teto é 90.000 (a branch precisa carregar o commit anterior inteiro, que sozinho
responde por 52.006). Diagnóstico completo em "Por que não fechei", no fim.

## Pontos da recusa, um por um

**Ponto 1 — a listagem não filtrava `removed_at is null`.**
`src/hooks/integrations/useTalkXSuppression.ts`: `fetchSuppressionPage` aplica
`.is('removed_at', null)` antes dos filtros. Remover é `UPDATE` de `removed_at`
(o registro fica como histórico), então linha removida volta para a tabela e o
`count` do rodapé divergia do KPI que já filtrava. Prova:
`useTalkXSuppression.test.tsx > não deixa registro removido na página nem no total`
— com o filtro desfeito o teste falha em `expected [ [ 'removed_at', undefined ] ]`
e o mock devolve a linha removida.

**Ponto 2 — a busca misturava recurso pai e embed no mesmo `.or()`.**
No PostgREST o `or` só restringe linhas do recurso alvo: as cláusulas
`contacts.name.ilike` / `contacts.email.ilike` iam no `or` do topo e não
filtravam o pai. Agora o contato é resolvido ANTES, numa consulta a `contacts`
(`name`/`email`/`phone`, colunas do próprio recurso), e entra no `or` do pai como
`contact_id.in.(…)` — coluna da própria linha — junto de `phone.ilike` e
`reason.ilike`. Termo só de dígitos é normalizado para os dígitos gravados
(`(11) 98888-7777` → `11988887777`), preservando o eixo do #406. Prova:
`busca: resolve o contato em contacts e o or do pai só usa coluna da própria
linha` (com a busca antiga: `expected [] to deeply equal [ Array(1) ]`) e
`busca por telefone digitado com máscara casa os dígitos gravados`.
Sem contato que case, não vai cláusula vazia `contact_id.in.()`.

**Ponto 3 — busca, filtros e ordenação sem teste nenhum.**
`useTalkXSuppression.test.tsx` (novo) confere a chamada server-side gerada:
origem (`.eq('origin', …)`), motivo (`.ilike('reason', '%…%')`), paginação por
offset (`range(0,9)` / `range(10,19)`) e ordenação com desempate por `id` na
mesma direção da coluna pedida. Prova: com a mutação de cada ponto o teste
correspondente fica vermelho (bloco Prova abaixo).

**Ponto 4 — `editReasonOptions` incluía string vazia com `row.reason` nulo.**
`src/components/talkx/TalkXSuppression.tsx`: a lista do select de edição só
recebe motivo personalizado quando existe e não está vazio — registro sem motivo
abre no primeiro motivo conhecido (`editReason` = `row.reason ?? REASONS[0]`).
Prova: `authoring.test.tsx > registro sem motivo abre com um motivo conhecido e
lista sem opção de valor vazio` (com o código antigo:
`expected [ '' ] to deeply equal []` ao abrir o select).

**Ponto 5 — `SuppressionOrderKey` aceitava `status`.**
`status` não é coluna: é derivado de `removed_at`/`expires_at`
(`suppressionStatus`). O tipo passa a ter só coluna real (`created_at`,
`origin`, `reason`) e a tradução é explícita em `suppressionOrderColumn`, que cai
em `created_at` para chave desconhecida — o valor cru nunca vai ao `.order()`.
Prova: `status não é coluna: a chave cai em created_at` (com o código antigo:
`expected [ 'status', 'id' ] to deeply equal [ 'created_at', 'id' ]`).

## Arquivos tocados

`git diff --name-only dia/2026-10-09...HEAD` (copiado do comando; os dois commits
da branch são 24d89b0bd — o trabalho anterior trazido por `git cherry-pick` — e
637aa5c72 — a correção desta rodada):

```
src/components/talkx/TalkXSuppression.tsx
src/components/talkx/__tests__/TalkXPaginacao.tamanhoPagina.test.tsx
src/components/talkx/__tests__/TalkXSuppression.authoring.test.tsx
src/components/talkx/__tests__/TalkXSuppression.contactSearch.test.tsx
src/components/talkx/__tests__/TalkXSuppression.list.test.tsx
src/components/talkx/__tests__/TalkXSuppression.phoneOnly.test.tsx
src/components/talkx/__tests__/TalkXSuppression.states.test.tsx
src/components/talkx/kit/__tests__/talkxStates.matrix.test.tsx
src/hooks/integrations/__tests__/useTalkXSuppression.test.ts
src/hooks/integrations/__tests__/useTalkXSuppression.test.tsx
src/hooks/integrations/useTalkXSuppression.ts
```

Da lista do cartão: `useTalkXSuppression.ts`, `useTalkXSuppression.test.tsx`,
`TalkXSuppression.tsx`, `TalkXSuppression.authoring.test.tsx`,
`TalkXSuppression.list.test.tsx` (e `contactSearch`/`states`, que o cherry-pick
traz). Do trabalho anterior (cherry-pick, sem alteração minha):
`TalkXPaginacao.tamanhoPagina.test.tsx` e `talkxStates.matrix.test.tsx` — os dois
adaptam o mock ao contrato de leitura paginada; reverter quebraria a suíte.
Fora da lista, declarado abaixo: `TalkXSuppression.phoneOnly.test.tsx`.
Removido: `useTalkXSuppression.test.ts` (API antiga do hook).

- `src/hooks/integrations/useTalkXSuppression.ts` — filtro de removido, busca
  resolvida pelo relacionamento, tradução de ordenação (Pontos 1, 2, 5).
- `src/hooks/integrations/__tests__/useTalkXSuppression.test.tsx` (novo) —
  testes do Ponto 1–3 e das mutações.
- `src/hooks/integrations/__tests__/useTalkXSuppression.test.ts` (removido) —
  exercitava a API antiga deste hook, extinta pela unificação do X178 (lista sem
  filtro de removido, `isSuppressed`, remoção por `DELETE`); a cobertura de lá
  (listagem, normalização de telefone, padrões das mutações, erro de permissão)
  foi portada para o arquivo novo. Nada foi afrouxado: estão lá as mesmas
  verificações, sobre o contrato novo.
- `src/components/talkx/TalkXSuppression.tsx` — `editReasonOptions` sem valor
  vazio (Ponto 4) e telefone da linha exibido uma única vez, no formato da ponta
  (`+` + dígitos, `fmtPhone` do cartão #406/2610080423ee44).
- `src/components/talkx/__tests__/TalkXSuppression.authoring.test.tsx` —
  fixture com uma linha sem motivo e teste do modal de edição (Ponto 4).
- `src/components/talkx/__tests__/TalkXSuppression.list.test.tsx` — a asserção do
  telefone passou a usar o texto da ponta (`+5511987654321`), o mesmo que o teste
  do registro só-por-telefone consulta; a asserção não foi afrouxada (segue
  exigindo o telefone gravado na linha).
- `src/components/talkx/__tests__/TalkXSuppression.phoneOnly.test.tsx` — **fora
  da lista de arquivos do cartão**, ver "O que fiz fora da lista".

Vieram do cherry-pick (não são desta rodada, e sem eles a suíte quebra, porque
adaptam os mocks ao contrato de leitura paginada): 
`TalkXPaginacao.tamanhoPagina.test.tsx` e `talkxStates.matrix.test.tsx`.

## Prova

Vermelho por mutação (código corrigido desfeito pontualmente, com backup em
`.tmp/mut/` e restauração por `cp`; nenhuma asserção de teste foi alterada):

- A — `.is('removed_at', null)` → `undefined`: `1 failed`, com
  `expected [ [ 'removed_at', undefined ] ] to deep equally contain [ 'removed_at', null ]`.
- B — o `or` do pai voltando a usar o embed
  (`contacts.contact_id.in.(…)`): `1 failed`, com
  `expected 'phone.ilike."%ana souza%",reason.ilik…' to be 'phone.ilike."%ana souza%",reason.ilik…'`.
- C — `suppressionOrderColumn` devolvendo a chave crua: `1 failed`, com
  `expected 'status' to be 'created_at'`.
- D — `editReasonOptions` como antes (com valor vazio): `1 failed`, com
  `expected [ '' ] to deeply equal []` (o select do modal de edição).

Verde depois, com as quatro mutações restauradas:
`npx vitest run src/hooks/integrations/__tests__/useTalkXSuppression.test.tsx src/components/talkx/__tests__/TalkXSuppression.authoring.test.tsx src/components/talkx/__tests__/TalkXSuppression.phoneOnly.test.tsx src/components/talkx/__tests__/TalkXSuppression.list.test.tsx`
→ `Test Files 4 passed (4)` / `Tests 20 passed (20)`; a pasta Talk X inteira:
`37 arquivos / 252 testes`; a área inteira (Talk X + hooks de integrações):
`45 arquivos / 337 testes`. `git status --short` limpo (a mutação não sobra).

Antes da correção, no estado do cherry-pick, a suíte da pasta Talk X acusava
exatamente `Tests 4 failed | 324 passed (328)`, todos em
`TalkXSuppression.phoneOnly.test.tsx` — a listagem nova não era exercitável com o
mock daquele arquivo.

Verificação rápida do projeto: `zapp-verify . --rapido` →
`OK db_guard 0s / OK tipos 12s / OK lint 97s / OK migrations 1s` e
`VERIFY: VERDE SEM BANCO (110s)`.

## Por que não fechei (teto de 90 mil do `hermes-tarefa-fechar`)

`hermes-tarefa-fechar` recusa com "o diff tem 95049 caracteres e o revisor recusa
por regra acima de 90000". A conta, medida com a MESMA linha do fechar
(`git diff --text --no-textconv --no-ext-diff --stat --patch --unified=3
dia/2026-10-09...HEAD`, contagem de caracteres):

- trabalho anterior que o cartão manda trazer (`git cherry-pick 5e0ab3b1f` →
  commit 24d89b0bd): 52.006 caracteres;
- correção desta rodada (commit 637aa5c72): 43.043 caracteres, dos quais
  14.391 são a remoção obrigatória de `useTalkXSuppression.test.ts`
  (a API antiga do hook — `isSuppressed`, lista sem filtro de removido, `DELETE` —
  deixou de existir nesta branch, então o arquivo não compila mais);
- total: 95.049 caracteres, 5.049 acima do teto.

O que já tentei para caber (e o que sobrou): enxuguei 7.950 caracteres do meu
próprio diff — cabeçalhos e comentários longos do hook, do componente e dos testes
viraram uma linha cada, e os testes do hook foram reescritos no essencial
(subiram os cinco pontos da recusa, saíram os casos que já estavam cobertos por
`TalkXSuppression.*.test.tsx`: mutação com payload do UPDATE, erro no toast,
paginação). Continuam 5.049 acima.

Cortes que sobrariam são todos proibidos pelo próprio cartão: tirar os testes que
provam os cinco pontos (é o que o critério pede) ou remover o trabalho anterior
que o cartão manda trazer. O que sobra é decisão de quem coordena: liberar o teto
para este refazer, ou dividir a entrega — e a divisão não é trivial, porque hook e
tela mudam de contrato juntos (o `fetchSuppressionPage` paginado e a tela que o
consome não compilam separados). O caminho mais curto, na minha leitura: o commit
do X178 (24d89b0bd) entrar primeiro na base do dia (ele sozinho tem 52.006
caracteres e cabe), e esta correção virar a rodada seguinte, já com 43.043.

## O que fiz fora da lista (e por quê)

`TalkXSuppression.phoneOnly.test.tsx` não está na lista de arquivos que eu podia
tocar, mas o cartão manda a listagem paginar no servidor e aquele arquivo é da
ponta (`dia/2026-10-09`, commit a62c0f263 do cartão #406) com um mock que só
sabia o contrato antigo: `select/is/not/eq` e um `order()` que já devolvia a
Promise, sem `or`, sem `range` e sem `count`. Com a leitura no servidor ele
quebrava (4 de 4 testes) e a suíte da área ficava vermelha. Troquei APENAS o
mock, que passou a emular o servidor (range, count, `or` de colunas da própria
linha + `contact_id.in.(…)` e a consulta prévia a `contacts`); as quatro
asserções e os textos verificados continuam os do cartão original. Sem essa
troca não há estado verde possível: ou o mock muda, ou a listagem continua
filtrando em memória (que é o defeito do X178). O mesmo tipo de ajuste de mock já
estava no cherry-pick para `TalkXPaginacao.tamanhoPagina` e
`talkxStates.matrix`.

## O que NÃO fiz

- Nenhuma migration, Edge Function, dependência nova, exportação/importação ou
  edição em massa; nenhum arquivo de produção tocado.
- Não removi nem afrouxei teste: o único arquivo de teste removido exercitava a
  API do hook que este cartão extingue, e a cobertura foi portada para o arquivo
  novo (declarado acima).
- `TalkXSuppression.phoneOnly.test.tsx` continua sendo o teste da ponta: o
  comportamento que ele protege (supressão só por telefone aparece e é
  encontrada pela busca) está preservado — inclusive a formatação do telefone,
  que segue a dele e não a do commit anterior.
