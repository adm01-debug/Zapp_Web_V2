# ADR-012 — Porteiro pós-login: rede e conta ativa antes de qualquer navegação

**Status:** Aceito — E022 do plano de pendências (23/12/2026). O dono pode vetar.

**Contexto.** O login por senha e por passkey passa por edge (`auth-login`, `webauthn-*`), que aplica a
política de rede (`resolve_network_policy`) e `profiles.is_active` **antes** de entregar a sessão. A sessão
do OAuth (Google) e do token de passkey, porém, nasce direto do GoTrue no navegador: `src/pages/SSOCallback.tsx`
navegava para o destino assim que encontrava sessão, sem passar por nenhuma das duas regras. Resultado: usuário
de IP bloqueado ou conta desativada entrava pela porta do Google — e a tela protegida não tem como desfazer isso
porque a sessão já existe.

**Decisão.**

1. **Edge `post-login-gate`** (`supabase/functions/post-login-gate/index.ts`), chamada pelo navegador logo após
   a sessão ser criada, com o JWT do próprio usuário. Ela aplica `resolveNetworkPolicy` (`endpoint =
   post-login-gate`) e lê `profiles.is_active` por `user_id`. Nada de `requireAuth`: o porteiro precisa poder
   revogar a sessão que está decidindo.
2. **Corpo único de recusa.** Rede negada, conta inativa, perfil ausente e `is_active` nulo respondem o mesmo
   `403 {"error":"Access denied"}`. Distinguir os casos transformaria o porteiro em oráculo de existência de
   conta e de IP bloqueado.
3. **Fail-closed.** Falha de leitura da política, do perfil ou da revogação responde `503` — nunca libera por
   falta de informação. `503` quando a revogação falha, porque a sessão não pode ficar viva.
4. **Revogação no servidor.** Em toda recusa, a edge chama `revoke_auth_sessions(global)` e
   `admin.auth.admin.signOut(userId, "global")`. O navegador, ao receber `403`/`503`, faz `signOut({ scope:
   'local' })` e volta para `/auth` com mensagem genérica.
5. **Onde é chamado.** `SSOCallback` (evento `SIGNED_IN` e `getSession()`, uma vez só por sessão) e
   `useAuthForm.handlePasskeyLogin` (token de passkey trocado por sessão). Login por senha **não** repete a
   checagem: `auth-login` já a fez antes de emitir o token.
6. **Erro de rede no navegador** também recusa (`kind: 'unavailable'`): tratar exceção como sucesso devolveria
   o buraco que este ADR fecha.

**Consequências.** Usuário bloqueado vê a mesma tela de erro nos três caminhos de login; o administrador
reconhece o caso pela política de rede ou pelo `is_active`. Nova edge precisa de linha no `ESTADO.md`
(guard `docs-estado-registry-convention`), entrada em `supabase/config.toml` e no
`supabase/deployment-manifest.json`.

**Fora de escopo.** Aplicar o porteiro em refresh de token já existente: a sessão viva continua válida até
expirar, e a política de rede é aplicada por requisição nas edges (`requireAuth`).