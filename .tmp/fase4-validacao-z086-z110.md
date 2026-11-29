# FASE 4 — Validação Z086–Z110 (Edge Functions)

Gerado em: 2026-10-19 (Hora oficial do Brasil, UTC-03:00)
Workspace: /home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/auditoria-500-revisao-2610191857cd40

## Tabela de Classificação

| Z     | Status            | Evidência (arquivo:linha) |
|-------|-------------------|---------------------------|
| Z086  | PARCIAL           | `supabase/deployment-manifest.json` — arquivo existe e é versionado, mas o CI não o regenera automaticamente; apenas roda `generate-manifest.mjs --check` (scripts/edge-deploy/generate-manifest.mjs:43). O plano descreve como "derivado e versionado à mão" — não há geração automática no deploy-functions.yml. |
| Z087  | NAO IMPLEMENTADO  | `.github/workflows/ci.yml:101` — roda apenas `node --test scripts/ci/*.unit.mjs scripts/edge-deploy/*.unit.mjs`; nenhum teste de edge function (talkx-send, multiplix-send, evolution-webhook, etc.) é executado no CI. |
| Z088  | NAO IMPLEMENTADO  | `supabase/functions/_shared/http.ts` — arquivo NÃO EXISTE. O padrão `fetchWithTimeout` mencionado no plano não foi criado. O único timeout existente é `AbortSignal.timeout(5000)` em `_shared/evolution-helpers.ts:365` e `_shared/media-egress.ts:216`. |
| Z089  | NAO IMPLEMENTADO  | 9 funções ElevenLabs fazem `fetch("https://api.elevenlabs.io/...")` sem timeout (ex: elevenlabs-tts/index.ts:52, voice-changer/index.ts:89). |
| Z090  | NAO IMPLEMENTADO  | 5 funções Gmail (gmail-send, gmail-oauth, gmail-webhook, gmail-cron-sync, gmail-sync) fazem `fetch("https://oauth2.googleapis.com/...")` e `fetch("https://gmail.googleapis.com/...")` sem timeout (ex: gmail-send/index.ts:49, gmail-oauth/index.ts:36). |
| Z091  | NAO IMPLEMENTADO  | 10 funções (send-email, connection-health-check, sentiment-alert, talkx-report, detect-new-device, searchbox-budget-alert, send-scheduled-report) fazem `fetch("https://api.resend.com/emails")` sem timeout (ex: send-email/index.ts:104, connection-health-check/index.ts:329). |
| Z092  | PARCIAL           | `_shared/evolution-api-proxy.ts:73` — 429 está em `RETRYABLE_STATUSES` e dispara retry, mas NÃO há tratamento de `Retry-After` header. Além disso, `_shared/evolution-api-proxy.ts:120,135,163,244,250,267` — todos os erros (timeout, 4xx, breaker aberto, credencial ausente) devolvem `status: 200` com `{error:true}`, escondendo falhas de monitores externos. |
| Z093  | NAO IMPLEMENTADO  | `_shared/resend.ts` — arquivo NÃO EXISTE. 7 funções montam `fetch("https://api.resend.com/emails")` à mão com tratamento de erro, remetente e retry diferentes, sem timeout. |
| Z094  | NAO IMPLEMENTADO  | `_shared/elevenlabs.ts` — arquivo NÃO EXISTE. Header `xi-api-key` é reescrito em 9 funções. `output_format=mp3_44100_128` repetido em 5 funções. |
| Z095  | PARCIAL           | `_shared/evolution-instance-token.ts:53` — `resolveInstanceToken` unificado existe em `_shared`. Porém `evolution-webhook/index.ts:75-88` tem sua PRÓPRIA implementação com cache (`instanceTokenCache`) duplicada, enquanto `evolution-api/index.ts:5` importa de `_shared`. Duas implementações do mesmo gate de credencial. |
| Z096  | NAO IMPLEMENTADO  | `supabase/functions/status/index.ts:26` — `Deno.env.get('ZAPP_BUILD_ID') ?? 'unknown'` existe, mas `ZAPP_BUILD_ID` NÃO é setado em nenhum lugar do `deploy-functions.yml`. O deploy não injeta o SHA do commit como variável de ambiente da função. |
| Z097  | PARCIAL           | `evolution-api/index.ts:54,56,61` — `?? ''` em `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`. `webhook-diagnostic/index.ts:45,47,51` — mesmo padrão. `evolution-webhook/index.ts:194-195` — `?? ''`. `talkx-report/index.ts:237-238` — `?? ''`. `edge-boot.ts:41` — `?? ''`. `validation.ts:507` — `requireAuth` retorna 401 indistinguível de token inválido. |
| Z098  | NAO IMPLEMENTADO  | `_shared/evolution-api-proxy.ts:120,135,163,244,250,267` — timeout, 4xx, breaker aberto e credencial ausente devolvem todos `status: 200` com `{error:true}`. Nenhum retorna o status HTTP real ou `x-upstream-status`. |
| Z099  | NAO IMPLEMENTADO  | `_shared/evolution-api-proxy.ts:80` — `cbState` é `Map<string, ...>` por isolate. `_shared/validation.ts:269` — `rateLimitMap` é `Map<string, ...>` por isolate. O breaker abre em um isolate e os outros continuam martelando a GO. Não há respaldo em tabela/RPC. |
| Z100  | NAO IMPLEMENTADO  | `evolution-webhook/index.ts` (339 linhas) — a máquina de estados da conexão Evolution (`connect`/`status`, `connected:null`, `LoggedIn:true`, `reconnecting`, `qr_pending`) está espalhada no `index.ts` de 1.219 linhas da edge, sem função pura em `_shared`. Não há casos de teste para os 13 cenários de estado. |
| Z101  | NAO IMPLEMENTADO  | Não existe função `stripSecrets()` única na borda de saída. A sanitização está em dois pontos (`evolution-api-proxy.ts:64-71` e `evolution-webhook/index.ts:192`) — que é exatamente a forma como o 4º vazamento de token apareceu. |
| Z102  | NAO IMPLEMENTADO  | `src/components/monitoring/hooks/useMonitoringActions.ts:31-37` — invoca `evolution-webhook` **sem** `instanceToken`; a edge devolve 401 antes de tocar o banco. O botão "testar entrega" sempre reporta erro. Não há ação dedicada em `webhook-diagnostic` (admin-only, token pelo Vault). |
| Z103  | NAO IMPLEMENTADO  | `_shared/evolution-go-routes.ts:474,539,701` — sob GO, a rota vira `/instance/connect` com `subscribe:['ALL']` fixo. A seleção de eventos do operador não tem efeito, sem aviso ao usuário. |
| Z104  | NAO IMPLEMENTADO  | `_shared/evolution-go-routes.ts:63` — `translateV2ToGo` devolve `null` (passthrough) para ~25 rotas v2. `evolution-api/index.ts:1065` — `set-evoai` ainda é exposto como rota, mas `evolution-go-routes.ts` não tem tradução para GO → 404 disfarçado de "Recurso não suportado". |
| Z105  | NAO IMPLEMENTADO  | `_shared/evolution-go-routes.ts:41` — `toUserJid` manda qualquer número com 14+ dígitos para `@lid` (`/^\d{14,}$/`). O repo reconhece o risco em `evolution-helpers.ts:56-61` (comentário sobre heuristica de LID), mas `toUserJid` continua em `/user/avatar` e `/user/info`. |
| Z106  | NAO IMPLEMENTADO  | `evolution-webhook/index.ts` — sem assinatura HMAC (a GO não assina), o único gate é o token no corpo. Não há allowlist de IP para o webhook da Evolution. O IP da VPS Hostinger é fixo mas não é usado como gate. |
| Z107  | NAO IMPLEMENTADO  | `evolution-webhook/index.ts:50` — `EVOLUTION_WEBHOOK_ENFORCE='shadow'` processa eventos com token ausente, só logando. Não há expiração do modo shadow — um segredo mal setado no Dashboard abre o webhook inteiro sem alarme. |
| Z108  | NAO IMPLEMENTADO  | `_shared/hmac-validation.ts:280,325,397` — `logWebhookAuthShadow`, `logElevenLabsAuthShadow`, `logGmailOidcAuthShadow` existem mas NÃO têm chamadores fora dos testes. As três webhooks migraram para verificação bloqueante. 140 linhas mortas. |
| Z109  | NAO IMPLEMENTADO  | `supabase/functions/talkx-link/index.ts:148` — `Response.redirect(finalUrl, 302)` redireciona para URL vinda do banco sem allowlist de esquema. Não há validação de que `finalUrl` use `https://` antes do redirect. |
| Z110  | PARCIAL           | `supabase/functions/deployment-manifest.json` — `ORPHANS_IN_MANIFEST` lista `talkx-ai`, `recover-message-media`, `elevenlabs-agent-token`, `send-rate-limit-alert`, `sync-call-records`. `orphan_allowlist` cita `sicoob-bridge`/`sicoob-bridge-reply` que não existem no filesystem (`supabase/functions/`). Órfãs publicadas são superfície de ataque sem dono. |

## Resumo por Status

| Status            | Quantidade | Zs |
|-------------------|-----------|-----|
| IMPLEMENTADO      | 0         | — |
| PARCIAL           | 5         | Z086, Z092, Z095, Z097, Z110 |
| NAO IMPLEMENTADO  | 18        | Z087–Z091, Z093–Z094, Z096, Z098–Z109 |
