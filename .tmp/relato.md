Especialista: edgar

## O que mudou e por quê
- `supabase/functions/create-user/index.ts`: o campo `password` do `bodySchema` deixou de ser só
  `z.string().min(8).max(128)` e passou a exigir a mesma política do app (`ResetPassword.tsx` /
  `useAuthForm.ts`): min 8 + maiúscula + minúscula + número + especial, com as MESMAS mensagens pt-BR
  ("Mínimo 8 caracteres", "Deve conter letra maiúscula", "Deve conter letra minúscula", "Deve conter
  número", "Deve conter caractere especial"). Antes a tela recusava a senha fraca, mas a Edge criava a
  conta mesmo assim — agora o servidor recusa (critério 1).
- `supabase/functions/create-user/index.ts`: o retorno de validação passou de
  `errorResponse(<todas as mensagens juntas>)` para `jsonResponse({ error, fieldErrors }, 400, req)`,
  onde `fieldErrors` é `Record<campo, mensagem>` (uma mensagem por campo, no formato que o PF-11
  consome — mesma forma do `fieldErrors` do `useAuthForm`). O campo `error` continua com o texto
  completo, então quem só lê o toast (o `useAdminData` usa `result.error`) segue funcionando.
- `supabase/functions/create-user/index.test.ts`: `BODY_BASE.password` virou `Senha-forte-123`
  (cumpre a política; a antiga `senha-forte-123` não tinha maiúscula e passaria a ser recusada). Adicionei
  ao caso (m) testes novos — um por regra de senha fraca (sem maiúscula, sem minúscula, sem número, sem
  caractere especial e curta), cada um isolando UMA regra para a mensagem ser determinística, provando
  400 + `fieldErrors.password` correto + nenhum `createUser`; e um com senha válida, provando que a
  validação passa e a conta é criada.
- Fatos do diff: 3 arquivos (o código, o teste e este relato), 1 de teste, 6 casos de teste novos
  (5 senhas fracas + 1 senha válida).

## Prova (Deno, offline — client admin/chamador/rate limit injetados, nenhum toque em banco/GoTrue)
- vermelho antes (handler antigo, via `git stash` do `index.ts`):
  `deno test --config scripts/ci/deno.json --frozen ... create-user/index.test.ts` →
  `FAILED | 15 passed | 5 failed` — as 5 senhas fracas davam 200 ("esperado 400, veio 200").
- verde depois (com a mudança):
  `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/create-user/index.test.ts`
  → `ok | 20 passed | 0 failed`.

## Verificação do cartão
- `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (276s)`. (Sem migrations e sem nome de conjunto
  neste cartão, por isso "o banco NÃO foi verificado" — nada aqui toca banco.)

## O que NÃO fiz e por quê
- Não criei troca de senha forçada no 1º acesso: decisão do cartão.
- Não toquei em front-end (`ResetPassword`/`useAuthForm`/`useAdminData`): fora da área (Edge) e os
  arquivos permitidos são só o `create-user`.
