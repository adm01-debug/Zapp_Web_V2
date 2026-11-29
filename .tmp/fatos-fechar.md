## FATOS MEDIDOS PELO FECHAR (09/10 04:41, gerados por máquina: valem mais que números escritos à mão)
```
 src/components/talkx/TalkXSuppression.tsx          | 334 +++++++++++---------
 .../TalkXPaginacao.tamanhoPagina.test.tsx          |  33 +-
 .../__tests__/TalkXSuppression.authoring.test.tsx  |  44 ++-
 .../TalkXSuppression.contactSearch.test.tsx        |   2 +
 .../talkx/__tests__/TalkXSuppression.list.test.tsx | 165 ++++++++++
 .../__tests__/TalkXSuppression.states.test.tsx     |   8 +-
 .../kit/__tests__/talkxStates.matrix.test.tsx      |   4 +
 src/hooks/integrations/useTalkXSuppression.ts      | 348 ++++++++++++++++++---
 8 files changed, 722 insertions(+), 216 deletions(-)
```
- Testes alterados neste cartão (6 arquivo[s]) rodados AGORA no seu commit: Test Files 6 passed (6);Tests 59 passed (59)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — padrão sensível: padrão:\.delete\(\)|\bDELET, padrão:auth\.(uid|role)\(\), padrão:opt_out|optOut
