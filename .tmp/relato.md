Especialista: Edgar (area-edge-api)

## Sensibilidade
- Padrões tocados: `rateLimit` e `service_role`. O diff adiciona uma gravação
  best-effort em `public.rate_limit_logs` via client `service_role`, sempre no
  caminho de NEGAÇÃO (403 de política de rede e 429 de `enforceRateLimit`).
- Nenhuma proteção afrouxada: a decisão de negar/allowed não mudou; a gravação
  roda em `try/catch` e nunca rejeita (fire-and-forget). Teste `falha de gravação
  ... NÃO quebra a requisição` prova que a resposta segue 403/allowed:false mesmo
  com o writer rejeitando.
- Nenhuma referência ao banco/endpoint de produção; nenhum teste toca rede, banco
  ou env (client de INSERT, client da RPC e `writer` são injetados).
- O que muda para quem chama: nada na assinatura — `enforceRateLimit` ganhou um
  4º parâmetro OPCIONAL (contexto) e `requireAuth` um `rateLimitLogWriter` opcional.
  Nenhum chamador existente foi alterado.

## O que mudou e por quê
- `supabase/functions/_shared/rate-limit-log.ts` (NOVO): módulo de gravação.
  `buildRateLimitLogRow` monta a linha só com `ip_address` (NOT NULL),
  `endpoint` (NOT NULL), `request_count` (default 1), `blocked` (true) e, quando
  presentes, `country` e `user_agent` truncado em 200 (`USER_AGENT_MAX_LENGTH`) —
  nada de dado pessoal além de IP e endpoint. `insertRateLimitLog` faz o INSERT e
  engole erro do PostgREST ou exceção do client, logando o aviso com IP MASCARADO
  (`maskIpForLog`: último octeto → `x`; IPv6 → `ipv6`). `scheduleRateLimitDenial`
  dispara o writer SEM esperar a resposta e, no runtime Supabase, agenda com
  `EdgeRuntime.waitUntil`; `recordRateLimitDenial` é o writer padrão (client
  service_role, criado sob demanda, mesmo padrão `esm.sh` + env das outras Edges).
- `supabase/functions/_shared/request-policy.ts`: `NetworkPolicyOptions` ganhou
  `recordDenial` (opcional). No ramo que devolve 403 (`ip_blocked`/`country_blocked`)
  a decisão é gravada em `rate_limit_logs` via `scheduleRateLimitDenial`, com
  IP/endpoint/país/user_agent tirados do `req`. Nos ramos allow e 503 NADA é
  gravado (só a negação gera linha).
- `supabase/functions/_shared/validation.ts`: `requireAuth` passa
  `recordDenial: opts.rateLimitLogWriter ?? recordRateLimitDenial` ao
  `resolveNetworkPolicy`, então TODA negação 403 de política de rede passa a
  gravar em produção sem tocar em nenhum chamador. `enforceRateLimit` ganhou um
  4º parâmetro OPCIONAL `EnforceRateLimitContext` (`req`/`endpoint`/`ip`/`country`/
  `userAgent`/`writer`/`consumeRpc`): quando nega (contador local OU
  `consume_rate_limit` devolvendo `allowed:false`), grava 1 linha. Sem contexto,
  deriva `endpoint` do prefixo da chave (parte antes do primeiro `:`, que nas 27
  chamadas atuais é o nome da função) e `ip` = `unknown`; com `req`, usa o IP real
  (`getClientIP`), país (`extractCountryCode`) e user-agent. `request_count` = o
  limite atingido (`maxRequests`), que é determinístico (não é estimativa da
  janela). `consumeRpc` existe só para o teste offline do ramo persistente.
- `supabase/functions/_shared/__tests__/rate-limit-log.test.ts` (NOVO): 15 testes
  que chamam o código REAL (`resolveNetworkPolicy`, `enforceRateLimit`,
  `insertRateLimitLog`) e provam a LINHA gravada — inclusive via INSERT real do
  `insertRateLimitLog` ligado ao writer da negação.

## Prova
- vermelho antes (implementação desligada, corpo do `scheduleRateLimitDenial`):
  `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/_shared/__tests__/rate-limit-log.test.ts`
  → `FAILED | 10 passed | 5 failed` (os 5 testes de gravação: 403 IP, 403 país via
  INSERT real, 429 local, 429 persistente, 429 sem req). Revertido antes do commit
  (`grep RED-PROOF` → nenhum).
- verde depois (mesmo comando): `ok | 15 passed | 0 failed`.
- regressão dos helpers: `deno test ... request-policy.test.ts` → `ok | 12 passed | 0 failed`.
- regressão das Edges que usam o limiter: `detect-new-device/index.test.ts` →
  `ok | 12 passed | 0 failed`; `auth-login/index.test.ts` → `ok | 13 passed | 0 failed`.

Nota sobre o juiz barato: ele acusa "código alterado sem teste novo" porque o
regex dele só reconhece testes em `src/` e `tests/` — o teste desta entrega está
em `supabase/functions/_shared/__tests__/rate-limit-log.test.ts` (o padrão de
teste de Edge do repositório). O teste É novo neste commit e tem prova
vermelho→verde colada acima; o aviso é falso positivo do regex, não divergência.

Números do diff: 5 arquivos — os 4 do trabalho
(`rate-limit-log.ts`, `request-policy.ts`, `validation.ts`,
`rate-limit-log.test.ts`) mais `.tmp/relato.md`, que já estava versionado (e sob
`.gitignore`) na branch do dia e que a ferramenta de fechar exige commitado (senão
recusa por "mudanças não commitadas"). Não é trabalho de produto. 1 arquivo de
teste novo, 15 casos.

## O que NÃO fiz e por quê
- Nenhuma migration: `public.rate_limit_logs` já existe (migration
  `20251231115910`), e o INSERT é feito com `service_role`, que ignora RLS — não
  precisa de policy nova. O cartão dizia "só se precisar".
- Não alterei as 27 chamadas de `enforceRateLimit`: elas não estão na lista de
  ARQUIVOS QUE PODE TOCAR do cartão. Sem mudança, os 429 já gravam com
  `endpoint` do prefixo da chave e `ip` `unknown`; passar `req` (uma linha por
  chamada) eleva para IP/país/user-agent completos — trabalho para um cartão
  seguinte, se o Joaquim quiser.
- Não criei canal novo de exportação/registro: a gravação vai para a tabela que o
  RateLimitDashboard já lê, dentro do sistema.
