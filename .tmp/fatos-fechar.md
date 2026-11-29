## FATOS MEDIDOS PELO FECHAR (11/10 16:01, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md                                     |  46 +-
 src/components/tasks/TasksModule.tsx               |  39 +-
 .../tasks/__tests__/TasksModule.test.tsx           | 139 +++++-
 .../tasks/__tests__/kpiStripTarefas.test.tsx       | 324 ++++++++++++++
 src/components/tasks/shared/TasksKpiStrip.tsx      | 474 +++++++++++++++++++--
 src/components/tasks/shared/TasksUiContext.tsx     |  42 ++
 src/components/tasks/shared/tasksUi.ts             |  40 ++
 src/hooks/tasks/useMyWorkItems.ts                  |   2 +-
 src/hooks/tasks/useTasksFilters.ts                 |  12 +
 src/hooks/tasks/workItem.types.ts                  |  14 +-
 src/hooks/tasks/workItemAggregates.ts              | 151 ++++++-
 src/hooks/tasks/workItemFilters.ts                 |  47 +-
 12 files changed, 1253 insertions(+), 77 deletions(-)
```
- Testes alterados neste cartão (2 arquivo[s]) rodados AGORA no seu commit: Test Files 2 passed (2);Tests 58 passed (58)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (82862 caracteres): cartão deveria ser menor
