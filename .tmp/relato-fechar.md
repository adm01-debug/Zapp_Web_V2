- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 169s;OK lint 9s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (16/10 08:53, gerados por máquina: valem mais que números escritos à mão)
```
 src/hooks/analytics/useAIUsageDashboard.ts         |  4 +-
 src/hooks/dashboard/useTodayHourlyVolume.ts        |  2 +-
 .../useTalkXSegments.rpcDesacoplada.test.ts        | 74 ++++++++++++++++++++++
 src/hooks/integrations/useTalkX.ts                 | 14 ++--
 src/hooks/integrations/useTalkXSegments.ts         |  8 +--
 src/hooks/integrations/useTalkXSuppression.ts      |  2 +-
 src/hooks/integrations/useTalkXTemplateStats.ts    |  4 +-
 7 files changed, 91 insertions(+), 17 deletions(-)
```
- Testes alterados neste cartão (1 arquivo[s]) rodados AGORA no seu commit: Test Files 1 passed (1);Tests 3 passed (3)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — risco: p(Alto)=0.12; relato sem evidência limpa de verificação

Especialista: Hugo (area-front-hooks)

## O que mudou e por quê
- `src/hooks/integrations/useTalkXSegments.ts` (countAudience, resolveAudience, library stats, bulk), `src/hooks/integrations/useTalkX.ts` (7 pontos: salvar rascunho, limites, excluir, duplicar, substituir destinatários, snapshot), `src/hooks/analytics/useAIUsageDashboard.ts` (2, no formato `await (supabase.rpc as unknown as (...))`), `src/hooks/integrations/useTalkXTemplateStats.ts` (2), `src/hooks/integrations/useTalkXSuppression.ts` (1), `src/hooks/dashboard/useTodayHourlyVolume.ts` (1): `const rpc = supabase.rpc as unknown as X` virou `const rpc = supabase.rpc.bind(supabase) as unknown as X` — `rpc` é método de protótipo do supabase-js (`return this.rest.rpc(...)`) e, chamado como função solta, quebra antes de qualquer HTTP; com bind, o `this` volta a ser o cliente. Mesmos argumentos, mesma RPC, nenhuma regra de produto alterada.
- `src/hooks/integrations/__tests__/useTalkXSegments.rpcDesacoplada.test.ts` (novo): dublê de cliente com `rpc` no PROTÓTIPO (método de classe, como o supabase real) chamando `countAudience`/`resolveAudience` REAIS e provando que a RPC é chamada com os argumentos de sempre.

## Prova
- vermelho antes (mutation: só `countAudience` revertido ao padrão destacado): `npx vitest run src/hooks/integrations/__tests__/useTalkXSegments.rpcDesacoplada.test.ts` → `Tests 2 failed | 1 passed (3)`, `TypeError: Cannot read properties of undefined (reading 'record')` (o `this` do cliente se perde) — é o mesmo sintoma do cartão (`reading 'rest'`).
- verde depois (correção restaurada): mesmo comando → `Test Files 1 passed (1); Tests 3 passed (3)`.
- regressão dos vizinhos: `npx vitest run src/hooks/integrations/__tests__/useTalkXSegments src/hooks/integrations/__tests__/useTalkXCampaignList.test.ts` → `Test Files 5 passed (5); Tests 58 passed (58)`.
- critério 1: `grep -rn "supabase\.rpc as unknown" src/ --include="*.ts" --include="*.tsx" | grep -v "__tests__"` → 0 ocorrências; `supabase.rpc.bind(supabase)` presente nos 6 arquivos (2+7+4+2+1+1 pontos).
- piso de teste coberto: `node scripts/ci/check-test-inventory.mjs` (suíte em `src/**`, já coberta).
- verificação do cartão (critério 3): `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (266s)` — `OK db_guard`, `OK tipos` (256s), `OK lint`, `OK migrations`.

## O que NÃO fiz e por quê
- NÃO FEITO (critério 4, marcado opcional no cartão): prova de produto / Playwright com o spec de teclado do t_1cd59d34. Está fora da minha área (`e2e/**`, e o cartão manda não mexer em `e2e/**`); quem prova é o cartão dependente `t_bd50db06`, já ligado a este.
- Não toquei em `e2e/**`, banco, Edge Function nem types gerados.
