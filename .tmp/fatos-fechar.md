## FATOS MEDIDOS PELO FECHAR (11/10 17:48, gerados por máquina: valem mais que números escritos à mão)
```
 .../tasks/__tests__/TasksModule.test.tsx           |  84 +++++-
 .../__tests__/barraCapturaDisposicao.test.tsx      |  80 +++++
 .../tasks/__tests__/barraFiltros.test.tsx          | 285 +++++++++++++++++
 src/components/tasks/__tests__/cardAcoes.test.tsx  |   6 +-
 .../tasks/__tests__/taskComponents.test.tsx        |  49 +--
 src/components/tasks/shared/ContactAvatar.tsx      |  57 ++++
 src/components/tasks/shared/ContactCombobox.tsx    |  23 ++
 src/components/tasks/shared/DateLabel.tsx          |  66 ++++
 src/components/tasks/shared/ModeSwitcher.tsx       |  25 +-
 src/components/tasks/shared/PriorityPill.tsx       |  47 +++
 src/components/tasks/shared/QuickAdd.tsx           |  70 +++--
 src/components/tasks/shared/StatusPill.tsx         |  42 +++
 src/components/tasks/shared/TaskCheckbox.tsx       |  54 ++++
 src/components/tasks/shared/TasksFilterBar.tsx     | 336 ++++++++++++++++-----
 src/components/tasks/shared/TasksHeaderMenu.tsx    |  98 ++++++
 src/components/tasks/shared/TasksUiContext.tsx     |  42 +++
 src/components/tasks/shared/tasksUi.ts             |  40 +++
 src/hooks/tasks/__tests__/useMyWorkItems.test.tsx  |  26 ++
 src/hooks/tasks/__tests__/useTasksFilters.test.tsx |  20 +-
 .../tasks/__tests__/workItemAggregates.test.ts     |  62 ++++
 src/hooks/tasks/__tests__/workItemColumns.test.ts  |  26 ++
 src/hooks/tasks/__tests__/workItemFilters.test.ts  |  37 ++-
 src/hooks/tasks/useMyWorkItems.ts                  |   2 +-
 src/hooks/tasks/useTasksFilters.ts                 |  11 +-
 src/hooks/tasks/workItem.types.ts                  |  14 +-
 src/hooks/tasks/workItemAggregates.ts              |  48 ++-
 src/hooks/tasks/workItemFilters.ts                 |  55 +++-
 src/hooks/tasks/workItemFormat.ts                  | 113 +++++++
 src/hooks/tasks/workItemPresets.ts                 | 113 +++++++
 34 files changed, 1921 insertions(+), 195 deletions(-)
```
- Testes alterados neste cartão (12 arquivo[s]) rodados AGORA no seu commit: Test Files 12 passed (12);Tests 212 passed (212)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (131697 caracteres): cartão deveria ser menor
