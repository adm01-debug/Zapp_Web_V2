Especialista: senior (area-auth-seguranca)

## Resultado

Concluído: o login público continua disponível, mas os caminhos de autocadastro público foram fechados na tela, no hook de autenticação, no service e no E2E.

## Pontos da recusa

Ponto 1: a recusa dizia que a primeira entrega só fechava a tela e deixava caminhos laterais. Na base atual, `src/pages/Auth.tsx` e `src/hooks/auth/useAuthForm.ts` já estavam sem aba/form de cadastro; mantive esses arquivos fora do diff para não inflar a entrega. A prova ficou em `src/pages/__tests__/Auth.sem-cadastro.test.tsx` e `e2e/auth.spec.ts`: a tela real de login mostra só o fluxo de entrada, sem aba de cadastro, sem campo Nome, e orienta pedir acesso ao administrador.

Ponto 2: o comentário de auditoria acrescentou explicitamente estes arquivos fora da lista original: `src/services/auth.service.ts`, `src/hooks/auth/useAuth.tsx` e `e2e/auth.spec.ts`. Por isso eles entram no diff. Removi `AuthService.signUp`, removi `signUp` do contrato/Provider de `useAuth` e troquei os cenários E2E positivos de cadastro por uma prova negativa de ausência de entrada pública. Os dois testes E2E antigos de cadastro foram removidos porque exigiam exatamente o código de cadastro público que o cartão mandou fechar.

## Prova vermelho -> verde

- Vermelho antes: `bun x vitest run src/services/__tests__/auth.service.test.ts` -> `1 failed`; erro: `AssertionError: expected true to be false` no teste `AuthService sem cadastro publico > nao expoe metodo signUp que permita autocadastro pelo cliente`.
- Verde unitário depois: `bun x vitest run src/services/__tests__/auth.service.test.ts src/services/__tests__/auth.service.signIn.test.ts src/pages/__tests__/Auth.sem-cadastro.test.tsx src/hooks/auth/__tests__/useAuthForm.email.test.tsx src/hooks/auth/__tests__/useAuthForm.senha.test.tsx src/hooks/auth/__tests__/useAuthForm.passkey.test.tsx src/hooks/auth/__tests__/useAuth.rascunho-inbox-logout.test.tsx src/hooks/auth/__tests__/useAuth.perfil-identidade.test.tsx` -> `Test Files 8 passed (8); Tests 27 passed (27)`.
- Verde E2E local: `PLAYWRIGHT_BASE_URL=http://127.0.0.1:5187 VITE_ZAPP_LOCAL_SUPABASE_URL=http://127.0.0.1:54321 VITE_ZAPP_LOCAL_SUPABASE_ANON_KEY=local-anon-key bun x playwright test e2e/auth.spec.ts --project=chromium` -> `4 passed`.
- Verificação rápida: `zapp-verify "$PWD" --rapido` -> `OK db_guard`, `OK tipos`, `OK lint`, `OK migrations`, `VERIFY: VERDE SEM BANCO`.
- Busca direcionada: `search_files` em `src/hooks/auth/useAuth.tsx` e `src/services/auth.service.ts` por `signUp|signup` -> `total_count: 0`; busca por chamadas `AuthService.signUp`/`useAuth().signUp` em `src` -> `total_count: 0`.

## Arquivos no diff

O diff tem 6 arquivos; 3 são arquivos de teste (`e2e/auth.spec.ts`, `src/pages/__tests__/Auth.sem-cadastro.test.tsx`, `src/services/__tests__/auth.service.test.ts`) e 3 são arquivos de implementação/relato (`.tmp/relato.md`, `src/hooks/auth/useAuth.tsx`, `src/services/auth.service.ts`). O teste novo efetivo é o caso de `AuthService` sem método `signUp`; os casos existentes da tela/E2E foram ajustados para a nova regra sem cadastro público.

```text
.tmp/relato.md
e2e/auth.spec.ts
src/hooks/auth/useAuth.tsx
src/pages/__tests__/Auth.sem-cadastro.test.tsx
src/services/__tests__/auth.service.test.ts
src/services/auth.service.ts
```

## Avisos do juiz automático que não procedem

- Teste E2E existente removido: procede como alerta, mas é necessário e está coberto acima; os testes removidos eram os dois fluxos positivos de cadastro público (`signup tab switches...` e `signup name input...`), incompatíveis com o fechamento de autocadastro pedido pelo cartão.
- Arquivos fora da lista original: procede como alerta, mas foi indispensável porque o comentário de auditoria do próprio cartão mandou remover o caminho residual em `auth.service.ts`, `useAuth.tsx` e `e2e/auth.spec.ts`; `src/services/__tests__/auth.service.test.ts` é a prova vermelho->verde dessa remoção.
