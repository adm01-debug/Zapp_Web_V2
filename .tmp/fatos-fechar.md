## FATOS MEDIDOS PELO FECHAR (10/10 10:59, gerados por máquina: valem mais que números escritos à mão)
```
 src/components/talkx/TalkXTemplateActionsMenu.tsx  | 101 ++++++
 src/components/talkx/TalkXTemplateEditor.tsx       | 112 ++++---
 .../talkx/TalkXTemplateStatusControl.tsx           |  94 ++++++
 src/components/talkx/TalkXTemplateTestDialog.tsx   | 183 ++++++++++
 src/components/talkx/TalkXTemplates.tsx            |  96 +++---
 .../talkx/__tests__/TalkXTemplateActions.test.tsx  | 371 +++++++++++++++++++++
 .../__tests__/TalkXTemplateEditor.race.test.tsx    |  14 +-
 .../TalkXTemplates.duplicarAtalho.test.tsx         |  14 +-
 .../__tests__/TalkXTemplates.gallery.test.tsx      |  11 +
 .../talkx/__tests__/TalkXTemplates.states.test.tsx |   5 +
 .../talkx/__tests__/TalkXView.templates.test.tsx   |   4 +
 .../talkx/__tests__/useCampaignEditor.test.tsx     |   4 +-
 .../__tests__/useTalkXTemplates.test.ts            |  10 +-
 .../useTalkXTemplates.testSendError.test.ts        |  92 +++++
 src/hooks/integrations/useTalkXTemplateActions.ts  | 122 +++++++
 src/hooks/integrations/useTalkXTemplates.ts        |  25 +-
 16 files changed, 1163 insertions(+), 95 deletions(-)
```
- Testes alterados neste cartão (9 arquivo[s]) rodados AGORA no seu commit: Test Files 9 passed (9);Tests 145 passed | 2 expected fail (147)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (82643 caracteres): cartão deveria ser menor; padrão sensível: padrão:requireRole|isAdmin|
