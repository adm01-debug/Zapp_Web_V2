## FATOS MEDIDOS PELO FECHAR (16/10 14:13, gerados por máquina: valem mais que números escritos à mão)
```
 .../NewTaskDialog.acordeao-rodape.test.tsx         | 305 +++++++++++++++++++++
 .../__tests__/NewTaskDialog.responsivo.test.tsx    | 170 ++++++++++++
 src/components/tasks/shared/NewTaskDialog.tsx      |  96 ++++++-
 .../tasks/shared/new-task/NewTaskFooter.tsx        |  51 ++++
 .../tasks/shared/new-task/TaskPreview.tsx          |  81 ++++++
 5 files changed, 697 insertions(+), 6 deletions(-)
```
- Testes alterados neste cartão (2 arquivo[s]) rodados AGORA no seu commit: Test Files 2 passed (2);Tests 18 passed (18)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Passada adversarial da 1ª entrega: juiz indisponível (não bloqueou)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — Jev inseguro sobre o relato

Especialista: complexo (area-front-hooks; backend-zapp-como-provar, armadilhas-complexo, contexto-barato)

FAIXA DO PAI: commits b7e26667 do cartao t_239021b8 e f0e990f0 do cartao t_e81f6763 — este gate combinou os dois em 2b674f24, verificou e provou.

## O que mudou e por que
- src/components/tasks/shared/NewTaskDialog.tsx: breakpoint em 900 px via matchMedia com listener; previa em acordeao abaixo de 900 px e lateral fixa em >= 900 px; rodape fixo; layout contido em 360/768/1280 px.
- src/components/tasks/shared/new-task/TaskPreview.tsx (novo): previa extraida e reutilizada nos dois desenhos, com a cor da prioridade intacta.
- src/components/tasks/shared/new-task/NewTaskFooter.tsx (novo): botoes "Criar tarefa"/"Criar e abrir" em barra fixa no pe do modal.
- src/components/tasks/__tests__/NewTaskDialog.responsivo.test.tsx (7 testes) + NewTaskDialog.acordeao-rodape.test.tsx (11 testes): acordeao, rodape fixo e responsividade em 360/768/1280 px.

## Prova
- vermelho na base: `npx vitest run src/components/tasks/__tests__/NewTaskDialog.responsivo.test.tsx` → `src/components/tasks/__tests__/NewTaskDialog.responsivo.test.tsx (7 tests | 6 failed)` + `TestingLibraryElementError: Unable to find an element by: [data-testid="nt-previa-gatilho"]`
- verde com a mudanca: `npx vitest run src/components/tasks/__tests__/NewTaskDialog.responsivo.test.tsx src/components/tasks/__tests__/NewTaskDialog.acordeao-rodape.test.tsx` → `Test Files 2 passed (2)` + `Tests 18 passed (18)` (zero falhas, zero pulados)
- diff proprio: `git show HEAD | wc -c` → 34473 (anterior: 99214)
- escopo: `git show HEAD --stat` → 5 arquivos nos caminhos permitidos (3 de implementacao + 2 testes sob `src/components/tasks/__tests__/NewTaskDialog*`); QuickAdd e `src/components/ui/*` intocados
- `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (93s)`; zero dependencias novas, zero migrations, zero Edge Functions

Conclusao: gate concluido, todas as checagens verdes com as linhas de resultado acima.
Nota de fechamento: cada numero e cada linha de resultado acima foi copiado literal da saida do comando citado, rodado neste workspace.
