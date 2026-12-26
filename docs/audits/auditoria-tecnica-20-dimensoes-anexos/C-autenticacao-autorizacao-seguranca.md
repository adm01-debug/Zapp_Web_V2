> **Anexo C da auditoria técnica de 25/12/2026** — Autenticação, Autorização e Segurança.
> Relatório detalhado da frente que leu o código (`main` @ `d85cd2f7`). Dimensões: 2, 3 e 16.
> As notas deste anexo são as **propostas pela frente**; a nota final de cada dimensão está no [relatório principal](../AUDITORIA_TECNICA_20_DIMENSOES_2026-12-25.md) e prevalece onde houver diferença.
> Esta frente trabalhou sem rede e sem acesso ao banco. O que ela marcou como "NÃO VERIFICADO" e pôde ser conferido depois, ao vivo, está na lista abaixo.
>
> **Conferência ao vivo em 25/12/2026 (banco de produção por `SELECT`, GitHub e Vercel por API) — o que muda na leitura deste anexo:**
> - **Contas (Auth):** 11 usuários; **0 fatores de 2FA e 0 passkeys** cadastrados; 701 sessões guardadas para 5 usuários, a mais antiga de 28/09 (sem expiração); papéis: 2 admin, 3 supervisor, 6 agent.
> - **Cadastro público:** existe **1 conta sem papel**, criada em 05/12/2026 por e-mail e senha, de domínio fora da empresa, não confirmada, com perfil ativo e sem nenhum acesso registrado. É a evidência em dado de que o cadastro público estava aberto nessa data. O estado **atual** do botão de cadastro continua **NÃO VERIFICADO** (a Management API do Supabase não está ao alcance desta auditoria).
> - **CALIBRAGEM do P0-2 (senha do tronco SIP):** pelos registros do próprio repositório, o segredo `SIP_PASSWORD` **não está configurado** nas edges de produção (medições de 14/11 e 28/11: `docs/prod-readiness.md:169,202`; `docs/audits/PLANO_REMOCAO_BITRIX24_2026-11-28.md:308-310`) e a função responde 503 `SIP_NOT_CONFIGURED`. O achado é de desenho e hoje está **latente**: vira P0 no dia em que a telefonia for configurada. O relatório principal o trata como P1. Estado de hoje do segredo: não verificado.
> - **P0-3 (`evolution-api`, leituras):** relido no `HEAD` — o conjunto `READ_ACTIONS` é liberado a "qualquer usuário autenticado" por desenho (`supabase/functions/_shared/evolution-control-authz.ts:165-189`). Para quem é de fora, o alcance depende do cadastro público (P0-1) estar aberto.
> - **Policies abertas a qualquer autenticado:** 27 policies `SELECT ... USING (true)` para `authenticated` (confirmado ao vivo, lista no Anexo G); nenhuma para `anon`.
> - **Funções:** 603 `SECURITY DEFINER`, 0 sem `search_path`, 0 executáveis por `anon`, 272 executáveis por `authenticated`.
> - **GitHub:** 0 alertas do Dependabot e 0 de *secret scanning* abertos; 16 de *code scanning* (10 de permissão de token em workflow, 5 de dependência não fixada, 1 do CodeQL de severidade alta em `scripts/ci/ci-local-lib.mjs:752`, aberto desde 14/11); `default_workflow_permissions = write`.
> - **Vercel:** o projeto que publica o front tem **7 segredos de servidor** nas variáveis de produção, criados em 13/12 pela integração Supabase↔Vercel (`POSTGRES_URL`, `POSTGRES_PRISMA_URL`, `POSTGRES_URL_NON_POOLING`, `POSTGRES_PASSWORD`, `SUPABASE_JWT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SECRET_KEY`). Um front estático não usa nenhum deles.
> - **LGPD em dado:** `consent_status` = `unknown` em 100% dos contatos ativos (4.814); `contact_consent_history` tem 0 linhas.
> - Notas finais: Autenticação 5 e Segurança 6 (iguais às propostas); **Autorização 6,5** (a frente propôs 7) — com dois achados P0 de autorização abertos em edge, 7 ("bom") não se sustenta.

---

# C — Autenticação (2), Autorização (3) e Segurança (16) — re-auditoria de 25/12/2026

- **Repositório:** `raiz do repositório` (`main` @ `d85cd2f`), somente leitura.
- **Banco:** snapshot de produção `docs/contexto/ (branch `contexto`) → supabase/` gerado em 25/12/2026 05:15 UTC (`manifest.json` → `gerado_em`). Nenhuma consulta ao banco ao vivo (outra frente confere).
- **Auditoria anterior:** `docs/audits/AUDITORIA_TECNICA_20_DIMENSOES_2026-11-28.md` — Autenticação 6, Autorização 8, Segurança 7.

## 0. Notas propostas

| # | Dimensão | 28/11 | 25/12 | Movimento | Motivo em uma linha |
|---|---|---|---|---|---|
| 2 | Autenticação | 6 | **5** | caiu 1 | Nenhum dos 6 gaps de 28/11 tem evidência de fechamento, e a re-verificação mostrou que 2FA e limite por IP não são impostos no servidor. |
| 3 | Autorização | 8 | **7** | caiu 1 | O banco segue forte (RLS 281/281, 0 função para `anon`), mas 3 edges entregam dado sensível a qualquer conta logada e há 1 IDOR aberto. |
| 16 | Segurança | 7 | **6** | caiu 1 | CSP continua só em relatório, o limite por IP de 32 edges não acumula, LGPD ficou mais fraca (retenção desligada, DPO "a definir") e não há pen test. |

As três notas caem por **verificação mais funda**, não por regressão de código: os controles que existem são bem feitos (ver "o que está bom" em cada dimensão). Fechar o cadastro do Auth e os 3 itens P0 abaixo leva as três de volta a 7–8 em poucos dias.

## 1. Limites desta auditoria (o que não foi possível conferir)

| Aspecto | Situação | O que faltaria |
|---|---|---|
| Configuração do Auth (cadastro aberto, senha mínima, HIBP, captcha, SMTP, hooks, tempo de sessão) | ⛔ **NÃO AUDITÁVEL hoje** — `supabase/auth.md:6` e `project-config.md:3` dizem "Management API desabilitada". Uso as últimas medições versionadas (14/11 e 05/12), sempre com a data. | `SUPABASE_ACCESS_TOKEN` no workflow `contexto`, ou `GET /auth/v1/settings` com a anon key. |
| Grants de tabela para `anon`/`authenticated` | ⛔ `grants.md` só lista 2 linhas (do papel coletor `snapshot_reader`); as fichas de tabela trazem "Grants: _nenhum_". O coletor não enxerga os grants dos outros papéis. | Coletar com papel que leia `information_schema.role_table_grants` de todos. |
| Buckets (público/privado) | ⛔ `storage.md:5` = "_nenhum_" (RLS de `storage.buckets` esconde as linhas do coletor). Usei a baseline versionada `scripts/db-audit/storage-buckets-baseline.json`. | Idem. |
| Edges publicadas × repo | ⛔ `edge-functions.md:3` sem dados. | Idem (Management API). |
| CVEs das dependências | ⛔ sem rede; `bun audit` não rodado. | Rodar o job `Audit bloqueante` do CI. |
| Histórico do git | ⛔ clone raso (1 commit: `git log --oneline \| wc -l` = 1). Segredo já removido do HEAD pode continuar no histórico. | Clone completo + `gitleaks git`. |
| VPS do Evolution GO, antivírus (ClamAV), HSTS servido | ⛔ fora do repositório. | Acesso à VPS / `curl -I` no domínio. |

**Contagem de edges:** o brief fala em 103. O repositório tem **101** (`ls supabase/functions/*/index.ts | wc -l` → 101); `ls supabase/functions | wc -l` dá 103 porque conta `_shared` e `deno.json`.

## 2. Lista priorizada dos achados de segurança

### P0 — fechar agora

| ID | Achado | Evidência | Correção mais curta |
|---|---|---|---|
| P0-1 | **A-01 — qualquer pessoa cria conta autenticada.** Cadastro por e-mail aberto (`disable_signup=false`) e Google OAuth sem restrição de domínio; o gatilho cria perfil **ativo** para toda conta nova. Conta sem papel passa em `requireAuth` e lê 32 tabelas. Estado do botão do Auth não auditável hoje; última medição (05/12) = aberto. | `docs/audits/backlog-reverificado-2026-12-05.md:2601-2603`; `docs/prod-readiness.md:1052,1488,1539`; `src/hooks/auth/useAuthForm.ts:221-224`; snapshot `functions/public/handle_new_user__12ae32cb1ec02d01.sql`; `tables/public/profiles.md:74` (`is_active` default `true`); `triggers.md:5-6` | Desligar o cadastro no painel do Auth (1 clique) + `is_active` nascer `false` fora do domínio confiável (migration). |
| P0-2 | **Senha do tronco SIP compartilhado sai para qualquer perfil ativo** (inclusive a conta criada pelo P0-1). Só há trilha, não há papel. | `supabase/functions/get-sip-password/index.ts:101` (só `requireAuth`), `:150-169` (devolve `password`) | Exigir papel/permissão antes de devolver; trocar a senha do tronco depois. |
| P0-3 | **`evolution-api`: ações de leitura exigem só JWT válido** — lista de instâncias, grupos, **participantes (telefones)**, **código de convite dos grupos** e `check-numbers`. Sem papel, sem perfil ativo, sem política de rede. | `supabase/functions/evolution-api/index.ts:131-136` (só `getUser`), `:276-294` (sem ramo para `read`); `_shared/evolution-control-authz.ts:172-189` | Exigir papel (ou permissão nomeada) também no ramo `read`; mover `group-invite-code`, `group-participants` e `check-numbers` para staff. |

### P1 — próxima sprint

| ID | Achado | Evidência |
|---|---|---|
| P1-1 | Bloqueio de login (5 erros) é contornável: o endpoint de senha do GoTrue aceita a anon key pública e não consulta `login_attempts`; nenhum hook de senha existe. | `docs/adr/ADR-006-login-lockout-server-side.md:79-85`; `rg "password_verification_attempt" supabase/` → 0; `docs/prod-readiness.md:1539` (hooks desligados em 14/11) |
| P1-2 | 2FA só existe na tela: nenhuma policy, função ou edge confere `aal2`. Token AAL1 (senha) chama a API direto. 0 de 10 usuários com 2FA; ninguém é obrigado. | `rg "aal2" supabase/migrations supabase/functions` → 0; `grep -c aal policies.md` → 0; `src/components/auth/ProtectedRoute.tsx:119-127`; `PENDENCIAS.md:354-372` |
| P1-3 | Limite por IP não acumula em **32 edges**: `getClientIP` usa o último item do `x-forwarded-for`, que muda a cada chamada (medido pelo próprio time em 23/12). Endpoints públicos (`csp-report`, `talkx-link`, webhooks, `webauthn`) ficam sem teto por IP. | `supabase/functions/_shared/client-ip.ts:4-11`; `_shared/validation.ts:405-413`; contagem na §3.3 |
| P1-4 | CSP só em `Report-Only`, com `'unsafe-inline'` em `script-src` e `wss:` genérico; 4 `<script>` inline no HTML. Token de sessão fica em `localStorage`. | `vercel.json:50-51`; `index.html:34,68,71,197`; `src/integrations/supabase/client.ts:26` |
| P1-5 | IDOR em `copilot-live`: lê `conversation_tasks` do `contact_id` do corpo com service_role e cria sessão sem conferir dono; a agenda vai para o prompt e volta na sugestão. | `supabase/functions/copilot-live/index.ts:107-116`, `:126-138`, `:228-235` |
| P1-6 | `can_download` só vale no navegador: gravação de chamada e mídia recuperada saem sem conferir. | `grep -rl can_download supabase/functions` → 0; `grep -c can_download policies.md` → 0; `get-call-recording/index.ts:139-159` |
| P1-7 | Política de senha do provedor: mínimo 6, sem classes, sem captcha (medição de 14/11); o front pede 8 + classes, mas `updateUser({password})` vai direto ao GoTrue. | `docs/prod-readiness.md:1488`; `src/pages/ResetPassword.tsx:21-25,148` |
| P1-8 | LGPD: checklist inteiro desmarcado, DPO "[A definir]" com e-mail de exemplo, retenção de 730 dias **desligada** por decisão de 06/12 (histórico "para sempre") contra a política escrita (2 anos), exportação do titular desabilitada. | `docs/LGPD-RETENTION-POLICY.md:392-409,418`, `:54-55`; `supabase/migrations/20261204190000_lgpd1_desliga_expurgo_730.sql:10-13`; `src/components/compliance/LGPDComplianceView.tsx:23,116-120` |
| P1-9 | `integration-messages`: chave estática única, sem expiração, sem tamanho mínimo, sem limite de taxa, sem registro em banco; envia WhatsApp para qualquer número/grupo. | `supabase/functions/integration-messages/index.ts:372-378`, `:400-413`, `:24-27` |
| P1-10 | **A confirmar:** a varredura de segredos do CI pode estar sem regras. `.gitleaks.toml` só traz uma allowlist, sem `[extend] useDefault = true` nem `[[rules]]`; no gitleaks v8 isso substitui as regras padrão. Não verificado em execução (sem rede/binário). | `.gitleaks.toml:1-8`; `.github/workflows/ci.yml:404-412`; `scripts/ci/gitleaks-config.unit.mjs:5-11` |

### P2 — higiene e defesa em profundidade

