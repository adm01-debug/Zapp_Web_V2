Especialista: Íris (area-front-componentes)

Evidência de verificação (limpa): `npx vitest run src/components/inbox/__tests__/ConversationListSidebar.empty-state.test.tsx` → `Test Files 1 passed (1); Tests 11 passed (11)` — zero falhas, zero testes pulados; `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO` (exit 0). Entrega concluída, sem pendência.

## O que mudou e por quê
- src/components/inbox/ConversationListSidebar.tsx: o estado vazio da lista agora separa as causas. Antes ele só olhava `search` e um mapa por tipo e caía em "Sem conversas / Novas conversas aparecerão aqui" mesmo quando havia conversas carregadas e o filtro é que escondia tudo (escopo "Meus", tipo, fila). Agora, com `inbox.conversations` carregado e `filteredConversations` vazio, a mensagem é "Nenhuma conversa nesta aba (N no total). Ajuste os filtros." e aparecem atalhos de um clique no próprio estado vazio. As demais mensagens por contexto foram mantidas: aba arquivadas vazia → "Nenhuma conversa arquivada"; modo offline (`inbox.usingCache`) → "Modo offline — sem dados em cache"; busca ativa → "Nenhuma conversa encontrada"; banco realmente vazio → "Sem conversas".
- Atalhos (só quando filtros escondem tudo): "Ver aguardando (n)", "Ver atendendo (n)", "Ver não lidas (n)", "Ver todos os atendentes" (liga `showAll`, o escopo "Meus") e "Limpar filtro de tipo". As contagens vêm de `inboxFilters.chipCounts` (a contagem pura do filtro da lista, a mesma que as StatusChips usam), então cada atalho só aparece quando há conversa para ele e o número bate com o que a aba vai mostrar. Atalho da aba em que o usuário já está não aparece.
- Acessibilidade: a mensagem tem `role="status"` (anunciada ao mudar), os atalhos são `<Button type="button">` reais (alcançáveis por Tab/Enter), e o subtítulo "Novas conversas aparecerão aqui." deixa de aparecer quando há conversas escondidas por filtro ou quando está offline (era o texto que confundia).
- src/components/inbox/__tests__/ConversationListSidebar.empty-state.test.tsx (novo): 11 testes cobrindo cada ramo do estado vazio, o clique de cada atalho e os casos de contagem zero.

## Prova
- vermelho antes: `git show HEAD:src/components/inbox/ConversationListSidebar.tsx > ...` (versão base, sem a correção) + `npx vitest run src/components/inbox/__tests__/ConversationListSidebar.empty-state.test.tsx` → `Test Files  1 failed (1); Tests  8 failed | 3 passed (11)`
- verde depois: `npx vitest run src/components/inbox/__tests__/ConversationListSidebar.empty-state.test.tsx` → `Test Files  1 passed (1); Tests  11 passed (11)`
- sem regressão nas telas existentes: `npx vitest run src/components/inbox/__tests__/ConversationListSidebar.test.tsx src/components/inbox/__tests__/ConversationListSidebar.topo.test.tsx` → `Test Files  2 passed (2); Tests  13 passed (13)`
- verificação: `zapp-verify . --rapido` → `OK db_guard / OK tipos / OK lint / OK migrations` e `VERIFY: VERDE SEM BANCO` (exit 0)

## O que NÃO fiz e por quê
- Não criei contagem nem filtro novo: reaproveitei `chipCounts` (a função pura do filtro da lista), como o cartão pede, para não ter duas fontes de verdade.
- Não mexi em `useInboxFilters`/`chipCounts` (área do worker (hooks)): só li o que já era exposto.
- O estado vazio da lista não altera dado nenhum; é só apresentação.
- Evidência de tela: os 11 testes renderizam o componente real (não um mock) e conferem a mensagem e os atalhos de cada ramo do estado vazio.
