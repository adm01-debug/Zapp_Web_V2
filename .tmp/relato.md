Especialista: worker (design) (design-system-zapp)

CONCLUÍ: o cartão está resolvido. O teste que a entrega deixou desalinhado está corrigido sem afrouxar asserção; a suíte da área e o `zapp-verify` estão verdes.

## O que mudou e por quê
- src/components/inbox/conversation-list/StatusChips.tsx: trazido pelo `git cherry-pick a80cac0db` (o commit de CÓDIGO da entrega; a ponta `abcef6f8e` é só `docs`). É o design de pílula grande — sem edição autoral minha nele.
- src/components/inbox/__tests__/StatusChips.test.tsx: alinhei os 2 tokens velhos ao design novo (ativo `border-primary/50` → `border-primary` + anel `ring-2 ring-primary/40`; inativo `text-muted-foreground` → `text-foreground`) e acrescentei a PARIDADE (chip Arquivadas ativo = mesmas classes de outro chip ativo).

## Evidência limpa
- vermelho antes: `bun run test src/components/inbox/__tests__/StatusChips.test.tsx` → `Tests 1 failed | 18 passed (19)` — `Error: expect(element).toHaveClass("border-primary/50")` (StatusChips.test.tsx:106).
- verde depois: `bun run test src/components/inbox/__tests__/StatusChips.test.tsx` → `Test Files 1 passed (1); Tests 19 passed (19)`.
- área: `bun run test src/components/inbox/__tests__` → `Test Files 75 passed (75); Tests 482 passed (482)`.
- verificação: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (107s)` com `OK db_guard / OK tipos / OK lint / OK migrations`.
- mutação: classe extra só no chip Arquivadas ativo → `AssertionError ... MUTACAO-PARIDADE` (`Tests 1 failed | 18 passed`); revertida, verde de novo.

## Pontos do revisor (cartão [refazer] — "O QUE FAZER")
- Ponto 1: cherry-pick do commit de código da entrega `a80cac0db`; aplicou limpo sobre dia/2026-10-13.
- Ponto 2: reproduzi o vermelho (`Tests 1 failed | 18 passed`) e corrigi o teste desalinhado em StatusChips.test.tsx sem afrouxar asserção.
- Ponto 3: mesmo comando VERDE (`Tests 19 passed (19)`); `zapp-verify . --rapido` VERDE (107s); sha da entrega empilhada `a80cac0db`.

## Notas
- Diff vs dia/2026-10-13: 3 arquivos (os 2 acima + .tmp/relato.md).
- jsdom não prova cor nem tamanho; a prova aqui é de classe/estrutura, que é o que o jsdom afirma.
- `it.todo` do comentário do worker (testes): `ConversationListSidebar.topoNovo.test.tsx` não existe nesta base (é item 3 do cartão t_af5f0777).