| ID | Achado | Evidência |
|---|---|---|
| P2-1 | 26 edges autenticam com `auth.getUser` sem política de rede nem `is_active` (inclui `evolution-api`, `create-user`, `invite-user`). | lista na §3.3 |
| P2-2 | WebAuthn: `rpId` e origem esperada vêm do cabeçalho `Origin` do pedido, não da allowlist; `authentication-options` lista usuários com `listUsers()` (1ª página) e responde diferente para e-mail com passkey. | `supabase/functions/webauthn/index.ts:217-218`, `:340-345`, `:417` |
| P2-3 | `log_audit_event` aceita qualquer `action`/`details` de qualquer usuário logado (trilha forjável/inundável sob o próprio id); `notify_sla_violations` executável por `authenticated` sem checagem. | snapshot `functions/public/log_audit_event__*.sql`, `notify_sla_violations__*.sql` |
| P2-4 | `CRON_SECRET` único (env compartilhado) é aceito por 8 funções: crm-integration, gmail-cron-sync, searchbox-budget-alert, health, metrics, cleanup-rate-limit-logs, auto-close-conversations e send-scheduled-report. | `grep -ln "CRON_SECRET" supabase/functions/*/index.ts _shared/observability.ts` |
| P2-5 | Bucket público `custom-emojis` aceita `image/svg+xml`; upload liberado a qualquer autenticado no próprio prefixo. | `scripts/db-audit/storage-buckets-baseline.json:26-30`; `policies.md:598` |
| P2-6 | E-mail em log de edge. | `gmail-webhook/index.ts:115,126,220`; `send-email/index.ts:106` |
| P2-7 | Sem expiração por inatividade no front nem no provedor (`sessions_timebox=0`, `sessions_inactivity_timeout=0` em 14/11). | `rg -i "idle\|inactivity" src` → só telas de negócio; `docs/prod-readiness.md:1539` |
| P2-8 | SMTP padrão do Supabase (2 e-mails/h): convite e reset falham acima disso. | `docs/prod-readiness.md:1486` |
| P2-9 | Códigos de backup do 2FA existem no banco mas a tela `/2fa` não os aceita; `mfa_consumir_codigo_backup` não tem contador de tentativas. | `rg -n "backup" src/pages/TwoFactorAuth.tsx` → 0; snapshot `functions/public/mfa_consumir_codigo_backup__*.sql` |
| P2-10 | 4 edges na `orphan_allowlist` (podem estar no ar sem fonte na árvore de deploy). Fonte do Sicoob está só em `docs/edge-functions-recovered/`. | `supabase/deployment-manifest.json:15`; `docs/edge-functions-recovered/README.md:6-16` |
| P2-11 | `is_admin_or_supervisor`/`has_role` não olham `profiles.is_active`: admin desativado segue admin na RLS até o JWT vencer (≤ 1 h). | snapshot `functions/public/is_admin_or_supervisor__*.sql`, `has_role__*.sql` |
| P2-12 | `global_settings`: supervisor lê toda chave cujo **nome** não termina em `_api_key/_secret/_token` — filtro por nome é frágil. | `policies.md:258` |
| P2-13 | `evolution-webhook`: credencial é um token fixo dentro do corpo, sem carimbo de tempo nem anti-replay (limitação da Evolution GO); modo `shadow` por env desliga a recusa. | `supabase/functions/evolution-webhook/index.ts:47-58,163-193` |
| P2-14 | Documentação que contradiz o código/banco: ADR-009 diz "manter `special_agent`", mas o enum de produção é `admin, supervisor, agent`; `SECURITY.md` cita "Lovable para deploy", branch `develop` e "Sessões com expiração automática". | `docs/adr/ADR-009-permissoes-de-rota-e-special-agent.md:34-41` × `types-enums.md:6`; `SECURITY.md:8,50-51,65` |
| P2-15 | 9 policies com papel `public` (deveria ser `authenticated`): passam por `auth.uid()` nulo, mas é superfície desnecessária. | `policies.md:168,184,263,431,444-448` |
| P2-16 | `invite-user` devolve a mensagem crua do GoTrue ao cliente; `talkx-link` usa a service role key como sal de hash de IP quando falta `TALKX_LINK_IP_SALT`. | `invite-user/index.ts:137`; `talkx-link/index.ts:94` |

---

## 3. Trabalho obrigatório nº 1 — as 101 edge functions

### 3.1 Como ler a tabela

- **verify_jwt** vem de `supabase/config.toml` (27 funções declaradas: 22 `false`, 5 `true`; as outras 74 não aparecem e valem o padrão `true` do CLI). `verify_jwt=true` **não é autenticação de usuário**: a anon key pública é um JWT válido do projeto (o próprio código registra isso em `_shared/ai-auth.ts:4-9`).
- **requireAuth** = `_shared/validation.ts:501-586`: valida o JWT no GoTrue, aplica a política de rede (`resolve_network_policy`) e exige `profiles.is_active = true`. **Não exige papel.**
- **rate limit:** `persistente` = `enforceRateLimit` (RPC `consume_rate_limit`, tabela `edge_rate_limits`); `memória` = contador do isolate (zera a cada cold start); `cota IA` = `enforceAiGuards` (por usuário + cota diária); `RPC` = contador próprio no banco. **⚠️IP** = a chave usa `getClientIP`, que não acumula (ver P1-3).
- **CORS:** `allowlist` = origem validada por `_shared/cors-origins.ts:14-36` (3 origens exatas + padrão de preview do time na Vercel). Nenhuma função devolve `Access-Control-Allow-Origin: *` (`rg "Access-Control-Allow-Origin" supabase/functions` → só os 3 pontos da allowlist).
- Comando que gerou a base da tabela: script de varredura por função (regex sobre `index.ts` + arquivos da pasta, comentários removidos), conferido à mão nas 40 funções sensíveis do brief.

### 3.2 Tabela

