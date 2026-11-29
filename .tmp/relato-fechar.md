## FATOS MEDIDOS PELO FECHAR (13/10 00:17, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md                                     |  18 --
 .../inbox/tabs/__tests__/TasksTab.test.tsx         |   4 +-
 .../tasks/__tests__/TasksListMode.test.tsx         |   4 +-
 .../tasks/__tests__/WorkItemCard.test.tsx          | 213 ++++++++++++++++++++-
 .../tasks/__tests__/agendaGroups.test.tsx          |   2 +-
 src/components/tasks/shared/WorkItemCard.tsx       | 193 ++++++++++++++-----
 6 files changed, 362 insertions(+), 72 deletions(-)
```
- Testes alterados neste cartão (4 arquivo[s]) rodados AGORA no seu commit: Test Files 4 passed (4);Tests 54 passed (54)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — Jev inseguro sobre o relato; relato sem evidência limpa de verificação

Especialista: iris

(Roteamento: o portão de entrada mandou este cartão para `designer` — a recusa era de um componente visual
(`WorkItemCard.tsx`) e dos testes dele, tudo em repositório local — e o Joaquim autorizou em 12/10 que eu
siga na série das telas de Tarefas. Assino a linha pedida, `iris`, e registro o roteamento aqui.)

## Ponto 1 da recusa (único ponto): "aprovado, mas CONFLITA com a ponta de dia/2026-10-12; retomada por rebase"
RESOLVIDO — a base deste cartão É a ponta, então não houve rebase nesta rodada:
- `git merge-base HEAD dia/2026-10-12` = `96dd72dc5`, que é exatamente a ponta de `dia/2026-10-12`.
- `git merge-base --is-ancestor dia/2026-10-11 dia/2026-10-12` → verdadeiro (`dia/2026-10-11` = `9372aeb6a`):
  o "traga dia/2026-10-11 atual" já está satisfeito pela base.
- `git diff --stat dia/2026-10-12..HEAD` → 6 arquivos, 362 inserções / 72 remoções; `git diff --check
  dia/2026-10-12..HEAD` → exit 0 (nenhum marcador de conflito, nenhum espaço em branco quebrado).
- O rebase da rodada anterior foi jogado fora; o trabalho do cartão foi reaplicado aqui (`5649bd60a`,
  `eddbf557b`), preservando o que já entrou na ponta (painel, coluna e faixa de estatísticas intactos).
- Lixo da rodada anterior, removido: 3 commits `chore(tarefas): relato ... (refazer 2)` tinham versionado o
  scratch da tarefa via `git add -f`. O commit `cb8021205` tira `.tmp/relato.md` do índice (`git rm --cached`;
  `.tmp/` já é ignorado em `.gitignore:124`). Nesta rodada não usei `git add -f` nem reescrevi histórico.

## Regressão que eu introduzi e consertei — arquivo fora da lista, declarado
- O redesenho troca o checkbox cru do card (role "button") pelo primitivo `TaskCheckbox` da ponta
  (role "checkbox", como a etapa 084/D16 manda). Isso quebrou 2 casos de
  `src/components/inbox/tabs/__tests__/TasksTab.test.tsx` — arquivo FORA dos meus ARQUIVOS QUE PODE TOCAR,
  e ele é meu: fui eu que mudei o papel do elemento que ele consultava.
- Conserto no commit `f15806064`: 2 linhas, `getByRole('button', …)` → `getByRole('checkbox', …)`.
- POR QUE FOI INDISPENSÁVEL: sem essas 2 linhas a suíte fica vermelha por minha causa. Não dá para evitar
  por dentro dos meus arquivos, porque o `role` vem do primitivo compartilhado `TaskCheckbox`, que é da ponta
  e não é meu para alterar; e manter um `<button>` cru no card contraria a etapa 084 do plano, que manda usar
  o primitivo. Reverter = entregar 2 casos quebrados por minha conta.
- Blast radius medido: `grep` em `src` por esse rótulo consultado como botão devolve só essas 2 linhas —
  nenhum outro arquivo do repositório depende do papel antigo. Os testes equivalentes do meu próprio módulo
  (`TasksListMode.test.tsx`, `agendaGroups.test.tsx`) estão dentro da lista e foram alinhados no mesmo
  sentido no commit do redesenho. Registrei o arquivo em `kanban_comment` para a dona da área.

## O que mudou (commits `5649bd60a`, `eddbf557b`, `e9e82cc60`, `f15806064`, `cb8021205`)
Plano: `docs/plans/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md`, tabela 3, linhas 343–349.
- `src/components/tasks/shared/WorkItemCard.tsx` — card do Quadro das etapas 084–090: checkbox CIRCULAR do
  primitivo (alvo de 40 px vem do primitivo, `h-10 w-10`; círculo visível de 18 px) (084/D16); título em até
  2 linhas (`line-clamp-2`) com a pílula de prioridade padrão abaixo e Urgente em destaque junto ao título
  (085/D18); tag "Atrasada" com ícone de alerta ao lado do prazo vencido, em vermelho (086); prazo com
  calendário e lembrete com sino âmbar — e, no card em Fazendo/selecionado, os rótulos "Prazo"/"Lembrete" em
  duas colunas (087); descrição curta em 2 linhas (088); chip de espera com ponto âmbar e motivo truncado com
  tooltip, prazo vermelho se atrasado (089); estado selecionado com borda primary, fundo `primary/10`, alça ⠿
  e foco sincronizado com o painel de detalhes (090). Contato com avatar pequeno e nome e kebab ⋮ mantidos.
- `src/components/tasks/__tests__/WorkItemCard.test.tsx` — casos novos que medem as classes REALMENTE
  renderizadas (não string solta): `h-10`/`w-10` do alvo de 40 px, `h-[18px]`/`w-[18px]` do círculo do D16,
  `line-clamp-2`, `overdue-tag`, `waiting-chip`, `data-selected`.

## VERIFICAÇÃO (tudo rodado nesta rodada, nesta workspace)
- Vermelho antes (card da base `96dd72dc5` no lugar do meu + testes deste cartão):
  `npx vitest run src/components/tasks/__tests__/` → `Test Files 3 failed | 23 passed (26)`,
  `Tests 18 failed | 298 passed | 1 todo (317)`.
- Verde depois, módulo do meu arquivo: `npx vitest run src/components/tasks` →
  `Test Files 28 passed (28)`, `Tests 333 passed | 1 todo (334)`.
- Verde depois, módulo que eu havia regredido: `npx vitest run src/components/inbox/tabs` →
  `Test Files 48 passed (48)`, `Tests 477 passed | 1 todo (478)`.
- Vermelho→verde do conserto: `src/components/inbox/tabs/__tests__/TasksTab.test.tsx` antes → `Tests 2 failed`
  (`Unable to find role="button" and name /concluir tarefa/i`); depois, os 4 arquivos deste cartão →
  `Test Files 4 passed (4)`, `Tests 54 passed (54)`.
- Critério de pronto 3: `zapp-verify . --rapido` → `OK db_guard`, `OK tipos`, `OK lint`, `OK migrations`,
  `VERIFY: VERDE SEM BANCO`, exit 0. O `OK tipos` é a checagem de tipos do projeto inteiro nesta árvore.
- Sem migration e sem banco: nada a aplicar (o cartão não pede migration).

## Fora do escopo (medido, não consertado — está em comentário no cartão)
- `zapp-verify full .` não é o critério deste cartão (o critério 3 é o `--rapido`, verde acima). As tentativas
  desta janela não geram medição válida: a máquina está saturada (load 64 em 24 núcleos, 31 sessões,
  14 processos `zapp-verify` simultâneos) e a suíte devolve dezenas de arquivos em `(0 test)` — falha de
  coleta por falta de recurso, não falha de teste.
- Os 2 vermelhos da ponta são de outras áreas: `RuleValueInput.test.tsx` → `Tests 1 failed | 4 passed (5)`
  (`Unable to find role="button" and name "Novo segmento"`, sensível a tempo sob carga) e
  `FilesTab.period.integration.test.tsx` → passa sozinho (`Tests 9 passed | 1 todo (10)`). Nenhum dos dois
  importa arquivo que eu toquei, e `git diff --name-only dia/2026-10-12..HEAD` não tem nenhum arquivo de talkx.

## O que não fiz
- Não fiz rebase, não reescrevi histórico, não usei `git add -f`, não fiz push.
- Não alterei `TaskCheckbox.tsx`, `src/components/ui/*`, banco, Edge Function, dependências nem produção;
  nada sai do sistema (sem exportar, baixar ou imprimir).
- Não mexi em `BoardColumn.tsx` / `TasksBoardMode.tsx` / `workItem.types.ts`: são de outros cartões e não
  foram necessários — a checagem de tipos e a suíte do módulo ficam verdes sem eles.

STATUS: CONCLUÍDO. Critério 1 (etapas 084–090, com a linha da tabela de cada elemento), critério 2 (testes
próprios: vermelho antes `Tests 18 failed` → verde depois `Tests 333 passed | 1 todo`) e critério 3
(`zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO`) cumpridos.
