- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 114s;OK lint 6s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (16/10 12:33, gerados por máquina: valem mais que números escritos à mão)
```
 .../tasks/__tests__/quadroAgruparPorPrazo.test.tsx | 198 +++++++++++++++++++++
 src/components/tasks/board/BoardDueColumn.tsx      |  76 ++++++++
 src/components/tasks/board/TasksBoardMode.tsx      | 167 +++++++++++++----
 3 files changed, 404 insertions(+), 37 deletions(-)
```
- Testes alterados neste cartão (1 arquivo[s]) rodados AGORA no seu commit: Test Files 1 passed (1);Tests 8 passed (8)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: integrar — sem risco detectado

Especialista: iris

# Etapa 102 — alternador "Agrupar por: Estado | Prazo" no Quadro (opcional, D1)

## O que mudou e por quê

- `src/components/tasks/board/TasksBoardMode.tsx`
  - `:44` tipo `BoardGroupMode = 'estado' | 'prazo'`; `:56` `lerAgrupamentoSalvo()` lê a
    preferência `tasks-board-group` (mesmo padrão do `tasks-mode` do módulo) e qualquer
    valor que não seja `prazo` cai em `estado`; `:104` estado + `:108` `trocarAgrupamento`
    grava a escolha no clique e devolve a faixa à 1ª coluna (sem `useEffect`, sem setState
    em efeito).
  - `:296` a barra ganha o grupo `Agrupar por:` com os dois botões (`board-group-estado` /
    `board-group-prazo`, `aria-pressed` no ativo, `role="group"` com rótulo); `:313` o
    "Concluídas" (etapa 093, coluna do agrupamento por ESTADO) só aparece em Estado —
    no prazo ele seria controle morto, porque a coluna por prazo já traz as concluídas
    de 7 dias.
  - `:117` a lista do recorte por prazo sai da MESMA lista do Quadro (`byStatusFull ??
    byStatus`, sem consulta nova — B13); `:121` `boardDueColumns` (etapa 101) monta as
    colunas; `:123`/`:277`/`:348`/`:437` a faixa de navegação, os rótulos e os dots passam
    a usar os rótulos do recorte ativo (5 por estado, 4 por prazo); `:387` o trilho
    renderiza as colunas por prazo em vez das colunas por estado.
  - `:328` dica visível (`board-due-hint`) quando o agrupamento é por prazo: o arrasto
    está desligado e o caminho para mover é o menu do cartão.
- `src/components/tasks/board/BoardDueColumn.tsx` (novo, `:27`): coluna do recorte por
  prazo — mesma moldura do `BoardColumn` (cabeçalho sticky com o rótulo, a política como
  subtítulo e o contador; coluna `min-w-[200px]`, raio 14) e o MESMO `WorkItemCard`
  (primitivo de `src/components/tasks/shared/`), sem `Droppable`/`Draggable` — nenhuma
  alça de arrasto. Rótulo e política vêm de `BOARD_DUE_COLUMNS` (fonte única da etapa
  101), o componente não escreve texto de coluna solto. `:48` carregando usa o
  `BoardColumnSkeleton` (etapa 53) e `:50` o vazio por coluna (`board-due-empty`) mostra
  a política da coluna.
- `src/components/tasks/__tests__/quadroAgruparPorPrazo.test.tsx` (novo): a prova pela
  tela real (`TasksBoardMode` → `BoardDueColumn` → `WorkItemCard`); nenhum mock devolve
  resposta.

Elementos da tabela do plano (2026-10-11): linha **361** (etapa 102 — alternador
persistido, arrasto desabilitado com dica), linha **191** (D1 — padrão por estado,
"Agrupar por prazo" como alternância opcional e somente leitura), linha **95** (análise
da imagem 03 × 05: colunas por prazo Atrasadas / Para hoje / Fazendo / Concluídas) e
linha **557** (T26). Seção 3 do plano (análise das imagens, D1) conferida: a imagem 03 é
o recorte por prazo (somente leitura) e a 05 continua sendo o padrão.

## Comportamentos que o diff mexeu — e a conferência de cada um

- Colunas por estado: continuam sendo `colunasVisiveis.map` no ramo `else` do trilho
  (`:407`), com DnD, limite de Fazendo, tremor de coluna cheia e captura na Caixa de
  entrada — nenhuma linha do bloco do `BoardColumn` mudou (só a condição em volta).
- Toggle "Concluídas" (etapa 093): mesmo `data-testid`, mesmo `aria-pressed`, mesmo
  realce; saiu a duplicação da classe (agora `classeDoBotao`, `:50`), que é a mesma string
  — a prova da etapa 093 continua verde (`quadroCapturaConcluidoToggleVazios.test.tsx`).
- Dots/faixa estreita: os 5 dots seguem no agrupamento por estado; no prazo são 4, com o
  `aria-label` do rótulo certo (`:437`).
- Carregando: os dois agrupamentos mostram esqueleto, nunca o vazio (prova abaixo).

## Testes próprios (8 casos)

1. `nasce no agrupamento por ESTADO: o botão certo marcado e as 5 colunas por estado`
2. `"Prazo" troca o trilho pelas 4 colunas da imagem 03, na ordem, e "Estado" volta`
3. `no agrupamento por prazo o arrasto não existe e a dica explica por quê`
4. `a escolha é persistida e um valor salvo que não é "prazo" cai em Estado`
5. `o "Concluídas" (coluna do agrupamento por estado) não fica como controle morto no prazo`
6. `"Estado" e "Prazo" saem com alvo de 40 px nas duas medidas`
7. `Atrasadas / Para hoje / Fazendo / Concluídas recebem o que é delas — e só isso`
8. `carregando: as colunas por prazo mostram o esqueleto (etapa 53), não o vazio`

## Prova

- `npx vitest run src/components/tasks/__tests__/quadroAgruparPorPrazo.test.tsx`
  → Test Files 1 passed (1) | Tests 8 passed (8)
- regressão da área: `npx vitest run src/components/tasks`
  → Test Files 35 passed (35) | Tests 373 passed | 1 todo (374)
- `zapp-verify . --rapido` → `EXIT=0`; `OK db_guard · OK tipos (192s) · OK lint · OK
  migrations`; `VERIFY: VERDE SEM BANCO (202s)` — rodado NO commit `4032cdf0db` (o que
  está na branch), depois do enxugamento do diff. O banco local não entra porque a
  tarefa não pede migration; a primeira rodada (mesmo comando, antes do enxugamento)
  também terminou verde.

## O que NÃO fiz (e por quê)

- Não toquei `src/hooks/tasks/workItemBoardGroups.ts` (etapa 101, já na base): o recorte
  é consumido, não reescrito.
- Sem migration, sem Edge Function, sem dependência nova.
- O estado de ERRO do módulo continua onde já estava (a barra de erro do `TasksModule`);
  no recorte por prazo o erro aparece uma vez, não por coluna.