| # | função | verify_jwt | como autentica quem chama | evidência (`index.ts`) | papel / escopo dos dados | service_role | CORS | rate limit |
|---|---|---|---|---|---|---|---|---|
| 1 | `ai-auto-tag` | ausente (=true) | requireAuth (JWT+rede+is_active) | L52 | admin/supervisor, user_roles | sim | allowlist | persistente+cota IA ⚠️IP |
| 2 | `ai-churn-analysis` | ausente (=true) | `auth.getUser` + `is_active` relido | L28, L36-45 | ids filtrados pelo cliente do usuário (RLS) antes do service role | sim | allowlist | memória+cota IA ⚠️IP |
| 3 | `ai-classify-tickets` | ausente (=true) | `auth.getUser` + `is_active` relido | L26 | leitura pelo cliente do usuário (RLS) | sim | allowlist | memória+cota IA ⚠️IP |
| 4 | `ai-conversation-analysis` | ausente (=true) | requireAuth (JWT+rede+is_active) | L15 | qualquer autenticado | sim | allowlist | cota IA |
| 5 | `ai-conversation-summary` | ausente (=true) | requireAuth (JWT+rede+is_active) | L16 | qualquer autenticado | sim | allowlist | cota IA |
| 6 | `ai-deadline-calculator` | ausente (=true) | requireAuth (JWT+rede+is_active) | L22 | qualquer autenticado | não | allowlist | cota IA |
| 7 | `ai-enhance-message` | ausente (=true) | requireAuth (JWT+rede+is_active) | L23 | qualquer autenticado | não | allowlist | memória+cota IA ⚠️IP |
| 8 | `ai-jobs-worker` | ausente (=true) | `x-cron-secret` (Vault) | service key | **qualquer JWT de usuário (sem papel)** | L524 | — | sim | allowlist | não |
| 9 | `ai-kb-ingest` | ausente (=true) | requireAuth (JWT+rede+is_active) | L119 | admin/supervisor | sim | allowlist | memória ⚠️IP |
| 10 | `ai-lead-temperature` | ausente (=true) | requireAuth (JWT+rede+is_active) | L22 | qualquer autenticado | não | allowlist | cota IA |
| 11 | `ai-loss-risk` | ausente (=true) | requireAuth (JWT+rede+is_active) | L22 | qualquer autenticado | não | allowlist | cota IA |
| 12 | `ai-multimodal-analysis` | ausente (=true) | requireAuth (JWT+rede+is_active) | L36 | qualquer autenticado | não | allowlist | cota IA |
| 13 | `ai-objection-handler` | ausente (=true) | requireAuth (JWT+rede+is_active) | L23 | qualquer autenticado | não | allowlist | cota IA |
| 14 | `ai-price-anchor` | ausente (=true) | requireAuth (JWT+rede+is_active) | L22 | qualquer autenticado | não | allowlist | cota IA |
| 15 | `ai-product-recommendation` | ausente (=true) | requireAuth (JWT+rede+is_active) | L22 | qualquer autenticado | não | allowlist | cota IA |
| 16 | `ai-proxy` | ausente (=true) | requireAuth (JWT+rede+is_active) | L656 | admin/supervisor | sim | allowlist | cota IA |
| 17 | `ai-suggest-reply` | ausente (=true) | requireAuth (JWT+rede+is_active) | L41 | qualquer autenticado | sim | allowlist | cota IA |
| 18 | `ai-transcribe-audio` | ausente (=true) | requireAiIdentityOrService (usuário+cota OU service key) | L601 | qualquer autenticado | sim | allowlist | persistente+cota IA ⚠️IP |
| 19 | `ai-usage-outbox-drain` | **false** | `x-cron-secret` **dedicado** (Vault, via RPC) em tempo constante; anon/JWT/`CRON_SECRET` não autorizam | L117-120 | — | sim | allowlist | não |
| 20 | `approve-password-reset` | ausente (=true) | auth.getUser | L109 | admin | sim | allowlist | persistente ⚠️IP |
| 21 | `assistant-gateway` | ausente (=true) | requireAuth (JWT+rede+is_active) | L401 | qualquer autenticado | não | allowlist | cota IA |
| 22 | `auth-login` | **false** | Pública por desenho: política de rede (`resolveNetworkPolicy`) → gate atômico `consume_login_gate` (lock + teto por IP real + teto por e-mail) → GoTrue dentro da edge; falha fechada | L215, L274, L307 | — | sim | allowlist | RPC |
| 23 | `auto-close-conversations` | ausente (=true) | auth.getUser; x-cron-secret | L70, L102 | admin/supervisor | sim | allowlist | não |
| 24 | `automation-suggest-reply` | ausente (=true) | requireAuth (JWT+rede+is_active) | L175 | qualquer autenticado | não | allowlist | cota IA |
| 25 | `batch-fetch-avatars` | **false** | x-cron-secret(Vault) | service key | JWT | L35 | admin/supervisor | sim | allowlist | memória ⚠️IP |
| 26 | `chatbot-l1` | ausente (=true) | requireAuth (JWT+rede+is_active) | L56 | qualquer autenticado | sim | allowlist | memória+cota IA ⚠️IP |
| 27 | `classify-audio-meme` | ausente (=true) | requireAiIdentity (requireAuth+cota IA) | L88 | qualquer autenticado | não | allowlist | cota IA |
| 28 | `classify-emoji` | ausente (=true) | requireAiIdentity (requireAuth+cota IA) | L122 | qualquer autenticado | não | allowlist | cota IA |
| 29 | `classify-sticker` | ausente (=true) | requireAiIdentityOrService (usuário+cota OU service key) | L152 | qualquer autenticado | não | allowlist | cota IA |
| 30 | `cleanup-rate-limit-logs` | ausente (=true) | auth.getUser; x-cron-secret | L59, L79 | admin/supervisor | sim | allowlist | não |
| 31 | `cliente-respondeu-despachar` | **false** | `x-cron-secret` **dedicado** (Vault, via RPC) em tempo constante | L463-472 | — | sim | allowlist | não |
| 32 | `connection-health-check` | **false** | auth.getUser; x-cron-secret(Vault) | service key | JWT | L623, L635, L648 | admin/supervisor, user_roles | sim | allowlist | memória |
| 33 | `copilot-live` | ausente (=true) | `auth.getUser(token)` com client service_role; **sem** `is_active`/política de rede | L51-59 | **nenhuma checagem de dono antes de ler `conversation_tasks` do `contact_id` do corpo (IDOR)** | sim | allowlist | cota IA |
| 34 | `create-user` | ausente (=true) | auth.getUser | L67 | user_roles | sim | allowlist | persistente ⚠️IP |
| 35 | `crm-integration` | **false** | service key (tempo constante) | `x-cron-secret`=`CRON_SECRET` (só `health`/`processOutbox`) | `requireAuth` + papel/permissão por ação | L450-475 | leitura de contato pelo cliente do usuário (RLS) | sim | allowlist | persistente ⚠️IP |
| 36 | `csat-dispatch` | ausente (=true) | x-cron-secret(Vault) | service key | JWT | L84 | admin/supervisor | sim | allowlist | não |
| 37 | `csp-report` | **false** | Nenhuma (o navegador envia sem JWT); só registra em log, corpo ≤ 8 KB, sem banco | L90-127 | — | não | allowlist | persistente ⚠️IP |
| 38 | `detect-new-device` | ausente (=true) | `auth.getUser`; só grava dados do próprio `user.id` | L149 | próprio usuário | sim | allowlist | persistente ⚠️IP |
| 39 | `elevenlabs-agent-token` | ausente (=true) | requireAuth (JWT+rede+is_active) | L15 | qualquer autenticado | não | allowlist | persistente |
| 40 | `elevenlabs-dialogue` | ausente (=true) | requireAuth (JWT+rede+is_active) | L50 | qualquer autenticado | não | allowlist | persistente |
| 41 | `elevenlabs-scribe-token` | ausente (=true) | requireAuth (JWT+rede+is_active) | L15 | qualquer autenticado | não | allowlist | persistente |
| 42 | `elevenlabs-sfx` | ausente (=true) | requireAuth (JWT+rede+is_active) | L17 | qualquer autenticado | não | allowlist | persistente |
| 43 | `elevenlabs-sts` | ausente (=true) | requireAuth (JWT+rede+is_active) | L49 | qualquer autenticado | não | allowlist | persistente |
| 44 | `elevenlabs-tts` | ausente (=true) | requireAuth (JWT+rede+is_active) | L15 | qualquer autenticado | não | allowlist | persistente |
| 45 | `elevenlabs-tts-stream` | ausente (=true) | requireAuth (JWT+rede+is_active) | L16 | qualquer autenticado | não | allowlist | persistente |
| 46 | `elevenlabs-voice-design` | ausente (=true) | requireAuth (JWT+rede+is_active) | L15 | admin/supervisor | sim | allowlist | persistente |
| 47 | `elevenlabs-webhook` | **false** | HMAC ElevenLabs **bloqueante** (`t=,v0=`) + janela de 5 min; sem segredo → 401 | L72-79 | — | sim | allowlist | persistente ⚠️IP |
| 48 | `eventos-despachante` | **false** | `x-cron-secret` = `PROMO_EVENTOS_CRON_SECRET` (tempo constante; sem segredo → 500) | _shared/promo-tarefas/eventos.ts:195-196 | — | sim | sem cabeçalho (servidor-a-servidor) | não |
| 49 | `eventos-inbox` | **false** | HMAC do kit (`x-webhook-signature` + `x-timestamp`, janela 5 min, fail-closed). Modo `transicao` (env) aceita HMAC só do corpo, **sem anti-replay** | _shared/promo-tarefas/assinatura.ts:125-162 | — | sim | sem cabeçalho (servidor-a-servidor) | não |
| 50 | `evolution-api` | ausente (=true) | `auth.getUser` em toda ação; matriz por ação: controle = admin/supervisor; envio = staff ou contato visível; **leitura = só JWT válido** | L131-136, L276-294 | ver `_shared/evolution-control-authz.ts:172-189` | sim | allowlist | memória ⚠️IP |
| 51 | `evolution-sync` | ausente (=true) | auth.getUser | L77 | admin/supervisor | sim | allowlist | persistente |
| 52 | `evolution-webhook` | **false** | HMAC opcional (a Evolution GO não assina) → **`instanceToken` no corpo** comparado em tempo constante com env global ou Vault por instância; `EVOLUTION_WEBHOOK_ENFORCE` padrão `token` (o modo `shadow` só loga) | L47-58, L133-193 | — | sim | allowlist | persistente ⚠️IP |
| 53 | `external-db-bridge` | ausente (=true) | auth.getUser | L172 | admin/supervisor | sim | allowlist | não |
| 54 | `external-db-proxy` | ausente (=true) | auth.getUser | L56 | admin/supervisor | não | allowlist | não |
| 55 | `external-send-message` | **false** | `x-cron-secret` = chave **por sistema** (hash em `external_project_keys`) ou legado `EXTERNAL_SEND_SECRET` ≥ 16; sem chave → 503 | L129-139, L170-179, L389-395 | projeto derivado da chave | sim | allowlist | RPC |
| 56 | `fetch-link-preview` | ausente (=true) | requireAuth (JWT+rede+is_active) | L342 | qualquer autenticado | sim | allowlist | persistente ⚠️IP |
| 57 | `get-call-recording` | true | `auth.getUser` + leitura de `calls` com o cliente do usuário (RLS decide) | L139-159 | dono da chamada/staff via RLS; **`can_download` não é conferido** | não | allowlist | memória ⚠️IP |
| 58 | `get-mapbox-token` | ausente (=true) | `requireAuth` | L7 | devolve token público do Mapbox | não | allowlist | persistente |
| 59 | `get-sip-password` | ausente (=true) | `requireAuth` (JWT + rede + perfil ativo); **sem papel** | L101 | **devolve a senha do tronco SIP compartilhado a qualquer perfil ativo** (L150-169), com trilha em `audit_logs` | sim | allowlist | persistente ⚠️IP |
| 60 | `gmail-cron-sync` | **false** | `x-cron-secret` = env `CRON_SECRET` **compartilhado** (tempo constante; sem env → 403) | L64-77 | — | sim | allowlist | não |
| 61 | `gmail-oauth` | ausente (=true) | `auth.getUser` + `state` OAuth registrado e consumido no servidor | L130-160 | própria conta | sim | allowlist | não |
| 62 | `gmail-send` | ausente (=true) | `auth.getUser` + conta Gmail filtrada por `user_id = user.id` | L54, L62-65 | própria conta | sim | allowlist | não |
| 63 | `gmail-sync` | ausente (=true) | `auth.getUser` + conta filtrada por `user_id` | L281, L296-299 | própria conta | sim | allowlist | não |
| 64 | `gmail-webhook` | **false** | OIDC do Pub/Sub **bloqueante** (RS256/JWKS, `aud` e e-mail obrigatórios) | L91-98 | — | sim | allowlist | persistente ⚠️IP |
| 65 | `health` | ausente (=true) | `authorizeObservability`: `x-cron-secret`=`CRON_SECRET` ou JWT admin/supervisor | L37 | — | sim | allowlist | não |
| 66 | `integration-messages` | **false** | Bearer estático `ZAPP_INTEGRATION_API_KEY` (tempo constante; sem segredo → 401) | L372-378 | nenhum (envia para qualquer número/grupo/instância) | sim | allowlist | não |
| 67 | `invite-user` | true | auth.getUser | L89 | user_roles | sim | allowlist | persistente ⚠️IP |
| 68 | `message-delivery` | true | `requireAuth` + perfil ativo relido + lease da mensagem pelo agente da sessão | L644, L680-690 | agente derivado da sessão | sim | allowlist | persistente ⚠️IP |
| 69 | `metrics` | ausente (=true) | `authorizeObservability`: `x-cron-secret`=`CRON_SECRET` ou JWT admin/supervisor | L54 | — | sim | allowlist | não |
| 70 | `migrate-media-storage` | ausente (=true) | auth.getUser | L115 | admin | sim | allowlist | persistente ⚠️IP |
| 71 | `multiplix-audience` | ausente (=true) | requireAuth (JWT+rede+is_active) | L378 | admin, permissão nomeada | sim | allowlist | persistente ⚠️IP |
| 72 | `multiplix-dispatch` | ausente (=true) | requireAuth (JWT+rede+is_active) | L464 | admin/supervisor, admin, permissão nomeada | sim | allowlist | persistente ⚠️IP |
| 73 | `multiplix-send` | ausente (=true) | auth.getUser; x-cron-secret | L191, L209 | admin/supervisor, permissão nomeada | sim | allowlist | persistente |
| 74 | `multiplix-voices` | ausente (=true) | requireAuth (JWT+rede+is_active) | L104 | admin/supervisor, user_roles | sim | allowlist | persistente ⚠️IP |
| 75 | `promogifts-catalog` | true | `auth.getUser` (qualquer autenticado); cota por ação | L346 | catálogo externo via service role do projeto de catálogo | sim | allowlist | memória+RPC |
| 76 | `public-api` | **false** | Desativada: responde 410 a qualquer chamada, sem tocar banco | L7 | — | não | allowlist | não |
| 77 | `recover-corrupted-audios` | ausente (=true) | auth.getUser | L95 | admin/supervisor | sim | allowlist | não |
| 78 | `recover-message-media` | ausente (=true) | `requireAuth` + acesso à mensagem conferido com o cliente do usuário (RLS) | L224, L242 | **`can_download` não é conferido** | sim | allowlist | não |
| 79 | `revoke-auth-sessions` | ausente (=true) | `auth.getUser` + matriz de papéis (`effective_role`) | L262, L290-304 | próprias sessões; terceiro só admin (supervisor só sobre agente) | sim | allowlist | persistente ⚠️IP |
| 80 | `searchbox-budget-alert` | **false** | `x-cron-secret` = env `CRON_SECRET` **compartilhado** (fail-closed) | L24-29 | — | sim | allowlist | não |
| 81 | `send-email` | ausente (=true) | auth.getUser | L86 | admin/supervisor | não | allowlist | persistente ⚠️IP |
| 82 | `send-rate-limit-alert` | ausente (=true) | Header `X-Internal-Secret` = `INTERNAL_ALERT_SECRET` (tempo constante, fail-closed) | L59-68 | user_roles | sim | allowlist | não |
| 83 | `send-scheduled-report` | **false** | auth.getUser; x-cron-secret | L340, L382 | admin/supervisor, user_roles | sim | allowlist | não |
| 84 | `sentiment-alert` | ausente (=true) | requireAuth (JWT+rede+is_active) | L15 | qualquer autenticado | sim | allowlist | persistente ⚠️IP |
| 85 | `status` | ausente (=true) | Nenhuma no código (só o gateway: qualquer JWT do projeto, inclusive a anon key); não lê banco nem segredo | L16-30 | — | não | allowlist | não |
| 86 | `talkx-ai` | true | auth.getUser | L430 | admin/supervisor | sim | allowlist | não |
| 87 | `talkx-data-jobs` | ausente (=true) | `x-cron-secret` (Vault `get_talkx_cron_secret`) ou Bearer = service key | L162-172 | — | sim | allowlist | não |
| 88 | `talkx-link` | **false** | GET: token opaco (cifra+MAC) ou HMAC `t` do destinatário; POST: HMAC-SHA256 + timestamp ±5 min; sem `TALKX_CONVERT_SECRET` → 503 | L109-140, L210-260 | destino do redirect vem do banco (`talkx_links.target_url`), não do pedido | sim | allowlist | persistente ⚠️IP |
| 89 | `talkx-report` | ausente (=true) | `auth.getUser(jwt)` + dono da campanha (`created_by`) | L78, L92-103 | dono da campanha | sim | allowlist | não |
| 90 | `talkx-scheduler` | ausente (=true) | `x-cron-secret` (Vault `get_talkx_cron_secret`) ou service key | L80-99 | — | sim | allowlist | não |
| 91 | `talkx-send` | ausente (=true) | auth.getUser; x-cron-secret | L175, L194 | admin/supervisor | sim | allowlist | não |
| 92 | `talkx-storage-purge` | ausente (=true) | `x-cron-secret` (Vault `get_talkx_cron_secret`) ou service key | L72-91 | — | sim | allowlist | não |
| 93 | `tarefas-api` | **false** | HMAC do kit (`PROMO_TAREFAS_WEBHOOK_SECRETS`, `x-timestamp` 5 min, fail-closed) | L15-18 + _shared/promo-tarefas/assinatura.ts:64-85 | sistema-a-sistema (lê/muda tarefa de qualquer colaborador por desenho) | sim | sem cabeçalho (servidor-a-servidor) | não |
| 94 | `tarefas-inbox` | **false** | HMAC do kit (idem); modo `transicao` por env | L17-21 | — | sim | sem cabeçalho (servidor-a-servidor) | não |
| 95 | `voice-agent` | ausente (=true) | requireAiIdentity (requireAuth+cota IA) | L92 | qualquer autenticado | não | allowlist | cota IA |
| 96 | `voice-changer` | ausente (=true) | requireAuth (JWT+rede+is_active) | L66 | qualquer autenticado | não | allowlist | persistente |
| 97 | `voice-copilot-action` | ausente (=true) | requireAuth (JWT+rede+is_active) | L112 | user_roles | sim | allowlist | não |
| 98 | `webauthn` | ausente (=true) | Registro: `getClaims` + `sub == userId`. Login (ações públicas): política de rede + asserção WebAuthn verificada + lockout (`record_failed_login`) → `generateLink` (sessão AAL1) | L233-245, L359-508 | próprio usuário | sim | allowlist | persistente ⚠️IP |
| 99 | `webhook-diagnostic` | ausente (=true) | requireAuth (JWT+rede+is_active) | L61 | admin/supervisor | sim | allowlist | não |
| 100 | `webhook-replay` | ausente (=true) | auth.getUser | L94 | admin/supervisor | sim | allowlist | não |
| 101 | `whatsapp-webhook` | **false** | HMAC Meta `X-Hub-Signature-256` **bloqueante** (sem `WHATSAPP_APP_SECRET` → 401); GET confere `hub.verify_token` em tempo constante | L97, L123-131 | — | sim | allowlist | persistente ⚠️IP |


### 3.3 Destaques da tabela

**Números (script de varredura sobre os 101 `index.ts`):**

| Métrica | Valor |
|---|---|
| Edge functions no repo | 101 |
| `verify_jwt` em `config.toml`: `false` / `true` explícito / ausente | 22 / 5 / 74 |
| Usam `service_role` (cliente admin) | 72 |
| Usam `requireAuth` ou derivados (`requireAiIdentity*`) | 43 |
| Autenticam com `auth.getUser` sem `requireAuth` | 29 (3 releem `is_active`; **26 não**) |
| Com chave de limite por `getClientIP` (não acumula) | 32 |
| Sem nenhum limite de taxa | 35 (28 são cron/segredo/admin; 7 atendem usuário: `gmail-oauth`, `gmail-send`, `gmail-sync`, `recover-message-media`, `talkx-ai`, `talkx-report`, `voice-copilot-action`) |
| Só com limite em memória (zera no cold start) | 5 (`ai-kb-ingest`, `batch-fetch-avatars`, `connection-health-check`, `evolution-api`, `get-call-recording`) |
| Com `Access-Control-Allow-Origin: *` | 0 |
| Com arquivo de teste na própria pasta | 94 (sem: `ai-enhance-message`, `eventos-despachante`, `eventos-inbox`, `migrate-media-storage`, `multiplix-dispatch`, `tarefas-api`, `tarefas-inbox`) |

#### 3.3.1 `verify_jwt=false` (22) — quem NÃO tem outro mecanismo forte

Com mecanismo forte e falha fechada (17): `whatsapp-webhook` (HMAC Meta), `gmail-webhook` (OIDC), `elevenlabs-webhook` (HMAC + carimbo), `eventos-inbox`, `tarefas-inbox`, `tarefas-api` (HMAC do kit), `talkx-link` (token cifrado/HMAC), `external-send-message` (chave por sistema, só o hash no banco), `ai-usage-outbox-drain` e `cliente-respondeu-despachar` (segredo dedicado no Vault), `batch-fetch-avatars`, `connection-health-check` e `send-scheduled-report` (segredo do Vault ou JWT de staff), `crm-integration` (`requireAuth` + papel por ação), `eventos-despachante` (segredo dedicado), `public-api` (410 fixo), `auth-login` (pública por desenho, com gate).

**Sem mecanismo forte ou com ressalva (5):**

| Função | Problema | Evidência |
|---|---|---|
| `csp-report` | Sem autenticação (aceitável: é o navegador que envia), mas o único freio é limite por IP que **não acumula** e ainda **abre em falha** (`.catch(() => ({ allowed: true }))`). Serve para inundar o log da edge. | `csp-report/index.ts:97-100` |
| `integration-messages` | Um segredo estático abre envio de WhatsApp para **qualquer número ou grupo, por qualquer instância** (`body.instance`). Sem limite de taxa, sem expiração, sem tamanho mínimo da chave, sem registro em tabela (só `console.log`). | `integration-messages/index.ts:372-378`, `:311`, `:337-341`, `:24-27` |
| `evolution-webhook` | A credencial é o `instanceToken` **dentro do corpo** (a Evolution GO não assina). Não há carimbo de tempo nem anti-replay; quem capturar um corpo válido injeta mensagens. `EVOLUTION_WEBHOOK_ENFORCE=shadow` (env) desliga a recusa — estado em produção não verificável. | `evolution-webhook/index.ts:47-58`, `:163-193` |
| `gmail-cron-sync`, `searchbox-budget-alert` | Comparação correta, mas com o `CRON_SECRET` **compartilhado** entre 8 funções. | `gmail-cron-sync/index.ts:64-77`; `searchbox-budget-alert/index.ts:24-29` |

