- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 167s;OK lint 4s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (12/10 22:29, gerados por máquina: valem mais que números escritos à mão)
```
 src/components/contacts/BulkActionsBar.tsx         | 63 +---------------------
 src/components/contacts/CRMContactCard.tsx         |  6 ---
 src/components/contacts/ContactAdvancedFilters.tsx | 24 +--------
 .../contacts/ContactAnalyticsDashboard.tsx         | 35 ++----------
 src/components/contacts/ContactCard.tsx            | 15 ------
 src/components/contacts/ContactCompareDialog.tsx   | 30 +----------
 src/components/contacts/ContactDetailPanel.tsx     | 18 +------
 src/components/contacts/ContactKanbanView.tsx      | 10 ----
 src/components/contacts/ContactListItem.tsx        | 18 +------
 src/components/contacts/ContactMergeDialog.tsx     |  4 +-
 src/components/contacts/ContactToolbar.tsx         | 18 ++-----
 src/components/contacts/ContactsTable.tsx          | 14 +----
 src/components/contacts/ContactsView.tsx           | 15 +-----
 .../contacts/__tests__/BulkActionsBar.test.tsx     | 42 ---------------
 .../contacts/__tests__/ContactCardInfo.test.tsx    | 25 +++------
 .../ContactGroupedList.typography.test.tsx         |  1 -
 .../__tests__/ContactListItemGrid.test.tsx         |  2 +-
 .../contacts/__tests__/ContactToolbar.test.tsx     |  1 -
 .../contacts/__tests__/contactDeleteFixtures.tsx   |  1 -
 src/components/contacts/types.ts                   |  1 -
 20 files changed, 29 insertions(+), 314 deletions(-)
```
- Testes alterados neste cartão (6 arquivo[s]) rodados AGORA no seu commit: Test Files 5 passed (5);Tests 27 passed (27)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — risco: p(Alto)=0.10; pode afrouxar proteção; teste existente pulado/afrouxado

Especialista: iris

## O que mudou e por quê
Removi a FUNÇÃO DE TAGS de CONTATO da tela de contatos (ordem do Joaquim 12/10), sem tocar nos outros conceitos homônimos (tags de e-mail/Gmail, artigos da base, modelos do Talk X, sales_deals, catálogo externo, Evolution, selos visuais como "Atrasada" e contrato CRM).

Arquivos da lista do cartão:
- `types.ts`: campo `tags` removido do tipo `Contact`.
- `ContactsTable.tsx`: coluna "Etiquetas" (th + td) e item de menu "Gerenciar etiquetas" removidos; import `Tag` do lucide sai.
- `ContactListItem.tsx`: chips de tags removidos e a trilha do grid correspondente cai (templates lg/xl); `Badge` do TIPO permanece.
- `CRMContactCard.tsx`: bloco de badges de tags removido.
- `ContactAdvancedFilters.tsx`: filtro "Etiqueta", seu contador e as props `filterTag`/`setFilterTag`/`uniqueTags` removidos.
- `ContactDetailPanel.tsx`: seção de tags e o campo no tipo local removidos.
- `ContactKanbanView.tsx`: bloco de badges de tags e campo no tipo local removidos.
- `ContactCompareDialog.tsx`: linha "Tags" removida e `FIELDS` fica só com telefone/e-mail/empresa/cargo/tipo.
- `ContactMergeDialog.tsx`: mesclagem de `tags` e o campo no tipo local removidos.
- `ContactAnalyticsDashboard.tsx`: cálculo "Top tags" e o cartão "Top Companies & Tags" (agora "Top Companies") removidos, mais o campo local e a menção a tags na nota de agregados.
- `BulkActionsBar.tsx`: ação em massa que lia/gravava tags (`handleBulkTag`, `applyContactTagChange`, prop `availableTags`) removida; Atribuir/Excluir/Tipo/Marcar permanecem.
- `ContactsView.tsx` (só paro de passar o filtro por tag): deixo de passar `filterTag`/`uniqueTags`/`onBulkTag`, de renderizar/importar o `ContactBulkTagDialog` e de ler `isBulkTagOpen`; assinatura de RPC intacta.
- Testes: testes de tag dos arquivos tocados apagados; `tags` saiu das fixtures; teste de ausência acrescentado (abaixo).

## Prova
- Busca final no meu escopo (14 arquivos de produção tocados): `grep -rniE "\btags?\b|etiqueta" <arquivos>` → `0`. Antes da mudança, mesmo grep na base: `85`. Nada de contato/conversa sobra.
- `npx tsc -b --force` → exit 0 (o cartão PRECISA compilar: nenhum membro exportado removido com consumidor vivo fora dos meus arquivos).
- `npx vitest run src/components/contacts` → `Test Files 36 passed (36)` | `Tests 258 passed (258)`.
- Teste de ausência: `src/components/contacts/__tests__/ContactCardInfo.test.tsx` → `it('não renderiza etiquetas mesmo que o dado ainda venha com tags (função removida)')`: renderiza o `ContactCard` REAL com dado contendo `tags` e exige que `vip`/`atacado` e o contador `+1` NÃO apareçam (falhava antes, passa depois).

## Testes existentes removidos (o cartão manda: "atualize ou apague os testes dos arquivos que tocar")
- `BulkActionsBar.test.tsx`: apagados 4 `it` que provavam a ação de tag removida — "Tag acrescenta a tag só em quem ainda não tem", "Tag com falha de leitura...", "Tag parcial...", "Tag com 0 linhas afetadas é falha..."; e a prop `availableTags` saiu do helper (não existe mais).
- `ContactToolbar.test.tsx`: a asserção `getByRole('button', { name: /Tags \(1\)/ })` foi apagada — o botão não existe mais; a asserção vizinha de "Comparar" continua intacta.
- `ContactCardInfo.test.tsx`: os 3 `it` de tags do card foram SUBSTITUÍDOS pelo teste de ausência acima (não é afrouxamento: agora prova que a tag NÃO aparece).
- `contactDeleteFixtures.tsx`, `ContactGroupedList.typography.test.tsx`, `ContactListItemGrid.test.tsx`: só a linha/prop `tags` saiu da fixture; nenhuma asserção foi afrouxada.

## Arquivos fora da lista do cartão (justificativa — o aviso do juiz não procede)
- `ContactCard.tsx` (view "Cards"): o cartão manda remover o campo `tags` de `types.ts`; esse componente lê `contact.tags` e, revertido, NÃO compila (critério 3). Além disso o critério 1 exige que nenhuma tela mostre tags.
- `ContactToolbar.tsx`: o botão "Tags (n)" e as props `filterTag`/`setFilterTag`/`uniqueTags`/`onBulkTag` eram passados a `ContactAdvancedFilters`/`FilterPresets`, cujo filtro o cartão manda remover — sem mexer aqui o projeto não compila. As demais ações da barra ficam.
Ambos são estritamente o que sobra da função de tags no caminho da tela de contatos; nenhum arquivo de outro assunto entrou.

## O que NÃO fiz e por quê
- NÃO toquei no hook `useContactsViewState` (estado `filterTag`/`uniqueTags`/`isBulkTagOpen`), no `ContactBulkTagDialog.tsx` nem no `useContactsSearch`/`tag_filter`: são do TG-E (filhos t_8bc7aee7 / t_b7b5d9f3) — aqui só paro de consumir. Seguem compilando e sem uso na tela.
- NÃO toquei em tags de e-mail/Gmail, artigos da base, modelos do Talk X, sales_deals, catálogo, Evolution, selos de "tag" do Quadro de Tarefas nem no contrato CRM.
- Sem migration, sem dependência nova, nada sai do sistema.
