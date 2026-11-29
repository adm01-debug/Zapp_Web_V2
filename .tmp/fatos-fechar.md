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
