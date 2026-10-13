Especialista: Hugo (area-front-hooks)

CONCLUÍ: a busca da inbox passa a ignorar acento e a casar telefone por dígitos, e o filtro de data aceita só "até".

## O que mudou e por quê
- src/hooks/inbox/chipCounts.ts, em `passesExtraFilters`: nome e e-mail são comparados sem acento e sem caixa (normalização NFD, a mesma regra da busca do chat: `normalizeText`) e o telefone é comparado só por dígitos. Então 'joao' acha 'João' e '11988887777' acha '(11) 98888-7777' (critério 1). A lista (`useInboxFilters`) e o contador (`countByChip`) chamam a mesma função, então o resultado é coerente nos dois.
- src/hooks/inbox/chipCounts.ts, em `passesExtraFilters`: `from` e `to` da janela de data valem cada um por si — só "até" recorta até o fim daquele dia (critério 2). O comentário do intervalo foi atualizado para a semântica nova.

## Prova
- vermelho antes (com o fix revertido para a base): `npx vitest run src/hooks/inbox/__tests__/chipCounts.test.ts src/hooks/inbox/__tests__/useInboxFilters.dia-local.test.tsx` → `Test Files 2 failed (2); Tests 3 failed | 44 passed (47)` (falham a busca sem acento, a busca por dígitos e o "até" sozinho).
- verde depois: `npx vitest run src/hooks/inbox/__tests__` → `Test Files 19 passed (19); Tests 132 passed (132)`.
- testes novos: `src/hooks/inbox/__tests__/chipCounts.test.ts` (contato 'João' com telefone formatado + combos de busca sem acento e por dígitos, conferindo lista × contador) e `src/hooks/inbox/__tests__/useInboxFilters.dia-local.test.tsx` (só "até" recorta; só "de" continua recortando de baixo para cima).

## Como a correção vale em todos os canais de dados
A busca e a janela de data são client-side e passam por `passesExtraFilters` nos dois pontos: a lista (`useInboxFilters`) e o contador (`countByChip`). Não há caminho de realtime nem query server-side de data/busca no inbox (`git grep dateFrom` só acha `useUrlFilters` e `useContactsSearch`). O teste de consistência lista × contador cobre isso.

## Fora do escopo
- `useInboxFilters.ts` não foi alterado: a lógica de busca e de janela de data vive em `chipCounts.ts`, que é o que a lista chama.
- A faixa do pai t_3c225430 não foi trazida: os commits dele não são ancestrais da minha base e a fila `26101312456357.json` o marca como devolvido (refazer 1). O meu fix vive em `chipCounts.ts`, arquivo que o pai não toca — sem conflito. Registrado em comentário no cartão.
- `.tmp/relato.md` é rastreado no repositório e o `hermes-tarefa-fechar` exige o commit: é o único arquivo fora de `src/` no diff.
