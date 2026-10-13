Especialista: senior (area-auth-seguranca)

## Pontos da recusa

Ponto 1: a recusa dizia que a primeira entrega só fechava a tela de login e deixava caminhos laterais de cadastro. Na base atual, `src/pages/Auth.tsx` e `src/hooks/auth/useAuthForm.ts` já estavam sem aba/form de cadastro; eu não reescrevi esses arquivos para não inflar o diff. Mantive a prova em `src/pages/__tests__/Auth.sem-cadastro.test.tsx` e em `e2e/auth.spec.ts`, com a tela real de login mostrando só o fluxo de entrada e o texto para pedir acesso ao administrador.

Ponto 2: o comentário de auditoria acrescentou explicitamente os caminhos residuais fora da lista original de arquivos: `auth.service.ts`, `useAuth.tsx` e `e2e/auth.spec.ts`. Por isso estes arquivos entram no diff: removi `AuthService.signUp`, removi `signUp` do contrato/Provider de `useAuth`, e substituí no E2E os cenários positivos de cadastro por asserções negativas de ausência de aba/campo público. Os dois testes E2E antigos de cadastro foram removidos porque o cartão manda remover o código de cadastro público que eles exigiam.

## Prova vermelho -> verde

- Vermelho antes: `bun x vitest run src/services/__tests__/auth.service.test.ts` falhou em `AuthService sem cadastro publico > nao expoe metodo signUp que permita autocadastro pelo cliente` com `AssertionError: expected true to be false`.
- Verde depois: `bun x vitest run src/services/__tests__/auth.service.test.ts src/services/__tests__/auth.service.signIn.test.ts src/pages/__tests__/Auth.sem-cadastro.test.tsx src/hooks/auth/__tests__/useAuthForm.email.test.tsx src/hooks/auth/__tests__/useAuthForm.senha.test.tsx src/hooks/auth/__tests__/useAuthForm.passkey.test.tsx src/hooks/auth/__tests__/useAuth.rascunho-inbox-logout.test.tsx src/hooks/auth/__tests__/useAuth.perfil-identidade.test.tsx` -> `Test Files 8 passed (8); Tests 27 passed (27)`.
- Verde E2E local: `PLAYWRIGHT_BASE_URL=http://127.0.0.1:5187 VITE_ZAPP_LOCAL_SUPABASE_URL=http://127.0.0.1:54321 VITE_ZAPP_LOCAL_SUPABASE_ANON_KEY=local-anon-key bun x playwright test e2e/auth.spec.ts --project=chromium` -> `4 passed`.
- Verificação rápida: `zapp-verify "$PWD" --rapido` -> `OK db_guard`, `OK tipos`, `OK lint`, `OK migrations`; `VERIFY: VERDE SEM BANCO`.
- Busca direcionada: `search_files` em `src/hooks/auth/useAuth.tsx` e `src/services/auth.service.ts` por `signUp|signup` -> `total_count: 0`; busca por chamadas `AuthService.signUp`/`useAuth().signUp` em `src` -> `total_count: 0`.

## Arquivos no diff

```text
.tmp/relato.md
e2e/auth.spec.ts
src/hooks/auth/useAuth.tsx
src/pages/__tests__/Auth.sem-cadastro.test.tsx
src/services/__tests__/auth.service.test.ts
src/services/auth.service.ts
```

## O que não fiz

- Não rodei E2E contra produção nem sessão salva; o E2E foi executado com variáveis locais explícitas.
- Não alterei Supabase Auth/SMTP: isso depende da configuração manual apontada no cartão.
