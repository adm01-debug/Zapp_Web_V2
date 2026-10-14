Especialista: Hugo (area-front-hooks)

# Aviso de novo dispositivo no login (uma vez por sessão Auth)

## O que mudou e por quê
- `src/hooks/auth/useAuth.tsx`: o provider passou a chamar `notificarDispositivoNovo(session.access_token)` no boot (sessão já aberta) e no evento `SIGNED_IN` — antes de o usuário abrir qualquer tela. A guarda é o claim `session_id` do JWT de acesso (a mesma sessão que a Edge deriva do token), marcada em `sessionStorage`; a promessa é compartilhada por sessão para boot + `SIGNED_IN`, StrictMode ou recarregamento da aba não gerarem dois alertas. Toda falha é silenciosa (`catch` -> `log.warn`, retorno `null`): o login nunca é bloqueado pelo aviso. Os helpers puros (`extrairSessionIdDoToken`, `gerarImpressaoDispositivo`, `infoDoNavegador`) foram exportados para reuso e teste.
- `src/hooks/ui/useDeviceDetection.ts`: `checkDevice` deixou de invocar `detect-new-device` por conta própria e passou a reusar o mesmo aviso único da sessão; o `device_id` devolvido continua alimentando `currentDeviceId`, sem uma segunda chamada na mesma sessão.
- Testes: `src/hooks/auth/__tests__/useAuth.aviso-dispositivo.test.tsx` (novo) e `src/hooks/__tests__/useDeviceDetection.test.tsx` (mock do módulo de auth + teste de reuso).

## Prova
- verde depois: `npx vitest run src/hooks/auth/__tests__/useAuth.aviso-dispositivo.test.tsx src/hooks/__tests__/useDeviceDetection.test.tsx src/hooks/auth/__tests__/useAuth.perfil-identidade.test.tsx` -> `Test Files 3 passed (3); Tests 27 passed (27)`
- vermelho antes: com `useAuth.tsx`/`useDeviceDetection.ts` da base (`dia/2026-10-14`) no lugar -> `Test Files 1 failed (1); Tests 5 failed | 2 passed (7)` — `TypeError: notificarDispositivoNovo is not a function` / `extrairSessionIdDoToken is not a function`; sem o aviso no provider, os testes de boot e de `SIGNED_IN` não encontram chamada alguma.
- regressão de auth/hooks: `npx vitest run src/hooks/__tests__/useAuth.test.tsx src/hooks/auth/__tests__/ src/hooks/__tests__/useDeviceDetection.test.tsx src/providers/__tests__/AppProviders.autoRecuperacao.test.tsx` -> `Test Files 9 passed (9); Tests 46 passed (46)`
- escopo: só os 4 arquivos de teste/produção acima; nenhuma Edge, migration ou serviço tocado.

## O que NÃO fiz e por quê
- Não alterei a Edge Function `detect-new-device` (não é da minha área): ela já deriva a sessão do JWT e só alerta quando o dispositivo é novo, então a guarda no cliente é só a de "uma vez por sessão".
- Não criei módulo novo em `src/lib` para os helpers: o cartão limita os arquivos a estes dois, então eles ficaram no próprio `useAuth.tsx` (que `useDeviceDetection.ts` já importava — sem ciclo novo).
- Não mexi em `auth.service.ts` (fora do escopo): o provider usa o cliente `supabase` direto para a invocação da Edge.