Observação: `eventos-inbox`/`tarefas-inbox` perdem o anti-replay se `PROMO_EVENTOS_ASSINATURA=transicao` (env; não verificável) — `_shared/promo-tarefas/assinatura.ts:92-97,154-160`.

#### 3.3.2 `service_role` + parâmetro do chamador (risco de IDOR)

| Função | Veredito | Evidência |
|---|---|---|
| `copilot-live` | ❌ **IDOR.** `contact_id` e `conversation_id` vêm do corpo; a leitura de `conversation_tasks` (título e data dos compromissos) roda com service_role **antes** de qualquer checagem; para um `conversation_id` novo o `INSERT` em `copilot_sessions` passa direto e a agenda entra no prompt. Também não confere `is_active`. | `copilot-live/index.ts:107-116`, `:126-138`, `:228-235` |
| `get-sip-password` | ❌ Excesso de privilégio (não é IDOR): entrega o segredo compartilhado do tronco a qualquer perfil ativo. | `get-sip-password/index.ts:101`, `:150-169` |
| `evolution-api` (ramo `read`) | ❌ Excesso de privilégio: chave global da Evolution usada em nome de qualquer JWT válido. | `evolution-api/index.ts:276-294`; `_shared/evolution-control-authz.ts:172-189` |
| `get-call-recording`, `recover-message-media` | ⚠️ A RLS decide o acesso (cliente do usuário), mas o bloqueio `can_download` não é conferido. | `get-call-recording/index.ts:139-159`; `recover-message-media/index.ts:145-149,242` |
| `ai-jobs-worker` | ⚠️ Qualquer JWT de usuário dispara o worker (sem papel). Efeito: só adianta a fila. | `ai-jobs-worker/index.ts:521-531`; `_shared/cron-secret-auth.ts:119-126` |
| Amostra **sem** IDOR (17 lidas) | ✅ `ai-churn-analysis` (`:62-72`), `ai-conversation-analysis` (`:44`), `ai-conversation-summary` (`:42`), `ai-suggest-reply` (`:114-118`), `ai-auto-tag` (`:86-91`), `chatbot-l1` (`:97-101`), `sentiment-alert` (`:30-38`), `gmail-send` (`:62-65`), `gmail-sync` (`:296-299`), `gmail-oauth` (`:143-160`), `talkx-report` (`:92-103`), `external-db-proxy` (`:97-100,142`), `external-db-bridge` (`:186-195`), `create-user` (`:84-94`), `approve-password-reset` (`:123-131,176`), `revoke-auth-sessions` (`:290-304`), `migrate-media-storage` (`:120-127`). O padrão é bom: filtra os ids com o cliente do usuário (RLS) antes de usar o service role. |

#### 3.3.3 26 edges com `auth.getUser` sem política de rede nem `is_active`

`auto-close-conversations`, `cleanup-rate-limit-logs`, `connection-health-check`, `copilot-live`, `create-user`, `detect-new-device`, `evolution-api`, `evolution-sync`, `external-db-bridge`, `external-db-proxy`, `get-call-recording`, `gmail-oauth`, `gmail-send`, `gmail-sync`, `invite-user`, `migrate-media-storage`, `multiplix-send`, `promogifts-catalog`, `recover-corrupted-audios`, `revoke-auth-sessions`, `send-email`, `send-scheduled-report`, `talkx-ai`, `talkx-report`, `talkx-send`, `webhook-replay`.

Atenuante: desativar um perfil revoga as sessões (gatilho `trg_revoke_sessions_on_profile_deactivate`, `tables/public/profiles.md:286`) e `getUser` passa a falhar. O que **não** é coberto: a política de rede (IP/país) não vale para essas 26. Comando: laço `grep "is_active"` sobre as 29 funções com `getUser` e sem `requireAuth`.

#### 3.3.4 Limite por IP que não acumula (32)

`ai-auto-tag`, `ai-churn-analysis`, `ai-classify-tickets`, `ai-enhance-message`, `ai-kb-ingest`, `ai-transcribe-audio`, `approve-password-reset`, `batch-fetch-avatars`, `chatbot-l1`, `create-user`, `crm-integration`, `csp-report`, `detect-new-device`, `elevenlabs-webhook`, `evolution-api`, `evolution-webhook`, `fetch-link-preview`, `get-call-recording`, `get-sip-password`, `gmail-webhook`, `invite-user`, `message-delivery`, `migrate-media-storage`, `multiplix-audience`, `multiplix-dispatch`, `multiplix-voices`, `revoke-auth-sessions`, `send-email`, `sentiment-alert`, `talkx-link`, `webauthn`, `whatsapp-webhook`.

O próprio repo documenta a causa: "`x-forwarded-for` chega como 'IP real, ..., proxy interno' e o ÚLTIMO item muda a cada chamada, então um limite com ele na chave nunca acumula" (`_shared/client-ip.ts:4-11`), e `getClientIP` devolve exatamente o último item (`_shared/validation.ts:405-413`). Só `auth-login` e a política de rede usam `getRealClientIp`. Onde também existe chave por usuário (ex.: `create-user:user:<id>`), o teto por usuário funciona; o teto **pré-autenticação** não. Comando: `grep -ln "getClientIP(" supabase/functions/*/index.ts | wc -l` → 32; `grep -rln getRealClientIp supabase/functions` → `auth-login/index.ts`, `_shared/request-policy.ts`, `_shared/client-ip.ts`.

---

## 4. Dimensão 2 — Autenticação — nota proposta **5** (28/11: 6)

### 4.1 O que é o achado A-01 (genérico em 28/11) — descrição precisa

**O que é.** O texto de 28/11 ("a configuração de cadastro do Auth permite exposição de dados de configuração a contas não autorizadas") é a soma de quatro fatos:

1. **O cadastro por e-mail do Auth está aberto.** `GET /auth/v1/settings` devolvia `disable_signup=false` em 14/11 e de novo em 05/12 (`docs/prod-readiness.md:1052,1488`; `docs/audits/backlog-reverificado-2026-12-05.md:2601-2603`). A tela de cadastro foi removida do app (`e2e/auth.spec.ts:36`; `src/pages/__tests__/Auth.sem-cadastro.test.tsx`), mas o endpoint `/auth/v1/signup` responde a quem tiver a anon key — que é pública (`src/integrations/supabase/client.ts:17`, `.env.production:8`). O método continua no código: `src/services/auth.service.ts:172-181`, exposto em `src/hooks/auth/useAuth.tsx:269-272`. `mailer_autoconfirm=false` (14/11) só obriga o atacante a confirmar o **próprio** e-mail.
2. **Google OAuth aceita qualquer conta Google.** `external.google=true` (`src/integrations/supabase/client.ts:19-22`); a chamada não restringe domínio (`src/hooks/auth/useAuthForm.ts:221-224`) e não há hook `before_user_created` (todos os hooks desligados em 14/11 — `docs/prod-readiness.md:1539`; `rg "before_user_created|custom_access_token" supabase/ docs/adr` → 0). Aqui nem confirmação de e-mail existe.
3. **Toda conta nova ganha perfil ativo.** Gatilho `on_auth_user_created` → `handle_new_user()` insere em `profiles` sem olhar domínio (snapshot `functions/public/handle_new_user__12ae32cb1ec02d01.sql`; `triggers.md:5`), e `profiles.is_active` nasce `true` (`tables/public/profiles.md:74`). O papel `agent` só é dado a domínio confiável (`handle_new_user_role__12ae32cb1ec02d01.sql`), então a conta externa fica **sem papel, mas autenticada e ativa**.
4. **Conta autenticada sem papel lê configuração.** 27 policies `SELECT ... USING (true)` para `authenticated` + 5 com `auth.uid() IS NOT NULL` (lista e risco na §5.3), e passa em `requireAuth`, que confere JWT + rede + `is_active`, não papel (`_shared/validation.ts:501-586`).

**Continua aberto?** O snapshot de hoje não traz a configuração do Auth (`auth.md:6`), então o estado do botão é **NÃO VERIFICADO**. A última evidência versionada (05/12) é "aberto", e nada no repo registra o fechamento (`rg -n "disable_signup" --glob '*.md'` só devolve documentos que o descrevem aberto). As partes 3 e 4 **estão abertas hoje** (snapshot de 25/12). A política de rede não atenua: `allowed_countries`, `blocked_countries`, `ip_whitelist`, `city_whitelist` e `blocked_ips` têm ~0 linhas (`stats.md:156,181,184,205,238`).

**O que a conta externa alcança (cadeia P0-1 → P0-2/P0-3):** senha do tronco SIP (`get-sip-password`); instâncias, grupos, telefones de participantes e convites de grupo (`evolution-api`); 32 tabelas de configuração; IA e voz pagas até a cota diária (15 edges `ai-*`, 7 `elevenlabs-*`, `voice-*`, `ai-proxy`); upload em buckets públicos (`custom-emojis`, `stickers`, `audio-memes` — `policies.md:597-599`); token do Mapbox; gravar linhas em `audit_logs` (`log_audit_event`). Não alcança contatos nem mensagens: `is_contact_visible_to_user` exige atribuição ou fila (snapshot `functions/public/is_contact_visible_to_user__7cbf00919796f46a.sql`).

**Risco adicional do cadastro aberto + papel automático por domínio:** alguém pode pré-cadastrar um endereço qualquer do domínio confiável (ex.: o de um colega que ainda não tem conta) com senha própria. A conta nasce com papel `agent` (o gatilho roda no `INSERT`, antes da confirmação) e fica pendente; se o dono do e-mail clicar no link de confirmação que recebe, a conta passa a valer com a senha do atacante.

### 4.2 O bloqueio de login pode ser contornado? (ponto central)

**Sim.** O desenho do `auth-login` é correto e cuidadoso: política de rede antes de ler o corpo (`auth-login/index.ts:215-238`), gate único e atômico com conta travada + teto por IP real + teto por e-mail (`:274-299`), falha registrada só com recusa comprovada do GoTrue (`:125-129,314-321`), perfil inativo indistinguível de senha errada e com sessão revogada (`:349-352`), modo `verify` que não troca a sessão (`:362-377`), e o front falha fechado quando a edge cai (`src/services/auth.service.ts:105-126,160-169`).

O problema é que **ele protege só quem entra pela porta do app**. `POST /auth/v1/token?grant_type=password` do GoTrue aceita a anon key pública e:

- não passa pela política de rede;
- não consulta `consume_login_gate` (não vê conta travada, não consome teto);
- não chama `record_failed_login` quando a senha está errada;
- depois de emitir o token, nada reconsulta o lock (`rg -l "is_account_locked|consume_login_gate" supabase/functions` → só `auth-login` e `webauthn`; `grep -c is_account_locked policies.md` → 0).

Sobra o limite do próprio GoTrue por IP (1800/h, rajadas de 30 — `docs/adr/ADR-006-login-lockout-server-side.md:60`) e nenhum captcha (14/11). O ADR reconhece o limite (`docs/adr/ADR-006-login-lockout-server-side.md:79-85`). Com senha mínima 6 no provedor, adivinhação distribuída por vários IPs não é contida por conta.

**Como fechar de verdade (duas opções, não excludentes):**

1. **Captcha do Supabase Auth (Turnstile/hCaptcha)** — vale para todos os planos. Com ele ligado, `/token`, `/signup` e `/recover` recusam pedido sem token de captcha. A edge repassa o token do navegador: `signInWithPassword({ email, password, options: { captchaToken } })`.
2. **Hook `password_verification_attempt`** (função Postgres) reutilizando `is_account_locked`/`record_failed_login`, para o lock valer em qualquer cliente. Conferir disponibilidade no plano contratado antes de planejar.

### 4.3 Itens do roteiro

| Item | Estado | Evidência |
|---|---|---|
| Mecanismo (Supabase Auth/JWT/OAuth) | ✅ | E-mail+senha via edge, Google OAuth, passkey; PKCE (`src/integrations/supabase/client.ts:24-31`). |
| Login/logout/refresh completo e testado | ⚠️ | Testes existem: `supabase/functions/auth-login/index.test.ts`, `src/services/__tests__/auth.service{,.signIn,.verifyPassword}.test.ts`, 11 arquivos em `src/hooks/auth/__tests__/`, `src/lib/__tests__/serverLogin{,.verify}.test.ts`, `e2e/auth.spec.ts` (5 cenários, todos de tela de login). Não rodei (regra da auditoria). Falta cenário ponta a ponta de expiração/refresh e de logout em outro dispositivo. |
| Expiração com refresh automático (sem 401 silencioso) | ⚠️ | `autoRefreshToken: true` (`client.ts:27`); recuperação ao voltar de suspensão (`useAuth.tsx:205-222`); nova tentativa em 401 só na leitura do perfil (`auth.service.ts:82-94`). Não há tratador global de 401: `src/lib/queryRetry.ts:34,51` só deixa de repetir; cada tela mostra a sua mensagem (ex.: `src/hooks/admin/useSaudeSistema.ts:53`). JWT de 1 h (14/11). |
| Proteção contra roubo de token (HttpOnly/Secure/SameSite) | ❌ | Sessão em `localStorage` (`client.ts:26`); em SPA com supabase-js não há cookie HttpOnly. A defesa possível (CSP em modo de bloqueio) está só em relatório (`vercel.json:50`). Atenuantes: PKCE, rotação de refresh ligada (14/11), aviso de novo dispositivo (`detect-new-device`). |
| MFA | ❌ | TOTP disponível (`src/hooks/auth/useMFA.ts:130,186-190`); gate só no navegador (`ProtectedRoute.tsx:119-127`) e só para quem já cadastrou fator; ninguém é obrigado; 0 de 10 com fator (`PENDENCIAS.md:354-356`); nenhuma checagem de `aal2` no servidor. |
| Rate limiting em endpoints de auth | ⚠️ | `auth-login`: gate no banco com IP real (`:240,274-281`). `webauthn`: usa `getClientIP` (`:332`, `:375-381`) → não acumula. `create-user`, `approve-password-reset`, `revoke-auth-sessions`: chave por usuário persistente (ex.: `create-user/index.ts:75`). GoTrue direto: só o limite da plataforma. |
| Brute force / lockout | ⚠️ | Server-side no caminho do app e no login por passkey (`webauthn/index.ts:359-381`); contornável direto no GoTrue (§4.2). |
| Política de senha | ❌ | Provedor: mínimo 6, sem classes, sem captcha (`docs/prod-readiness.md:1488`, 14/11). Front: 8 + maiúscula/minúscula/número/especial (`src/pages/ResetPassword.tsx:21-25`); `create-user`: igual (`create-user/index.ts:103-110`). `supabase.auth.updateUser({ password })` (`ResetPassword.tsx:148`) vai ao GoTrue, que aceita 6. HIBP: há checagem **no navegador** (`README.md:283`); no provedor há fontes em conflito (14/11 "false" em `prod-readiness.md:1488`; a auditoria de 28/11 diz "ligada") → NÃO VERIFICADO hoje. |
| Recuperação de senha segura | ⚠️ | Pedido anônimo sem enumeração (gatilho `sanitize_reset_request` resolve a conta no servidor e ignora e-mail sem conta; `src/pages/ForgotPassword.tsx:79-84`); só admin aprova, sem autoaprovação, com CAS e auditoria (`approve-password-reset/index.ts:123-131,176,187-198,269-275`); o link nunca sai na resposta (`:225-235`). Ressalvas: `/auth/v1/recover` direto com a anon key envia o mesmo e-mail **sem aprovação** (a aprovação é convenção do app, não barreira); SMTP padrão de 2 e-mails/h (`prod-readiness.md:1486`). |
| Logout server-side | ✅ | `supabase.auth.signOut()` (`auth.service.ts:200-202`; escopo global é o padrão do supabase-js); limpeza de cache e dados locais (`useAuth.tsx:274-297`); revogação por desativação de perfil e edge `revoke-auth-sessions` com matriz de papéis. Limite conhecido: o JWT já emitido vale até expirar (`revoke-auth-sessions/index.ts:23-25`). |
| Race no refresh concorrente | ✅ | Deduplicação de `refreshSession` e `getSession` (`auth.service.ts:37-66`), mais o lock interno do supabase-js. |
| (extra) Cadastro fechado / convite | ❌ | A-01 (§4.1). Convite: `invite-user` com matriz admin/supervisor (`invite-user/index.ts:105-124`) e auditoria (`:173-179`). O e-mail de `send-email` ainda diz "crie sua conta" (`send-email/index.ts:54`). |
| (extra) Google OAuth restrito | ❌ | Sem `hd`, sem hook (`useAuthForm.ts:221-224`). |
| (extra) Expiração por inatividade | ❌ | Nada no front (`rg -i "idle.?timeout|inactivity" src` → só telas de negócio); provedor com `sessions_timebox=0` e `sessions_inactivity_timeout=0` (14/11). |
| (extra) Passkeys | ⚠️ | Asserção verificada de verdade, desafio de uso único, contador, lockout e auditoria (`webauthn/index.ts:136-150,408-470,495-507`). Ressalvas P2-2. 0 passkeys cadastradas (14/11). |

