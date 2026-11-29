Especialista: semisenior

Refazer 1 TL-122 (t_c8e7e187): janela de teste respeita editor vazio. Rebase sobre
dia/2026-10-14 (aplicou limpo, sem conflito: os 2 arquivos sao novos na base do dia)
+ 1 assercao no teste de espacos. Branch v2/tl-122-talkx-editor-vazio-2610132020148a.

Ponto 1 — correção hasOverride presente e provada no diálogo
O que mudei: nada na regra (ela já estava certa no trabalho anterior); provei e a mantive.
Arquivo: src/components/talkx/TalkXTemplateTestDialog.tsx:73:
`const hasOverride = typeof contentOverride === 'string';`
Prova de presença: `grep -n "hasOverride ="` retorna a linha 73 acima; `git log --oneline
dia/2026-10-14..HEAD` = e8a491e6d6 (este refazer) + 1c5e9e577a (rebase do trabalho anterior).
Prova vermelho/verde no código real: reverti temporariamente a linha 73 para a regra antiga
por conteúdo (`typeof contentOverride === 'string' && contentOverride.length > 0`) e rodei o
teste real — VERMELHO: `× contentOverride="" recusa com "Template vazio"...`,
`Tests 1 failed | 3 passed (4)` (só o caminho editor-vazio falha; espacos passa pelas duas
regras por causa do trim, o que é o comportamento esperado). Restaurei a linha 73 e
rodei de novo — VERDE: `Tests 4 passed (4)`.
Por que a mutação vermelha anterior foi no editor e não no diálogo: a entrega recusada
(commit cf953c666, fora desta branch — provado abaixo) mexeu só em
TalkXTemplateEditor.states.test.tsx. O editor sempre passa a prop, então mutar o editor
nunca exercita a regra de fallback; o defeito mora na regra hasOverride do diálogo
(linha 73). O vermelho correto é reverter o diálogo, como fiz acima.

Ponto 2 — caminho (c) sem a prop coberto no arquivo autorizado
O que mudei: nada a mover — os 4 casos já estão no arquivo autorizado.
Arquivo: src/components/talkx/__tests__/TalkXTemplateActions.test.tsx, teste 4
(`renderiza SEM contentOverride (caminho card/lista): usa o conteúdo salvo`).
Sobre a condicional do cartão: não tive acesso ao texto da recusa anterior ("Ponto 2,
teste pelo fluxo real da UI"), então registro o fato verificável: nenhum caso deste
refazer está em TalkXTemplateEditor.states.test.tsx; o commit recusado que fazia isso
(cf953c666) está fora da branch: `git merge-base --is-ancestor cf953c666 HEAD` =
falso (`cf-FORA-DA-BRANCH`).

Ponto 3 — rebase e zapp-verify full com saída real
Rebase: `git rebase dia/2026-10-14` — `Successfully rebased`, 0 conflitos (arquivos novos
na base). `git diff --stat dia/2026-10-14...HEAD` = só os 2 arquivos do cartão.
`zapp-verify full .` (rodado no workspace, log em .tmp/verify-full-t_c8e7e187.log):
OK db_guard 0s; OK tipos 10s; OK lint 125s; OK migrations 1s;
AVISO banco_local NÃO VERIFICADO (sem nome de conjunto; o cartão não tem DDL);
`Test Files 1495 passed | 5 skipped (1500)`,
`Tests 13203 passed | 24 expected fail | 48 todo (13275)`, `Errors 1 error`,
`VERIFY: VERMELHO em testes (965s)`, `EXIT=1`.
O 1 erro é flake fora do meu diff: `ReferenceError: window is not defined` vindo de
`setTimeout` em src/components/settings/SoundCustomizationPanel.tsx:92 disparado após o
teardown do ambiente (log em .local/state/zapp-verify/454011ed8c74/testes.log:172-187).
Meu diff não toca settings nem nenhum módulo compartilhado. Prova de flake: o mesmo
arquivo isolado passa — `Tests 10 passed (10)`; meu arquivo passa — `Tests 4 passed (4)`.

Ponto 4 — testes no arquivo autorizado, fluxo real da UI
Arquivo: src/components/talkx/__tests__/TalkXTemplateActions.test.tsx (único teste no
diff). Os 4 testes renderizam o diálogo real com o mock só na borda (useTalkXTemplates /
useAuth) e dirigem a UI de verdade: `findByText('Template vazio')`, clique em Enviar via
`getByRole('button', { name: /enviar/i })`, `queryByRole('combobox')` para o bloco de
variações ("Texto a enviar"). Nenhum teste novo em TalkXTemplateEditor.states.test.tsx.

Ponto 5 — caso só-espaços agora checa ausência de variações
Arquivo: src/components/talkx/__tests__/TalkXTemplateActions.test.tsx (teste 2), linha
adicionada: `expect(screen.queryByRole('combobox')).toBeNull();` — mesma checagem do
caso vazio (teste 1). Commit e8a491e6d6
(`test(talkx): [refazer 1] TL-122 checa variantes ausentes no caso so-espacos`).
Verde após a adição: `Tests 4 passed (4)`.

Segunda passada (defeito novo do meu diff): `grep -rn TestDialog|contentOverride src`
fora dos 2 arquivos = vazio — nenhum chamador de produção referencia o diálogo nesta
base (a fiação editor/card é do recurso-pai TL-122, fora dos arquivos autorizados);
nenhum chamador alterado; sem toast duplicado (status único); sem arquivos de guarda,
manifesto ou CI no diff; nenhum teste removido/pulado (só +1 asserção e +1 comentário:
corrigi o cabeçalho obsoleto "refazer 2" para "[refazer 1] t_c8e7e187"); sem id de
produção no diff.

Arquivos (git diff --name-only dia/2026-10-14...HEAD, colado):
src/components/talkx/TalkXTemplateTestDialog.tsx
src/components/talkx/__tests__/TalkXTemplateActions.test.tsx

Comandos (resultado real):
npx vitest run src/components/talkx/__tests__/TalkXTemplateActions.test.tsx → Tests 4 passed (4)
npx vitest run src/components/settings/__tests__/SoundCustomizationPanel.test.tsx → Tests 10 passed (10)
zapp-verify full . → VERDE em db_guard/tipos/lint/migrations; testes com 1 erro flake isolado e provado
