Especialista: worker (testes) (area-testes-do-produto)

## O que mudou e por quê
- `e2e/tarefas-linha-de-base.spec.ts` (novo): spec Playwright que fotografa as cinco superfícies do módulo de Tarefas — **Lista, Quadro, Agenda, QuickAdd e painel de edição** — em **claro e escuro** e nas **larguras 360 / 768 / 1280 px**, gravando os PNGs em `CAPTURA_DIR` (a raiz de assets da tarefa, fora do git). É a régua "antes" da etapa 003 do plano. O spec é **hermético**: sessão falsa (`installFakeSession`), app shell mockado (`mockAppShell`) e rede real barrada (`bloquearRedeReal`), com um backend FAKE de `conversation_tasks` em memória carregando **os mesmos dados da semente local da etapa 004** (19 tarefas — 14 abertas + 5 concluídas — e 4 contatos). No fim, o próprio teste **prova a completude**: confere no disco os 30 nomes esperados e o tamanho de cada arquivo.
- `playwright.config.ts`: projeto `chromium-tarefas-linha-de-base` (deslogado, sem `setup`) para o spec, e o mesmo arquivo acrescentado ao `testIgnore` do `chromium-authenticated` para ele não ser capturado pelo caminho que exige login real. **Indispensável:** sem o projeto novo o spec não roda no portão (`--project` não existe) e sem o `testIgnore` o spec seria pego pelo `chromium-authenticated`, que exige sessão real — o oposto da R1.

## Prova
- verde: `PLAYWRIGHT_BASE_URL=http://127.0.0.1:5317 npx playwright test --project=chromium-tarefas-linha-de-base --workers=1` → `1 passed (1.1m)` (contando a asserção de completude: 30 arquivos presentes e não vazios).
- vermelho antes (mesmo comando, durante a construção — cada barreira foi um vermelho real, não um teste fraco):
  1. `expect(locator).toHaveClass` no `<html>` → recebeu `dark` (o `installFakeSession` grava `theme=dark`; corrigido registrando o nosso `addInitScript` por último).
  2. `locator.click` em `getByTestId('tasks-mode').getByRole('button', { name: 'Lista' })` → timeout (abaixo de `sm` o `ModeSwitcher` esconde o rótulo; trocado por seleção por posição).
  3. `locator.fill` em `getByTestId('quick-add-input')` → timeout (havia dois no DOM na saída da Agenda; escopado no `.first()`).
  4. `locator.click` no `getByTestId('work-item-card').first()` → interceptado pela barra inferior fixa no mobile (trocado por `focus()` + `Enter`, o caminho de teclado do próprio card).
  5. `getByTestId('sheet-cancel')` → timeout (o testid é `sheet-cancelar`).
- artefatos (`~/hermes-workspaces/.assets/tarefas/linha-de-base-2026-10-11/`, 30 PNGs, tamanho em bytes):
  `01-lista-360-light.png 56647` · `01-lista-360-dark.png 60395` · `01-lista-768-light.png 96267` · `01-lista-768-dark.png 99705` · `01-lista-1280-light.png 108763` · `01-lista-1280-dark.png 111443`
  `02-quadro-360-light.png 56887` · `02-quadro-360-dark.png 60388` · `02-quadro-768-light.png 118497` · `02-quadro-768-dark.png 121012` · `02-quadro-1280-light.png 167158` · `02-quadro-1280-dark.png 165919`
  `03-agenda-360-light.png 52324` · `03-agenda-360-dark.png 56234` · `03-agenda-768-light.png 104386` · `03-agenda-768-dark.png 107679` · `03-agenda-1280-light.png 102581` · `03-agenda-1280-dark.png 105818`
  `04-quickadd-360-light.png 56571` · `04-quickadd-360-dark.png 59247` · `04-quickadd-768-light.png 97351` · `04-quickadd-768-dark.png 100292` · `04-quickadd-1280-light.png 109473` · `04-quickadd-1280-dark.png 111813`
  `05-painel-edicao-360-light.png 41429` · `05-painel-edicao-360-dark.png 41350` · `05-painel-edicao-768-light.png 97366` · `05-painel-edicao-768-dark.png 96340` · `05-painel-edicao-1280-light.png 110566` · `05-painel-edicao-1280-dark.png 111641`

## Estabilidade sob carga (critério de pronto)
Medição desta sessão, com a máquina carregada (load average ~17–30): em ~12 aberturas do app (`page.goto('/?view=tasks')`) **1 falhou** no vigia de boot do React ("O React não montou em 8s") — taxa ≈ 8%. Nenhuma dessas falhas é da rota: o app não monta, então nenhuma rota é consultada. Mitigação no spec: `entraEmTarefas` tenta **até 3 vezes** (recarrega a cada falha) antes de desistir do passo; na rodada limpa registraram-se `1 passed (1.1m)`. As rotas seguem sendo a única causa determinística de erro (cada superfície só existe no DOM quando alcançada).

## O que NÃO fiz e por quê
- **Não subi o banco local nem rodei `scripts/tarefas/seed-local-imagens.ts`.** O commit da semente (`ce7507237`, cartão t_2a2dac8a) **não está integrado na `dia/2026-10-11`** (conferido: `git merge-base --is-ancestor` dá falso), então o script não existe na minha branch. Em vez de fazer `cherry-pick` de outro cartão (proibido pela minha área), **reproduzi os mesmos dados da semente em memória** dentro do spec (tarefas, status, prioridades, prazos relativos e contatos idênticos) — a captura precisa do mesmo estado na tela, e assim a régua roda deslogada, sem Docker, sem `setup` e sem secret, no mesmo padrão já aprovado de `chromium-contacts-visual`/`chromium-email-navy`. Registro isto no cartão para o integrador: se a etapa 003 tiver de fotografar o banco local de verdade, a semente precisa primeiro estar na branch do dia.
- Não alterei nenhum arquivo de produção (`src/`, `supabase/`). Nenhum teste existente foi pulado, enfraquecido ou teve timeout aumentado — o único teste do diff é o novo, e ele nasce com asserção de completude própria.
