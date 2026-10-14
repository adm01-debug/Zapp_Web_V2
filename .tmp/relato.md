Especialista: Íris (area-front-componentes)

## Motivo da retomada (o que o cartão pediu para resolver)
O cartão é `[retomar]`: a entrega não entrou porque conflitava com a ponta de dia/2026-10-13.
Resolvi assim: o workspace novo já nasce na ponta atual `dia/2026-10-13` (commit 453e6b69f9) e
trouxe o trabalho anterior por `git cherry-pick -n 9c3ce9f0b` (mesma entrega, não é outro cartão).
Conflito era add/add no arquivo de teste `TalkXSuppression.search.test.tsx`: a ponta já tinha um
teste com esse nome (TL-165, commit 14c295e0cb) e o trabalho anterior trazia outro.
Preservei os DOIS: o da ponta ficou no arquivo original e o do trabalho anterior foi para
`TalkXSuppression.searchServer.test.tsx`. Nada que já estava na ponta foi removido.

## Antes de mexer, conferi se o defeito ainda existia
Existia: a busca ainda era client-side em `TalkXSuppression.tsx` (`r.filter(...)` misturando
`b.contacts.name`/`b.contacts.phone` com `b.reason`). O fix do cherry-pick reescreveu a consulta
(`contacts!inner` + dois `.or()` separados, um por grupo) e tirou o filtro client-side.

## O que mudou e por quê
- `src/components/talkx/TalkXSuppression.tsx`:
  - a consulta da lista passa a filtrar a busca NO SERVIDOR: `contacts!inner` com
    `.or('name.ilike...,phone.ilike...', { referencedTable: 'contacts' })` para o contato e uma
    segunda consulta com `.or('reason.ilike...,phone.ilike...')` para as colunas da própria
    supressão (nenhum `.or()` mistura pai com embed); o resultado é unido por `id` e reordenado
    por `created_at desc`.
  - o `filtered` deixou de filtrar por `search` (o dado já vem filtrado).
  - `isEmpty={blacklist.length === 0 && !search.trim()}`: com a busca no servidor, um termo sem
    correspondência devolve zero linhas — sem esse ajuste a tela mostrava "Nenhum contato na lista
    de supressão" em vez de "Nenhum resultado". Achado pelo teste TL-165 que já estava na ponta.
- `src/components/talkx/__tests__/TalkXSuppression.searchServer.test.tsx` (novo, do trabalho
  anterior): prova que a consulta usa `contacts!inner` e que os dois `.or()` são separados.
- `src/components/talkx/__tests__/TalkXSuppression.search.test.tsx` e
  `TalkXSuppression.phoneOnly.test.tsx` (ambos já na ponta): os mocks dessas suítes emulavam o
  servidor e IGNORAVAM `.or()`. Com a busca agora na consulta, os testes ficavam verdes por
  acidente. Atualizei só o mock para emular o PostgREST (aplica `.or()` por grupo e `contacts!inner`
  exige contato) — nenhuma asserção de comportamento foi removida ou afrouxada; os mesmos casos
  continuam provando o mesmo resultado na tela.

## Prova
- vermelho antes (componente da ponta, sem o fix): `git show HEAD:src/components/talkx/TalkXSuppression.tsx`
  substituindo o arquivo e rodando
  `npx vitest run src/components/talkx/__tests__/TalkXSuppression.searchServer.test.tsx`
  → `Tests 2 failed | 4 passed (6)` com
  `× a busca por contato usa contacts!inner (join interno) no servidor`,
  `× a busca envia dois .or() separados: contatos (referencedTable) e colunas da supressão`.
- verde depois: `npx vitest run src/components/talkx` → `Test Files 111 passed (111); Tests 955 passed (955)`.
- verde depois (mesmos dois arquivos alterados, isolados):
  `npx vitest run .../TalkXSuppression.search.test.tsx .../TalkXSuppression.searchServer.test.tsx`
  → `Test Files 2 passed (2); Tests 19 passed (19)`.
- hooks que usam a lista, sem regressão: `npx vitest run src/hooks/integrations/__tests__/useTalkXSuppression.test.tsx
  src/hooks/integrations/__tests__/useTalkXSuppression.hook-morto.test.ts` → `Test Files 2 passed (2); Tests 11 passed (11)`.

- `zapp-verify . --rapido` (rodado agora, depois de `bun install`): `VERIFY: VERDE SEM BANCO (402s)`
  — `OK tipos` (398s), `OK lint`, `OK db_guard`, `OK migrations`; `banco_local` NÃO VERIFICADO por não
  haver nome de conjunto (este cartão não tem SQL).

## Estados da tela conferidos
Vazio (lista sem supressões), busca sem correspondência ("Nenhum resultado", coberto pelo teste
TL-165) e carregando/erro pelo `TalkXQueryBoundary` (inalterado).

## O que NÃO fiz
- Nada fora de `src/components/talkx` (e respectivas `__tests__`). Sem DDL, sem Edge, sem dependência nova.

FAIXA DO PAI: commit `9c3ce9f0b` (mesma entrega, retomada por cherry-pick) — não é de outro cartão.
