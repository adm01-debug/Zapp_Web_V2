Especialista: Hugo (area-front-hooks)

## O que mudou e por quê
- src/hooks/inbox/useContactQuickActions.ts: o hook deixou de ler e de gravar etiquetas de contato. Sobrou só `block` (bloqueio REAL na Evolution, com Desfazer que desbloqueia de verdade). Saíram `tags`, `hasTag`, `withoutTag`, `writeTags`, `addTag`, `removeTag` e `markVip` — o VIP era apenas a tag 'VIP'. A coluna dedicada (`is_vip`/`blocked_at`) NÃO existe no schema desta base (reconhecimento do cartão pai t_e71f3ba9) e o cartão manda não criar migration, então não há onde persistir: a ação de marcar VIP sai junto e o gap fica registrado no cartão (comentários 12951 e 12952).
- src/components/inbox/ContactDetails.tsx: painel ajustado ao hook novo — sem a seção "Tags", sem o caso 'vip' no menu e sem passar `tags` para o cabeçalho. O painel deixa de expor texto de etiqueta a partir deste hook.
- src/components/inbox/contact-details/ContactActionButtons.tsx: item "Marcar VIP" saiu do menu "Mais" (sem o marcador gravado, o item ficaria clicável e sem efeito).
- src/components/inbox/contact-details/ContactHeaderSection.tsx: só os comentários que atribuíam a escrita de tags ao hook (agora falsos).
- src/hooks/inbox/__tests__/useContactQuickActions.test.tsx e src/components/inbox/__tests__/ContactDetails.quickActions.test.tsx: testes de tags/VIP removidos; entrou a prova de que o hook não expõe tags nem VIP e de que bloquear/desfazer não toca a tabela de contatos.

## Prova
- vermelho antes: teste novo rodado no hook ANTIGO → `Test Files 1 failed (1); Tests 3 failed | 3 passed (6)` (as 3 que exigem ausência de tags).
- verde depois: `npx vitest run src/hooks/inbox/__tests__/useContactQuickActions.test.tsx src/components/inbox/__tests__/ContactDetails.quickActions.test.tsx` → `Test Files 2 passed (2); Tests 10 passed (10)`.
- grep do cartão: `git grep -n "\.tags" -- src/hooks/inbox/useContactQuickActions.ts` → sem match.
- verificação: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO` (db_guard, tipos, lint e migrations OK).

## Testes removidos de propósito (não é afrouxamento)
Os casos de tags e de VIP dos dois arquivos saíram JUNTO com a função de tags que o cartão manda remover (o hook não tem mais o que eles exercitavam). Dentro do teste de "Bloquear", a asserção de escrita de etiquetas virou `expect(h.update).not.toHaveBeenCalled()`. Os testes restantes continuam passando.

## Critério de pronto — o que falta
- "hook sem referência a tags de contato": cumprido (`git grep "\.tags"` no hook sem match; `tags`/`markVip`/`addTag`/`removeTag` não existem mais).
- "compilando": cumprido (`zapp-verify --rapido` verde em tipos e lint).
- "lógica de VIP/bloqueio preservada via colunas dedicadas": BLOQUEIO preservado como ação real na Evolution (`update-block-status`), sem etiqueta, com Desfazer que desbloqueia. VIP NÃO pôde ser preservado: as colunas dedicadas não existem nesta base (recon t_e71f3ba9). Vale o fallback do próprio cartão — "se a coluna não existir, apenas remova a escrita em tags e deixe registrado o que falta (sem migration aqui)". O que falta é a coluna `is_vip` (cartões de banco/faixa t_84b84230/t_3d2d385e, na fila do integrador); o cartão irmão de teste t_96f638ab cobre exatamente esse gap.

## O que NÃO fiz e por quê
- Não criei coluna nem migration ("sem migration aqui"): sem coluna dedicada não há onde persistir VIP nem marcador local de bloqueio.
- Arquivos fora da lista do cartão (ContactDetails.tsx, ContactActionButtons.tsx, ContactHeaderSection.tsx e os 2 testes): sem eles o hook não compila, porque o painel consome `tags`/`addTag`/`removeTag`/`markVip`. É a mesma edição de consumidor que o cartão anterior desta trilha já registrava. O teste do hook é do cartão irmão t_96f638ab; aqui ajustei o mínimo para compilar e passar.
- Achado fora do escopo, não tocado: src/services/contact-bulk.service.ts ainda grava etiquetas na tabela de contatos (edição em massa) — comentado no cartão.
