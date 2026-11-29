## FATOS MEDIDOS PELO FECHAR (11/10 12:32, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md                                     |  79 ++-------
 scripts/db-audit/known-violations.json             |  12 +-
 .../chat/__tests__/useMessageFavorites.test.tsx    | 143 ++++++++++++++++
 src/hooks/chat/__tests__/useMessagePins.test.tsx   | 175 +++++++++++++++++++
 src/hooks/chat/__tests__/useRemindMessage.test.tsx |  98 +++++++++++
 src/hooks/chat/__tests__/useReportMessage.test.tsx | 105 ++++++++++++
 src/hooks/chat/useMessageFavorites.ts              | 137 +++++++++++++++
 src/hooks/chat/useMessagePins.ts                   | 188 +++++++++++++++++++++
 src/hooks/chat/useRemindMessage.ts                 |  73 ++++++++
 src/hooks/chat/useReportMessage.ts                 | 129 ++++++++++++++
 10 files changed, 1075 insertions(+), 64 deletions(-)
```
- Testes alterados neste cartão (4 arquivo[s]) rodados AGORA no seu commit: Test Files 4 passed (4);Tests 16 passed (16)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — padrão sensível: padrão:auth\.(uid|role)\(\), padrão:requireRole|isAdmin|, padrão:verifyHmac|signature
