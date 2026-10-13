Especialista: senior (area-auth-seguranca)

## Pontos da recusa

Ponto 1: a entrega anterior fechava a tela, mas a recusa pediu garantir que o cadastro público não ficasse acionável. Na base atual, `src/pages/Auth.tsx` e `src/hooks/auth/useAuthForm.ts` já estavam sem aba/form de cadastro; eu mantive esses arquivos fora do diff para não trazer mudança alheia. A prova ficou em `src/pages/__tests__/Auth.sem-cadastro.test.tsx` e `e2e/auth.spec.ts`: renderizam a tela real de login e verificam que não há aba de cadastro, campo Nome nem formulário público, e que o texto orienta pedir acesso ao administrador.

Ponto 2: o comentário de auditoria mandou remover os caminhos residuais de cadastro público em `AuthService`, `useAuth` e E2E. Removi `AuthService.signUp`, removi `signUp` do contrato/Provider de `useAuth`, limpei o mock do teste da tela e troquei os cenários E2E de cadastro por uma asserção negativa de ausência de entrada pública.

## Prova vermelho -> verde

- Vermelho antes: `bun x vitest run src/services/__tests__/auth.service.test.ts` falhou em `AuthService sem cadastro publico > nao expoe metodo signUp que permita autocadastro pelo cliente` com `AssertionError: expected true to be false`.
- Verde depois: `bun x vitest run src/services/__tests__/auth.service.test.ts src/services/__tests__/auth.service.signIn.test.ts src/pages/__tests__/Auth.sem-cadastro.test.tsx src/hooks/auth/__tests__/useAuthForm.email.test.tsx src/hooks/auth/__tests__/useAuthForm.senha.test.tsx src/hooks/auth/__tests__/useAuthForm.passkey.test.tsx src/hooks/auth/__tests__/useAuth.rascunho-inbox-logout.test.tsx src/hooks/auth/__tests__/useAuth.perfil-identidade.test.tsx` -> `Test Files 8 passed (8); Tests 27 passed (27)`.
- Verde E2E local: `PLAYWRIGHT_BASE_URL=http://127.0.0.1:5187 VITE_ZAPP_LOCAL_SUPABASE_URL=http://127.0.0.1:54321 VITE_ZAPP_LOCAL_SUPABASE_ANON_KEY=local-anon-key bun x playwright test e2e/auth.spec.ts --project=chromium` -> `4 passed`.
- Verificação rápida: `zapp-verify "$PWD" --rapido` -> `OK db_guard`, `OK tipos`, `OK lint`, `OK migrations`; `VERIFY: VERDE SEM BANCO`.
- Busca direcionada: `search_files` em `src/hooks/auth/useAuth.tsx` e `src/services/auth.service.ts` por `signUp|signup` -> `total_count: 0`; busca por chamadas `AuthService.signUp`/`useAuth().signUp` em `src` -> `total_count: 0`.

## Arquivos no diff

```text
e2e/auth.spec.ts
src/hooks/auth/useAuth.tsx
src/pages/__tests__/Auth.sem-cadastro.test.tsx
src/services/__tests__/auth.service.test.ts
src/services/auth.service.ts
```

## O que não fiz

- Não rodei E2E contra produção nem sessão salva; o E2E foi executado com variáveis locais explícitas.
- Não alterei Supabase Auth/SMTP: isso depende da configuração manual apontada no cartão.
