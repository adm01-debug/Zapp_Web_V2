Especialista: worker (design) (design-system-zapp)

## O que mudou e por quê
- src/components/inbox/__tests__/StatusChips.test.tsx: a prova "aplica o mesmo estilo ativo dos demais chips em Arquivadas" ainda cobrava os tokens do design ANTIGO — `border-primary/50` no chip ativo e `text-muted-foreground` no inativo. O design do dono (entrega a80cac0db, "chips de status em pílula grande com badge redondo") mudou o ativo para `border-primary` + anel (`ring-2 ring-primary/40`) e o texto inativo para `text-foreground`. Alinhei a lista de tokens ao que o componente REALMENTE renderiza e acrescentei a checagem de PARIDADE (o chip Arquivadas ativo tem de sair com as MESMAS classes de outro chip ativo), que era o propósito do teste e não envelhece junto com um token.
- O componente `conversation-list/StatusChips.tsx` veio pelo cherry-pick da entrega a80cac0db, empilhada sobre dia/2026-10-13 — nenhuma edição minha nele.

## Prova
- vermelho antes: `bun run test src/components/inbox/__tests__/StatusChips.test.tsx` → `Tests 1 failed | 18 passed (19)`, `Error: expect(element).toHaveClass("border-primary/50")` em `StatusChips.test.tsx:106`.
- verde depois: `bun run test src/components/inbox/__tests__/StatusChips.test.tsx` → `Test Files 1 passed (1); Tests 19 passed (19)`.
- verde amplo (área): `bun run test src/components/inbox/__tests__` → `Test Files 75 passed (75); Tests 482 passed (482)`, 0 falhas e 0 pulados.
- mutação: injetei uma classe extra só no chip Arquivadas ativo → `FAIL ... aplica o mesmo estilo ativo dos demais chips em Arquivadas`, `AssertionError: expected 'bg-accent border border-primary flex …' to be 'MUTACAO-PARIDADE bg-accent border bor…'` (`Tests 1 failed | 18 passed`); revertida a mutação, verde de novo. `git grep MUTACAO-PARIDADE` no componente: sem resultado (workspace limpo, só o teste alterado).

## Pontos do revisor (cartão [refazer])
- Ponto 1: a causa foi corrigida no TESTE desalinhado, não no componente — o componente carrega o design aprovado; o teste é que cobrava tokens antigos. Nenhuma asserção foi afrouxada: troquei 2 tokens para os valores reais do componente e ADICIONEI a comparação de paridade entre chips ativos (prova por mutação acima).

## O que NÃO fiz e por quê
- Não toquei em StatusChips.tsx: o design é a entrega; o defeito era o teste desalinhado.
- Medi no base dia/2026-10-13: o vermelho é 1 teste com 2 tokens desalinhados dentro dele (o primeiro abortava a asserção e escondia o segundo), não 2 testes separados como o cartão descrevia. Ambos corrigidos.
- jsdom não prova cor nem tamanho — aqui a prova é de estrutura/classe, que é o que o jsdom pode afirmar; o efeito visual do novo design fica no teste de pílula grande do mesmo arquivo.
