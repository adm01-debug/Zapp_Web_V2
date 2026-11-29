- Verificação rápida (zapp-verify --rapido) no fechar: OK dependencias 1s;OK db_guard 0s;OK tipos 45s;OK lint 1s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (17/10 14:38, gerados por máquina: valem mais que números escritos à mão)
```
 .../_shared/__tests__/ai-feature-flags.test.ts     |  34 ++-
 supabase/functions/_shared/ai-feature-flags.ts     |  16 +-
 .../functions/ai-transcribe-audio/index.test.ts    | 242 +++++++++++++++++++++
 supabase/functions/ai-transcribe-audio/index.ts    | 219 +++++++++++++++++--
 4 files changed, 491 insertions(+), 20 deletions(-)
```
- Nenhum arquivo de teste alterado neste cartão (há código alterado SEM teste novo: o revisor exige teste que prove)
- Passada adversarial da 1ª entrega: juiz indisponível (não bloqueou)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: supabase/functions/_shared/__tests__/ai-feature-flags.test.ts, supabase/functions/_shared/ai-feature-flags.ts; padrão sensível: caminho:supabase/functions/_share, padrão:service_role|SERVICE

Especialista: worker (ia)

## O que mudou e por quê
Fechei o sub-lote SL3 do lote B02-functions-37 (mapa do senior, comentario 16515), os 4 paths da minha area. Nao usei `git checkout origin/main --`: os 3 paths aditivos foram trazidos por `git checkout a9b4d6c6fb -- <path>` (sao aditivos, conferido hunk a hunk) e o teste da dia foi por UNIAO (nao substituido).

- `supabase/functions/_shared/ai-feature-flags.ts` (+10/-6): 11a capacidade `copilot_live` (CV-010) no tipo `AiCapability`, no mapa `AI_CAPABILITY_BY_FUNCTION` como `"copilot-live" -> copilot_live`, com a doc do ESCOPO atualizada (10 do desenho IA-009 + copilot_live). Puramente aditivo: nenhuma capacidade ou export da dia saiu.
- `supabase/functions/_shared/__tests__/ai-feature-flags.test.ts` (UNIAO, +34/-2): mantive a suite SL-009/IA-009 da dia inteira (chave, veredito, leitura real do PostgREST, fiacao de `enforceAiGuards`/`requireAiIdentityOrService`) e (1) somei `copilot_live` a `CAPACIDADES_DO_DESENHO` — sem isso a assercao "uma por capacidade do desenho" falhava com a 11a — e (2) somei 4 casos CV-010: `copilot-live` no mapa, `capabilityFlagKeyForFunction("copilot-live")` -> `ai.capability.copilot_live`, `aiCapabilityFlagKey("copilot_live")`, e o gate com `copilot-live` desligado devolvendo 503 `AI_CAPABILITY_DISABLED`. O comentario do topo do arquivo foi corrigido (10 -> 10 + copilot_live = 11) para nao contradizer o codigo.
- `supabase/functions/ai-transcribe-audio/index.ts` (+206/-11 efetivos): teto do download do Storage (`DOWNLOAD_TIMEOUT_MS`) e teto da chamada PAGA de STT (`STT_TIMEOUT_MS`) com `AbortSignal.timeout` + `abortable`, timeout virando 504 em pt-BR; o `status` do erro de download passa a chegar ao cliente (504 do download deixa de virar 400); e a chamada PAGA passa a deixar linha no ledger por `logAiUsageDetached` (sucesso E erro do provedor), declarando o consumo desconhecido. O 500 generico passa a devolver texto fixo em pt-BR sem vazar o detalhe interno (o detalhe fica no log do servidor).
- `supabase/functions/ai-transcribe-audio/index.test.ts` (+242/-0): suite do origin que importa `decideAudioSizeRefusal` de `./index.ts` — aplicado JUNTO com o .ts (o mapa avisava que os dois andam juntos).

Nada fora destes 4 paths: `git diff --stat` contra a base do dia traz exatamente os 4.

## Prova
- vermelho antes (teste novo x mapa da dia, sem `copilot_live`): `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/_shared/__tests__/ai-feature-flags.test.ts`
  -> `TS2322 [ERROR]: Type '"copilot_live"' is not assignable to type 'AiCapability'.` + `Found 2 errors. / error: Type checking failed.`
- verde depois (mapa do origin): mesmo comando -> `ok | 26 passed | 0 failed (16ms)`
- verde depois (transcricao): `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/ai-transcribe-audio/index.test.ts` -> `ok | 18 passed | 0 failed (48ms)`
- tipos: `deno check --config scripts/ci/deno.json supabase/functions/_shared/ai-feature-flags.ts supabase/functions/ai-transcribe-audio/index.ts` -> `Check ... / Check ...`, `rc=0`.
- nenhum provedor real, nenhuma chave: os testes usam `fetch` dublado e valores sinteticos.

## O que NAO fiz e por que
- Aviso do fechar "há código alterado sem nenhum teste novo/alterado neste commit": nao procede. O diff traz dois arquivos de teste alterados (`supabase/functions/_shared/__tests__/ai-feature-flags.test.ts` e `supabase/functions/ai-transcribe-audio/index.test.ts`); a heuristica do fechar procura teste so em `src/` e `tests/` com vitest, e os testes desta area sao deno sob `supabase/functions/` (comandos e saidas na secao Prova). Repeti o mesmo comando sem mudar nada.
- Aviso do fechar "a checagem de permissão parece deixar passar o que não está listado": nao procede. O unico caminho de lista no diff e `APPROVED_AUDIO_BUCKETS` + `parseApprovedStorageUrl` em `ai-transcribe-audio/index.ts`, e ali a lista E de PERMITIDOS (bucket fora da lista e recusado antes de qualquer download) — o que o cartao e a skill `area-ia` exigem. Nao ha ramo de padrao-ligado nem lista de bloqueio; o restante da mudanca e teto de tempo, 504 em pt-BR e registro do consumo no ledger. Repeti o mesmo comando sem mudar nada.
- Nao toquei em `supabase/functions/_shared/validation.ts` (reexport de `isAllowedOrigin`, SL2 do workerauth) nem em `crm-integration`, `voice-changer` ou nos paths do SL1/SL4: sao de outros sub-lotes/areas.
- `consumo-pago-no-ledger.test.ts` (SL4) segue fora: depende do lote B03-functions-36 (`voice-changer`), como o mapa aponta.
