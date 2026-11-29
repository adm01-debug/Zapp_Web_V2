## FATOS MEDIDOS PELO FECHAR (15/10 18:10, gerados por máquina: valem mais que números escritos à mão)
```
 .../alerts/EvolutionDisconnectBanner.tsx           |  47 ++--
 .../EvolutionDisconnectBanner.realtime.test.tsx    | 205 ++++++++++++++++
 src/hooks/evolution/useEvolutionApiCore.ts         |   4 +-
 src/hooks/evolution/useEvolutionInstance.ts        |   5 +-
 .../__tests__/useConnectionsManager.b2.test.ts     | 260 +++++++++++++++++++++
 .../useConnectionsManager.novaConexao.test.ts      |   4 +-
 .../inbox/__tests__/useConnectionsRealtime.test.ts | 155 ++++++++++++
 src/hooks/inbox/useConnectionsManager.ts           | 226 +++++++++++++-----
 src/hooks/inbox/useConnectionsRealtime.ts          | 111 +++++++++
 9 files changed, 942 insertions(+), 75 deletions(-)
```
- Testes alterados neste cartão (4 arquivo[s]) rodados AGORA no seu commit: Test Files 4 passed (4);Tests 37 passed | 1 todo (38)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — padrão sensível: padrão:\.delete\(\)|\bDELET, padrão:verifyHmac|signature