### 4.4 Métricas

| Métrica | Valor | Comando |
|---|---|---|
| Ocorrências de `aal2` no servidor (migrations + edges) | 0 | `grep -rlE "aal2\|'aal'" supabase/migrations supabase/functions` |
| Hooks de Auth no repo | 0 | `grep -rnE "password_verification_attempt\|custom_access_token\|before_user_created" supabase/ docs/adr` |
| Chamadas `signUp` vivas no front | 1 método + 1 exposição | `grep -rnE "\.auth\.signUp\(\|AuthService\.signUp" src` (sem testes) |
| Tratamento de inatividade de sessão | 0 | `grep -rnEi "idle.?timeout\|inactivity\|session.?timeout" src` |
| Edges de auth com teste | 6/6 (`auth-login`, `webauthn`, `create-user`, `invite-user`, `approve-password-reset`, `revoke-auth-sessions`) | `ls supabase/functions/<fn>/*.test.ts` |

### 4.5 O que está bom (conferido hoje)

`auth-login` (falha fechada, sem oráculo de enumeração, política de rede antes do corpo); reautenticação que não rebaixa AAL2 (`auth.service.ts:128-139`); reset com aprovação e CAS; `revoke-auth-sessions` com matriz admin/supervisor/agente; troca de usuário na mesma aba limpa cache e dados locais (`useAuth.tsx:173-181,195-202`); `create-user` com compensação e auditoria (`create-user/index.ts:163-197,267-274`).

### 4.6 Gaps para 10/10

1. Cadastro fechado no provedor e Google restrito ao domínio (A-01).
2. Lockout que vale para qualquer cliente (captcha e/ou hook).
3. 2FA obrigatória para admin/supervisor **e** imposta no servidor (`aal2`).
4. Senha ≥ 10 com classes e HIBP no provedor.
5. Expiração por inatividade (provedor + front).
6. Perfil nasce inativo; `requireAuth` exige papel.
7. Limite por IP funcional nas ações públicas do `webauthn`.
8. WebAuthn com `rpId`/origem fixos na allowlist.
9. SMTP próprio; códigos de backup aceitos no `/2fa`.
10. Teste ponta a ponta de expiração/refresh e de revogação em outro dispositivo.
11. Snapshot do Auth legível (para a próxima auditoria não depender de documento antigo).

### 4.7 Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Arquivos | O que mudar | Critério de aceite |
|---|---|---|---|---|---|---|---|
| A1 | Fechar o cadastro do Auth | Alto | Baixo | Config | Painel Supabase → Authentication → Sign In / Providers | `disable_signup = true` (ou `PATCH /v1/projects/tnnnlkbymytvtqngbbqh/config/auth {"disable_signup": true}`). Convite e `create-user` continuam funcionando (usam a API admin). | `GET /auth/v1/settings` devolve `disable_signup: true`; `POST /auth/v1/signup` com a anon key responde 422/403. |
| A2 | Perfil nasce inativo fora do domínio confiável | Alto | Baixo | Migration | nova migration; `create-user/index.ts`, `invite-user/index.ts` | `handle_new_user`: `is_active := (domínio ∈ trusted_domains)`; `create-user`/`invite-user` gravam `is_active = true` de forma explícita. Mover o papel automático para depois da confirmação do e-mail (gatilho em `UPDATE OF email_confirmed_at`). | Teste SQL: `INSERT` em `auth.users` com domínio externo → `profiles.is_active = false`; `requireAuth` devolve 403. |
| A3 | Restringir o Google ao domínio | Alto | Médio | Config + Migration | `useAuthForm.ts:221-224`; hook `before_user_created` | Hook que recusa e-mail fora de `trusted_domains` (vale para e-mail e OAuth); `queryParams: { hd: 'promobrindes.com.br' }` só como conforto de tela. | Login Google com conta `@gmail.com` não cria linha em `auth.users`. |
| A4 | `requireAuth` exige papel | Alto | Baixo | Código | `_shared/validation.ts:560-586` | Depois de `is_active`, exigir `EXISTS (select 1 from user_roles where user_id = ...)`; sem papel → 403 "Access denied". | Teste do `validation`: usuário ativo sem papel recebe 403; com `agent` recebe 200. |
| A5 | Lockout para qualquer cliente | Alto | Médio | Config + Código | Painel Auth (captcha); `auth-login/index.ts:307`; `src/lib/serverLogin.ts`; `src/pages/Auth.tsx` | Ligar captcha (Turnstile) no Auth; a tela obtém o token e a edge repassa em `options.captchaToken`. Avaliar o hook `password_verification_attempt`. | `POST /auth/v1/token?grant_type=password` sem captcha → 400; login pelo app segue 200. |
| A6 | 2FA obrigatória e imposta no servidor | Alto | Médio | Migration + Código + Processo | nova migration; `_shared/validation.ts`; `ProtectedRoute.tsx` | (1) Dono decide a regra (`PENDENCIAS.md:362-372`). (2) Policy restritiva nas tabelas sensíveis: `CREATE POLICY exige_aal2 ON public.messages AS RESTRICTIVE TO authenticated USING ((select auth.jwt()->>'aal') = 'aal2' OR NOT public.usuario_tem_fator_verificado((select auth.uid())));` (função `SECURITY DEFINER` lendo `auth.mfa_factors`). (3) `requireAuth` confere o claim `aal`. (4) Admin/supervisor sem fator → tela de cadastro obrigatória. | Com fator verificado, token AAL1 recebe 0 linhas/403 na API; `select count(*) from auth.mfa_factors where status='verified'` ≥ nº de admins+supervisores. |
| A7 | Senha forte no provedor | Alto | Baixo | Config | Painel Auth → Passwords | Mínimo 10, exigir letras e números (ou as 4 classes do front), ligar "Leaked password protection". | `updateUser({password:'abc123'})` → erro `weak_password`. |
| A8 | Expiração por inatividade | Médio | Baixo | Config + Código | Painel Auth → Sessions; novo hook `useIdleLogout` em `src/hooks/auth/` | `sessions_inactivity_timeout` (ex.: 8 h) e `sessions_timebox` (ex.: 7 dias); no front, `signOut()` após N minutos sem interação. | Aba parada além do prazo volta para `/auth`; refresh do token antigo falha. |
| A9 | Limite por IP real no `webauthn` | Médio | Baixo | Código | `webauthn/index.ts:332,375` | Trocar `getClientIP(req)` por `getRealClientIp(req)`. | Teste: 11ª chamada de `authentication-options` do mesmo `cf-connecting-ip` → 429. |
| A10 | WebAuthn com origem fixa | Médio | Baixo | Código | `webauthn/index.ts:217-218` | `if (!isAllowedOrigin(origin)) return 403`; `rpId` vindo de constante por origem aceita. Trocar `listUsers()` por busca direta por e-mail e responder igual com ou sem passkey. | Pedido com `Origin: https://evil.example` → 403. |
| A11 | SMTP próprio no Auth | Médio | Baixo | Config | Painel Auth → SMTP | Apontar para o Resend (a chave já existe nas edges). | 5 convites seguidos entregues em 1 h. |
| A12 | Códigos de backup no `/2fa` | Baixo | Médio | Código | `src/pages/TwoFactorAuth.tsx`; `useBackupCodes.ts:82-93`; função `mfa_consumir_codigo_backup` | Campo de código de backup; contador de tentativas na função (5 erros → bloqueio temporário). | Teste da função: 6ª tentativa errada devolve erro de bloqueio. |
| A13 | Snapshot do Auth legível | Médio | Baixo | Config (CI) | workflow `contexto` | Definir `SUPABASE_PROJECT_REF` e `SUPABASE_ACCESS_TOKEN` (só leitura) para preencher `auth.md`/`project-config.md`. | `auth.md` passa a listar `disable_signup`, senha mínima, hooks e MFA. |

**Caminho:** 5 → 7 com A1, A2, A4, A7, A9 (config + 2 mudanças pequenas, 1–2 dias). 7 → 8 com A3, A5, A8, A10, A11 (1 sprint). 8 → 9+ com A6 e A12 e teste ponta a ponta de sessão.

### 4.8 Nota

**5/10.** O caminho oficial de login é exemplar, mas os controles que seguram um ataque real não valem fora dele: cadastro aberto (última evidência), Google sem domínio, lockout contornável, 2FA sem uso e sem imposição no servidor, senha mínima 6 no provedor, sessão sem prazo. **Caiu 1** frente a 28/11: nenhum dos 6 gaps listados lá tem evidência de fechamento em 27 dias, e a re-verificação achou três fragilidades que a nota 6 não considerava (2FA só de tela, limite por IP que não acumula no `webauthn`, perfil ativo por padrão).


---

## 5. Dimensão 3 — Autorização — nota proposta **7** (28/11: 8)

### 5.1 Modelo de permissões (como está hoje)

- **Papéis:** enum `app_role = admin, supervisor, agent` (`types-enums.md:6`). Fonte de verdade = `user_roles` + `role_permissions` + `permissions` (comentário da tabela em `tables/public/profiles.md:3`). `profiles.role` é cópia em cache, mantida pelo gatilho `sync_profile_role` (`triggers.md:185`) e protegida por `prevent_profile_privilege_escalation` (só admin muda `role`, `permissions`, `access_level`, `is_active` — snapshot `functions/public/prevent_profile_privilege_escalation__12ae32cb1ec02d01.sql` L12-21, L30-43).
- **Quem atribui papel:** só admin (`policies.md:547`; função `admin_set_role` L18-19). Mudança de papel e de permissão é auditada por gatilho (`triggers.md:184`, `:126`).
- **Dado de cliente:** `is_contact_visible_to_user` (atribuição ou fila) usada nas policies de contatos/mensagens; `enqueue_outbound_message` exige a permissão nomeada `send_messages` (`enqueue_outbound_message__c7a5b59b44f3b3ff.sql` L17-20).
- **Front:** `ProtectedRoute requiredRoles` nas rotas `/admin/*` (`src/routes/AppRoutes.tsx:148-180`) e `NavigationService.canAccess` por view (`src/pages/ViewRouter.tsx:136`; papéis em `src/services/navigation.service.ts:75-165`). É só conforto de tela — a barreira real é RLS + edge.

### 5.2 Itens do roteiro

