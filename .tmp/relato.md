Especialista: iris

## O que mudou e por quê
- src/lib/formatters.ts: novo helper interno `toValidDate` + marcador `DATA_INVALIDA = '—'`; `formatRelativeTime`, `formatSmartDate`, `formatShortDate` e `formatFullDateTime` agora devolvem `—` quando a data é inválida (string vazia/só espaços, texto livre, `null`/`undefined`, `Date` inválido) em vez de passar `Invalid Date` ao date-fns, que lançava `RangeError: Invalid time value`.
- src/components/inbox/VirtualizedRealtimeList.tsx: a linha do último horário trocou a chamada crua `formatDistanceToNow(new Date(lastMessage.created_at), { addSuffix: false, locale: ptBR })` por `formatRelativeTime(lastMessage.created_at, { addSuffix: false })` — data inválida não derruba mais a linha. O `addSuffix: false` foi mantido como parâmetro opcional novo do helper para não mudar o texto já exibido no inbox.
- src/lib/__tests__/formatters.test.ts e src/components/inbox/__tests__/VirtualizedRealtimeList.test.tsx: testes com data inválida em cada formatador e na linha real da lista (componente real, sem mock do formatador).

Sem dependência nova; nenhuma migration; nada de exportar/baixar/imprimir; texto de interface continua em pt-BR.

## Prova (vermelho antes -> verde depois)
- vermelho antes: `npx vitest run src/lib/__tests__/formatters.test.ts` (com os testes novos, SEM o fix) → `Tests 24 failed | 33 passed | 2 expected fail`, com `RangeError: Invalid time value` em `formatFullDateTime src/lib/formatters.ts:41`.
- verde depois: `npx vitest run src/lib/__tests__/formatters.test.ts src/components/inbox/__tests__/VirtualizedRealtimeList.test.tsx` → `Test Files 2 passed (2); Tests 74 passed | 2 expected fail`.
- verificação do cartão: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO` (db_guard OK; tipos OK; lint OK; migrations OK).

## O que NÃO fiz e por quê
- Itens opcionais do cartão (`formatBytesCompact`, `formatTimeHMS`, `getInitialsFromNameOrEmail`) não existem em `src/lib/formatters.ts` (conferido); não criei função nova fora do defeito pedido.
- O agrupamento `isToday/isYesterday` em `VirtualizedRealtimeList.tsx` (linhas 136-138) já tolera data inválida (devolve grupo "Mais antigas", sem lançar) — deixado como está, fora do escopo do helper.
