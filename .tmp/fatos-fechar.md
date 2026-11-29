## FATOS MEDIDOS PELO FECHAR (17/10 14:47, gerados por máquina: valem mais que números escritos à mão)
```
 .../__tests__/useEvolutionApiCore.test.ts          | 414 +++++++++++++++++++++
 .../useEvolutionApiCore.withToast.test.ts          |  78 ++++
 .../__tests__/useEvolutionMessaging.test.ts        |  48 ++-
 src/hooks/evolution/useEvolutionApiCore.ts         |  94 ++++-
 src/hooks/evolution/useEvolutionMessaging.ts       |  74 +---
 .../__tests__/useEvolutionApi.payloads.test.ts     |   3 +-
 src/lib/__tests__/invokeEdge.erro.test.ts          | 134 +++++++
 src/lib/__tests__/invokeEdge.test.ts               | 121 ++++++
 src/lib/invokeEdge.ts                              | 263 +++++++++++++
 src/lib/offlineQueue.ts                            |  26 ++
 .../__tests__/outbound-message.service.test.ts     |  52 ++-
 src/services/evolution.service.ts                  |  16 +-
 src/services/outbound-message.service.ts           | 284 +++++++++++---
 13 files changed, 1459 insertions(+), 148 deletions(-)
```
- Testes alterados neste cartão (7 arquivo[s]) rodados AGORA no seu commit: Test Files 7 passed (7);Tests 124 passed | 1 expected fail | 1 todo (126)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Passada adversarial da 1ª entrega: juiz indisponível (não bloqueou)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (81247 caracteres): cartão deveria ser menor; padrão sensível: padrão:verifyHmac|signature
