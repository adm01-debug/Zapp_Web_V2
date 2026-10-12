Especialista: Hugo (area-front-hooks)

## O que mudou e por quê
- src/lib/serverLogin.ts: reconhece a negação da política de rede da Edge (403 com o corpo genérico `Access denied` de `networkPolicyDenialResponse`) e devolve `{ ok:false, unavailable:false, networkBlocked:true, retryable:false }`, no lugar do `unavailable:true` genérico. Um 403 sem esse corpo segue fail-closed. O 503 do contrato (`Service unavailable`) vira `networkBlocked.retryable:true`. O comentário de código descreve como o corpo 5xx chega do servidor.
- src/services/auth.service.ts: `SignInResult` ganha `networkBlocked?` e o ramo da negação de rede vem ANTES do genérico, com as mensagens `NETWORK_BLOCKED_MESSAGE` (definitivo) e `NETWORK_UNAVAILABLE_MESSAGE` (retentável); não chama `setSession` e não devolve lock.
- src/hooks/auth/useAuthForm.ts: só a mensagem — com a negação de rede o toast usa o título "Acesso bloqueado" e a descrição vinda do serviço, distinta de senha errada e de lockout.
- src/lib/__tests__/serverLogin.test.ts e src/services/__tests__/auth.service.signIn.test.ts: testes novos dos casos acima.

## Prova
- vermelho antes: `npx vitest run src/lib/__tests__/serverLogin.test.ts src/services/__tests__/auth.service.signIn.test.ts` → 4 falhas (o 403 seguia `unavailable` e `r.networkBlocked` era undefined).
- verde depois: `npx vitest run src/lib/__tests__/serverLogin.test.ts src/services/__tests__/auth.service.signIn.test.ts` → `Test Files 2 passed (2); Tests 23 passed (23)`.
- verde (área): `npx vitest run src/lib src/services src/hooks/auth` → `Test Files 122 passed (122); 0 falhas`.
- verde (chamadores de auth): `npx vitest run src/hooks/__tests__/useAuth.test.tsx src/hooks/__tests__/useReauthentication.test.tsx src/__tests__/smoke.test.ts` → `Test Files 3 passed (3); Tests 17 passed (17)`.
- tipos: `npx tsc -p tsconfig.app.json --noEmit` → sem erros.

## Escopo
- Tocados apenas os cinco arquivos citados no cartão.

CRITÉRIO DE PRONTO: cumprido. O 403 da política de rede chega ao usuário como mensagem de rede em português, provada por teste; 423 (contagem de bloqueio), 429 e 401 mantêm o comportamento anterior, cobertos por teste; o texto não revela IP, país nem a regra.
