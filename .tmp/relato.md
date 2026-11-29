Especialista: iris

(Roteamento: o portão de entrada mandou este cartão para `designer` — a recusa era de um componente visual,
`WorkItemCard.tsx`, e dos testes dele, tudo em repositório local — e o Joaquim autorizou em 12/10 que a
retomada do `[refazer 2]` fosse feita por este perfil, no modelo mais barato da fábrica. O trabalho é de
quadro/tarefas, dentro de `src/components/tasks/**`.)

## Recusa (1 ponto): conflito com a ponta de dia/2026-10-12 — resolvido, sem rebase nesta rodada
- `git merge-base HEAD dia/2026-10-12` = `96dd72dc5`, que é a própria ponta; `git merge-base --is-ancestor
  dia/2026-10-11 dia/2026-10-12` = verdadeiro (`dia/2026-10-11` = `9372aeb6a`). Ou seja, "trazer a 10-11"
  já está satisfeito pela base e não há commit de merge nem marcador de conflito a exibir.
- Sujeira que sobrou da rodada anterior: 3 commits `chore(tarefas): relato ...` que carregavam
  `.tmp/relato.md` versionado à força. O commit `cb8021205` tira o arquivo do índice (`git rm --cached`;
  `.tmp/` já é ignorado em `.gitignore:124`). Não usei `git add -f` nem rebase para reescrever nada.

## Regressão que eu introduzi e consertei — arquivo fora da lista, declarado aqui
- O redesenho troca o checkbox cru do card pelo primitivo `TaskCheckbox` da ponta, que tem
  `role="checkbox"`; dois casos de `src/components/inbox/tabs/__tests__/TasksTab.test.tsx` (arquivo fora da
  minha lista) consultavam esse rótulo como `getByRole('button')` e passaram a falhar.
- Conserto no commit `f15806064`, 2 linhas (`button` → `checkbox`). É INDISPENSÁVEL: sem elas a suíte fica
  vermelha por causa da minha mudança, e eu não consigo evitar isso por dentro dos meus arquivos — o
  `role="checkbox"` vem do primitivo compartilhado da ponta (de outro cartão) e manter o `<button>` cru no
  card contraria a etapa 087 do plano, que manda usar o primitivo. Nenhum outro arquivo do repositório
  consulta esse rótulo como botão (`grep` em `src` devolve só essas 2 linhas). Registrado em
  `kanban_comment` para a dona da área (inbox/tabs).

## O que mudou (etapas 084–090 do plano, tabela 3, linhas 343–349: conferidas)
- `src/components/tasks/shared/WorkItemCard.tsx` (commit do redesenho `5649bd60a`; refino `eddbf557b`;
  alinhamento ao primitivo `e9e82cc60`).
- Testes: `src/components/tasks/__tests__/WorkItemCard.test.tsx` (213 linhas novas),
  `TasksListMode.test.tsx` e `agendaGroups.test.tsx` (alinhados ao `role="checkbox"`).

## VERIFICAÇÃO (comandos rodados nesta workspace, 23:33–00:20)
- `zapp-verify . --rapido` → `OK db_guard`, `OK tipos`, `OK lint`, `OK migrations`,
  `VERIFY: VERDE SEM BANCO` (exit 0) — é o critério 3 de pronto do cartão.
- `npx vitest run src/components/tasks` → `Test Files 28 passed (28)`,
  `Tests 333 passed | 1 todo (334)`.
- `npx vitest run src/components/inbox/tabs` → `Test Files 48 passed (48)`,
  `Tests 477 passed | 1 todo (478)` (inclui o TasksTab consertado).
- `npx vitest run` dos 4 arquivos deste cartão (WorkItemCard, TasksListMode, agendaGroups, TasksTab) →
  `Test Files 4 passed (4)`, `Tests 54 passed (54)`.
- Vermelho ANTES (card da base `96dd72dc5` no lugar do meu, testes deste cartão):
  `Test Files 3 failed | 23 passed (26)`, `Tests 18 failed | 298 passed | 1 todo (317)`.
- `git diff --check dia/2026-10-12..HEAD` → exit 0.

## O que NÃO fiz
- Não fiz rebase nem reescrevi histórico; não usei `git add -f`.
- Não alterei `TaskCheckbox` nem `src/components/ui/**`.
- Não toquei banco, Edge Function, produção nem dependências; nada sai do sistema.

STATUS: critérios 1, 2 e 3 cumpridos; código commitado na branch, base = ponta, sem rebase.
