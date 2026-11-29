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
