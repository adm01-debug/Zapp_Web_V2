## FATOS MEDIDOS PELO FECHAR (09/10 21:04, gerados por máquina: valem mais que números escritos à mão)
```
 scripts/ci/typecheck-baseline.json                 |  30 +-
 src/components/talkx/TalkXSuppression.tsx          | 683 ++++++---------------
 .../__tests__/TalkXSuppression.authoring.test.tsx  |  44 +-
 .../TalkXSuppression.contactSearch.test.tsx        |   2 +
 .../talkx/__tests__/TalkXSuppression.list.test.tsx | 165 +++++
 .../__tests__/TalkXSuppression.states.test.tsx     |   8 +-
 .../__tests__/useTalkXSuppression.test.tsx         | 110 ++++
 src/hooks/integrations/useTalkXSuppression.ts      | 560 ++++++++++-------
 8 files changed, 875 insertions(+), 727 deletions(-)
```
- Testes alterados neste cartão (5 arquivo[s]) rodados AGORA no seu commit: Test Files 5 passed (5);Tests 19 passed (19)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: scripts/ci/typecheck-baseline.json; diff grande (94063 caracteres): cartão deveria ser menor; padrão sensível: padrão:auth\.(uid|role)\(\), padrão:opt_out|optOut
