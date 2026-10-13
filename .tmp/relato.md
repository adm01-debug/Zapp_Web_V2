Especialista: hugo (area-front-hooks)

## Como resolvi o motivo da retomada
Motivo registrado: aprovado, mas CONFLITAVA com a ponta de `dia/2026-10-12`. No workspace novo (BASE=dia/2026-10-13) a ponta de 12/10 JÁ é ancestral do HEAD (`git merge-base --is-ancestor dia/2026-10-12 HEAD` → sim), então não havia rebase a fazer: as fontes `src/hooks/tasks/workItemFormat.ts` e `src/hooks/tasks/workItemPresets.ts` já entraram na ponta (commit 2824a59405) e são IDÊNTICAS às da branch anterior (`git diff HEAD 7aa8db7141 -- <as duas fontes>` → vazio; `7aa8db7141` = branch v2/refazer-regra-datas-presets...). Faltava só o reforço de testes do cartão. Trouxe-o aplicando o diff entre a ponta e a branch anterior (`git apply`), preservando o que já estava na ponta e deixando o diff PUREMENTE aditivo.

## O que mudou e por quê
- `src/hooks/tasks/__tests__/workItemFormat.test.ts`: novo helper local `withTimeZone` + caso de borda de horário de verão real (America/Sao_Paulo, 04/11/2018 de 23h e 17/02/2019 de 25h) para `formatWorkItemDay`/`formatWorkItemDate`, e um caso de ISO em `Z` que cai em outro dia local em UTC-3 — critério 2 do cartão (horário de verão e fuso UTC-3).
- `src/hooks/tasks/__tests__/workItemPresets.test.ts`: novo helper local `withTimeZone` + caso de borda de DST para os presets de prazo (`tomorrow`, `nextWeek`) e de lembrete (`tomorrow9`, `nextMonday9`) — critério 2.
- Nenhuma linha de teste existente foi mexida: `git diff dia/2026-10-13...HEAD` = 87 inserções, 0 remoções.

## Casos de teste novos deste cartão
`workItemFormat.test.ts`:
- "formatWorkItemDay atravessa horário de verão real em America/Sao_Paulo por calendário local"
- "ISO em Z que vira outro dia local em UTC-3 é lido no fuso local"
`workItemPresets.test.ts`:
- "presets de prazo atravessam horário de verão real em America/Sao_Paulo por dia de calendário"
- "\"amanhã 9h\" e \"próxima segunda 9h\" atravessam DST real em America/Sao_Paulo mantendo a hora local"

## Prova
- verde: `npx vitest run src/hooks/tasks/__tests__/workItemFormat.test.ts src/hooks/tasks/__tests__/workItemPresets.test.ts` → `Test Files 2 passed (2)` · `Tests 32 passed (32)`.
- vermelho (o teste novo prova a leitura em fuso local; mutação temporária rebaixou a implementação para dia em UTC):
  - `workItemFormat.ts` com `diffEmDiasLocais` em UTC → `× formatWorkItemDay atravessa horário de verão real...` · `AssertionError: expected 'Hoje, 01:05' to be 'Amanhã, 01:05'` (1 failed).
  - `workItemPresets.ts` com `fimDoDiaLocal` em UTC → `× presets de prazo atravessam horário de verão...` · `AssertionError: expected 21 to be 23` (1 failed).
  - As duas mutações foram revertidas (`git checkout`); o working tree ficou limpo antes do commit — o commit do cartão é só de testes.
- `node -e` confirma que o TZ vale em runtime no Node 24: `TZ=America/Sao_Paulo` em 04/11/2018 00:05 → 01:05; em `TZ=UTC` → 00:05 (por isso o teste falha sem o fuso local).
- verificação: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO`.

## O que NÃO fiz e por quê
- Não reescrevi `workItemFormat.ts`/`workItemPresets.ts`: já estão na ponta, idênticos à versão aprovada, e o cartão (retomada de um `test(hooks)`) pede os testes de borda.
- Sem uso na tela (critério 3): as duas fontes não são importadas por nenhuma superfície; não toquei em tela.
- Sem migration, Edge Function ou dependência nova; `bun install` foi só para o typecheck local do workspace rodar.
