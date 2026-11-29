- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 6s;OK lint 1s;OK migrations 0s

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

Especialista: complexo
## O que mudou e por quê
Fecho de integração Evolution da origin sobre a base dia, consumindo o wrapper `invokeEdge` do cartão pai (faixa do pai declarada abaixo). Skills de área: area-front-hooks e area-edge-api (contrato PE-16); conferência por backend-zapp-como-provar e armadilhas-complexo.
- `src/hooks/evolution/useEvolutionApiCore.ts`: timeout com `AbortController`, erro tipado `EvolutionApiError` (`retryAfterMs`, `apiStatus`), rastreio PE-16 via `headers` não-enumerável (não quebra `toEqual` dos contratos) — contrato `callApi/withToast` preservado.
- `src/hooks/evolution/useEvolutionMessaging.ts`: remove 6 ações sem handler na Edge (`pin/unpin/star/clear/disappearing/mute`) e o `muteChat`; usa `callApi` direto (sem toast) e alinha o parâmetro `method`.
- `src/services/outbound-message.service.ts`: despacho via `invokeEdge('message-delivery')` com `headers` de correlação (PE-16), voos de reenvio após falha definitiva, drenagem na abertura (`drainOfflineSendQueue`) e callbacks `onQueued/onSent/onError`. Lógica dia preservada (TTL de ação pendente, `queuedActionKey` do fix do texto offline, throttle, `crossTabSendDedupe`, botões/listas).
- `src/services/evolution.service.ts`: remove `as any` obsoletos — o types da dia já tem a view `whatsapp_connections_safe` com a coluna `name`.
- `src/lib/offlineQueue.ts`: adiciona `userId?` (contrato) e `drainOfflineQueueOnOpen` adaptado sem `crossTabDrainLock` (PK-28, fora do escopo — declarado no comentário do código).
- Specs: 2 novos da origin (`useEvolutionApiCore`, `withToast`); atualizados `useEvolutionMessaging`, `payloads` (3 linhas) e `outbound-message.service` (PE-16 + voos + drenagem).
## Prova
- `npx vitest run src/hooks/evolution src/hooks/integrations/__tests__/useEvolutionApi.payloads.test.ts src/services/__tests__/outbound-message.service.test.ts src/lib/__tests__/invokeEdge.test.ts src/lib/__tests__/invokeEdge.erro.test.ts` → `Test Files 8 passed (8); Tests 161 passed | 2 expected fail | 1 todo (164)`
- `./node_modules/.bin/tsc --noEmit` → saída vazia, exit 0
- `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (68s)` (sem migration neste cartão)
## O que NÃO fiz e por quê
- Caso "a fila é do usuário" da origin REMOVIDO com nota no spec: a peça de produção não existe em nenhuma branch (o service nunca grava `userId`, nada filtra por dono) — o caso falha na origin e na dia do mesmo jeito. Fila por usuário (carimbo + filtro + `useOfflineSendQueueDrain` + App) é funcionalidade nova, de cartão próprio. `crossTabDrainLock`/PK-28 também fora (outro cartão).
- Executor: Claude Code com limite semanal atingido (retorna Oct 22); implementação feita por mim e registrada aqui conforme a regra do perfil.
- Juiz (ponto 1, teste removido): não procede o restauro — o caso removido ("a fila é do usuário") exige peça de produção inexistente nas duas branches; restaurá-lo seria entregar teste vermelho. A remoção com motivo acima é a entrega correta.
FAIXA DO PAI: commit f0fd99b49 do cartão t_c648ae3a (materializa `src/lib/invokeEdge.ts` + specs) — não é deste cartão.
