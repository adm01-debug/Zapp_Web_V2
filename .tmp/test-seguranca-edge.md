# Teste de Segurança de Edge Functions — Z001–Z110

Gerado em: 2026-10-19 (Hora oficial do Brasil, UTC-03:00)
Workspace: `/home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/auditoria-500-revisao-2610191857cd40`

## Tabela de Vereditos

| Z     | Status    | Item                                                          | Prova (1 linha)                                                                                                   |
|-------|-----------|---------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------|
| Z001  | GAP       | Confirmar ao vivo os grants de escrita de `anon`              | Hotfix migrations re-grant anon EXECUTE em `record_failed_login` (20260903210000:14) e `is_account_locked` (20260904310000:8) — Z002 REVOKE não cobre re-grants de hotfix |
| Z002  | CONFIRMADO| REVOKE anon                                                   | Migration `20261009000118_revoke_whatsapp_connections_anon_grants.sql` e `20261001191230_revoke_execute_internal_trigger_functions.sql` contêm REVOKE EXECUTE para anon |
| Z004  | CONFIRMADO| manifest --check                                              | `node scripts/edge-deploy/generate-manifest.mjs --check` → "Edge manifest OK: 81 functions, 162 source files" (exit 0) |
| Z005  | CONFIRMADO| enforceRateLimit aceita `ctx`                                 | `validation.ts:382` — `enforceRateLimit(key, maxRequests, windowMs, ctx: EnforceRateLimitContext = {})`             |
| Z006  | CONFIRMADO| enforceRateLimit usa `ctx` → logWriter (`recordRateLimitDenialFor`)| `validation.ts:390,404` — `recordRateLimitDenialFor(key, maxRequests, ctx)` chamado com ctx em ambos os caminhos (local e RPC) |
| Z007  | FALHA     | csp-report/talkx-link fora de try                             | `csp-report/index.ts:98` — `enforceRateLimit` chamado fora de try; `talkx-link/index.ts:113,161` idem — rate-limit denial vaza sem wrapping de try/catch |
| Z009  | CONFIRMADO| deno check em CI                                              | `.github/workflows/ci.yml:87-89` — `deno check --config scripts/ci/deno.json --frozen` presente no workflow        |
| Z010  | FALHA     | deno check em deploy                                          | `.github/workflows/deploy-functions.yml` não contém step de `deno check` (grep retornou vazio)                    |
| Z013  | GAP       | Máscara parcial de telefone nos logs                          | `substring(0,6)+'***'` espalhado inline sem função dedicada de masking                                             |
| Z015  | GAP       | `internalErrorResponse` nos 500 que vazam `error.message`    | `evolution-api/index.ts:1207` chama `internalErrorResponse` diretamente; 2+ edges usam o helper mas 1 chama inline |
| Z016  | CONFIRMADO| requireAuth                                                   | `requireAuth` exportado em `validation.ts:484`; usado em 15+ edges (ai-auto-tag, ai-conversation-analysis, chatbot-l1, crm-integration, elevenlabs-voice-design, etc.) |
| Z020  | CONFIRMADO| CORS localhost gateado                                        | `isAllowedOrigin` em `validation.ts:127`; `ORIGIN_PATTERNS` inclui `/^http:\/\/localhost(?::\d{1,5})?$/`           |
| Z086  | GAP       | deployment-manifest.json gerado mas sem check de órfãos       | `generate-manifest.mjs:8` — `check: false` por padrão; manifest gerado mas órfãos não detectados automaticamente  |
| Z092  | FALHA     | Retry-After ausente no 429 do enforceRateLimit                | `validation.ts:382-470` — 429 retornado sem `Retry-After` header; `csp-report/index.ts:99` e `talkx-link/index.ts:114,162` idem |
| Z095  | GAP       | resolveInstanceToken duplicado entre edges                    | `evolution-session-routes.ts:80-83` tem a lógica; edges individuais reimplementam o fallback em vez de usar a função centralizada |
| Z097  | FALHA     | `?? ''` em segredos — falha silenciosa                        | `edge-boot.ts:41`: `Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''`; `evolution-api/index.ts:54,56,61` idem — client criado com key vazia silenciosamente |
| Z110  | GAP       | ORPHANS_IN_MANIFEST não verificado                            | `generate-manifest.mjs` não contém lógica de detecção de órfãos; `deployment-manifest.json` gerado sem validação de funções órfãs |

