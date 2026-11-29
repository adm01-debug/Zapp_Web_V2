## FATOS MEDIDOS PELO FECHAR (14/10 09:19, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md                                     |  76 +++--
 src/components/tasks/TasksModule.tsx               |  44 ++-
 .../tasks/__tests__/NewTaskDialog.destino.test.tsx |  86 ++++-
 .../tasks/__tests__/NewTaskDialog.rodape.test.tsx  | 164 ++++++++++
 .../tasks/__tests__/TasksModule.test.tsx           |  45 ++-
 src/components/tasks/__tests__/cardAcoes.test.tsx  |   6 +-
 .../tasks/__tests__/movimentoEContraste.test.tsx   |  10 +-
 .../__tests__/primitivosCompartilhados.test.tsx    |   7 +-
 src/components/tasks/shared/NewTaskDialog.tsx      | 358 +++++++++++++++++++--
 src/components/tasks/shared/PriorityChip.tsx       |  21 +-
 src/components/tasks/shared/PriorityPill.tsx       |  18 +-
 src/components/tasks/shared/QuickAdd.tsx           |  25 +-
 src/components/tasks/shared/TasksHeaderMenu.tsx    |  98 ++++++
 .../tasks/shared/new-task/CoerenciaLembrete.tsx    | 141 ++++++++
 src/components/tasks/shared/new-task/InfoBox.tsx   |  26 ++
 .../tasks/shared/new-task/NewTaskFooter.tsx        |  46 +++
 .../tasks/shared/new-task/PrazoField.tsx           | 117 +++++++
 .../tasks/shared/new-task/PrioritySegment.tsx      |  74 +++++
 .../tasks/shared/new-task/RemindField.tsx          | 123 +++++++
 .../tasks/shared/new-task/TaskPreview.tsx          |  76 +++++
 .../tasks/shared/new-task/TaskTitleField.tsx       |  60 ++++
 .../tasks/shared/new-task/rascunhoDaCaptura.ts     |  45 +++
 src/test/mocks/tarefas.ts                          |   2 +-
 23 files changed, 1589 insertions(+), 79 deletions(-)
```
- Testes alterados neste cartão (6 arquivo[s]) rodados AGORA no seu commit: Test Files 6 passed (6);Tests 108 passed (108)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (90528 caracteres): cartão deveria ser menor
