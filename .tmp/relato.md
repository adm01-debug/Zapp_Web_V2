Especialista: iris

## O que mudou e por quê
- src/components/gmail/EmailThreadView.tsx: nome acessível do botão de voltar = 'Voltar à caixa' e do botão de lixeira = 'Mover para a lixeira' (texto exato, agora no `<span class=\"sr-only\">`; ícones seguem `aria-hidden`).
- src/components/gmail/GmailInboxView.tsx: o `SelectTrigger` do filtro de status voltou a ter `aria-label="Filtro de status"` (nome que identifica o CONTROLE, não o valor atual "Todos"); saiu o `aria-labelledby`/`id` que derivava o nome do `SelectValue`.
- src/components/gmail/__tests__/EmailThreadView.test.tsx: `getByRole('button', { name: 'Voltar à caixa' })` e `getByRole('button', { name: 'Mover para a lixeira' })`, conferindo o `sr-only` e axe; os asserts `not.toHaveAttribute('aria-label')` foram REMOVIDOS (o cartão não os pede).
- src/components/gmail/__tests__/GmailInboxView.test.tsx: o teste do filtro (Select mockado) confere `aria-label="Filtro de status"` e o valor visível exibido; sem asserts de ausência de rótulo.
- src/components/gmail/__tests__/GmailStatusFilter.a11y.test.tsx: comentário de topo reescrito (o valor visível "Todos" não identifica o controle); caso 1 usa `getByRole('combobox', { name: 'Filtro de status' })` com o Radix REAL; caso axe mantém `color-contrast` desligado (jsdom sem layout) e exige zero violação.

## Pontos do revisor (corrigir anterior)
- Ponto 1 (nomes exigidos): feito. Botões com os textos exatos 'Voltar à caixa' e 'Mover para a lixeira'; testes consultam por esses nomes via getByRole; os `not.toHaveAttribute('aria-label')` saíram do EmailThreadView.test.tsx.
- Ponto 2 (combobox): feito. `aria-label="Filtro de status"` restaurado; teste do Select real e teste do Select mockado passaram a `{ name: 'Filtro de status' }`; axe sem violações.
- Ponto 3 (axe): mantido com `vitest-axe` (já no projeto), nos dois botões (dentro dos próprios testes) e no combobox real; nenhuma dependência nova.
- Ponto 4 (relato): esta linha de assinatura é a primeira; e a afirmação anterior (de que a recusa vedava aria-label) NÃO se repete — a recusa não vedava aria-label; a correção usa o nome exigido.
- Ponto 5 (git grep): lista abaixo.

## git grep do mesmo defeito em src/components/gmail (botões só com ícone e Select sem nome)
Comando: `git grep -n 'size="icon"\|SelectTrigger' src/components/gmail`
- EMAILThreadView.tsx:200 — botão Voltar só com ícone → CORRIGIDO ('Voltar à caixa').
- EmailThreadView.tsx:245 — botão lixeira só com ícone → CORRIGIDO ('Mover para a lixeira').
- EmailThreadView.tsx:230 — botão Arquivar só com ícone → NÃO FEITO (já tinha `aria-label="Arquivar"`; não é defeito).
- EmailComposer.tsx:395, :398, :475 — botões só com ícone → NÃO FEITO (já tinham `aria-label`: 'Expandir/Minimizar compositor', 'Fechar e manter rascunho', 'Anexar arquivo').
- EmailRichTextEditor.tsx:73 — botão só com ícone → NÃO FEITO (já tinha `aria-label={label}` + `aria-pressed`).
- GmailInboxView.tsx:98 — único `SelectTrigger` em src/components/gmail → CORRIGIDO (`aria-label="Filtro de status"`).
Log cru em `.tmp/evidencia-git-grep.txt` (saída do comando acima).
Resultado: em src/components/gmail não resta controle sem nome acessível; os demais achados da varredura (fora do gmail) ficam para os cartões das suas áreas e foram registrados em comentário.

## Prova (vermelho → verde)
Evidência versionada (log cru): `.tmp/evidencia-vitest-verde.txt`, `.tmp/evidencia-vitest-vermelho.txt`, `.tmp/evidencia-git-grep.txt`.
Comando: `npx vitest run src/components/gmail/__tests__/EmailThreadView.test.tsx src/components/gmail/__tests__/GmailInboxView.test.tsx src/components/gmail/__tests__/GmailStatusFilter.a11y.test.tsx`
- vermelho antes (mutação: os 2 componentes voltados ao estado anterior, testes novos no lugar): `Test Files 3 failed (3); Tests 5 failed | 30 passed (35)` — falham 'botão Voltar chama onBack', 'botão Lixeira chama trashMessage.mutate...', 'filtro de status: o controle tem rótulo próprio (aria-label)', 'o combobox tem o rótulo próprio "Filtro de status"' e 'axe: nenhuma violação no controle do filtro real'.
- verde depois: `Test Files 3 passed (3); Tests 35 passed (35)`.

## O que NÃO fiz e por quê
- Não mexi no `TooltipContent` ('Excluir'/'Arquivar'): é descrição visível no hover, não entra no nome acessível do botão.
- Não toquei nos botões "Voltar" de outros módulos (chatbot, inbox/chat, PageHeader, talkx etc.): fora do cartão.
- Não rodei contraste no navegador: a mudança é de nome acessível (atributo/`sr-only`), sem cor ou layout novos; axe usa `color-contrast: enabled=false` de propósito (jsdom sem layout).
- Observação de roteamento (não bloqueia): o cartão pede assinatura 'Especialista: iris' e foi despachado ao perfil designer; segui o cartão literalmente, sem sair da área de acessibilidade/tela.