| Item | Estado | Evidência |
|---|---|---|
| Modelo de permissões claro e documentado (RBAC) | ⚠️ | Modelo existe e é coerente no banco. Documentação desatualizada: ADR-009 manda "manter `special_agent`" (`docs/adr/ADR-009-permissoes-de-rota-e-special-agent.md:34-41`), papel que não existe mais no enum de produção (`types-enums.md:6`). Dois lugares guardam papel (`user_roles` e `profiles.role`); 3 funções ainda **decidem acesso** pela cópia `profiles.role` (`add_department_member` L16-17, `remove_department_member` L17, `delete_department_invite` L16) e 2 escolhem destinatários por ela (`request_department_access` L27, `notify_searchbox_budget` L34). Não há papel só-leitura. |
| RLS em 100% das tabelas com dado de usuário | ✅ | 281/281 tabelas com RLS ligada (271 `public`, 9 `_bkp_261023`, 1 `ops`); 20/20 views com `security_invoker`. 32 tabelas com RLS e sem policy = negação total, só service role (`lints.md`, regra `rls_no_policies`). |
| Policies testadas (não só criadas) | ⚠️ | 93 arquivos SQL em `supabase/tests` (84 trocam de papel/JWT); 238 `.test.sh` + 56 `.test.mjs` em `scripts/db-audit`. Não rodei (regra da auditoria). O teste com **2 usuários reais** continua bloqueado (`docs/pendencias/rls-testada-com-2-usua-rios-reais-ct91.md`). `scripts/db-tests/05-rls-smoke.sql` só confere estrutura. |
| Autorização no servidor (não só no front) | ⚠️ | Banco: sim. Edges: 44 das 101 aceitam "qualquer autenticado, sem papel" (coluna "papel/escopo" da §3.2). Para a maioria isso é correto (o dado é filtrado por RLS com o cliente do usuário), mas 3 entregam recurso compartilhado sem papel: `get-sip-password` (P0-2), `evolution-api` leitura (P0-3), `ai-jobs-worker` (dispara worker). |
| Guarda de rota no front alinhada ao servidor | ❌ | Views restritas a staff no menu cujas tabelas qualquer autenticado lê direto pela API: `queues` (`navigation.service.ts:77` × `policies.md:382`), `groups` (`:79` × `whatsapp_groups`, `policies.md:584`), `talkx` (`:86` × `policies.md:479,486,488,491`), `chatbot` (`:87` × `policies.md:99`), `wa-flows` (`:89` × `policies.md:582`), `wa-templates` (`:93` × `policies.md:587`), `warroom` (`:101` × `policies.md:190`), `sla` (`:104` × `policies.md:426`). O agente não vê a tela, mas lê a tabela. |
| Menor privilégio para contas de serviço e chaves | ⚠️ | 72 edges usam service role. Bom: chaves por sistema com hash no banco (`external_project_keys`: `project, api_key_hash, active, note` — sem escopo e sem validade); segredo de cron dedicado no Vault em 13 funções (`grep -lE "get_[a-z_]*cron_secret" supabase/functions/*/index.ts \| wc -l`). Ruim: `CRON_SECRET` único em 8 funções (P2-4); chave única do `integration-messages` (P1-9); chave global da Evolution usada em nome de qualquer JWT (P0-3). |
| Segregação admin / operador / viewer | ⚠️ | admin × supervisor × agente bem separados nas policies e nas edges de administração (`create-user/index.ts:84-94`, `approve-password-reset/index.ts:123-131`, `revoke-auth-sessions/index.ts:290-304`). Supervisor atualiza qualquer perfil (`policies.md:362`), limitado pelo gatilho aos campos operacionais. Supervisor lê `global_settings` filtrando segredo **pelo nome da chave** (`policies.md:258`). Não existe papel "viewer". |
| Audit trail de ações sensíveis | ⚠️ | `audit_logs` (~89,1 mil linhas — `stats.md:22`): leitura só admin, escrita direta bloqueada (`policies.md:54-57`); gatilhos em papéis e permissões; edges gravam trilha (`create-user/index.ts:267-274`, `invite-user/index.ts:173-179`, `get-sip-password/index.ts:150-169`, `approve-password-reset/index.ts:269-275`). Falhas: `log_audit_event` aceita qualquer `action`/`details` de qualquer autenticado (L11-30) — a trilha pode ser forjada ou inundada sob o próprio id; `integration-messages` só registra em `console.log` (`:337-341`). |
| Teste de escalada de privilégio | ⚠️ | Barreiras existem e são boas (gatilho de escalada, `admin_set_role`, policy `Users can insert their own profile safely` — `policies.md:364`). Há testes SQL de papel, mas nenhuma evidência de teste **manual/adversarial** (pen test) e o CT-91 está bloqueado. |
| Autorização por campo/coluna | ⚠️ | Feita por gatilho em `profiles` (campos de privilégio e operacionais) e por policy RESTRICTIVE (`policies.md:363`). `can_download` (`tables/public/profiles.md:79`) é campo de autorização que **nenhuma** policy ou edge consulta (P1-6). Grants por coluna: não auditável (`grants.md` só traz o papel coletor). |

### 5.3 Leitura aberta a qualquer autenticado — 32 tabelas, classificadas

Fonte: `policies.md` (630 policies). `USING (true)` para `anon`: **0**. Policies de escrita com `true`: **0**. `SELECT ... USING (true)` para `authenticated`: **27**; com apenas `auth.uid() IS NOT NULL`: **5**.

O risco abaixo considera o cenário A-01 (conta externa sem papel) e o agente comum.

| Risco | Tabela (linha em `policies.md`) | Por quê |
|---|---|---|
| **Médio-alto** | `whatsapp_groups` (584) | ~190 linhas com `group_id`, nome, descrição e nº de participantes dos grupos de WhatsApp da empresa (`stats.md:51`). Nome de grupo costuma trazer nome de cliente. |
| **Médio** | `talkx_templates` (491), `talkx_template_versions` (488), `talkx_template_variants` (486), `campaign_ab_variants` (79) | Texto e mídia das campanhas (5 modelos hoje — `stats.md:90`). Estratégia comercial. |
| **Médio** | `chatbot_flows` (99), `whatsapp_flows` (582), `whatsapp_templates` (587), `playbooks` (357) | Lógica de bot e roteiros de venda (`nodes`, `edges`, `steps`). Hoje vazias (`stats.md:129,273,255`), o risco nasce quando forem usadas. |
| **Médio** | `agent_presence` (14) | Quem está online agora (`user_id`, `status`) — dado de pessoa da equipe. |
| **Médio** | `crisis_room_alerts` (190), `number_reputation` (334), `talkx_settings` (479) | Saúde operacional e dos números, limiares e configurações de campanha. |
| **Baixo-médio** | `channel_routing_rules` (94), `queues` (382), `queue_skill_requirements` (380), `queue_goals` (374), `whatsapp_connection_queues` (576), `sla_configurations` (426), `auto_close_config` (59), `csat_auto_config` (195), `business_hours` (75), `away_messages` (66), `departments` (213), `sales_pipeline_stages` (397) | Organização interna (filas, metas, SLA, horário). Útil para engenharia social; sem dado de cliente. |
| **Baixo** | `ai_model_prices` (31), `products` (360), `talkx_segment_fields` (471), `talkx_suppression_reasons` (481), `audio_memes` (51), `custom_emojis` (201), `stickers` (432) | Catálogos e listas de apoio. |

**Recomendação:** não é preciso fechar tudo. Trocar `true` por `public.tem_papel((select auth.uid()))` (existe linha em `user_roles`) nas 32 fecha o cenário A-01 de uma vez; e exigir `is_admin_or_supervisor` nas 8 tabelas cujas telas já são só de staff (linha "Guarda de rota" da §5.2).

Outras observações de policy:

- 9 policies com papel `public` em vez de `authenticated` (`policies.md:168,184,263,431,444-448`): dependem de `auth.uid()` e por isso não vazam para anônimo, mas é superfície desnecessária.
- `password_reset_requests`: `INSERT` para `anon` (`policies.md:342`) — necessário ao fluxo; o gatilho `sanitize_reset_request` resolve a conta no servidor. Não há limite de taxa no banco para esse insert (só o do PostgREST/plataforma).
- `webauthn_challenges` e a outra policy de `anon` são `false` (`policies.md:9,568`).

### 5.4 Amostra de funções `SECURITY DEFINER` que alteram dados (24 lidas)

Universo: 603 funções `SECURITY DEFINER`, todas com `search_path` fixo; **0 executáveis por `anon`**; 272 executáveis por `authenticated` (261 fora as de gatilho); dessas, 84 gravam dados. Arquivos em `docs/contexto/ (branch `contexto`) → supabase/functions/public/`.

| Função | Checagem do chamador | Veredito |
|---|---|---|
| `admin_set_role` | L14 exige sessão; L18 `is_admin` | ✅ |
| `admin_toggle_cron_job` | L13 `is_admin` | ✅ |
| `admin_unlock_login` | L14 `is_admin` | ✅ |
| `clear_login_attempts` | L13-21 só papel interno; `authenticated` é recusado | ✅ |
| `delete_contact` / `delete_contacts` | L7 sessão; L18 / L23 `is_admin_or_supervisor` | ✅ |
| `merge_contacts_atomic` | L16-18 service role ou admin/supervisor | ✅ |
| `transfer_conversation` | L17-18 sessão; L45 `can_edit_contact` | ✅ |
| `assume_conversation` | L15-23 sessão, perfil e papel | ✅ |
| `set_voip_profile_credentials` | L13-16 service role ou admin/supervisor | ✅ |
| `set_department_whatsapp_config` | L16 `is_admin_or_supervisor` | ✅ |
| `purge_gmail_account_data` | L11 `is_admin` + confirmação pelo e-mail da conta (L13) | ✅ |
| `add_department_member` | L12-20 perfil + `profiles.role IN ('admin','supervisor')` | ✅ (usa a cópia em cache do papel) |
| `remove_team_member` | L14-19 sessão, não remove a si, confere a conversa | ✅ |
| `edit_message` | L11-12 sessão `authenticated` | ✅ |
| `enqueue_outbound_message` | L17-20 sessão + permissão `send_messages` | ✅ |
| `save_talkx_template` / `delete_talkx_campaign` | L15-21 / L11-22 sessão + perfil ativo | ✅ |
| `pause_instance` | L11-15 sessão + `is_admin_or_supervisor` | ✅ |
| `reassign_absent_agents` | L10-11 admin/supervisor | ✅ |
| `set_conversation_status` | L19 `require_contact_edit_permission` | ✅ |
| `mfa_gerar_codigos_backup` | L13 sessão; grava só para o próprio usuário | ✅ |
| `log_audit_event` | L11-14 só exige sessão; `action` e `details` livres | ⚠️ trilha forjável (P2-3) |
| `notify_sla_violations` | nenhuma (L1-20) | ⚠️ qualquer autenticado dispara o envio de avisos de SLA; efeito limitado (marca `notified_at`), mas deveria ser só cron |

Resultado: 22 de 24 com checagem real. O número "199 funções para `authenticated`" de 28/11 hoje é 272 (261 sem gatilho); não é regressão de segurança — a varredura por padrão achou só 2 das 84 que gravam sem checagem explícita, e uma delas delega.

### 5.5 Storage

- Policies de `storage.objects`: `policies.md:594-637`, todas para `authenticated`; upload exige prefixo do próprio `auth.uid()` ou admin/supervisor (`:597-600`).
- Buckets (baseline versionada, não o banco vivo): públicos = `audio-memes`, `custom-emojis`, `stickers`; privados = `avatars`, `audio-messages`, `team-chat-files`, `whatsapp-media`, `multiplix-voice`, `voice-changer-tmp`. Todos com teto de tamanho; `multiplix-voice` sem lista de tipos; `custom-emojis` aceita SVG (`scripts/db-audit/storage-buckets-baseline.json:26-30`).
- ⛔ Estado real dos buckets não auditável hoje (`storage.md:5`).

### 5.6 Métricas

| Métrica | Valor | Comando |
|---|---|---|
| Tabelas com RLS | 281/281 (7 com `FORCE`) | script sobre `snapshot.json` → `db.tables[].rls_enabled` |
| Policies | 630 (603 `authenticated`, 15 `service_role`, 9 `public`, 2 `anon`, 1 `anon+authenticated`) | `grep -c '^| [a-z_]*\.[a-z_0-9]* | ' policies.md` + `/tmp/audit/pol.py` |
| `SELECT true` para `authenticated` / quase-aberta | 27 / 5 | `/tmp/audit/pol.py` |
| Escrita com `true` / `true` para `anon` | 0 / 0 | idem |
| Funções `SECURITY DEFINER` | 603 de 730; sem `search_path`: 0; executáveis por `anon`: 0; por `authenticated`: 272 | `/tmp/audit/secdef.py` |
| Lints do banco | 153, **0 de severidade alta** (80 `policy_auth_fn_not_wrapped`, 32 `rls_no_policies`, 21 `fk_without_index`, 19 `realtime_replica_identity`, 1 `no_primary_key`) | `grep -c <regra> lints.md` |
| Edges "qualquer autenticado, sem papel" | 44/101 | coluna "papel/escopo" da §3.2 |
| Edges que conferem `can_download` | 0 | `grep -rl can_download supabase/functions` |
| Testes SQL com troca de papel | 84 de 93 | `grep -rliE 'set (local )?role\|request.jwt' supabase/tests --include=*.sql \| wc -l` |

### 5.7 O que está bom (conferido hoje)

RLS em tudo e nenhuma função para anônimo; escalada de privilégio barrada por gatilho e auditada; administração de usuários com matriz de papéis nas edges e no banco; padrão "filtra pelo cliente do usuário antes de usar service role" nas edges de IA; allowlist de tabelas no `external-db-proxy` (`external-db-proxy/index.ts:87-88`); realtime com autorização por tópico (`can_access_realtime_topic`).

### 5.8 Gaps para 10/10

1. Fechar P0-2 e P0-3 (recurso compartilhado sem papel) e o IDOR do `copilot-live` (P1-5).
2. `requireAuth` exigir papel; trocar as 32 leituras abertas por "tem papel" e alinhar as 8 telas de staff.
3. `can_download` imposto no servidor.
4. `log_audit_event` com lista de ações permitidas; `notify_sla_violations` só para cron.
5. As 26 edges com `getUser` migradas para `requireAuth`.
6. Uma fonte só para papel (remover a decisão por `profiles.role` das 3 funções de departamento).
7. Teste de RLS com 2 usuários reais (CT-91) rodando no CI.
8. Chaves externas com escopo e validade; `CRON_SECRET` dedicado por função.
9. Papel só-leitura, se o negócio precisar.
10. ADR-009 atualizado; snapshot de grants e buckets legível.

