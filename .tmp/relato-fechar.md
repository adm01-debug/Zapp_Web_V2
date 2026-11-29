- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 343s;OK lint 426s;OK migrations 2s

## FATOS MEDIDOS PELO FECHAR (16/10 12:14, gerados por máquina: valem mais que números escritos à mão)
```
 .../tasks/__tests__/TasksBoardMode.a11y.test.tsx   |  55 ++--
 .../tasks/__tests__/contratosVisiveis.test.tsx     |   9 +-
 .../__tests__/etapa100FaixaCompactaAbasD3.test.tsx | 236 ++++++++++++++++
 .../quadroArrastarTecladoRolagem.test.tsx          |  17 +-
 .../quadroEtapa104TestesDoQuadro.test.tsx          | 248 ++++++++++++++++
 .../quadroEtapa105ArrastarResolveDragEnd.test.tsx  | 230 +++++++++++++++
 .../__tests__/quadroLarguraFocoContraste.test.tsx  |  60 ++--
 .../tasks/__tests__/quadroResponsivoAbas.test.tsx  | 311 +++++++++++++++++++++
 .../tasks/__tests__/taskComponents.test.tsx        |   6 +-
 src/components/tasks/board/BoardColumn.tsx         |  24 +-
 src/components/tasks/board/TasksBoardMode.tsx      | 167 +++++------
 11 files changed, 1209 insertions(+), 154 deletions(-)
```
- Testes alterados neste cartão (9 arquivo[s]) rodados AGORA no seu commit: Test Files 9 passed (9);Tests 81 passed | 2 todo (83)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (78170 caracteres): cartão deveria ser menor; padrão sensível: padrão:\bDROP\b

Especialista: worker (testes) (area-testes-do-produto)

## O que mudou e por quê

Duas etapas do bloco E do plano (`docs/plans/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md`),
que são cartões de TESTE: 104 (linha 363) e 105 (linha 364). Só arquivos de teste entraram no
commit deste cartão.

- `src/components/tasks/__tests__/quadroEtapa104TestesDoQuadro.test.tsx` (novo) — Etapa 104:
  "Subtítulos, 3/3 e rodapé, tag Atrasada, chip de espera, capturar, menu da coluna e recolher".
  Conferi o código ATUAL antes de escrever: subtítulos (linha 138 do plano), 3/3/barra/rodapé
  (linha 139), capturar (146) e menu/recolher (147/149) JÁ tinham prova — citei no relato, não
  reescrevi. O que só existia sem prova (ou com prova de outra camada) virou caso aqui:
  - LINHA 142 do plano (**tag "Atrasada" com prazo em vermelho**, etapa 086): nenhum teste do
    repositório lia o cartão com prazo vencido. Agora: prazo vencido mostra o texto `Atrasada …`
    com o ícone de alerta, na tinta de TEXTO `--destructive-text` (não o preenchimento) e com o
    `title` do prazo; prazo futuro NÃO ganha a tag; item concluído com prazo vencido não mostra
    a tag (o cartão do Concluído não leva prazo).
  - LINHA 145 (**"Aguardando: ponto âmbar + motivo"**, etapa 089): só havia "o motivo aparece"
    no modo lista (`WorkItemCard.test.tsx`). Agora, no Quadro: o chip do cartão em Aguardando
    traz o motivo, na tinta de aviso `--warning-text`, com o motivo `truncate`, dentro do cartão
    da coluna Aguardando; sem motivo não há chip; com prazo vencido o prazo vermelho convive no
    MESMO cartão.
  - LINHAS 138/139 pelo trilho: os cinco subtítulos literais no cabeçalho e a política longa
    FORA do cabeçalho; `3/3`, `role=progressbar` (aria-valuemax 3 / aria-valuenow 3) e o rodapé
    "Seu limite é de 3 tarefas em execução." vindo do Quadro inteiro.
  - LINHA 147 (**menu da coluna**): o ⓘ da política só tinha teste de área de toque
    (`BoardColumn.politica-coluna.test.tsx`). Aqui o hover/touch no ⓘ REVELA a política longa
    daquela coluna, e a política certa da coluna certa.
