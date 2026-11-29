- Verificação rápida (zapp-verify --rapido) no fechar: OK dependencias 0s;OK db_guard 1s;OK tipos 58s;OK lint 1s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (17/10 14:43, gerados por máquina: valem mais que números escritos à mão)
```
 supabase/functions/detect-new-device/index.test.ts | 32 +++++++++
 supabase/functions/detect-new-device/index.ts      | 77 ++++++++++++++--------
 2 files changed, 83 insertions(+), 26 deletions(-)
```
- Nenhum arquivo de teste alterado neste cartão (há código alterado SEM teste novo: o revisor exige teste que prove)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — risco: p(Alto)=0.83; dados em massa/cron/envio/laço; relato = narrou; Jev inseguro sobre o relato; relato sem evidência limpa de verificação

Especialista: worker (testes) (area-testes-do-produto)

## O que mudou e por quê
- `supabase/functions/detect-new-device/index.test.ts` — fusão do B02 (path 19 do mapa), por UNIÃO: mantida a suíte da dia (13 `Deno.test`, entre eles a corrida de duas abas 23505) e somados os 2 testes do origin (`buildDeviceAlertEmail escapa os campos vindos do chamador`, `buildDeviceAlertEmail preserva valores benignos`) + o import de `buildDeviceAlertEmail`; helpers `withFetchOrdenado`/`pathDe`/`metodoDe` preservados (1 definição cada). Total no arquivo: 15 `Deno.test`.
- `supabase/functions/detect-new-device/index.ts` — restauração do arquivo da BASE declarada no mapa (SYNC20-28 = `247cd39270`), que faltava no workspace (criado sobre `dia/2026-10-17`): é o `index.ts` **byte-idêntico ao origin** (`git diff --stat 247cd39270 a9b4d6c6fb -- .../index.ts` = vazio), extrai `buildDeviceAlertEmail` com `escapeHtml` — refatoração pura, a corrida 23505 fica intacta. Sem ele o teste fundido não compila (H1 importa `buildDeviceAlertEmail`, que não existe na dia). Não é mudança nova: é a dependência de base que o mapa assumia.

## Prova
- vermelho antes (mutação em produção: `const safeDeviceName = escapeHtml(args.deviceName)` → `const safeDeviceName = args.deviceName`), `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/detect-new-device/index.test.ts` → `FAILED | 13 passed | 2 failed` com `Error: device_name cru não chegar ao HTML` / `device_name com <b> é escapado como &lt;b&gt;` (teste novo em index.test.ts, mais o teste de integração do Resend).
- verde depois (mutação restaurada, `git checkout -- .../index.ts`), mesmo comando → `ok | 15 passed | 0 failed (32ms)`.
- `deno check --config scripts/ci/deno.json` nos 4 arquivos tocados/lidos → 4x `Check <arquivo>`, `EXIT=0`.
- dia preservada e verde nos outros dois paths: `consumo-pago-no-ledger.test.ts` → `ok | 4 passed | 0 failed`; `evolution-webhook-event-coverage.test.ts` → `ok | 4 passed | 0 failed`.

## NÃO CONCLUÍ — mapa de falhas (paths que NÃO fecharam verdes; nenhum fechamento vermelho)
- **path 17 `_shared/__tests__/consumo-pago-no-ledger.test.ts`** (SEGURAR, conforme o mapa): o origin remove `voice-changer` de `PENDENTES_DECLARADAS`. Aplicado no dia → `FAILED | 3 passed | 1 failed`, `assertEquals` em `consumo-pago-no-ledger.test.ts:156`, teste `SL-013: o inventário de provedor pago é FECHADO`. Causa: `voice-changer` ainda não registra consumo (depende de **B03**). Mantido o arquivo da dia (verde).
- **path 18 `_shared/__tests__/evolution-webhook-event-coverage.test.ts`** (aceitar origin): o origin exige que TODO evento passe pelo limiter persistente. Aplicado no dia → `FAILED | 3 passed | 1 failed` em `evolution-webhook-event-coverage.test.ts:247` — `AssertionError: connection.update não consultou o limiter persistente (evolution-webhook-handlers.ts:handleConnectionUpdate): nenhuma chamada a /rpc/consume_rate_limit`. Causa: `supabase/functions/evolution-webhook/index.ts:107` chama o `checkRateLimit` local/síncrono; o origin chama `await enforceRateLimit` (persistente). `enforceRateLimit` **já existe na dia** (`_shared/validation.ts:382`), então falta só o wiring de 4 linhas em `evolution-webhook/index.ts` — arquivo **FORA dos 19 paths do mapa** → não toquei. Para destravar: aplicar `checkRateLimit(\`evowh:${ip}\`, 200, 60_000)` → `await enforceRateLimit(\`evowh:${ip}\`, 200, 60_000)` em `evolution-webhook/index.ts` e então aceitar a versão origin do teste. Mantido o arquivo da dia (verde).

## O que NÃO fiz e por quê
- Não fiz merge, push nem deploy.
- Não substituí nenhuma suíte da dia pela versão origin (fusão por união, para não perder cobertura).
- Não toquei em `supabase/functions/evolution-webhook/index.ts` (fora do mapa) nem em nada do B03.
