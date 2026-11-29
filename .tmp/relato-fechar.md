- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 156s;OK lint 7s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (13/10 03:49, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md                                     |  26 +--
 src/components/inbox/ConversationListSidebar.tsx   |   2 +-
 src/hooks/__tests__/useRealtimeMessages.test.tsx   |  71 +++-----
 .../useRealtimeMessages.paginacao.test.tsx         | 141 +++++++++++++++
 .../useRealtimeMessages.primeiraCarga.test.tsx     | 102 +++++++++++
 src/hooks/chat/useRealtimeMessages.ts              |  88 ++++++++-
 src/hooks/inbox/useRealtimeInbox.ts                |   5 +
 src/hooks/realtime/realtimeUtils.ts                |  21 ++-
 .../realtime.service.inbox-janela-global.test.ts   |  57 +++---
 .../realtime.service.inbox-paginacao.test.ts       | 200 +++++++++++++++++++++
 src/services/realtime.service.ts                   | 172 +++++++++++++-----
 11 files changed, 742 insertions(+), 143 deletions(-)
```
- Testes alterados neste cartão (5 arquivo[s]) rodados AGORA no seu commit: Test Files 5 passed (5);Tests 23 passed (23)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — risco: p(Alto)=0.13; teste existente pulado/afrouxado; Jev inseguro sobre o relato; relato sem evidência limpa de verificação

Especialista: Hugo (area-front-hooks)

## O que mudou e por quê
- src/services/realtime.service.ts: `fetchConversationsPage(cursor, pageSize)` pagina os contatos por chave composta `updated_at DESC, id DESC` (cursor = último contato da página; pede `pageSize+1` para saber se há próxima). Consulta o agregado `get_inbox_contact_summaries` de TODOS os contatos exibidos e busca as não lidas desses contatos — última mensagem e não lidas deixam de sair da amostra global. `fetchInitialConversations()` virou a primeira página e mantém o contrato antigo (array). O merge de contato referenciado por mensagem recente continua.
- src/hooks/realtime/realtimeUtils.ts: `buildConversation` usa o agregado como fonte de verdade (não lidas e última mensagem) sempre que ele existe, não só quando a amostra veio vazia; sem agregado (caminhos ao vivo) segue derivando das mensagens em memória. `CONVERSATIONS_PAGE_SIZE` (=200) vive aqui, módulo folha, para o hook não depender de mock do serviço.
- src/hooks/chat/useRealtimeMessages.ts: expõe `hasMore`, `loadingMore` e `loadMore`. O primeiro carregamento é a página 1; o cursor sai do último item. `loadMore` não mexe em `loading`/`initialLoading`, descarta a página se um refetch trocou a lista (guarda de geração) e só acrescenta contato novo (dedupe por id na borda).

## Prova
- vermelho antes (base sem a correção, `git checkout --` das 3 fontes): `npx vitest run src/services/__tests__/realtime.service.inbox-paginacao.test.ts src/services/__tests__/realtime.service.inbox-janela-global.test.ts src/hooks/chat/__tests__/useRealtimeMessages.paginacao.test.tsx` → `Test Files 3 failed (3); Tests 12 failed | 4 passed (16)` (ex.: o serviço não tem `fetchConversationsPage`; a RPC não era consultada para todos os contatos).
- verde depois, comando exato: `npx vitest run src/services/__tests__/realtime.service.inbox-paginacao.test.ts src/services/__tests__/realtime.service.inbox-janela-global.test.ts src/hooks/chat/__tests__/useRealtimeMessages.paginacao.test.tsx src/hooks/__tests__/useRealtimeMessages.test.tsx src/hooks/chat/__tests__/useRealtimeMessages.primeiraCarga.test.tsx src/hooks/chat/__tests__/useRealtimeMessages.reconexao.test.tsx` → `Test Files 6 passed (6); Tests 24 passed (24)`.
- regressão da área: `npx vitest run src/components/inbox src/components/omnichannel` → `Test Files 204 passed (206); Tests 1705 passed (1 todo)`; os 2 arquivos que falharam num passe em paralelo (erro de WebSocket/undici, não do diff) passam isolados: `npx vitest run src/components/inbox/__tests__/RealtimeInboxView.selectedMessagesError.test.tsx src/components/inbox/chat/__tests__/ChatMessagesArea.pagination.test.tsx` → `Test Files 2 passed (2); Tests 7 passed (7)`.
- tipos: `npx tsc -b --force` → sem saída (0 erros).
- testes novos: `realtime.service.inbox-paginacao.test.ts` (650 contatos: todos alcançados por cursor, sem repetir/pular; não lidas exatas com a amostra de mensagens VAZIA) e `useRealtimeMessages.paginacao.test.tsx` (hasMore/loadMore/cursor/dedupe).

## Ponto: teste existente (janela-global) — expectativas mudaram de propósito
- `src/services/__tests__/realtime.service.inbox-janela-global.test.ts`: os 3 testes que afirmei "só consulta o agregado dos contatos ausentes da amostra" / "não consulta o agregado nenhuma vez" foram reescritos para "o agregado é consultado para TODOS os contatos exibidos". O cartão manda exatamente isso ("use get_inbox_contact_summaries para todos os contatos exibidos"); a heurística antiga era o defeito. Nenhum caso do defeito foi removido: o teste do contato B fora da janela (última mensagem + não lidas vindo do agregado) e os dois de degradação da RPC (erro e exceção não derrubam a inbox) continuam, com o mesmo resultado.
- `src/hooks/__tests__/useRealtimeMessages.test.tsx`: só o mock do supabase virou encadeável (`.order().order().limit()`, `.in().eq().eq()`) e removi um override de mock duplicado. Nenhuma asserção do arquivo mudou.

## O que NÃO fiz e por quê
- Não toquei em `src/components/inbox/ConversationListSidebar.tsx` nem em `src/hooks/inbox/useRealtimeInbox.ts`: eles aparecem no diff contra `dia/2026-10-13` por causa do commit do cartão pai (`e8eff5796`, cherry-pick da branch pai), não do meu diff. Meu commit `ed1a56a82` mexe só em `src/services/realtime.service.ts`, `src/hooks/realtime/realtimeUtils.ts`, `src/hooks/chat/useRealtimeMessages.ts` e nos 4 arquivos de teste.
- O repasse de `hasMore`/`loadingMore`/`loadMore` até a sidebar e o gatilho de rolagem ficam no cartão do Iris `t_a533b441` (registrei no comentário do cartão que o escopo dele não inclui `useRealtimeInbox.ts`).
- Ordenei a paginação por `updated_at DESC, id DESC` (a ordenação visual por não lidas/tempo continua em `useInboxFilters`). Nenhum DDL, Edge Function ou dependência nova.
