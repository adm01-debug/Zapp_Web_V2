Especialista: Edgar (area-edge-api)

## Sensibilidade
- Contagem medida do diff contra a base `dia/2026-10-13`: 3 arquivos (`supabase/functions/webauthn/index.ts`, `supabase/functions/webauthn/index.test.ts` e este `.tmp/relato.md`), 1 de teste; `index.test.ts` é NOVO e tem 15 casos `Deno.test` (`grep -c 'Deno.test(' supabase/functions/webauthn/index.test.ts` = 15 na HEAD; ausente na base).
- O diff toca `service_role` (client `admin` da Edge), `enforceRateLimit` persistente e `DELETE` (consumo do desafio) — os três padrões que mandam o cartão para revisão forte.
- Nenhuma proteção foi afrouxada: o UV passou a ser EXIGIDO (antes não era), o `listUsers()` foi REMOVIDO (era enumeração) e o teto por e-mail foi ACRESCENTADO. A prova do caso NEGADO está nos testes "sem UV ... 401", "rate limit por e-mail nega (429)" e "authentication-options ... SEM allowCredentials".
- Nenhuma referência ao banco/endpoint de produção; testes 100% offline (admin, rate limit e verificação criptográfica injetados).
- Para quem chama (front `src/hooks/auth/useWebAuthn.ts`): `authentication-options` deixa de devolver `allowCredentials` e passa a devolver `userVerification: 'required'`. O login por passkey passa a ser descobrível (sem e-mail). `verify-authentication` mantém o envelope de resposta.

## O que mudou e por quê
- `supabase/functions/webauthn/index.ts`
  - `authentication-options`: removeu o `listUsers()` e o `allowCredentials` (que revelava quem tem passkey). A resposta agora é SEMPRE a mesma (challenge, rpId, timeout, userVerification) com ou sem e-mail. Acrescentou rate limit persistente por IP.
  - desafio agora é gravado com `user_id` NULO e buscado em `verify-authentication` pelo VALOR que o autenticador assinou (`clientDataJSON.challenge`), com TTL por `expires_at` e uso ÚNICO (o registro é consumido por `delete().eq('challenge', ...)` dê certo ou não a asserção). É o que faz o login sem e-mail funcionar.
  - `verify-authentication`: acrescentou rate limit persistente por E-MAIL (`webauthn:email:<email em minúsculas>`) além do teto por IP; UV obrigatório (flag 0x04 do `authenticatorData`, byte 32); e checagem de `profiles.is_active` (consulta pontual por `user_id`) logo após a asserção válida, com o MESMO 403 `Account disabled` do banido.
  - Removido o campo `listUsers` da interface do client `admin` (não há mais listagem).
- `supabase/functions/webauthn/index.test.ts`: `authBody` passou a mandar `clientDataJSON`/`authenticatorData` reais (base64url, UV ligado); novo script de `profiles`; casos novos para options sem `allowCredentials`, rate limit por e-mail, UV ausente e `profiles.is_active`.

## Prova
- vermelho antes (index.ts do pai PH-01, e5ed4c44ae): `deno test --no-check --config scripts/ci/deno.json supabase/functions/webauthn/index.test.ts` → `FAILED | 11 passed | 4 failed` (falham os casos novos: options sem allowCredentials, rate limit por e-mail, UV, profiles.is_active).
- verde depois: `deno test --config scripts/ci/deno.json supabase/functions/webauthn/index.test.ts` → `ok | 15 passed | 0 failed`.

## Pontos do cartão
- Buscar desafio por `clientDataJSON.challenge` (uso único, TTL 5 min): sim — `extractClientChallenge()` + select por `challenge`/`type` + `delete` por `challenge`.
- Trocar `listUsers()` por consulta pontual: o `listUsers()` foi removido; a resposta SEM `allowCredentials` dispensa qualquer consulta por usuário em `authentication-options`. A consulta pontual por `user_id` continua em `verify-authentication` (`getUserById` + `profiles`).
- Resposta idêntica exista ou não passkey: prova no teste de `authentication-options` (mesmas chaves com/sem e-mail, sem `allowCredentials`).
- `enforceRateLimit` por IP e por e-mail, `resolveNetworkPolicy`, `is_account_locked`, `profiles.is_active`: sim. Ordem do sucesso inalterada: `resolve_network_policy` → `is_account_locked` → `clear_login_attempts`.
- UV (flag 0x04): sim, em `index.ts` — a checagem vive na Edge porque `verify.ts` não está em ARQUIVOS QUE PODE TOCAR.
- Policy de `passkey_credentials` (INSERT/UPDATE por `authenticated`): confirmada na migration `20260317222728...` (linhas 91-99). Pedido aberto ao workersql no cartão t_45a3a4b4.

## O que NÃO fiz e por quê
- Não mexi em `verify.ts` (fora dos arquivos permitidos) nem em `registration-options`.
- Não implementei a migration de `passkey_credentials` (arquivo de banco não está no meu escopo) — virou cartão t_45a3a4b4.
- A branch inclui os commits do PH-01 (t_0fefc2f9) trazidos por `cherry-pick` (976dcd4cb5, 742df01c57, ce37605eaa): o PH-01 não estava integrado na base `dia/2026-10-13` e este cartão fica atrás dele, no mesmo arquivo.
- `supabase/deployment-manifest.json` foi REVERTIDO para a versão da base: a regeneração veio no commit do PH-01 e o manifesto é regenerado pelo integrador (o meu `index.ts` já o deixaria defasado de novo). O diff final contra a base tem 3 arquivos: `supabase/functions/webauthn/index.ts` (código), `supabase/functions/webauthn/index.test.ts` (teste) e este `.tmp/relato.md`.
