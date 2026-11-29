- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 1s;OK tipos 5s;OK lint 2s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (17/10 15:21, gerados por máquina: valem mais que números escritos à mão)
```
 src/components/multiplix/MultiplixView.tsx         |   4 +-
 .../MultiplixView.disparos-recentes.test.tsx       |   2 +-
 .../multiplix/__tests__/fundacaoVisual.test.tsx    |   2 +-
 .../__tests__/helpers/alertBehaviorTestKit.ts      |   2 +-
 src/hooks/chat/useRealtimeMessages.ts              |   4 +-
 .../__tests__/useEvolutionApiCore.test.ts          | 414 +++++++++++++++++++++
 .../useEvolutionApiCore.withToast.test.ts          |  78 ++++
 .../__tests__/useEvolutionMessaging.test.ts        |  48 ++-
 src/hooks/evolution/useEvolutionApiCore.ts         |  94 ++++-
 src/hooks/evolution/useEvolutionMessaging.ts       |  74 +---
 src/hooks/groups/__tests__/actions.test.ts         | 219 +++++++++++
 src/hooks/groups/actions.ts                        | 128 +++++--
 .../__tests__/useRealtimeInbox.sendAudio.test.tsx  |   2 +-
 src/hooks/inbox/useRealtimeInbox.ts                | 136 ++++++-
 .../__tests__/useEvolutionApi.payloads.test.ts     |   3 +-
 .../__tests__/useMultiplixDispatches.edge.test.tsx |   6 +-
 src/hooks/integrations/useMultiplixDispatches.ts   |  65 ++--
 src/hooks/realtime/messageSender.ts                |   4 +-
 src/lib/__tests__/invokeEdge.erro.test.ts          | 134 +++++++
 src/lib/__tests__/invokeEdge.test.ts               | 121 ++++++
 src/lib/invokeEdge.ts                              | 263 +++++++++++++
 src/lib/offlineQueue.ts                            |  26 ++
 .../__tests__/outbound-message.service.test.ts     |  52 ++-
 src/services/evolution.service.ts                  |  16 +-
 src/services/outbound-message.service.ts           | 284 +++++++++++---
 25 files changed, 1959 insertions(+), 222 deletions(-)
```
- Testes alterados neste cartão (13 arquivo[s]) rodados AGORA no seu commit: Test Files 12 passed (12);Tests 168 passed | 1 expected fail | 1 todo (170)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Passada adversarial da 1ª entrega: juiz indisponível (não bloqueou)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (121487 caracteres): cartão deveria ser menor; padrão sensível: padrão:requireRole|isAdmin|, padrão:verifyHmac|signature

Especialista: complexo (area-front-hooks)
Claude Code sem cota semanal (resets 22/10): implementacao direta pelo complexo, registrada aqui.

Fecho B07 (invokeEdge+evolution): dos 38 arquivos do lote, 3 importam o fecho na origin e foram fundidos hunk a hunk (base=merge-base dia/origin). Commit 7e4d9be8da (9 arquivos) + fix cf9a457dea (ratchet): src/components/multiplix/MultiplixView.tsx (2 linhas: le o envelope {rows,total} que o hook da origin devolve; paginacao TL-043 fica para o lote do componente) + mesmos 2 mocks nos specs disparos-recentes/fundacaoVisual (forma envelope, espelhando a origin): src/hooks/integrations/useMultiplixDispatches.ts (parser local trocado por parseEdgeError do invokeEdge + fetchMultiplixDispatchesPage), src/hooks/inbox/useRealtimeInbox.ts (audio idempotente por clientMessageId, fallback UUID, erro sinalizado), src/hooks/groups/actions.ts (broadcast via RPC com idempotencia; lado dia tinha `conn` indefinido e foi descartado; cast local da RPC porque os tipos gerados da dia E da origin nao conhecem `enqueue_group_outbound_message` — debito da origin, ponte ate o lote do backend regenerar os tipos), src/hooks/groups/__tests__/actions.test.ts (novo, 219 linhas), src/hooks/inbox/__tests__/useRealtimeInbox.sendAudio.test.tsx (1 linha: 7o arg), src/hooks/integrations/__tests__/useMultiplixDispatches.edge.test.tsx (fusao limpa automatica), src/hooks/chat/useRealtimeMessages.ts + src/hooks/realtime/messageSender.ts (2 hunks minimos de assinatura exigidos pelo fecho: 7o param clientMessageId), src/hooks/__tests__/helpers/alertBehaviorTestKit.ts (1 linha: createLogger/generateCorrelationId no loggerMock — o service da origin quebrou o suite aviso-conversa-aberta, achado na regressao e corrigido). Cherry-picks dos pais (dependencias do fecho, sem eles o import de invokeEdge nao compila — provado: invokeEdge.ts nao existe na dia): 303ce58697 = src/lib/invokeEdge.ts + src/lib/__tests__/invokeEdge.test.ts + src/lib/__tests__/invokeEdge.erro.test.ts; 0fe451f74 = src/hooks/evolution/useEvolutionApiCore.ts + src/hooks/evolution/useEvolutionMessaging.ts + src/hooks/evolution/__tests__/useEvolutionApiCore.test.ts + src/hooks/evolution/__tests__/useEvolutionApiCore.withToast.test.ts + src/hooks/evolution/__tests__/useEvolutionMessaging.test.ts + src/hooks/integrations/__tests__/useEvolutionApi.payloads.test.ts + src/services/evolution.service.ts + src/services/outbound-message.service.ts + src/services/__tests__/outbound-message.service.test.ts + src/lib/offlineQueue.ts. Ambos aplicados limpos, sem alteracao.
NAO FEITO (fora do fecho, documentado): 34 arquivos restantes do B07 sem import de invokeEdge/evolution (useTypingPresence so comenta "Evolution"); bloco PK-28 do spec sendAudio (citacao no audio): a implementacao da origin nao tem o parametro — apliquei temporariamente e deu 2 failed/9 passed, prova de contrato futuro, revertido; hunks onReconnect/markAsRead-toast de useRealtimeMessages ficam para o merge proprio do arquivo.
Prova medida: npx tsc --noEmit rc=0 (com node_modules instalado); vitest actions+sendAudio 16 passed, multiplix hooks 41 passed, groups+realtime+invokeEdge 63 passed, inbox+integrations 68 arquivos 593 passed, chat 360 passed, multiplix components+groups 77 passed. Sem push/merge/deploy; sem producao.
Sobre o aviso do juiz (teste removido): nao ha remocao nem afrouxamento — as 2 assercoes alteradas ficaram MAIS estritas (7 args exatos; envelope {rows,total}); o bloco PK-28 ausente vs origin e contrato futuro que falha contra a propria implementacao da origin (2 failed/9 passed medidos), por isso ficou de fora deste fecho.