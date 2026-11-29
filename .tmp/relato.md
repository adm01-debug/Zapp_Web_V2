Especialista: senior (area-front-componentes)

Refazer 1 do conceito "remover tags/etiquetas de contatos" (entrega anterior
276f626e2c, recusada em 5 pontos). Commit desta entrega: 2ec711d5db, sobre
276f626e2c, sem cherry-pick de outro cartao (branch ja era a do cartao).

Ponto 1 — ContactsView ainda passava uniqueTags para ContactToolbar.
Mudei: ContactToolbar.tsx (removida a prop `uniqueTags` da interface, da
desestruturacao e do repasse ao ContactSearchWithSuggestions);
ContactsView.tsx (removida a passagem `uniqueTags={uniqueTags}` e a variavel
do destructuring do hook); ContactSearchWithSuggestions.tsx (removida a prop
`uniqueTags`, o bloco de sugestoes de tag, o tipo `'tag'`, o rotulo 'Tag' e o
icone Tag do lucide — sem isso a Toolbar nao compilava, pois a prop era
obrigatoria, e texto de etiqueta continuava visivel nas sugestoes da busca).
Hook useContactsSearch inalterado (continua retornando uniqueTags; TG-E e dona).
Teste que prova: suíte de contatos + `tsc -b --force` limpo (antes da mudanca
o tipografiaPisoEscalaContatos.test.tsx passava uniqueTags; sem a remocao da
prop o tsc quebrava). Vermelho/verde específico: mutacao temporaria com botao
'Tags (2)' na Toolbar fez o teste 'Comparar só aparece...' falhar
(1 failed | 6 passed); sem a mutacao, 7 passed.
Saída verde: vitest ContactToolbar.test.tsx — 7 passed.

Ponto 2 — relato fiel ao diff.
Mudei: este relato lista exatamente os 7 arquivos de
`git diff --name-only 276f626e2c...HEAD` (colados abaixo) e nada além disso;
nenhum arquivo fora desses foi tocado (conferido com `git status --short`).
Teste que prova: N/A (ponto de relato; prova = comandos de verificacao
abaixo com resultado real).

Ponto 3 — provas de ausencia nos 4 componentes.
Mudei: novo `__tests__/ContactTagsAbsence.test.tsx` com 5 testes que
renderizam o componente REAL com dados CONTENDO tags (vip/atacado) e afirmam
a ausencia: (a) ContactsTable sem coluna Etiquetas; (b) ContactsTable sem item
'Gerenciar etiquetas' no menu da linha (menu aberto de verdade via openMenu);
(c) ContactAdvancedFilters sem filtro 'Etiqueta'; (d) ContactListItem sem
chips; (e) CRMContactCard sem chips. Cada teste tem assert positivo
anti-vacuo (nome/testid renderizado). Vermelho: com 5 mutacoes temporarias
reintroduzindo cada UI removida, os 5 testes falharam (5 failed). Verde: sem
as mutacoes, 5 passed.
Saída verde: vitest ContactTagsAbsence.test.tsx — 5 passed (2.0s).

Ponto 4 — assercoes de Tags na Toolbar e acao Tag no lote.
Mudei: ContactToolbar.test.tsx — removido `uniqueTags: []` do helper e
adicionado `queryByRole('button', {name:/Tags/})` + not.toBeInTheDocument()
DEPOIS do rerender com 2 selecionados (ponto onde o botao 'Tags (N)' existia;
antes do rerender o bloco Comparar nem renderiza, entao o assert ali nao
provaria nada); BulkActionsBar.test.tsx — novo teste 'não oferece mais a acao
de Tag' com `queryByRole('button', {name:'Tag'})` ausente. Vermelho: botao
'Tags (2)' temporario na Toolbar → 1 failed | 6 passed; botao 'Tag' temporario
na BulkActionsBar → 1 failed | 11 passed. Verde: ambos os arquivos 100%.
Saída verde: Toolbar 7 passed; BulkActionsBar 12 passed.

Ponto 5 — relato lista testes novos + Badge orfaos.
Testes novos: os 5 de ContactTagsAbsence + 1 de BulkActionsBar (acima, com
vermelho/verde). Badge: conferi os 5 arquivos citados — o import segue USADO
em todos (CRMContactCard: selos Ativo/score/WhatsApp; ContactKanbanView:
contagem; ContactDetailPanel: contagem de filtros e sentimento;
ContactsTable: tipo; ContactCard: tipo) — nenhum e selo de tag, nenhum import
orfao; por isso nenhum import foi removido. Excecao real encontrada e
corrigida: ContactSearchWithSuggestions tinha o import Tag do lucide orfao
após a remocao — removido (tsc + eslint limpos).

Extra dentro do ponto 1 (consequencia obrigatoria, sem ela nao compilava):
tipografiaPisoEscalaContatos.test.tsx passava `uniqueTags` para o
ContactSearchWithSuggestions e afirmava o badge 'Tag' — atualizei para a nova
assinatura (só badge 'Empresa', que segue em 10px). E no
ContactSearchWithSuggestions adicionei `eslint-disable-next-line
react-hooks/set-state-in-effect` no efeito pre-existente de buscas recentes
(padrao ja usado no repo; sem ele o lint do arquivo que passei a tocar falha).

Arquivos (`git diff --name-only 276f626e2c...HEAD`):
src/components/contacts/ContactSearchWithSuggestions.tsx
src/components/contacts/ContactToolbar.tsx
src/components/contacts/ContactsView.tsx
src/components/contacts/__tests__/BulkActionsBar.test.tsx
src/components/contacts/__tests__/ContactTagsAbsence.test.tsx
src/components/contacts/__tests__/ContactToolbar.test.tsx
src/components/contacts/__tests__/tipografiaPisoEscalaContatos.test.tsx

Verificacoes (todas rodadas agora no workspace):
- vitest src/components/contacts (suite inteira): 37 arquivos, 264 testes, 264 passed.
- tsc -b --force: limpo, 0 erros.
- eslint nos 7 arquivos do diff: limpo, 0 erros.
- grep -i "tags|etiqueta" em ContactToolbar/ContactsView/ContactSearchWithSuggestions: vazio.
- grep "Gerenciar etiquetas|filterTag" em src/components/contacts (exceto ContactBulkTagDialog orfao e testes): vazio.
- git diff 276f626e2c...HEAD: 14766 caracteres (longe do teto de 90k).

Nota de escopo: ContactBulkTagDialog.tsx ficou sem chamadores (orfao morto,
ninguem renderiza); nao esta na lista de arquivos do cartao, entao nao a
removi — a exclusao pertence ao cartao dono do arquivo. EmailContactPanel
segue com uniqueTags (conceito de e-mail, fora deste cartao).
