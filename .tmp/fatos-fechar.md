## FATOS MEDIDOS PELO FECHAR (11/10 19:33, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md                                     |  61 +-
 .../__tests__/WorkItemSheet.naoModal.test.tsx      | 216 +++++++
 .../tasks/__tests__/WorkItemSheet.test.tsx         |  25 +-
 src/components/tasks/shared/ContactAvatar.tsx      |  57 ++
 src/components/tasks/shared/PriorityPill.tsx       |  47 ++
 src/components/tasks/shared/StatusPill.tsx         |  42 ++
 src/components/tasks/shared/WorkItemSheet.tsx      | 637 ++++++++++++++-------
 src/components/tasks/shared/sheet/PainelRodape.tsx | 137 +++++
 .../tasks/shared/sheet/PlanejamentoSection.tsx     | 240 ++++++++
 src/components/tasks/shared/sheet/painel.ts        |  64 +++
 src/components/tasks/shared/sheet/planejamento.ts  |  60 ++
 src/components/tasks/shared/sheet/rodape.ts        |  23 +
 src/hooks/tasks/useMyWorkItems.ts                  |   2 +-
 src/hooks/tasks/workItem.types.ts                  |   2 +
 src/hooks/tasks/workItemFormat.ts                  | 113 ++++
 15 files changed, 1488 insertions(+), 238 deletions(-)
```
- Testes alterados neste cartão (2 arquivo[s]) rodados AGORA no seu commit: Test Files 2 passed (2);Tests 30 passed (30)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Passada adversarial do [refazer]: juiz indisponível (não bloqueou)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (89778 caracteres): cartão deveria ser menor
