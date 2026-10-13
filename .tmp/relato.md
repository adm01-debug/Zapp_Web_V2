Especialista: Hugo (area-front-hooks)

## O que mudou e por quê
- src/hooks/integrations/useTalkXSegments.ts: nova seção X114 com `applySegmentBulkAction` — executa a ação em lote chamando a RPC guardada `talkx_segment_bulk_action` (entregue em t_9c7ad8fc), com `p_action`, `p_segment_ids` (ids únicos, como a própria RPC) e `p_tag` só na ação `tag`; devolve o resultado POR SEGMENTO. Item barrado pela guarda de uso (X101) chega aqui com `succeeded: false`, `error_code` P0001 e o nome da campanha em `error_message`: o hook repete o veredito do servidor e nunca apresenta bloqueado como aplicado. Lote acima de `BULK_ACTION_MAX_IDS` (200) é dividido e a falha de uma chamada vira falha item a item sem descartar as outras; segmento sem linha na resposta também é falha (`SEM_RESPOSTA`), nunca sucesso. Entrada inválida (seleção vazia, ação `tag` sem tag) falha antes de chamar o servidor.
- src/hooks/integrations/useTalkXSegments.ts: o hook ganhou a seleção em massa (`selectedIds`, `isSelected`, `toggleSelect`, `selectAll`, `clearSelection`) e a execução (`runBulkAction`, `isBulkRunning`, via `useMutation` que invalida lista e KPIs ao terminar). Só ids são guardados — "selecionar todos" é o que a tela passar como visível (filtro/página), não o catálogo.
- src/hooks/integrations/__tests__/useTalkXSegments.acoesEmMassa.test.tsx: teste do hook e da função que prova os pontos acima (8 casos).

## Prova
- vermelho antes: `npx vitest run src/hooks/integrations/__tests__/useTalkXSegments.acoesEmMassa.test.tsx` → `TypeError: applySegmentBulkAction is not a function` / `Tests 8 failed (8)`
- verde depois: `npx vitest run src/hooks/integrations/__tests__/useTalkXSegments.acoesEmMassa.test.tsx` → `Test Files 1 passed (1); Tests 8 passed (8)`
- sem regressão: `npx vitest run src/hooks/integrations/__tests__/useTalkXSegments.test.ts src/hooks/integrations/__tests__/useTalkXSegments.dia-calendario.test.ts` → `Test Files 2 passed (2); Tests 31 passed (31)`
- sem regressão na tela que consome o hook: `npx vitest run src/components/talkx/__tests__/` → `Test Files 95 passed (95); Tests 822 passed (822)`

## O que NÃO fiz e por quê
- Não toquei em src/components/talkx/TalkXSegments.tsx: a interface da seleção em massa e o retorno visual por segmento são do cartão filho t_3f4fb8ba (perfil iris). Aqui a entrega é o estado e a chamada da RPC no hook; o componente segue intocado para não cruzar áreas.
- Nenhuma migration: a RPC `talkx_segment_bulk_action` já foi entregue em t_9c7ad8fc; este cartão só a consome.
