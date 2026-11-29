Especialista: worker (auth) (area-auth-seguranca)

## O que mudou e por que
Fusao da fatia SL2 (a9b4d6c6) sobre a BASE declarada 247cd392 (SYNC20-28), com as correcoes
minimas para o estado ficar coerente (type-check + testes verdes) SEM reverter o que a base
ja tinha verde. As 6 pecas:

- supabase/functions/_shared/gmail-helpers.ts: removido o bloco de refresh duplicado (fetch cru
  + `const tokens` declarado duas vezes) — era o TS2451 que derrubava o type-check de toda a
  fatia; fica so a via `requestGmailTokenRefresh`, a mesma usada pelo bloco valido.
- supabase/functions/_shared/validation.ts: `isAllowedOrigin`/`FALLBACK_ORIGIN` reexportados
  (o `approve-password-reset` importa os dois daqui), `enforceRateLimit` passa a aceitar `ctx`
  e `RequireAuthOptions.rateLimitLogWriter` — nomes que os consumidores da fatia ja usavam e
  nao existiam no arquivo.
- supabase/functions/auth-login/index.ts: o limiter persistente entra por dependencia
  injetavel, com default de producao = o `enforceRateLimit` real (com `ctx.req`); entram
  `LoginAdminClient` (RPCs de politica + `auth.admin.signOut` do GoTrue) e
  `EMAIL_LIMIT_WINDOW_MS`. O `is_account_locked` que origin trouxe foi REMOVIDO: a base ja
  resolve o lock pelo gate unico `consume_login_gate` e o teste da base exige
  `is_account_locked` = 0 chamadas — mante-lo era reverter a base (alem de devolver 500 no
  login, porque o mock do gate nao scripta essa RPC).
- supabase/functions/auth-login/index.test.ts: faltavam `fakeRateLimit` e o seam
  `auth.admin.signOut`/`signOuts` (nomes que o proprio teste ja usava); as expectativas
  duplicadas do merge — as "antigas", sem `log_login_block`, sem `consume_login_gate`, com
  chave por IP no limiter e com `is_account_locked` — foram alinhadas ao comportamento real do
  handler; os 27 `handleLogin(...)` que nao injetavam limiter receberam o stub (sem ele o
  default de producao bateria no banco e o login fecharia em 503).
- supabase/functions/approve-password-reset/index.ts: o 429 passa a responder com
  `Retry-After` (60 s), como o contrato do endpoint exige.

## Prova
- vermelho antes: `deno check --config scripts/ci/deno.json --frozen supabase/functions/auth-login/index.ts ...`
  -> `TS2451 [ERROR]: Cannot redeclare block-scoped variable 'tokens'.` (.tmp/deno3.log);
  `deno test ... auth-login/index.test.ts` -> 29 falhas, `error: AssertionError: Values are not equal.`
- verde depois: `bash .tmp/provas-sl2.sh` -> `deno_check_rc=0` e `ok | 65 passed | 0 failed (347ms)`
  (auth-login, approve-password-reset, validation.degraded, validation.logger, gmail-helpers x2);
  `deno test ... supabase/functions/webauthn/index.test.ts` -> `ok | 15 passed | 0 failed`.

## O que NAO fiz e por que
- Nao revertei nada que a base tinha verde: a unica remocao (is_account_locked) restaura o
  desenho de gate unico da base; nenhuma protecao foi afrouxada (o limiter de e-mail continua
  fail-closed).
- Fora do escopo do cartao: nao toquei migration/banco, nem arquivo de outro assunto.

## Juiz barato (ponto do portao)
- "Codigo alterado sem nenhum teste novo/alterado neste commit" NAO PROCEDE para este commit:
  `supabase/functions/auth-login/index.test.ts` e `supabase/functions/approve-password-reset/index.test.ts`
  fazem parte deste commit (foram alterados junto com o codigo — `git show --stat 0fa50e9139`).
- Os outros arquivos da lista (cors-origins.ts, schemas.ts, sts-upload.ts, create-user, detect-new-device,
  elevenlabs-*, ai-suggest-reply, evolution-control-authz.ts) NAO estao neste commit: vem de outros cartoes
  ja integrados na branch do dia. Esta fatia toca 6 arquivos, e o teste da fatia esta neles.
