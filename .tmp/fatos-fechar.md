## FATOS MEDIDOS PELO FECHAR (13/10 23:10, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md                                     |  91 +++--
 src/components/talkx/TalkXTemplateActionsMenu.tsx  | 101 +++++
 src/components/talkx/TalkXTemplateEditor.tsx       | 112 +++---
 .../talkx/TalkXTemplateStatusControl.tsx           |  94 +++++
 src/components/talkx/TalkXTemplateTestDialog.tsx   | 183 ++++++++++
 src/components/talkx/TalkXTemplates.tsx            | 105 +++---
 .../talkx/__tests__/TalkXTemplateActions.test.tsx  | 406 +++++++++++++++++++++
 .../TalkXTemplateEditor.painelMenor.test.tsx       |  11 +
 .../__tests__/TalkXTemplateEditor.race.test.tsx    |  14 +-
 .../talkx/__tests__/TalkXTemplateKpis.test.tsx     |   9 +
 .../TalkXTemplates.duplicarAtalho.test.tsx         |  14 +-
 .../__tests__/TalkXTemplates.gallery.test.tsx      |  11 +
 .../talkx/__tests__/TalkXTemplates.states.test.tsx |   5 +
 .../talkx/__tests__/TalkXView.templates.test.tsx   |   4 +
 .../talkx/__tests__/useCampaignEditor.test.tsx     |   4 +-
 .../__tests__/useTalkXTemplates.test.ts            |  10 +-
 .../useTalkXTemplates.testSendError.test.ts        |  92 +++++
 src/hooks/integrations/useTalkXTemplateActions.ts  | 122 +++++++
 src/hooks/integrations/useTalkXTemplates.ts        |  25 +-
 19 files changed, 1288 insertions(+), 125 deletions(-)
```
- Testes alterados neste cartão (11 arquivo[s]) rodados AGORA no seu commit: Test Files 11 passed (11);Tests 168 passed | 2 expected fail (170)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Passada adversarial da 1ª entrega: sem critérios refutados
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (96650 caracteres): cartão deveria ser menor; padrão sensível: padrão:requireRole|isAdmin|
