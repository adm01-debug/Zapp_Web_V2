## FATOS MEDIDOS PELO FECHAR (13/10 21:59, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md                                     |  27 --
 src/components/tasks/TasksModule.tsx               |  44 ++-
 .../tasks/__tests__/NewTaskDialog.destino.test.tsx |  30 +-
 .../__tests__/NewTaskDialog.integracao.test.tsx    | 271 ++++++++++++++++
 .../tasks/__tests__/TasksModule.test.tsx           |  45 ++-
 .../__tests__/WorkItemSheet.integracao.test.tsx    | 199 ++++++++++++
 .../tasks/__tests__/WorkItemSheet.test.tsx         |  10 +-
 src/components/tasks/__tests__/cardAcoes.test.tsx  |   6 +-
 .../tasks/__tests__/movimentoEContraste.test.tsx   |  10 +-
 .../__tests__/primitivosCompartilhados.test.tsx    |   7 +-
 src/components/tasks/shared/NewTaskDialog.tsx      | 346 +++++++++++++++++++--
 src/components/tasks/shared/PriorityChip.tsx       |  17 +-
 src/components/tasks/shared/PriorityPill.tsx       |  14 +-
 src/components/tasks/shared/QuickAdd.tsx           |  24 +-
 src/components/tasks/shared/TasksHeaderMenu.tsx    |  98 ++++++
 src/components/tasks/shared/WorkItemSheet.tsx      | 238 +++++++++++---
 .../tasks/shared/new-task/CoerenciaLembrete.tsx    | 141 +++++++++
 src/components/tasks/shared/new-task/InfoBox.tsx   |  26 ++
 .../tasks/shared/new-task/NewTaskFooter.tsx        |  46 +++
 .../tasks/shared/new-task/PrazoField.tsx           | 117 +++++++
 .../tasks/shared/new-task/PrioritySegment.tsx      |  74 +++++
 .../tasks/shared/new-task/RemindField.tsx          | 123 ++++++++
 .../tasks/shared/new-task/TaskPreview.tsx          |  76 +++++
 .../tasks/shared/new-task/TaskTitleField.tsx       |  60 ++++
 .../tasks/shared/new-task/rascunhoDaCaptura.ts     |  32 ++
 src/components/tasks/shared/sheet/PainelRodape.tsx | 137 ++++++++
 src/components/tasks/shared/sheet/painel.ts        |  64 ++++
 src/components/tasks/shared/sheet/rodape.ts        |  23 ++
 src/test/mocks/tarefas.ts                          |   2 +-
 29 files changed, 2183 insertions(+), 124 deletions(-)
```
- Testes alterados neste cartão (8 arquivo[s]) rodados AGORA no seu commit: Test Files 8 passed (8);Tests 140 passed (140)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (115105 caracteres): cartão deveria ser menor
