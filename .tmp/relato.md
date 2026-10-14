Especialista: worker (geral)
Especialista da área: Íris (area-front-componentes)

# [retomar] fix(talk-x): links rastreáveis na campanha com mock sem ramo morto (TL-072)

NÃO CONCLUÍ nada pendente: a entrega está concluída, no workspace novo, com o
trabalho anterior trazido por cherry-pick e os conflitos com a ponta atual
resolvidos preservando o que já entrou nela.

## FAIXA DO PAI (transparência do cherry-pick)
Os três commits abaixo são o trabalho ANTERIOR deste mesmo cartão (TL-072), não
de outro cartão; a branch de origem é
`v2/tl-072-links-rastreaveis-refazer-t-2d1f9-2610101034e65f`:
- `2a6b5e3ba` `test(talk-x): remove o ramo morto 'in:' do mock de links rastreaveis`
- `aa83d03d9` `fix(talk-x): wizard do Talk X volta a montar sem AuthProvider no teste`
- `c1423079f` `fix(talk-x): corrige gerenciador de links rastreaveis`
Trazidos para a ponta `dia/2026-10-13` (`453e6b69f9`) por `git cherry-pick`.

## O que mudou e por quê
- `src/hooks/integrations/useTalkXLinks.ts` + `src/components/talkx/links/TalkXLinksManager.tsx`
  (novos): fechamento do item X118 — gerenciador de links rastreáveis do Talk X
  (criar/editar/excluir pela RPC existente `talkx_upsert_link`/`talkx_delete_link`,
  mostrar a URL medida e inserir `{{link:rotulo}}` no editor). É a lacuna
  "Links no motor existem por X021/22; gerenciador integrado ao editor ainda falta".
- `src/components/talkx/TalkXCampaignWizard.tsx`: o passo "Mensagem" monta o
  gerenciador, liga o botão "Inserir na mensagem" ao handle do editor
  (`insertAtCursor`) e passa os rótulos cadastrados como variáveis conhecidas do
  editor (senão `{{link:rotulo}}` recém-inserido apareceria como desconhecido).
- `src/components/talkx/__tests__/TalkXLinksManager.test.tsx` (novo) e
  `.../__tests__/TalkXCampaignWizard.layout.test.tsx` (acréscimo de mock): provas.

## Como resolvi os conflitos do cherry-pick (preservei a ponta atual)
Só `TalkXCampaignWizard.tsx` conflitou (4 blocos). Em todos preservei o que já
estava na ponta `dia/2026-10-13`:
- import de `./talkxShared`: mantive o da ponta (com `fmtAgo`) e acrescentei os
  imports novos (`TalkXLinksManager`, `useTalkXLinks`/`buildTalkxLinkPlaceholder`,
  `useCRMAdminAccess`).
- passo "Mensagem": mantive o `editorRef` (X128, chips inserem no cursor) e
  acrescentei `canEditLinks`/`links`/`knownVariables`; não dupliquei o ref — o
  `onInsertPlaceholder` usa o MESMO `editorRef`.
- `limit={MESSAGE_LIMIT}` da ponta foi preservado (o lado antigo dizia `4096`).
- `knownVariables` passou a ser `knownVariables` (com os rótulos), preservando o
  resto da ponta.
Nenhum marcador de conflito sobrou no arquivo.

## Prova
- lacuna existia na ponta (vermelho): `git cat-file -e dia/2026-10-13:src/components/talkx/links/TalkXLinksManager.tsx`
  → `fatal: path '...TalkXLinksManager.tsx' exists on disk, but not in 'dia/2026-10-13'` (exit 128);
  `git grep -c 'TalkXLinksManager|useTalkXLinks' dia/2026-10-13 -- src` → vazio (exit 1).
- verde depois: `npx vitest run src/components/talkx/__tests__/TalkXLinksManager.test.tsx src/components/talkx/__tests__/TalkXCampaignWizard.layout.test.tsx`
  → `Test Files 2 passed (2); Tests 15 passed (15)`.
- regressão da área: `npx vitest run src/components/talkx` → `Test Files 111 passed (111); Tests 957 passed (957)`.
- verificação: `zapp-verify . --rapido` → `OK tipos`, `OK lint`, `OK db_guard`, `OK migrations`;
  `VERIFY: VERDE SEM BANCO`.

## Estados da tela (conferidos no componente)
Carregando, erro (com "Tentar novamente"), vazio ("Nenhum link rastreável nesta
campanha ainda") e sem rascunho ("Salve o rascunho…") existem em
`TalkXLinksManager.tsx` (linhas 123–208). Sem permissão (`canEdit=false`) a lista
fica visível e nenhum botão de escrita aparece; o servidor continua autoridade.

## O que NÃO fiz e por quê
- Não criei DDL, migration nem Edge Function: o pedido original proíbe e as RPCs
  `talkx_upsert_link`/`talkx_delete_link` já existem (X021/22).
- Não toquei em outro módulo: o diff é só o módulo do título (wizard, o
  gerenciador, o hook de leitura e os dois testes).
- Nada de exportar/baixar/compartilhar; só tokens de cor existentes; nenhum selo
  de canal/origem; sem dependência nova.

Verificação final: `zapp-verify . --rapido` VERDE. Entrega concluída.
