- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 35s;OK lint 12s;OK migrations 1s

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

Especialista: workertestes

FAIXA DO PAI: commits `643058f05a`, `88cb7aa842`, `18362adda5` do cartão t_1167fa81 e `2adb598f23..46c2ce9fb8` (9) do cartão t_89737991 — NÃO são deste cartão. Meu commit próprio é `cb3559b24a` e toca só os 2 arquivos de teste.

CORTE PARA O TETO: os testes que vieram nessa faixa (`newTaskDialog`, `NewTaskDialog.previa/rodape/responsivoEQuickAdd/criacao`, `cabecalhoNovaTarefa`, `WorkItemSheet.rodape/naoModal`) saíram do branch no commit `chore` seguinte: são produto dos pais e não cabiam no teto de 90k do fechar. Nenhum teste que já estava na branch do dia foi removido; os testes dos pais chegam pelos branches deles (ambos com JSON na fila do integrador).

## Arquivos que o diff vs `dia/2026-10-13` toca (29 no total) e de quem são
- **Meu (commit `cb3559b24a`, ajuste de cabeçalho em `a998137d88`):**
  - `src/components/tasks/__tests__/NewTaskDialog.integracao.test.tsx`
  - `src/components/tasks/__tests__/WorkItemSheet.integracao.test.tsx`
- **Faixa do t_1167fa81 (painel — commits `643058f05a`, `88cb7aa842`, `18362adda5`):**
  - `src/components/tasks/shared/WorkItemSheet.tsx` (M)
  - `src/components/tasks/__tests__/WorkItemSheet.test.tsx` (M)
  - `src/components/tasks/shared/sheet/PainelRodape.tsx` (A)
  - `src/components/tasks/shared/sheet/painel.ts` (A)
  - `src/components/tasks/shared/sheet/rodape.ts` (A)
- **Faixa do t_89737991 (modal Nova tarefa — commits `2adb598f23..46c2ce9fb8`):**
  - `src/components/tasks/TasksModule.tsx` (M)
  - `src/components/tasks/shared/NewTaskDialog.tsx` (M)
  - `src/components/tasks/shared/PriorityChip.tsx` (M)
  - `src/components/tasks/shared/PriorityPill.tsx` (M)
  - `src/components/tasks/shared/QuickAdd.tsx` (M)
  - `src/components/tasks/shared/TasksHeaderMenu.tsx` (A)
  - `src/components/tasks/shared/new-task/CoerenciaLembrete.tsx` (A)
  - `src/components/tasks/shared/new-task/InfoBox.tsx` (A)
  - `src/components/tasks/shared/new-task/NewTaskFooter.tsx` (A)
  - `src/components/tasks/shared/new-task/PrazoField.tsx` (A)
  - `src/components/tasks/shared/new-task/PrioritySegment.tsx` (A)
  - `src/components/tasks/shared/new-task/RemindField.tsx` (A)
  - `src/components/tasks/shared/new-task/TaskPreview.tsx` (A)
  - `src/components/tasks/shared/new-task/TaskTitleField.tsx` (A)
  - `src/components/tasks/shared/new-task/rascunhoDaCaptura.ts` (A)
  - `src/components/tasks/__tests__/NewTaskDialog.destino.test.tsx` (M)
  - `src/components/tasks/__tests__/TasksModule.test.tsx` (M)
  - `src/components/tasks/__tests__/cardAcoes.test.tsx` (M)
  - `src/components/tasks/__tests__/movimentoEContraste.test.tsx` (M)
  - `src/components/tasks/__tests__/primitivosCompartilhados.test.tsx` (M)
  - `src/test/mocks/tarefas.ts` (M)
- **`.tmp/relato.md` (D no diff):** a branch do dia versionou esse arquivo por engano; aqui ele é ignorado pelo `.gitignore`, então o diff vs dia aparece como deleção. Não é arquivo de produto.
- O meu commit `93d5f2bf48` (chore) só REMOVE os 8 testes dos pais (`NewTaskDialog.criacao/previa/rodape/responsivoEQuickAdd.test.tsx`, `WorkItemSheet.naoModal/rodape.test.tsx`, `cabecalhoNovaTarefa.test.tsx`, `newTaskDialog.test.tsx`), que existem no diff DENTRO da faixa mas não aparecem no diff vs dia (nunca estiveram na branch do dia). Vêm nos branches dos pais.

## O que mudou e por quê
- `src/components/tasks/__tests__/WorkItemSheet.integracao.test.tsx` (novo): etapas 150 e 151 do painel "Detalhes da tarefa".
- `src/components/tasks/__tests__/NewTaskDialog.integracao.test.tsx` (novo): etapas 172 e 173 do modal "Nova tarefa".
- Nenhuma linha de produção mudou no meu commit (só `src/components/tasks/__tests__/`, o que o cartão permite). A produção que os testes exercitam veio na faixa dos pais (seção acima).

