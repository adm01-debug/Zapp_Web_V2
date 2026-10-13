Especialista: hugo

## O que mudou e por quê
- src/hooks/inbox/useBulkActions.ts (removido): o hook montava `fromTable(tableName).delete().in('id', ids)` a partir de um `tableName?: string` arbitrário, sem lista de tabelas permitidas, e tinha ramo `tableName === 'contacts'` (edição em massa de contatos é só do Singu). Sem consumidor de produção, o hook inteiro saiu — é isso que fecha o critério "nenhum delete em massa por tabela arbitrária". `git grep -n "useBulkActions" -- src` devolvia só o próprio módulo, o barrel e os testes.
- src/hooks/inbox/index.ts: tirei `export * from './useBulkActions'` e a menção a `useBulkActions` no comentário de exemplo do barrel.
- src/hooks/__tests__/useBulkActions.test.tsx (removido) e src/hooks/__tests__/useBulkActions.archive-fsm.test.tsx (removido): os dois exercitavam o hook removido (o segundo provava o ramo `contacts`), então não sobra comportamento a testar; mantê-los seria importar módulo inexistente.
- src/hooks/__tests__/useBulkActions.removido.test.ts (novo): guarda de resíduo no padrão de `ResiduoVisaoGeral.test.ts` — afirma que o arquivo do hook não voltou ao repositório e que nenhum módulo de src aponta para `useBulkActions`. Se o hook voltar, tem que voltar com consumidor real e allowlist, e a guarda sai no mesmo cartão.

## Escopo do diff
- 6 arquivos: 3 de teste (2 removidos — `useBulkActions.test.tsx` e `useBulkActions.archive-fsm.test.tsx` — e 1 novo, `useBulkActions.removido.test.ts`, com 2 casos), 1 de produção removido (`useBulkActions.ts`), 1 de produção alterado (`index.ts`) e `.tmp/relato.md` (arquivo de relato já versionado na base, atualizado).
- O cartão mandou remover o código JUNTO com os testes ("atualize/apague os testes"): a remoção dos dois testes existentes é a execução desse item, não afrouxamento.

## Prova
- vermelho antes: `npx vitest run src/hooks/__tests__/useBulkActions.removido.test.ts` → `Test Files 1 failed (1); Tests 2 failed (2)` (hook presente em disco e 4 referências em src, incluindo `index.ts`).
- verde depois: `npx vitest run src/hooks/__tests__/useBulkActions.removido.test.ts` → `Test Files 1 passed (1); Tests 2 passed (2)`.
- sem regressão: `npx vitest run src/hooks` → `Test Files 359 passed (359); Tests 3304 passed | 19 expected fail | 5 todo (3328)`.

## O que NÃO fiz e por quê
- Não criei `BULK_ACTIONS_ALLOWLIST`: o cartão só pede a allowlist no caso de surgir consumidor por import dinâmico; `git grep -n "import(" -- src/hooks/inbox` não tem import dinâmico e não há consumidor de produção.
- Toquei em `src/hooks/__tests__/useBulkActions.archive-fsm.test.tsx`, que não está na lista dos três arquivos do cartão — é necessário: ele importa `@/hooks/inbox/useBulkActions` e sem a remoção o arquivo quebraria a suíte.
