## FATOS MEDIDOS PELO FECHAR (17/10 15:01, gerados por máquina: valem mais que números escritos à mão)
```
 src/lib/__tests__/crossTabDrainLock.test.ts        | 167 ++++++++++++++
 src/lib/__tests__/productName.test.ts              |  15 ++
 src/lib/__tests__/serverLogin.test.ts              |  82 ++++++-
 src/lib/crossTabDrainLock.ts                       | 245 +++++++++++++++++++++
 src/lib/journey/__tests__/mappers.test.ts          |  65 ++++++
 src/lib/journey/mappers.ts                         | 110 ++++++++-
 src/lib/offlineQueue.ts                            |  66 +++++-
 src/lib/productName.ts                             |  20 ++
 src/lib/serverLogin.ts                             |  93 +++++++-
 src/lib/slaTimeline.ts                             | 102 ++++++++-
 src/pages/ChatPopup.tsx                            |   8 +-
 src/pages/ResetPassword.tsx                        | 146 +++++++++++-
 .../ChatPopup.rolagem-mensagem-nova.test.tsx       |  19 +-
 .../QueuesComparisonSLA.landmarks.test.tsx         |  10 +-
 .../__tests__/ResetPassword.acessivel.test.tsx     |  20 ++
 .../ResetPassword.redirect-cancelavel.test.tsx     |  20 ++
 src/providers/AppProviders.tsx                     |  11 +
 src/services/auth.service.ts                       |  35 ++-
 src/services/navigation.service.ts                 |  13 +-
 src/styles/utilities.css                           |  28 +++
 20 files changed, 1242 insertions(+), 33 deletions(-)
```
- Testes alterados neste cartão (8 arquivo[s]) rodados AGORA no seu commit: Test Files 8 passed (8);Tests 101 passed (101)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Passada adversarial da 1ª entrega: juiz indisponível (não bloqueou)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (75479 caracteres): cartão deveria ser menor; padrão sensível: padrão:rateLimit|rate_limit