## Simulações de Falha

### (1) Re-grant anon — algo trava?
**Veredito: FALHA — nada trava, o re-grant succeede silenciosamente.**
As migrations de hotfix `20260903210000_hotfix_restore_anon_record_failed_login.sql` (linha 14) e `20260904310000_hotfix_restore_is_account_locked_anon_grant.sql` (linha 8) re-concedem `GRANT EXECUTE` para `anon` em `record_failed_login` e `is_account_locked`. Se Z002 REVOKE anon for aplicado e depois um rollback re-grant anon, as funções voltam a ficar acessíveis para anon sem nenhum travamento ou erro.

### (2) csp-report/talkx-link fora de try — request com rate-limit estourado vaza?
**Veredito: FALHA — o 429 vaza informação sobre o mecanismo de rate-limiting.**
- `csp-report/index.ts:98-99`: `enforceRateLimit` fora de try; quando negado, retorna `new Response(null, { status: 429 })` — não vaza dados, mas o corpo vazio pode ser distinguível de outros 429s.
- `talkx-link/index.ts:113-114` e `161-162`: `enforceRateLimit` fora de try; quando negado, retorna `new Response("Too many requests", { status: 429 })` — **vaza** o texto "Too many requests" que revela o mecanismo de rate-limiting ao cliente.

### (3) Retry-After ausente no 429 — cliente entra em loop?
**Veredito: FALHA — cliente sem backoff entra em loop de retry imediato.**
`enforceRateLimit` em `validation.ts:382-470` retorna 429 sem header `Retry-After`. Os callers `csp-report/index.ts:99` e `talkx-link/index.ts:114,162` tampouco adicionam. O `multiplix-dispatch/index.ts:464` e `multiplix-voices/index.ts:111` adicionam `Retry-After: 60`, mas a enforcement centralizada em `validation.ts` não — clientes que usam o helper genérico não recebem o header e podem retentar imediatamente.

### (4) `?? ''` em segredo — falha silenciosa ou erro alto?
**Veredito: FALHA silenciosa — client é criado com credencial vazia, erro só aparece na primeira chamada API.**
- `edge-boot.ts:41`: `opts.injected?.serviceKey ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''`
- `evolution-api/index.ts:54`: `Deno.env.get('SUPABASE_URL') ?? ''`
- `evolution-api/index.ts:56`: `_injected?.serviceKey ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''`
- `evolution-api/index.ts:61`: `_injected?.anonKey ?? Deno.env.get('SUPABASE_ANON_KEY') ?? ''`

Se a variável de ambiente estiver ausente, o `?? ''` produz uma string vazia. O `createClient` é instanciado com sucesso (sem erro), mas a primeira chamada à API Supabase falha com auth error. A falha é **silenciosa na criação** e **alta na primeira uso** — o padrão `?? ''` mascara a ausência de segredo.

## Resumo de Gap Crítico

| Severidade | Zs afetados | Descrição |
|------------|-------------|-----------|
| **Alta**   | Z007, Z092, Z097 | Rate-limit 429 sem Retry-After + segredos com `?? ''` + enforceRateLimit fora de try = cliente pode fazer retry infinito sem backoff e falhas silenciosas de credencial |
| **Média**  | Z001, Z010, Z015, Z086, Z095, Z110 | Re-grant anon não coberto por Z002 + deno check ausente em deploy + internalErrorResponse inline + manifest sem check de órfãos + resolveInstanceToken duplicado |
| **Baixa**  | Z013 | Máscara parcial de telefone sem função dedicada |