## Etapa por etapa (linha da tabela do plano) e o que já existia
- **150 — Testes do painel** (plano, linha 423; imagem 03, seção 3.3): campos, motivo obrigatório, validações de lembrete, Concluir, Salvar, estado de edição, descartar e Ctrl+Enter. Campos (132–136), validações de lembrete (137–140) e Concluir/Salvar/edição/descartar/Ctrl+Enter (141–144) já tinham prova nos testes dos cartões das etapas anteriores (que vêm com os branches deles): não reescrevi. **Faltava o caminho de SUCESSO do motivo**: trocar para "Aguardando" → salvar vazio dá erro → digitar o motivo → Ctrl+Enter entrega estado + motivo — é o que o teste novo prova (o teste de 135 só provava a recusa).
- **151 — Acessibilidade do painel** (linha 424): foco, teclado e bottom sheet. O foco/teclado/ordem de tab de 144 já tem prova própria (não reescrevi). **Faltava** a régua de acessibilidade (axe) do bottom sheet e a prova de que a tela de trás sai da árvore enquanto ele está aberto — no teste novo.
- **172 — Testes do modal** (linha 452; imagem 04, seção 3.4): campos, presets, coerência prazo × lembrete, prévia, criar, cancelar, descarte, teclado e pré-preenchimento. Prévia/criar/cancelar/descarte/teclado já tinham prova nos testes dos pais, e a coerência já tinha prova unitária da função (`workItemPresets.test.tsx`). **Faltava a coerência prazo × lembrete RENDERIZADA no modal** (verde `ok`, âmbar `after_due` e `no_due`, vermelho `in_past`, e o botão "Ajustar" corrigindo o campo de verdade), o pré-preenchimento por `defaultDueDate`/`defaultRemindAt` e o INSERT levando `remind_at` junto do `due_date`.
- **173 — Acessibilidade do modal** (linha 453): axe, foco preso, retorno do foco, anúncio e movimento reduzido. O axe já rodava no estado padrão; o teste novo roda o axe com a coerência visível, prova o nome/descrição acessíveis (anúncio), a entrada do foco e o cerco da tela de trás, e que a única transição do modal está sob `motion-safe:`.

## Prova (vermelho antes → verde depois, por mutação da produção)
- Mutação A (tirei o guarda `motivoObrigatorio` do `WorkItemSheet.tsx`): `Unable to find an element by: [data-testid="sheet-motivo-erro"]` → `Tests 1 failed`. Restaurado: verde.
- Mutação B (`criar()` do `NewTaskDialog.tsx` sem `remindAt`): `expected { "remind_at": "2030-01-01T16:00:00.000Z" } ... "remind_at": null` → `Tests 1 failed`. Restaurado: verde.
- Mutação C (`checkRemindCoherence` sempre `ok`): `172: lembrete depois do prazo vira âmbar...` → `Tests 1 failed`. Restaurado: verde.
- Verde: `npx vitest run src/components/tasks src/hooks/tasks` → `Test Files 45 passed (45); Tests 558 passed | 1 todo (559)`.

## Verificação do produto (zapp-verify . --rapido)
- `zapp-verify . --rapido` → `OK db_guard 0s` / `OK tipos 468s` / `OK lint 9s` / `OK migrations 3s` / `AVISO banco_local NÃO VERIFICADO: sem nome de conjunto` / `VERIFY: VERDE SEM BANCO (480s)`, RC=0.
- (o `bun install` rodou antes desta verificação: o typecheck local não existia no workspace recém-criado.)

## O que NÃO fiz e por quê
- **Não** inventei prova de "foco preso por Tab" nem de "retorno do foco" para as partes Radix (modal e bottom sheet): o jsdom não roda o Tab nativo e o `FocusScope` do Radix não puxa o foco de volta nem devolve o foco ao gatilho ali (medido: focar os guardas de borda não retorna; fechar → `activeElement` = `BODY`). Provei o que é observável e é o que o cerco garante: o foco entra no diálogo/painel, o resto da tela inteira fica sob `aria-hidden` e os 2 guardas de foco estão montados. O retorno do foco do PAINEL é do projeto, não do Radix, e tem prova própria no teste de 144 (branch do pai).
- **Não** trouxe dois commits da faixa do t_1167fa81 (`fa077a6bf8` "traz a faixa dos pais" e `a697ecaa4e` "painel/Planejamento"): a minha base (`dia/2026-10-13`) já traz esse conteúdo por outro caminho (`8237bfed1b`, `d00cdf48e4`) e o cherry-pick deles só conflitava (add/add em `PriorityPill`, `TaskCheckbox`, `primitivosCompartilhados`, `WorkItemSheet`), sem acrescentar comportamento novo.
- **Não** mexi em teste que já estava na branch do dia, não usei `skip`, não criei `todo`, não usei dado real nem chave de produção.

## Achado fora do escopo (vira comentário, não correção)
- `useMyWorkItems.ts` valida `remind_in_past` contra o **relógio real** (`assertRemindNotInPast(input.remindAt)` sem `now`), enquanto o modal desenha a coerência com o `now` que recebe por prop. Por isso os testes novos ancoram o `now` em 01/01/2030: com `now` no passado real o INSERT legítimo é recusado pelo hook.