### 5.9 Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Arquivos | O que mudar | Critério de aceite |
|---|---|---|---|---|---|---|---|
| B1 | Papel para entregar a senha SIP | Alto | Baixo | Código + Processo | `get-sip-password/index.ts:101-110` | Depois do `requireAuth`: `const { data: pode } = await authed.rpc('user_has_permission', { _user_id: user.id, _permission_name: 'use_voip' }); if (!pode) return errorResponse('Access denied', 403, req);` (criar a permissão e ligá-la aos papéis que atendem telefone). Trocar a senha do tronco depois do deploy. | Usuário sem a permissão recebe 403; teste na pasta cobre os 2 casos; senha do tronco com data de troca registrada. |
| B2 | Papel no ramo `read` do `evolution-api` | Alto | Baixo | Código | `evolution-api/index.ts:131-136,276-294`; `_shared/evolution-control-authz.ts:172-189` | Trocar `getUser` por `requireAuth`; exigir papel para qualquer ação; mover `group-invite-code`, `group-participants`, `check-numbers`, `list-instances` e `instance-info` para staff. | JWT de conta sem papel → 403 em todas as ações; agente → 403 nas 5 ações de staff. |
| B3 | Fechar o IDOR do `copilot-live` | Alto | Baixo | Código | `copilot-live/index.ts:100-138` | Antes de qualquer leitura com service role: `const visivel = await resolveVisibleContactId(authed, contact_id); if (!visivel) return errorResponse('Access denied', 403, req);` e, para `conversation_id` existente, conferir `agent_id = user.id`. Usar `requireAuth`. | Teste: usuário B com `contact_id` de A → 403 e nenhuma linha em `copilot_sessions`. |
| B4 | "Tem papel" nas 32 leituras abertas | Alto | Médio | Migration | nova migration | `CREATE FUNCTION public.tem_papel(uuid) RETURNS boolean STABLE SECURITY DEFINER SET search_path = public AS $$ select exists(select 1 from user_roles where user_id = $1) $$;` e `ALTER POLICY ... USING (public.tem_papel((select auth.uid())))` nas 27+5; nas 8 tabelas de tela de staff usar `is_admin_or_supervisor`. | `pol.py` devolve 0 `SELECT true` para `authenticated`; teste SQL com usuário sem papel lê 0 linhas. |
| B5 | `can_download` no servidor | Médio | Baixo | Código | `get-call-recording/index.ts:139-159`; `recover-message-media/index.ts:240-243` | Ler `profiles.can_download` com o cliente do usuário; `false` e não-staff → 403 (ou só reprodução, sem URL de download). | Teste: `can_download=false` → 403 no download. |
| B6 | Trilha de auditoria não forjável | Médio | Baixo | Migration | `log_audit_event` | Lista de ações aceitas vindas do cliente (`IF p_action <> ALL(ARRAY[...]) THEN RAISE EXCEPTION ...`), teto de tamanho em `p_details` e coluna `origem = 'cliente'`. | Chamada com `action='role_changed'` por usuário comum → erro 42501. |
| B7 | `notify_sla_violations` só para cron | Baixo | Baixo | Migration | — | `REVOKE EXECUTE ON FUNCTION public.notify_sla_violations() FROM authenticated;` | `secdef.py`: função fora da lista de `authenticated`. |
| B8 | 26 edges para `requireAuth` | Médio | Médio | Código | lista da §3.3.3 | Substituir o bloco `auth.getUser` por `requireAuth(req)`; manter a checagem de papel que já existe. | `grep -L "requireAuth\|requireAiIdentity" supabase/functions/*/index.ts` só devolve webhooks/cron/públicas. |
| B9 | Uma fonte de papel | Baixo | Baixo | Migration | `add_department_member`, `remove_department_member`, `delete_department_invite` | Trocar `SELECT (role IN ('admin','supervisor')) FROM profiles` por `is_admin_or_supervisor(auth.uid())`. | As 3 funções não leem mais `profiles.role`; teste SQL: agente recebe `not_authorized`, supervisor passa. |
| B10 | Teste de RLS com 2 usuários reais | Médio | Médio | Processo + Código | `docs/pendencias/rls-testada-com-2-usua-rios-reais-ct91.md`; `e2e/` | Dois usuários E2E (agente A e agente B) em filas diferentes; teste confere que B não lê contato/mensagem de A pela API. | Job no CI verde com o cenário; CT-91 fechado. |
| B11 | Chaves externas com validade e escopo | Médio | Médio | Migration + Código | `external_project_keys`; `external-send-message/index.ts:190-206`; `integration-messages/index.ts:372-378` | Colunas `expires_at`, `scopes text[]`, `last_used_at`; migrar o `integration-messages` para o mesmo cadastro; limite de taxa por chave. | Chave vencida → 401; chamada fora do escopo → 403. |
| B12 | Atualizar ADR-009 e SECURITY.md | Baixo | Baixo | Documentação | `docs/adr/ADR-009-...md:34-41`; `SECURITY.md:8,50-51,65` | Registrar que `special_agent` foi removido e os 3 papéis atuais. | Texto bate com `types-enums.md:6`. |

**Caminho:** 7 → 8 com B1, B2, B3, B7 (2–3 dias). 8 → 9 com B4, B5, B6, B8, B10 (1 sprint). 9 → 10 com B9, B11, B12 + pen test de autorização.

### 5.10 Nota

**7/10.** O banco é o ponto forte (RLS 281/281, 0 função para anônimo, 0 lint de severidade alta, escalada barrada e auditada). A nota cai 1 porque a camada de edge tem três entregas de recurso compartilhado sem papel (senha SIP, leitura da Evolution, worker de IA), um IDOR confirmado, `can_download` sem imposição no servidor e 32 tabelas legíveis por conta sem papel — exatamente o que o A-01 transforma em vazamento. Em 28/11 a nota 8 considerou só o banco.


---

## 6. Dimensão 16 — Segurança — nota proposta **6** (28/11: 7)

### 6.1 Itens do roteiro

| Item | Estado | Evidência |
|---|---|---|
| OWASP Top 10 revisado | ⚠️ | Não há documento de revisão por categoria no repo. Mapa desta auditoria na §6.2. |
| Cabeçalhos (CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy) | ⚠️ | `vercel.json:36-40`: `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `COOP same-origin-allow-popups`; `Permissions-Policy` (`:42`). **CSP só em `Report-Only`** (`:50`) com `script-src 'unsafe-inline'` e `connect-src ... wss:` genérico (`:51`). HSTS não está no repo (`grep -c Strict-Transport vercel.json` → 0); a Vercel costuma servir por padrão, mas não medi (sem rede). |
| CORS restritivo (sem `*` em produção) | ✅ | 0 ocorrências de `Access-Control-Allow-Origin: *`; allowlist de 3 origens exatas + padrão de preview (`_shared/cors-origins.ts:14-36`; `_shared/validation.ts:124-139`). 9 funções sem CORS são servidor-a-servidor. |
| Dependências sem CVE crítica/alta | ⛔ | Não medido (sem rede). Controles existem: `bun audit` + gate bloqueante HIGH/CRITICAL em produção (`.github/workflows/ci.yml:387-401`), `dependency-review.yml` (falha em `high`), Dependabot semanal (`.github/dependabot.yml`, majors ignorados), CodeQL (`codeql.yml`), 161/161 `uses:` fixados por SHA. |
| Rotação de segredos documentada e praticada | ⚠️ | Runbooks: `docs/runbooks/secret-rotation.md` (cadência recomendada de 90 dias — `:33`), `cron-secret-rotation.md`. O checklist tem "última rotação registrada?" em aberto (`secret-rotation.md:177,180`) e não achei registro datado de rotação feita → "praticada" NÃO VERIFICADO. |
| Criptografia em trânsito e em repouso | ⚠️ | Trânsito: HTTPS/WSS em tudo que o repo define; tokens do Gmail cifrados no banco (`gmail-oauth/index.ts:230,313-317`); credencial SIP por atendente no Vault (`get-sip-password/index.ts:122-128`). Repouso do banco/storage: padrão da plataforma (não auditável aqui). Token de sessão em `localStorage` sem CSP de bloqueio (P1-4). |
| Dados pessoais conforme LGPD (consentimento, retenção, anonimização, exclusão) | ❌ | P1-8. Checklist da política inteiro desmarcado e DPO "[A definir]" (`docs/LGPD-RETENTION-POLICY.md:392-409,418`); a política escrita diz 2 anos (`:54-55`) e a retenção de 730 dias foi **desligada** em 06/12 (`supabase/migrations/20261204190000_lgpd1_desliga_expurgo_730.sql:10-13`); exportação do titular desabilitada na tela (`src/components/compliance/LGPDComplianceView.tsx:23,116-120`). Existem: `lgpd_purge_por_prazo` e jobs de expurgo agendados (`supabase/migrations/20261205150000_058_agendar_jobs_lgpd_purge.sql`). |
| Sanitização de input (XSS, SQLi, SSRF, path traversal) | ✅ | XSS: 8 usos de `dangerouslySetInnerHTML`, todos com DOMPurify ou escape (`src/lib/emailHtml.ts`; `EmailThreadView.tsx:121`, `EmailComposer.tsx:121,524`, `EmailSignaturesSettings.tsx:112,146,208`, `EmailChatBubble.tsx:165`, `LinkPreview.tsx:97`, `MarkdownPreview.tsx:42`; `ui/chart.tsx:76` é CSS estático). `eval`/`new Function`: 0 (as 2 ocorrências são comentários em `src/lib/zod*.ts`). SQLi: 0 SQL dinâmico nas edges (`grep -rnE "exec_sql\|execute_sql" supabase/functions` → 0); `external-db-proxy` com allowlist de tabela (`:87-88`). SSRF: `_shared/ssrf.ts:29` + proxy de saída com IP fixado (`fetch-link-preview/index.ts:10-11`). Esquemas de URL: `src/lib/urlSafety.ts`. |
| Upload seguro (tipo, tamanho, antivírus) | ⚠️ | Tipo e tamanho validados no cliente, com leitura dos primeiros bytes (`src/utils/whatsappFileTypes.ts:107,159-163,216`); teto e lista de tipos por bucket no servidor (baseline). Antivírus: ClamAV roda na VPS e o app só mostra o selo de quarentena (`src/lib/quarantineStore.ts:1-9`) → ⛔ não auditável. `custom-emojis` (público) aceita SVG (P2-5); `multiplix-voice` sem lista de tipos. |
| API keys com escopo e expiração | ❌ | `external_project_keys`: `project, api_key_hash, active, note` — hash sim, **sem validade e sem escopo**. `integration-messages`: chave estática única (P1-9). |
| Webhooks com assinatura validada | ⚠️ | Meta: HMAC bloqueante (`whatsapp-webhook/index.ts:123-131`). Gmail: OIDC (`gmail-webhook/index.ts:91-98`). ElevenLabs: HMAC (`elevenlabs-webhook/index.ts:72-79`). Promo Tarefas: HMAC + janela de 5 min (`_shared/promo-tarefas/assinatura.ts`). Evolution: token dentro do corpo, sem anti-replay (P2-13). |
| Proteção CSRF onde aplicável | ✅ | Sessão vai em cabeçalho `Authorization`, não em cookie → CSRF clássico não se aplica. OAuth do Gmail exige `state` registrado no servidor (`gmail-oauth/index.ts:141-143`); PKCE no login. |
| Pen test ou revisão de segurança documentada | ❌ | Há inventário de segredos (`docs/security/secret-surface-inventory.md`) e relatório de validação de 30/08 (`docs/security/validation-report-2026-08-30.md`), mas nenhum teste de invasão. `grep -rilE "pentest|pen test|teste de invas|penetration" docs` → só as duas auditorias anteriores, que citam a falta dele. |
| (extra) Limite de taxa | ⚠️ | Base boa (contador atômico no banco). 32 edges com chave por IP que não acumula (P1-3); 5 só em memória; 7 edges de usuário sem limite (§3.3). |
| (extra) Dado pessoal em log | ⚠️ | E-mail em log de edge: `gmail-webhook/index.ts:115,126,220`; `send-email/index.ts:106`. |
| (extra) Varredura de segredos no CI | ⚠️ | `gitleaks-action` no CI (`ci.yml:404-412`), mas `.gitleaks.toml:1-8` só tem uma allowlist: **não tem `[extend] useDefault = true` nem `[[rules]]`**. No gitleaks v8, um arquivo de configuração próprio sem `extend` substitui as regras padrão — ou seja, a varredura pode estar rodando **sem regra nenhuma**. NÃO VERIFICADO em execução (sem rede/binário). O teste do repo só confere a allowlist (`scripts/ci/gitleaks-config.unit.mjs:5-11`). Ver S3. |

### 6.2 OWASP Top 10 — onde o sistema está

| Categoria | Situação | Achados |
|---|---|---|
| A01 Controle de acesso quebrado | ⚠️ | P0-2, P0-3, P1-5, P1-6, 32 leituras abertas |
| A02 Falhas criptográficas | ⚠️ | Sessão em `localStorage` sem CSP de bloqueio; resto ok |
| A03 Injeção | ✅ | Sem SQL dinâmico; HTML sanitizado |
| A04 Desenho inseguro | ❌ | A-01: cadastro aberto + perfil ativo por padrão; lockout só no caminho do app |
| A05 Configuração insegura | ⚠️ | CSP em relatório; senha mínima 6; sem captcha; modo `shadow`/`transicao` por env |
| A06 Componentes vulneráveis | ⛔ | Gates existem; resultado não medido |
| A07 Falhas de identificação e autenticação | ❌ | Dimensão 2 inteira |
| A08 Integridade de software e dados | ⚠️ | Actions por SHA (✅); 4 edges na `orphan_allowlist` sem fonte na árvore de deploy (`supabase/deployment-manifest.json:15`) |
| A09 Falhas de log e monitoramento | ⚠️ | Trilha forjável (`log_audit_event`); e-mail em log; `integration-messages` sem registro em banco |
| A10 SSRF | ✅ | Proxy de saída com IP fixado e bloqueio de faixa privada |

### 6.3 Varredura de segredos (repositório inteiro, 15.877 arquivos)

Regra: só arquivo:linha e tipo; nenhum valor reproduzido.

| Local | Tipo | Classificação |
|---|---|---|
| `.env.production:8`; `src/integrations/supabase/client.ts:17`; `supabase/migrations/20260829110000_gmail_incremental_sync_cron.sql:22` | JWT `anon` do projeto de produção | **Público por desenho** (vai no bundle). Não é segredo; a proteção é RLS. |
| 14 cadeias com formato de JWT em `*.test.*` e `analise-prs/` | Fixtures de teste (não decodificam para o projeto) | Falso positivo |
| 23 URLs `postgres://usuario:senha@...` | Fixtures e placeholders | Falso positivo. Duas usam o host real do banco com senha de dicionário de teste (`scripts/db-audit/check-runtime-config.test.mjs:85`; `docs/reconciliation/reaudit/2026-10-03/reports/infra/probe.mjs:30`) — trocar o host por `example.invalid` para não acostumar o olho. |
| 4 ocorrências de `sb_publishable_...` | Exemplos/testes | Falso positivo |
| `github_pat_...` / `-----BEGIN ... PRIVATE KEY-----` | Só em fixtures de teste unitário dos detectores | Falso positivo |
| `.env.example` | Placeholders | OK |
| `.env.production` | Só variáveis `VITE_*` públicas | OK. `:25` (`VITE_EVOLUTION_API_URL`) não tem consumidor fora de teste em `src` — expõe o endereço da VPS no repositório público sem necessidade. |

