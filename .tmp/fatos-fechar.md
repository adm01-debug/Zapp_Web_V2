## FATOS MEDIDOS PELO FECHAR (11/10 19:10, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md                                     |  34 +-
 src/components/tasks/TasksModule.tsx               |  39 +-
 .../tasks/__tests__/TasksModule.test.tsx           | 139 +++++-
 .../tasks/__tests__/kpiStripTarefas.test.tsx       | 370 ++++++++++++++++
 src/components/tasks/shared/TasksKpiStrip.tsx      | 480 +++++++++++++++++++--
 src/components/tasks/shared/TasksUiContext.tsx     |  42 ++
 src/components/tasks/shared/tasksUi.ts             |  40 ++
 src/hooks/tasks/__tests__/useTasksFilters.test.tsx |   4 +-
 src/hooks/tasks/__tests__/workItemFilters.test.ts  |   2 +-
 src/hooks/tasks/useTasksFilters.ts                 |  12 +
 src/hooks/tasks/workItemAggregates.ts              |  57 ++-
 src/hooks/tasks/workItemFilters.ts                 |  30 +-
 12 files changed, 1185 insertions(+), 64 deletions(-)
```
- Testes alterados neste cartão (4 arquivo[s]) rodados AGORA no seu commit: Test Files 4 passed (4);Tests 78 passed (78)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Passada adversarial do [refazer]: juiz indisponível (não bloqueou)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (74003 caracteres): cartão deveria ser menor; padrão sensível: padrão:verifyHmac|signature
