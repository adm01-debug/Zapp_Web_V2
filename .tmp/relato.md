Especialista: worker (design) (design-system-zapp)

## O que mudou e por quê
- src/components/inbox/__tests__/StatusChips.test.tsx: a prova "aplica o mesmo estilo ativo dos demais chips em Arquivadas" ainda cobrava os tokens do design ANTIGO — `border-primary/50` no chip ativo e `text-muted-foreground` no inativo. O design do dono (entrega a80cac0db, "chips de status em pílula grande com badge redondo") mudou o ativo para `border-primary` + anel (`ring-2 ring-primary/40`) e o texto inativo para `text-foreground`. Alinhei a lista de tokens ao que o componente REALMENTE renderiza e acrescentei a checagem de PARIDADE (o chip Arquivadas ativo tem de sair com as MESMAS classes de outro chip ativo), que era o propósito do teste e não envelhece junto com um token.
- O componente `conversation-list/StatusChips.tsx` veio pelo cherry-pick da entrega (a80cac0db), empilhada sobre dia/2026-10-13 — nenhuma edição minha nele.

## Prova
- vermelho antes: `bun run test src/components/inbox/__tests__/StatusChips.test.tsx` → `Tests 1 failed | 18 passed (19)`, `Error: expect(element).toHaveClass("border-primary/50")` em `StatusChips.test.tsx:106`.
- verde depois: `bun run test src/components/inbox/__tests__/StatusChips.test.tsx` → `Test Files 1 passed (1); Tests 19 passed (19)`.
- verde amplo (área): `bun run test src/components/inbox/__tests__` → `Test Files 75 passed (75); Tests 482 passed (482)`, 0 falhas e 0 pulados.
- verificação: `zapp-verify . --rapido` → `OK db_guard / OK tipos / OK lint / OK migrations` e `VERIFY: VERDE SEM BANCO (107s)` (o banco não entra neste cartão).
- mutação: injetei uma classe extra só no chip Arquivadas ativo → `FAIL ... aplica o mesmo estilo ativo dos demais chips em Arquivadas`, `AssertionError: expected 'bg-accent border border-primary flex …' to be 'MUTACAO-PARIDADE bg-accent border bor…'` (`Tests 1 failed | 18 passed`); revertida, verde de novo. `git grep MUTACAO-PARIDADE` no componente: sem resultado.

## Pontos do revisor (cartão [refazer] — "O QUE FAZER")
- Ponto 1: parti do commit da entrega com `git cherry-pick a80cac0db` (o commit de CÓDIGO da entrega; a ponta abcef6f8e é só `docs` de `.tmp/relato.md`, não traz código). O cherry-pick aplicou limpo sobre dia/2026-10-13 (auto-merge só no arquivo de teste). Não recomecei nada.
- Ponto 2: reproduzi sobre a base atual — `bun run test src/components/inbox/__tests__/StatusChips.test.tsx` → 1 teste vermelho com 2 tokens desalinhados (o primeiro abortava a asserção e escondia o segundo). A causa era o TESTE que a entrega deixou desalinhado, não o componente. Corrigi o teste (`src/components/inbox/__tests__/StatusChips.test.tsx`) SEM afrouxar asserção: troquei os 2 tokens pelos valores reais e ADICIONEI a comparação de paridade entre chips ativos (prova por mutação acima).
- Ponto 3: provei com o mesmo comando VERDE (`Tests 19 passed (19)`) e `zapp-verify . --rapido` VERDE (107s). Sha da entrega empilhada: a80cac0db; commits desta correção: 4b387e74c (teste) e o commit do relato.

## O que NÃO fiz e por quê
- Não toquei em StatusChips.tsx: o design é a entrega; o defeito era o teste desalinhado.
- jsdom não prova cor nem tamanho — aqui a prova é de estrutura/classe (o que o jsdom pode afirmar); o efeito visual do novo design fica no teste "pílula grande" do mesmo arquivo.
- Não converti o `it.todo` citado no comentário do worker (testes): o arquivo `ConversationListSidebar.topoNovo.test.tsx` NÃO existe nesta base (só há `ConversationListSidebar.topo.test.tsx`, sem esse todo). É item 3 do cartão t_af5f0777; fora deste [refazer].
