Especialista: Íris (area-front-componentes)

## O que mudou e por quê
Entrega original de t_4a722b90 (cherry-pick de 70605fb51f; a2f7990c5 é só o `.tmp/relato.md` da entrega) — traduz para pt-BR o nome acessível dos primitivos de UI — mais o alinhamento do teste que ela desalinhou. Arquivo por arquivo:
- `src/components/ui/dialog.tsx`: o botão de fechar do `DialogContent` passa de "Close" para "Fechar" (sr-only).
- `src/components/ui/sheet.tsx`: idem no `SheetContent` — "Close" → "Fechar".
- `src/components/ui/breadcrumb.tsx`: "More" → "Mais" (`BreadcrumbEllipsis`).
- `src/components/ui/pagination.tsx`: "Previous"/"Next"/"More pages" → "Anterior"/"Próximo"/"Mais páginas" (rótulos visíveis e `aria-label`).
- `src/components/ui/toast.tsx`: restaura o `aria-label` "Fechar" do `ToastClose`.
- `src/components/ui/sidebar/sidebar-primitives.tsx`: "Toggle Sidebar" → "Alternar barra lateral" (`SidebarTrigger` e `SidebarRail`).
- `src/components/ui/__tests__/primitivos-a11y-pt.test.tsx`: teste novo que renderiza cada primitivo real e prova o nome acessível em pt-BR.
- `src/components/catalog/__tests__/ProductDetailDialog.test.tsx`, `src/components/email/__tests__/EmailChatThread.previaAnexo.test.tsx`, `src/components/inbox/media-gallery/__tests__/MediaPreviewDialog.test.tsx`, `src/components/settings/media-library/__tests__/AIGenerateDialog.test.tsx`: os 4 testes que buscavam o fechar do primitivo por "Close" passam a buscá-lo por "Fechar".
- `src/components/talkx/__tests__/TalkXSuppressionReasons.test.tsx`: o modal "Gerenciar motivos" passou a expor DOIS botões com o nome acessível "Fechar" — o ícone do primitivo `DialogContent` (o X, com "Fechar" em `sr-only`) e o botão de ação do rodapé (`GhostButton`). A consulta `getByRole('button', { name: /^Fechar$/i })` então passou a achar dois elementos e estourou. Alinhei o teste para mirar o botão de ação do rodapé (o que NÃO traz ícone `svg`), sem afrouxar nenhuma asserção: continua exigindo um botão "Fechar" e que o clique nele feche o modal.

## Prova
- vermelho antes (só o cherry-pick da entrega, teste como estava): `bun run test src/components/talkx/__tests__/TalkXSuppressionReasons.test.tsx` → `Tests 2 failed | 1 passed (3)` — "Found multiple elements with the role button and name /^Fechar$/i" em `TalkXSuppressionReasons.test.tsx:128` e `:134`.
- verde depois: mesmo comando → `Test Files 1 passed (1); Tests 3 passed (3)`, 0 falhas, 0 pulados.
- entrega original intacta: `bun run test src/components/ui/__tests__/primitivos-a11y-pt.test.tsx` → `Test Files 1 passed (1); Tests 6 passed (6)`.
- verificação: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO` (db_guard OK, tipos OK, lint OK, migrations OK; exit 0).

## Pontos do revisor (refazer)
- Ponto 1: partir do commit da entrega com cherry-pick, não recomeçar — feito: cherry-pick de 70605fb51f, o commit de código da branch v2/a11y-textos-primitivos-ui-2610121623d000 (a tradução acima).
- Ponto 2: reproduzir sobre a ponta de dia e corrigir a causa sem afrouxar asserção — feito: vermelho reproduzido em `TalkXSuppressionReasons.test.tsx` e teste alinhado (seção Prova).
- Ponto 3: provar verde + `zapp-verify . --rapido` e citar o sha — feito nas linhas da seção Prova; o commit deste refazer é o `chore(relato)` no topo da branch (entrega original em 594e18a25a, teste em c9876d6014).

## O que NÃO fiz e por quê
- Não toquei nos primitivos de UI nem em `src/components/talkx/TalkXSuppression.tsx`: a tradução dos nomes acessíveis é o produto do cartão e está correta; a regressão era só o teste desalinhado pela colisão de nomes.
