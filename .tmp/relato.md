Especialista: Íris (area-front-componentes)

## O que mudou e por quê
- `src/components/ui/*` + 4 testes que buscavam "Close": a entrega original de t_4a722b90, preservada por cherry-pick de 70605fb51f — traduz para pt-BR o nome acessível dos primitivos de UI (Dialog/Sheet "Fechar", Breadcrumb "Mais", Pagination "Anterior"/"Próximo"/"Mais páginas", ToastClose `aria-label` "Fechar", Sidebar "Alternar barra lateral"). (a2f7990c5 é só o `.tmp/relato.md` da entrega; o commit de código é 70605fb51f.)
- `src/components/talkx/__tests__/TalkXSuppressionReasons.test.tsx`: o modal "Gerenciar motivos" passou a expor DOIS botões com o nome acessível "Fechar" — o ícone do primitivo `DialogContent` (o X, com "Fechar" em `sr-only`) e o botão de ação do rodapé (`GhostButton`). A consulta `getByRole('button', { name: /^Fechar$/i })` então passou a achar dois elementos e estourou. Alinhei o teste para mirar o botão de ação do rodapé (o que NÃO traz ícone `svg`), sem afrouxar nenhuma asserção: continua exigindo um botão "Fechar" e que o clique nele feche o modal.

## Prova
- vermelho antes (só o cherry-pick da entrega, teste como estava): `bun run test src/components/talkx/__tests__/TalkXSuppressionReasons.test.tsx` → `Tests 2 failed | 1 passed (3)` — "Found multiple elements with the role button and name /^Fechar$/i" em `TalkXSuppressionReasons.test.tsx:128` e `:134`.
- verde depois: mesmo comando → `Test Files 1 passed (1); Tests 3 passed (3)`, 0 falhas, 0 pulados.
- entrega original intacta: `bun run test src/components/ui/__tests__/primitivos-a11y-pt.test.tsx` → `Test Files 1 passed (1); Tests 6 passed (6)`.
- verificação: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO` (db_guard OK, tipos OK, lint OK, migrations OK; exit 0).

## Pontos do revisor (refazer)
- Ponto 1: partir do commit da entrega com cherry-pick, não recomeçar — feito: cherry-pick de 70605fb51f (commit de código da branch v2/a11y-textos-primitivos-ui-2610121623d000).
- Ponto 2: reproduzir sobre a ponta de dia e corrigir a causa sem afrouxar asserção — feito: vermelho reproduzido em TalkXSuppressionReasons.test.tsx e teste alinhado (seção Prova).
- Ponto 3: provar verde + `zapp-verify . --rapido` e citar o sha — feito; o topo desta entrega é `c9876d6014` (entrega original em `594e18a25a`).

## O que NÃO fiz e por quê
- Não toquei nos primitivos de UI nem em TalkXSuppression.tsx: a tradução dos nomes acessíveis é o produto do cartão e está correta; a regressão era só o teste desalinhado pela colisão de nomes.