- `src/components/tasks/__tests__/quadroEtapa105ArrastarResolveDragEnd.test.tsx` (novo) — Etapa 105:
  "Atualizar `resolveDragEnd`, limite cheio e motivo obrigatório".
  - **"Atualizar `resolveDragEnd`"**: o parâmetro novo do índice (`fullByStatus` / `indiceDeDestino`,
    #423) não era citado por NENHUM teste do repositório. Agora há tabela de `indiceDeDestino`
    (vizinho visível antes do k-ésimo, solta depois do último = anexa no fim da coluna completa,
    coluna visível vazia, vizinho que não está na completa) e a prova de que o índice traduzido
    chega ao `onMove` — inclusive pela tela do Quadro, com o mock do dnd.
  - Caminho `null` (arrasto cancelado / id fora das colunas) e transição proibida
    (`invalid_transition`: "Cancelado" e "Fazendo → Caixa de entrada"), que também não tinham prova.
  - **Motivo obrigatório pelo caminho do ARRASTO** (o que existia provava pelo teclado, etapa 097):
    soltar vindo de "A fazer" em "Aguardando" sem motivo pede o motivo e NÃO escreve.
  - **Limite cheio** e teclado/a11y: já cobertos por
    `board/__tests__/resolveDragEnd.limites.test.ts` (E23), `BoardColumn.subtitulo-limite.test.tsx`
    (etapa 083), `quadroArrastarTecladoRolagem.test.tsx` (097) e `TasksBoardMode.a11y.test.tsx`;
    citei e não reescrevi.

## FAIXA DO PAI

FAIXA DO PAI: commits `d127ee75bd` ("tranca a faixa compacta e as abas D3 do Quadro — etapa 100") e
`e4e0656c75` ("quadro vira grade responsiva com abas e cinco colunas em 1280") do cartão pai
t_52e80bd2 (filhos t_426e784f / t_e840b070) — trazidos por `git cherry-pick` como o corpo do cartão
manda (DEPENDÊNCIA) e o comentário de correção confirma; NÃO são alteração deste cartão. Os pais não
estavam no meu base (nenhum dos shas era ancestral do HEAD na abertura), então a faixa veio inteira
de código E de teste. O diff DESTE cartão é o commit `f651b78996`, dois arquivos de teste em
`src/components/tasks/__tests__/`.

Corte feito por causa do teto do portão: a 1ª rodada do `hermes-tarefa-fechar` recusou com
"o diff tem 95820 caracteres ADICIONADOS e o revisor recusa por regra acima de 90000". As três
pontas de DOCUMENTAÇÃO da faixa (a base do pai em `docs/tarefas/relatorio-base-quadro.md`, o
relatório de verificação 099/100 e o commit que só listava arquivos do diff) ficaram FORA da minha
branch — são relatórios de outro cartão, o portão cita "documentação extensa" como o que sai, e
nenhuma prova minha depende delas. O código e os testes do pai continuam na branch.

Arquivos que a faixa do pai muda (NÃO são deste cartão; os cinco primeiros de teste só apareceram
aqui porque a faixa os ajusta): `src/components/tasks/board/TasksBoardMode.tsx`,
`src/components/tasks/board/BoardColumn.tsx`, `src/components/tasks/__tests__/etapa100FaixaCompactaAbasD3.test.tsx`,
`src/components/tasks/__tests__/quadroResponsivoAbas.test.tsx`,
`src/components/tasks/__tests__/quadroLarguraFocoContraste.test.tsx`,
`src/components/tasks/__tests__/contratosVisiveis.test.tsx`,
`src/components/tasks/__tests__/taskComponents.test.tsx`,
`src/components/tasks/__tests__/quadroArrastarTecladoRolagem.test.tsx` e
`src/components/tasks/__tests__/TasksBoardMode.a11y.test.tsx`.

## Prova (vermelho antes → verde depois)

Os testes chamam o componente real (`TasksBoardMode` → `BoardColumn` → `WorkItemCard`) e a função
pura real (`resolveDragEnd` / `indiceDeDestino`); o mock do `@hello-pangea/dnd` é só a fronteira
de geometria. Mutação = **quebrar a linha de produção de propósito** (revertida em seguida;
`git diff --stat` volta vazio antes do commit), como a área manda.

1. tag "Atrasada" — mutação em `src/components/tasks/shared/DueChip.tsx` (tinta destrutiva → cinza,
   alerta → calendário):
   vermelho: `AssertionError: a tag é TEXTO destrutivo (não o preenchimento): expected 'inline-flex items-center gap-1 text-x…' to contain 'text-[hsl(var(--destructive-text))]'`
   verde: `Test Files 1 passed (1); Tests 8 passed | 1 todo (9)`
2. chip de espera — mutação em `src/components/tasks/shared/WorkItemCard.tsx` (âmbar → cinza, tira `truncate`):
   vermelho: `AssertionError: chip âmbar (tinta de aviso, não preenchimento): expected 'flex items-center gap-1 text-2xs text…' to contain 'text-[hsl(var(--warning-text))]'`
   verde: idem acima.
3. subtítulos — mutação em `src/components/tasks/board/BoardColumn.tsx` (subtítulo → política):
   vermelho: `FAIL … 'as cinco colunas mostram o subtítulo curto e a política longa NÃO ocupa o cabeçalho'`
4. `3/3` — mutação em `BoardColumn.tsx` (`${doingCount}/${limit.hard}` → `${doingCount}`):
   vermelho: `FAIL … 'a coluna Fazendo cheia traz o 3/3, a barra segmentada e o rodapé do limite'`
5. menu da coluna (ⓘ) — mutação em `BoardColumn.tsx` (conteúdo do tooltip → `col.subtitle`):
   vermelho: `TestingLibraryElementError: Unable to find an element with the text: O que está nas suas mãos agora. Três é o limite.`
   verde (as duas mutações acima já revertidas): `Tests 8 passed | 1 todo (9)`
6. índice do destino (#423) e portões — mutações em `src/components/tasks/board/resolveDragEnd.ts`
   (`indiceDeDestino` sem anexar no fim, índice cru sem tradução, portão do motivo desligado,
   portão de transição desligado):
   vermelho: `Tests  8 failed | 7 passed (15)` — as 8 são exatamente as de `indiceDeDestino`
   (anexar no fim, coluna visível vazia), tradução (pura e pela tela), motivo obrigatório (pura e
   pela tela) e `invalid_transition` (2 casos).
   verde: `Test Files 1 passed (1); Tests 15 passed (15)`

Verificação do cartão (`zapp-verify . --rapido`, na árvore que está commitada): `OK db_guard 0s`,
`OK tipos 115s`, `OK lint 9s`, `OK migrations 1s`, linha final `VERIFY: VERDE SEM BANCO (125s)` —
o aviso de banco não verificado é o esperado no modo rápido.

Rodada conjunta das suítes do módulo (novos + vizinhos que os pais tocaram):
`Test Files 7 passed (7); Tests 59 passed | 1 todo (60)`.

## O que NÃO fiz e por quê

- Não reescrevi o que já tinha prova (subtítulos/3-3/rodapé/capturar/recolher em 080–083 e 091–093;
  limite cheio e teclado em 083/097): o cartão manda conferir o código atual e provar no relato.
- LINHA 145 pede "ponto âmbar" e "truncado com tooltip"; a produção usa o glifo ⏸ na tinta âmbar e
  NÃO tem tooltip com o texto completo do motivo. Não mudei produção (não é minha área) e deixei a
  lacuna como `it.todo` (nenhum teste finge provar o tooltip); registrei em `kanban_comment` para o
  worker das telas.
- O `.tmp` deste workspace já continha arquivos de OUTRO cartão (`email-nome-botoes-filtro-…`,
  `evidencia-*.txt`/`verde_final.log` sobre acessibilidade do Gmail). Não são meus, não entraram no
  commit e não foram usados como prova.
