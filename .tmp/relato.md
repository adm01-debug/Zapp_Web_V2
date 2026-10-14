Especialista: Íris (area-front-componentes)

## Motivo da retomada
A entrega anterior (aprovada em 12/10) ficou em conflito com a ponta dia/2026-10-13. Criei o workspace na ponta (338a420d1e) e trouxe o trabalho anterior com `git cherry-pick -n ab88efa83`; um único conflito, resolvido preservando o que já entrou na ponta.

## O que mudou e por quê
- src/hooks/integrations/useTalkXSegments.ts: o recorte da biblioteca passa a viver na URL (segq / segorigem / segstatus / segtag / segproprietario / segpagina / segporpagina) e o tamanho de página vira preferência do operador, com padrão 10 e as opções do kit (8/10/20/50). `formatSegmentLibraryUrl` só toca as chaves `seg*`, então os parâmetros do módulo (tab/view/wizard) continuam intactos. Critérios 1, 2 e 3.
- src/components/talkx/TalkXSegments.tsx: filtros de tag e de proprietário com opções tiradas dos PRÓPRIOS segmentos (`tags` de X101 e `creator` do join), filtro de status Rascunho, "Limpar filtros" que zera a fatia e devolve a URL ao endereço limpo, e paginação pelo `TalkXPagination` do kit. Critérios 1, 2 e 3.
- src/components/talkx/__tests__/TalkXSegments.filtrosPaginacao.test.tsx (novo): 6 casos que renderizam o TalkXSegments real e disparam o evento do usuário (combobox/click). Critério 4.
- src/components/talkx/__tests__/TalkXPaginacao.tamanhoPagina.test.tsx: citação do caso "Segmentos", que fixava o padrão antigo de 8 por página (agora 10) — detalhe abaixo.

## Como resolvi o conflito
O conflito era só em TalkXSegments.tsx e era a mesma tela em duas versões:
- ponta dia/2026-10-13 (338a420d1e): construtor por endereço (X111) — `route`, `routedSeed`, `activeEditing`, `openBuilder`/`openNew`/`openEdit`/`closeBuilder` com `pushTalkXSegmentsRoute`/`replaceTalkXSegmentsRoute`;
- trabalho anterior (ab88efa83): construtor por estado local (`setMode('list'|'edit')`) + os helpers de filtro.
Ficou a versão da PONTA (mais nova) e acrescentei só os helpers de filtro do trabalho anterior (`setFilterValue`, `setSearch`, `setPage`, `clearFilters`, `choosePageSize`, `hasActiveFilters`). O import de `TalkXNoData` do lado anterior saiu: ele não existe mais em `src/components/talkx/talkxShared.ts`. Os imports ficaram com a união dos dois lados (`useCallback` mantido, usado pelo `syncFromBrowserHistory` da ponta).

## Prova
- vermelho antes (código na base 338a420d1e, sem o cherry-pick, com o teste novo no lugar):
  `npx vitest run src/components/talkx/__tests__/TalkXSegments.filtrosPaginacao.test.tsx` → `Test Files 1 failed (1); Tests 6 failed (6)`; primeira falha: `expected 'Mostrando 1 a 8 de 12 segmentos' to be 'Mostrando 1 a 10 de 12 segmentos'`.
- verde depois (código cherry-pickado + conflito resolvido):
  `npx vitest run src/components/talkx/__tests__/TalkXSegments.filtrosPaginacao.test.tsx` → `Test Files 1 passed (1); Tests 6 passed (6)`.
- regressão da área tocada (testes de talkx + hook):
  `npx vitest run src/components/talkx/__tests__/ src/hooks/integrations/__tests__/useTalkXSegments.test.ts ...` → `Test Files 98 passed (98); Tests 859 passed (859)`.

## FAIXA DO PAI
Os commits deste diff não são de outro cartão: são o trabalho anterior DESTE MESMO cartão (t_ceb242af, TL-135c), commit ab88efa83, trazido por `git cherry-pick` como o cartão de retomada manda. Os 4 arquivos do diff são os 4 arquivos daquele commit.

## Arquivo fora da lista de "ARQUIVOS QUE PODE TOCAR"
`src/components/talkx/__tests__/TalkXPaginacao.tamanhoPagina.test.tsx` não casa com `TalkXSegments*.test.*`. Ele entra porque o caso "Segmentos" fixava o padrão antigo de 8 por página e o critério 3 deste cartão muda o padrão para 10: sem o ajuste o teste existente fica vermelho por contrato antigo (8→10 e a 2ª página de 9..12 para 11..12). Não é afrouxamento — a asserção é a mesma, com o número novo do contrato. Registrado também em comentário no cartão.

## O que NÃO fiz e por quê
- Nada pendente desta fatia. A verificação em lote (`zapp-verify . --rapido`) roda no `hermes-tarefa-fechar`.
