Especialista: Íris (area-front-componentes)

## Como resolvi o motivo da retomada
Motivo registrado: entrega aprovada, mas CONFLITAVA com a ponta de dia/2026-10-12.
O workspace novo já parte de dia/2026-10-13 (base `96dd72dc5f`). Conferi antes o que os
cartões pai já deixaram na base (`git ls-files src/hooks/tasks` traz `workItemFormat.ts`/
`workItemPresets.ts`; `src/components/tasks/shared/TasksUiContext.tsx` existe) e então trouxe
o trabalho anterior com `git cherry-pick -x 9eadb87af2` (a faixa do commit `2d12a0c60`, citado
no cartão). O cherry-pick aplicou SEM CONFLITO (só "Auto-merging" em `TasksModule.tsx` e
`TasksModule.test.tsx`) e o diff final não remove nada da ponta: nenhum arquivo da ponta foi
sobrescrito, o cabeçalho só se soma ao que já existia.

## O que mudou e por quê
- `src/components/tasks/TasksModule.tsx` — o `PageHeader` do módulo passa o subtítulo para
  `Seu espaço de execução · N abertas · M para hoje` (etapa 013 do plano, tabela linha 251;
  singular/plural e milhar pt-BR preservados) e ganha `actions={<TasksHeaderMenu />}`. O
  `aplicarAtalho` deixa de tratar `tasks-focus-quickadd`: a tecla agora abre o modal pelo
  contexto (etapa 014), e o QuickAdd continua na tela com o próprio campo.
- `src/components/tasks/shared/TasksHeaderMenu.tsx` (NOVO) — botão primário "+ Nova tarefa"
  (etapa 014, plano linha 252) e menu ⋮ com "Atalhos de teclado" e "Densidade da lista"
  (etapa 015, plano linha 253; a seção 3.5 do plano, linha 133, descreve o shell da imagem 05
  como "botão '+ Nova tarefa' e menu ⋮"). O botão e o listener da tecla `N` chamam `openModal()`
  do `TasksUiContext` — o MESMO estado que o modal (cartão T35) vai consumir; "Atalhos de teclado"
  dispara o evento `show-shortcuts-help` que o painel já existente escuta; "Densidade da lista"
  escreve a densidade única do contexto. O menu não exporta, não baixa, não copia tudo e não
  imprime (regra permanente 07–08/10).
- `src/hooks/shortcuts/defaultShortcuts.ts` e `src/hooks/ui/useGlobalKeyboardShortcuts.ts` —
  NADA MUDOU, de propósito: a tecla `N` (`tasks-focus-quickadd`, escopo de Tarefas) já está
  registrada na ponta (`defaultShortcuts.ts:52`) e o hook global já a repassa pelo evento
  `tasks-shortcut` (`useGlobalKeyboardShortcuts.ts:87`). Confirmei antes de mexer, então não
  reescrevi o registro — o cartão só autoriza tocar aí "SOMENTE para registrar N".
- Testes: `src/components/tasks/__tests__/cabecalhoNovaTarefa.test.tsx` (novo), mais ajustes em
  `TasksModule.test.tsx` (subtítulo novo; `N` abre o modal) e em `cardAcoes.test.tsx` (a busca do
  menu do card passou a ser escopada no card, porque o cabeçalho agora também tem um botão
  "Mais opções do módulo").

## Prova
- Vermelho antes (com o `TasksModule.tsx` da base, `git checkout HEAD~1 -- src/components/tasks/TasksModule.tsx`):
  `npx vitest run src/components/tasks/__tests__/TasksModule.test.tsx -t "N abre o modal"`
  → `Test Files 1 failed (1) | Tests 2 failed | 35 skipped (37)`, erro
  `Unable to find role="button" with name /Nova tarefa/` (na base não havia botão no cabeçalho).
  O arquivo foi restaurado em seguida (`git checkout HEAD -- ...`) e o `git diff --stat` ficou vazio.
- Verde depois: `npx vitest run src/components/tasks`
  → `Test Files 29 passed (29) | Tests 326 passed | 1 todo (327)`.
  O `1 todo` é PRÉ-EXISTENTE e não está no diff (`it.todo` em `TasksBoardMode.a11y.test.tsx:241`,
  `git grep` confirma que já estava na base).
- `zapp-verify . --rapido` (rodado agora neste workspace):
  `OK db_guard 0s | OK tipos 243s | OK lint 5s | OK migrations 1s` →
  `VERIFY: VERDE SEM BANCO (249s)`.
- Sobre o aviso automático "teste existente pulado/afrouxado": os dois arquivos existentes que
  entram no diff foram REFORÇADOS, não afrouxados —
  `TasksModule.test.tsx` troca `expect(document.activeElement).toBe(quick-add-input)` por
  `await waitFor(() => expect(botao.getAttribute('aria-expanded')).toBe('true'))` E AINDA
  `expect(document.activeElement).not.toBe(quick-add-input)` (duas asserções onde havia uma, para o
  comportamento novo da etapa 014); `cardAcoes.test.tsx` troca a busca global de botões do menu por
  `within(card).getAllByRole(...)`, que é mais estrito (antes pegaria o menu errado do cabeçalho).
  O único `it.todo` da suíte de Tarefas é pré-existente (`TasksBoardMode.a11y.test.tsx:241`) e
  aparece na base também — não está no diff.

## Critério de pronto, item por item
1. Botão e tecla `N` abrem pelo `TasksUiContext` — casos "o botão \"+ Nova tarefa\" abre o modal
   pelo TasksUiContext" e "a tecla N (tasks-focus-quickadd) emite a MESMA abertura, sem foco
   paralelo" (o teste monta o `TasksUiProvider` REAL e lê o contexto por uma sonda, não por mock).
2. Etapas 013/014/015 citadas acima com a linha da tabela do plano (251/252/253) e a imagem 05.
3. Casos de teste PRÓPRIOS deste cartão (`cabecalhoNovaTarefa.test.tsx`):
   - "o botão \"+ Nova tarefa\" abre o modal pelo TasksUiContext"
   - "a tecla N (tasks-focus-quickadd) emite a MESMA abertura, sem foco paralelo"
   - "o menu ⋮ traz \"Atalhos de teclado\" e ele dispara o painel de atalhos do app"
   - "\"Densidade da lista\" escreve a densidade única do contexto e mostra a escolhida"
   - "o menu não oferece nada que tire informação do sistema"
   Em `TasksModule.test.tsx`: "N abre o modal de criação pelo contexto (etapa 014)" e
   "o atalho N abre o modal também na Agenda (o cabeçalho não muda com a visão)"; o subtítulo da
   etapa 013 é coberto pelos 3 casos de "etapa 43 (subtítulo com contagens reais)".
4. `zapp-verify . --rapido` verde.

## O que NÃO fiz e por quê
- Não toquei `src/hooks/shortcuts/taskShortcutLabels.ts`: a descrição visível de `N` ainda diz
  "Foca o campo de nova tarefa", e agora a tecla abre o modal. O arquivo não está nos permitidos do
  cartão — registrei com `kanban_comment` em vez de mudar por conta própria.
- Não removi o QuickAdd (a etapa 014 mantém o campo na tela; quem abre a criação completa é o modal).
- Sem migration, Edge Function ou dependência nova; nenhuma cor literal (só `Button`/`DropdownMenu`
  de `src/components/ui`, que o cartão manda não alterar); nenhuma informação sai do sistema.
- O cabeçalho não tem estado vazio/carregando/erro próprio: as duas contagens continuam vindo dos
  hooks existentes (`useMyTasks`/KPIs), que este cartão não altera.
