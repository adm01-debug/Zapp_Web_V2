Especialista: Hugo (area-front-hooks)

## O que mudou e por quê
- src/lib/serverLogin.ts: reconhece a negação da política de rede da Edge (403 com o corpo genérico `Access denied` de `networkPolicyDenialResponse`) e devolve `{ ok:false, unavailable:false, networkBlocked:true, retryable:false }`, em vez do `unavailable:true` genérico. Um 403 sem esse corpo continua fail-closed (`unavailable`). O 503 do contrato (`Service unavailable`) vira `networkBlocked.retryable:true`. Comentário de código descreve a realidade do corpo 5xx mascarado — não promete nada que o código não faz.
- src/services/auth.service.ts: `SignInResult` ganha `networkBlocked?` (opcional, para não alterar o contrato dos chamadores existentes) e o ramo da negação de rede vem ANTES do genérico: mensagem própria em português — `NETWORK_BLOCKED_MESSAGE` (bloqueio definitivo) e `NETWORK_UNAVAILABLE_MESSAGE` (retentável); não chama `setSession` e não devolve lock (não é senha errada nem lockout).
- src/hooks/auth/useAuthForm.ts: só a mensagem — quando a negação é de rede, o toast usa o título "Acesso bloqueado" e a descrição vinda do serviço, distinta de senha errada e de lockout de conta.
- src/lib/__tests__/serverLogin.test.ts e src/services/__tests__/auth.service.signIn.test.ts: testes novos.

## Prova
- vermelho antes: `npx vitest run src/lib/__tests__/serverLogin.test.ts src/services/__tests__/auth.service.signIn.test.ts` → `Tests 4 failed | 19 passed (23)` (o 403 seguia `unavailable` e `r.networkBlocked` era undefined).
- verde depois: `npx vitest run src/lib/__tests__/serverLogin.test.ts src/services/__tests__/auth.service.signIn.test.ts` → `Test Files 2 passed (2); Tests 23 passed (23)`.
- regressão (área inteira): `npx vitest run src/lib src/services src/hooks/auth` → `Test Files 122 passed (122); Tests 1605 passed | 6 expected fail | 2 todo (1613)`.
- regressão (chamadores de auth): `npx vitest run src/hooks/__tests__/useAuth.test.tsx src/hooks/__tests__/useReauthentication.test.tsx src/__tests__/smoke.test.ts` → `Test Files 3 passed (3); Tests 17 passed (17)`.

## O que NÃO fiz e por quê
- Não mapeei o 503 mascarado (`Internal server error`) como rede: o `errorResponse` compartilhado reescreve todo corpo 5xx (_shared/validation.ts), então hoje o 503 da política chega idêntico ao 503 do GoTrue; tratá-lo como "rede" apresentaria falha de serviço como falha do usuário. O reconhecimento pelo corpo documentado já ficou pronto para quando a Edge preservar o corpo; deixei comentário no cartão (a correção é da Edge, fora da minha área).
- Não toquei em nenhum arquivo fora dos arquivos do cartão.

CRITÉRIO DE PRONTO: cumprido. O 403 da política de rede chega ao usuário como mensagem de rede em português, provada por teste; 423 (contagem de bloqueio), 429 e 401 mantêm o comportamento anterior, cobertos por teste; o texto não revela IP, país nem a regra.