**Conclusão:** nenhum segredo de servidor versionado no HEAD (0 JWT `service_role`, 0 chave privada real, 0 token de API real). ⛔ Histórico do git não auditável (clone raso). O inventário do time (`docs/security/secret-surface-inventory.md:6,155`) diz ter varrido 6.980 commits com gitleaks 8.30.1; os achados F-01/F-02 de lá estão mascarados no HEAD.

Comandos: `/tmp/audit/secrets.py` (regex de JWT, `postgres://`, `sb_secret`/`sb_publishable`, `github_pat`, `sk-`, chaves privadas, cabeçalhos `apikey:`/`Authorization:` com valor literal) e `/tmp/audit/secrets2.py` (decodificação do payload dos JWT para ler `role` e `ref`).

### 6.4 Métricas

| Métrica | Valor | Comando |
|---|---|---|
| CORS com `*` | 0 | `grep -rnE "Access-Control-Allow-Origin['\"]?\s*[:,]\s*['\"]\*" supabase/functions` |
| CSP em modo de bloqueio | não (só `Report-Only`) | `grep -n '"key"' vercel.json` |
| `<script>` inline no HTML | 4 (`index.html:34,68,71,197`) | `grep -n "<script" index.html` |
| `dangerouslySetInnerHTML` (sem teste/vendor) | 8 usos, 8 sanitizados | `grep -rn dangerouslySetInnerHTML src --include=*.tsx` |
| Segredos de servidor no HEAD | 0 | scripts da §6.3 |
| Edges com limite por IP que não acumula | 32 | `grep -ln "getClientIP(" supabase/functions/*/index.ts \| wc -l` |
| Edges sem limite de taxa | 35 (7 de usuário) | varredura da §3.3 |
| Webhooks de terceiros com assinatura | 4 de 5 (Evolution usa token no corpo) | leitura das 5 funções |
| Actions fixadas por SHA | 161/161 | `grep -rhE 'uses: [^ ]+@[0-9a-f]{40}' .github/workflows \| wc -l` |
| Itens do checklist LGPD marcados | 0 | `docs/LGPD-RETENTION-POLICY.md:392-409` |
| Relatório de pen test | 0 | busca em `docs/` |

### 6.5 O que está bom (conferido hoje)

CORS por allowlist em todas as edges de navegador; HTML de e-mail sanitizado com lista estrita; proxy de saída contra SSRF; webhooks da Meta, Gmail e ElevenLabs com verificação criptográfica e falha fechada; chaves de sistemas externos guardadas só como hash; segredos de cron no Vault em 13 funções; nenhuma credencial de servidor no HEAD; CI com auditoria de dependências, revisão de dependências, CodeQL e actions por SHA; resposta 410 fixa no `public-api` aposentado; `csp-report` com corpo limitado.

### 6.6 Gaps para 10/10

1. A-01 fechado e os 3 P0.
2. CSP em modo de bloqueio, sem `'unsafe-inline'` em `script-src` e sem `wss:` genérico.
3. Limite por IP que funciona (trocar `getClientIP` por `getRealClientIp`) e `csp-report` com falha fechada.
4. Varredura de segredos comprovadamente ativa (canário).
5. LGPD: DPO nomeado, política e código alinhados, exportação e exclusão do titular funcionando.
6. Chaves de API com escopo, validade e limite; `integration-messages` no mesmo cadastro.
7. Webhook da Evolution com anti-replay (ou filtro de IP de origem) e modo `enforce` fixado.
8. Rotação de segredos com registro datado; `CRON_SECRET` deixado de lado.
9. Pen test (mesmo interno, roteirizado) com relatório.
10. Sem dado pessoal em log; SVG fora de bucket público; HSTS declarado no repo.
11. Fonte das 4 edges órfãs na árvore de deploy, ou remoção delas de produção.

### 6.7 Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Arquivos | O que mudar | Critério de aceite |
|---|---|---|---|---|---|---|---|
| S1 | Limite por IP real | Alto | Baixo | Código | `_shared/validation.ts:405-413` | Fazer `getClientIP` delegar: `export function getClientIP(req: Request) { return getRealClientIp(req); }` (corrige as 32 de uma vez). `csp-report/index.ts:98-99`: tirar o `.catch(() => ({ allowed: true }))`. | Teste: 31ª chamada ao `csp-report` com o mesmo `cf-connecting-ip` → 429; teste de `validation` cobre XFF com vários itens. |
| S2 | CSP em modo de bloqueio | Alto | Médio | Config + Código | `vercel.json:50-51`; `index.html:34,68,71,197` | Mover os 4 scripts inline para arquivos (ou usar hash `'sha256-...'`); trocar a chave para `Content-Security-Policy`; remover `'unsafe-inline'` de `script-src` e o `wss:` genérico; manter `report-to`. Fazer em 2 passos: 1 semana olhando o `csp-report`, depois bloquear. | `curl -I` mostra `Content-Security-Policy` (sem `-Report-Only`); 0 violação legítima no `csp-report` por 7 dias. |
| S3 | Garantir que o gitleaks tem regras | Alto | Baixo | Config | `.gitleaks.toml`; `scripts/ci/gitleaks-config.unit.mjs` | Acrescentar no topo: `[extend]` / `useDefault = true`. Ampliar o teste: `assert.match(config, /useDefault\s*=\s*true/u)`. | PR de teste com um token falso de formato conhecido falha no job "Detect secrets"; depois é removido. |
| S4 | LGPD mínimo viável | Alto | Médio | Processo + Documentação + Código | `docs/LGPD-RETENTION-POLICY.md:54-55,392-409,418`; `LGPDComplianceView.tsx:23,116-120` | Nomear o encarregado (DPO) e o canal real; decidir e escrever o prazo (hoje a política diz 2 anos e o sistema guarda para sempre); religar a exportação do titular ou documentar o procedimento manual com prazo de 15 dias. | Checklist com itens marcados e datados; política e migration dizem o mesmo prazo. |
| S5 | `integration-messages` com limite e cadastro | Médio | Médio | Código + Migration | `integration-messages/index.ts:372-378,400-413` | `enforceRateLimit('integration-messages:' + sistema, N, 60_000)`; chave no cadastro `external_project_keys` (hash, validade); registrar cada envio em tabela; tamanho mínimo de 32 bytes na chave. | 61ª chamada/min → 429; envio aparece em tabela de auditoria. |
| S6 | Webhook da Evolution mais duro | Médio | Médio | Código + Config | `evolution-webhook/index.ts:47-58,163-193` | Fixar `enforce` no código (o modo `shadow` vira só flag de log); recusar evento com carimbo de tempo mais velho que N minutos quando o payload trouxer; avaliar filtro pelo IP da VPS (via `getRealClientIp`). | Teste: corpo válido reenviado após a janela → 401/descartado; `shadow` por env não desliga a recusa. |
| S7 | Um segredo de cron por função | Médio | Baixo | Código + Config | 8 funções do P2-4; `docs/runbooks/cron-secret-rotation.md` | Migrar as 8 para o padrão `get_<fn>_cron_secret` do Vault e apagar `CRON_SECRET`. | `grep -ln "CRON_SECRET" supabase/functions` → 0. |
| S8 | Rotação com registro | Médio | Baixo | Processo + Documentação | `docs/runbooks/secret-rotation.md:177-184` | Tabela "segredo · última rotação · próxima" no runbook; lembrete trimestral. Rotacionar já: senha do tronco SIP (depois de B1) e a chave do `integration-messages`. | Tabela preenchida com datas; nenhuma linha com mais de 90 dias. |
| S9 | Sem e-mail em log | Baixo | Baixo | Código | `gmail-webhook/index.ts:115,126,220`; `send-email/index.ts:106` | Registrar hash curto ou só o domínio. | `grep -n "email:" gmail-webhook/index.ts` sem valor cru. |
| S10 | SVG fora de bucket público | Baixo | Baixo | Migration | bucket `custom-emojis` | Tirar `image/svg+xml` da lista de tipos (ou servir com `Content-Disposition: attachment`). | Upload de `.svg` → 400. |
| S11 | Pen test roteirizado | Médio | Médio | Processo | novo `docs/security/pentest-AAAA-MM.md` | Roteiro mínimo: (1) criar conta externa e listar o que ela lê; (2) agente A tentando ler dado do agente B; (3) força bruta direto no GoTrue; (4) replay de webhook; (5) XSS em e-mail recebido. | Relatório com data, resultado por cenário e correções. |
| S12 | Órfãs com fonte ou fora do ar | Médio | Baixo | Processo + Código | `supabase/deployment-manifest.json:15`; `docs/edge-functions-recovered/README.md:6-16` | Para `bitrix-api`, `sicoob-bridge`, `sicoob-bridge-reply`, `sync-call-records`: trazer a fonte para `supabase/functions/` com teste, ou remover de produção. | `orphan_allowlist` vazia. |
| S13 | HSTS e limpeza de env público | Baixo | Baixo | Config | `vercel.json`; `.env.production:25` | Declarar `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`; remover `VITE_EVOLUTION_API_URL` se não houver consumidor. | `curl -I` mostra o cabeçalho; build verde sem a variável. |

**Caminho:** 6 → 7 com S1, S3, S9, S10, S13 + os 3 P0 (2–3 dias). 7 → 8 com S2, S5, S6, S7, S8 (1 sprint). 8 → 9+ com S4, S11, S12.

### 6.8 Nota

**6/10.** A engenharia defensiva é acima da média (CORS, sanitização, SSRF, webhooks assinados, CI com gates), e não há segredo de servidor no HEAD. A nota cai 1 porque a re-verificação achou controles que não funcionam como se supunha: limite por IP inerte em 32 edges, CSP ainda só em relatório depois de 27 dias, varredura de segredos possivelmente sem regras, LGPD mais fraca que em 28/11 (retenção desligada, DPO indefinido) e nenhum teste de invasão. Somam-se os P0 de acesso herdados das dimensões 2 e 3.

---

## 7. Re-verificação dos gaps apontados em 28/11

| Gap de 28/11 | Situação em 25/12 | Evidência |
|---|---|---|
| A-01 (cadastro do Auth) | **Aberto** (última medição 05/12; hoje não auditável). Partes do banco e do Google confirmadas abertas hoje. | §4.1 |
| 0 de 10 usuários com 2FA | **Aberto** — e 2FA não é imposta no servidor. | `PENDENCIAS.md:354-372`; 0 `aal2` no servidor |
| Senha mínima 6 no provedor | **Sem evidência de mudança** (não auditável hoje). | `docs/prod-readiness.md:1488` |
| Sem captcha | **Sem evidência de mudança.** | idem |
| Sem expiração por inatividade | **Aberto** (front confirmado hoje; provedor não auditável). | §4.3 |
| SMTP padrão | **Sem evidência de mudança.** | `docs/prod-readiness.md:1486` |
| 199 funções `SECURITY DEFINER` para `authenticated` | **Mudou de número, risco baixo:** hoje 272 (261 sem gatilho); todas com `search_path`; 0 para `anon`; 82 de 84 que gravam têm checagem. | §5.4 |
| 28 `SELECT true` | **Aberto:** 27 + 5 quase-abertas. | §5.3 |
| `sicoob-bridge` sem fonte | **Parcial:** fonte recuperada em `docs/edge-functions-recovered/`, ainda fora da árvore de deploy; 4 funções na `orphan_allowlist`. | `supabase/deployment-manifest.json:15` |
| CSP `Report-Only` + `'unsafe-inline'` | **Aberto**, sem mudança. | `vercel.json:50-51` |
| Alerta do CodeQL | ⛔ Não auditável (sem rede). | — |
| HSTS não verificado | ⛔ Continua não verificado; não está declarado no repo. | `grep -c Strict-Transport vercel.json` → 0 |
| Sem pen test | **Aberto.** | §6.1 |

**Achados novos desta rodada (não estavam em 28/11):** P0-2 (senha SIP), P0-3 (`evolution-api` leitura), P1-2 (2FA só de tela), P1-3 (limite por IP inerte), P1-5 (IDOR `copilot-live`), P1-6 (`can_download`), P1-9 (`integration-messages`), P1-10 (gitleaks sem regras — a confirmar), perfil ativo por padrão, bypass do lockout explicado, e os P2 da §2.

## 8. Caminho incremental (as três dimensões juntas)

**Onda 1 — 1 a 3 dias (config + mudanças de poucas linhas).** Leva Autenticação a 7, Autorização a 8, Segurança a 7.

1. A1 — desligar o cadastro do Auth (1 clique).
2. A7 — senha ≥ 10 + proteção de senha vazada no provedor.
3. A2 + A4 — perfil nasce inativo fora do domínio; `requireAuth` exige papel.
4. B1, B2, B3 — papel na senha SIP e na leitura da Evolution; fechar o IDOR.
5. S1 — `getClientIP` passa a usar o IP real (corrige 32 edges).
6. S3 — `[extend] useDefault = true` no gitleaks + canário.
7. B7, S9, S10, S13, A9 — higiene.
8. A13 — token de leitura no workflow `contexto`, para a próxima auditoria enxergar Auth, grants e buckets.

**Onda 2 — 1 sprint.** Leva as três a 8.

A3 (Google restrito por hook), A5 (captcha), A8 (inatividade), A10 e A11; B4 (32 leituras), B5 (`can_download`), B6, B8 (26 edges), B10 (RLS com 2 usuários); S2 (CSP em bloqueio), S5, S6, S7, S8.

**Onda 3 — evolução.** Rumo a 9–10.

A6 (2FA obrigatória para admin/supervisor e imposta por RLS), A12; B9, B11, B12; S4 (LGPD), S11 (pen test), S12 (órfãs).

## 9. Comandos e scripts usados

Tudo somente leitura; scripts em `/tmp/audit/` (fora do repositório), Python com `-I`.

- `ls supabase/functions/*/index.ts | wc -l` → 101.
- `/tmp/audit/scan.py`, `table.py`, `gentable.py` — varredura por função (auth, papel, service role, CORS, limite de taxa) e geração da tabela da §3.2.
- `/tmp/audit/pol.py` — leitura de `policies.md` (papéis, `true`, comandos).
- `/tmp/audit/secdef.py` — `snapshot.json` → funções `SECURITY DEFINER`, `search_path`, papéis com `EXECUTE`, padrão de checagem do chamador.
- `/tmp/audit/secrets.py`, `secrets2.py` — varredura de segredos no repositório inteiro.
- `grep`/`sed -n` pontuais citados em cada tabela de métricas.

Não foram executados: build, suíte de testes, `bun audit`, qualquer acesso de rede ou ao banco.
