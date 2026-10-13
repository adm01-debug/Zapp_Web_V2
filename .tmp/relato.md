Especialista: Íris (area-front-componentes)

## O que mudou e por quê
- src/components/contacts/ContactDetailPanel.tsx — removido o listener PRÓPRIO de `Escape` no `document`; agora quem fecha o painel é o handler central de `useContactsViewState`, que só age quando NÃO há diálogo Radix aberto. Antes, um `Esc` com o diálogo de edição por cima fechava o diálogo E o painel (duas camadas). O botão X ganhou `aria-label="Fechar detalhes do contato"` (não tinha nome acessível).
- src/components/contacts/useContactsViewState.ts — atalhos de visão de tecla única **G/L/T/M/A/P** (G=Cards, L=Lista, T=Tabela, M=Mapa, A=Analytics, P=Pipeline): só disparam fora de campo de texto, sem Ctrl/Meta/Alt e sem diálogo aberto. O `isTextField` passou a cobrir `contentEditable` também, então `Ctrl+A` num editor rico não seleciona mais todos os contatos.
- src/components/contacts/ContactMapView.tsx + ContactContentArea.tsx + ContactsView.tsx — o rótulo do mapa deixou de mentir: era "N contatos mapeados" (parecia total) e virou "N contatos carregados" ou "N de TOTAL contatos carregados" quando o total do filtro é maior (prop `totalCount` opcional, já disponível no `ContactsView`).
- src/components/contacts/ContactViewSwitcher.tsx — o menu "Colunas" agora avisa "(por empresa só na Lista)" quando a vista não é Lista, porque o agrupamento por empresa só tem efeito na Lista.

## Prova
- vermelho antes (mesmos testes, fontes da base `96dd72dc5`): `npx vitest run src/components/contacts/__tests__/ContactDetailPanel.esc-e-rotulo.test.tsx src/components/contacts/__tests__/useContactsViewState.test.tsx src/components/contacts/__tests__/ContactMapView.test.tsx` → `Test Files 3 failed (3); Tests 11 failed | 11 passed (22)`
- verde depois: `npx vitest run src/components/contacts/__tests__ src/hooks/contacts/__tests__` → `Test Files 39 passed (39); Tests 289 passed (289)`

## Crédito item a item do critério
- "Esc não fecha duas camadas" — ContactDetailPanel.tsx sem listener próprio; teste `__tests__/ContactDetailPanel.esc-e-rotulo.test.tsx` (Esc no painel NÃO chama onClose; X tem nome acessível e fecha).
- "rótulos coerentes com o dado" — ContactMapView.tsx (data-testid `map-count`); teste `__tests__/ContactMapView.test.tsx` prova "3 contatos carregados" e "3 de 120 contatos carregados".
- "zapp-verify verde" — roda no fechar.

## Arquivos fora da lista "ARQUIVOS QUE PODE TOCAR" (por que foram indispensáveis)
- `useContactsViewState.ts` — é onde os atalhos do módulo REALMENTE moram (o cartão citava `useContactsKeyboardShortcuts.ts`, que não existe na V2); sem tocar nele não há G/L/T/M/A/P nem o guarda de `Esc` que o painel passou a usar.
- `ContactContentArea.tsx` e `ContactsView.tsx` — são os dois elos que levam o `totalCount` (já existente no `ContactsView`) até o `ContactMapView`; sem eles o rótulo do mapa não pode mostrar o recorte real ("N de TOTAL").
- `ContactViewSwitcher.tsx` — é onde vive o item "Agrupar por empresa" que o cartão manda avisar/mover; sem ele o item 4 do cartão fica sem correção.
Todos são do módulo do título (`src/components/contacts/**`), nada de outro assunto.

## O que NÃO fiz e por quê
- Não criei `src/components/contacts/useContactsKeyboardShortcuts.ts` (citado no cartão): esse arquivo não existe na V2 — os atalhos moram em `useContactsViewState.ts`, que E DIFF mostra. Criar um hook novo só para renomear seria diff sem função.
- Não criei overlay de ajuda do módulo no `?`: o `?` já abre o `KeyboardShortcutsDialog` global (`GlobalKeyboardProvider.tsx`, e o `Esc` lá já é descrito como "Fechar diálogos e modais"); um segundo overlay seria a sobreposição que o cartão pede para evitar.
- Kanban (ContactKanbanView.tsx) e Analytics (ContactAnalyticsDashboard.tsx): NÃO precisaram mudar — o Kanban não publica contagem global e o Analytics já publica "N nesta página" + `role="note"` dizendo que só considera a página atual.
- Captura de tela: não há navegador neste ambiente; a prova é a suíte de testes acima.

Procedimento do vermelho: `cp` dos 3 fontes para `.tmp/red/`, `git checkout 96dd72dc5 -- <3 fontes>`, rodei os testes (vermelho acima), restaurei os fontes do `.tmp/red/` e reconfirmei o verde. `git stash` NÃO foi usado (é global entre worktrees).
