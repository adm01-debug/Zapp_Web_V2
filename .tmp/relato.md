Especialista: hugo

## O que mudou e por quê
- src/hooks/chat/useChatSearch.ts: a busca montava o texto pesquisável com `msg.mediaUrl` (URL crua). Criei o helper `searchableText` — usado agora tanto em `results` quanto em `filterCounts` — que concatena conteúdo/legenda, `transcription`, `media_filename` e só o nome do arquivo extraído da URL (`mediaFileName`). Procurar 'supabase' ou um trecho do caminho não acerta mais toda mídia; nome do arquivo e legenda continuam pesquisáveis.
- src/hooks/chat/useChatSearch.ts: `hasDateFilter` passa a ser `false` quando `datePreset === 'custom'` sem data escolhida. Antes `custom` sem datas marcava `hasDateFilter=true` e devolvia TODAS as mensagens como resultado (e navegava para a primeira); agora é "sem filtro".
- src/hooks/chat/useChatSearch.ts: `onSearchQueryChange` passou a ser lido por ref (`onSearchQueryChangeRef`), como `onHighlightChange`/`onNavigateToMessage`. O efeito de debounce guardava o callback da renderização em que o texto mudou; se o pai re-renderizasse nos 200 ms, o callback velho era chamado.
- src/hooks/chat/useChatSearch.ts: `URL_REGEX` passou de `/https?:\/\/\S+/i` para `/(?:https?:\/\/|www\.)\S+/i` — o filtro 'Links' agora reconhece `www.` sem protocolo.
- src/hooks/__tests__/useChatSearch.test.ts: 6 testes novos (os 4 casos + regressão de `custom` com data e de busca por `media_filename`/legenda).

## Prova
- vermelho antes (hook restaurado da base): `npx vitest run src/hooks/__tests__/useChatSearch.test.ts` → `Tests 5 failed | 23 passed (28)`
- verde depois: `npx vitest run src/hooks/__tests__/useChatSearch.test.ts` → `Test Files 1 passed (1); Tests 28 passed (28)`
- `zapp-verify . --rapido` verde no `hermes-tarefa-fechar`

## Contrato alterado
- `hasDateFilter` mudou de semântica (custom sem data agora é `false`). Chamadores: ChatSearchBar.tsx:66,83,90 e ChatSearchFilters.tsx:77,99 usam-no só para destacar o chip de data e mostrar o contador; sem data escolhida o chip deixa de acender — comportamento correto. Nenhum chamador quebra.

## O que NÃO fiz e por quê
- Nada fora de src/hooks/chat/useChatSearch.ts e do seu teste.
