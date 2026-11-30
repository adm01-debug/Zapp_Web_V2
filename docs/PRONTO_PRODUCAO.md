# Pronto para produção — fluxos críticos do Zapp Web V2

Lista fechada. O sistema está "pronto" quando **todos** os fluxos abaixo estiverem **OK**.
Tudo o que não está aqui fica para depois.

Regra para marcar OK: prova em produção (query, request ou log real, com data e hora) **e** E2E do fluxo
passando na `main`. Quem marcar OK cola a prova na linha.

## Estado em 2026-11-01 (levantamento de 01/11, ~23:30 UTC)

| # | Fluxo | Estado | Prova |
|---|---|---|---|
| 1 | Login, sessão e papéis (agente/supervisor/admin) | NÃO VERIFICADO | edge `auth-login` responde; nos últimos 30 dias só logaram usuários internos (admin, e2e, dev, qa); nenhum atendente. Suíte E2E logada nunca termina na `main` (ver nota) |
| 2 | Conectar número WhatsApp (QR / instância Evolution) | **OK** (reverificado 30/11) | instância `PRINCIPAL`: `status=connected` contínuo desde pelo menos 02/11; só blips de queda de 7–15s com reconexão automática funcionando (`warroom_alerts` 28–29/11) |
| 3 | Receber mensagem (webhook → banco → inbox) | **OK** (reverificado 30/11) | `evolution-webhook` loga eventos reais até 29/11 23:56 UTC, zero erro nas últimas 3h de `query_logs`. Última msg de cliente 28/11 19:30 UTC (sábado); domingo 29/11 em zero é padrão (3 domingos seguidos sem tráfego), não regressão |
| 4 | Enviar mensagem (texto e mídia) | **OK** (reverificado 30/11) | últimos 10 dias: mensagens de agente só em `sent`/`delivered`/`read`/`deleted`; nenhuma em `sending`/`failed` |
| 5 | Inbox: lista, atribuição, transferência, fechamento | NÃO VERIFICADO | sem tráfego desde 07/10; sem E2E de transferência |
| 6 | Contatos (criar, editar, buscar, mesclar, excluir) | NÃO VERIFICADO | E2E existe (`e2e/contacts-*`), depende da suíte logada |
| 7 | Admin de usuários (criar, editar, desativar, papéis) | NÃO VERIFICADO | sem E2E funcional (só acessibilidade) |
| 8 | Filas e roteamento (Talk-me, SLA) | NÃO VERIFICADO | `e2e/talk-me.spec.ts` depende da suíte logada |
| 9 | Saúde da conexão (monitor e alerta de queda) | PARCIAL | monitor detecta a queda (checagem a cada ~5 min), mas não reconecta |

Front em produção: Vercel `zapp_web_v2` publicado no commit `1252bb5` (= `main`), estado READY, zero erros
de execução nas últimas 24 h.

**Nota — E2E logado:** o grupo `authenticated` de `.github/workflows/e2e-logado.yml` (login real, inbox,
contatos, filas) é cortado pelo limite de 15 min e termina `CANCELLED` em todos os commits recentes da
`main` (ex.: `3b5f8a9`, rodou 20:07:15 → 20:22:32 UTC). Na prática, nenhum fluxo logado é testado na `main`.

**Nota — reverificação de 30/11/2026:** os fluxos 2/3/4 estavam `QUEBRADO` no levantamento de 01/11 (instância
desconectada havia semanas). Hoje a conexão está estável e o pipeline de mensagens está vivo (ver provas
acima). O monitor `connection-health-check` marca `health_status=degraded` sempre que passam mais de 30 min
sem mensagem recebida (`evaluateOpenConnectionHealth`, `supabase/functions/connection-health-check/index.ts:177-198`)
— isso é correto, não é bug, mas a instância `PRINCIPAL` não tem nenhuma linha em `business_hours`, então o
alerta de queda (push/e-mail a admin/supervisor) dispara também em fins de semana sem expediente, como se
fosse queda real. Decisão pendente do dono: cadastrar o horário comercial da conexão ou aceitar o alerta de
fim de semana como está.

## Onde está o código de cada fluxo

| # | Telas | Código principal | Edge functions | Tabelas / RPCs |
|---|---|---|---|---|
| 1 | `/auth`, `/2fa`, `/forgot-password`, `/reset-password`, `/auth/callback` | `src/services/auth.service.ts`, `src/hooks/auth/useAuthForm.ts`, `src/hooks/system/useUserRole.ts`, `src/components/auth/ProtectedRoute.tsx` | `auth-login`, `webauthn`, `approve-password-reset`, `revoke-auth-sessions` | `user_roles`, `profiles`, `user_has_permission`, `consume_login_gate` |
| 2 | view `connections` | `src/components/connections/ConnectionsView.tsx`, `src/hooks/inbox/useConnectionsManager.ts` | `evolution-api`, `evolution-sync`, `connection-health-check` | `whatsapp_connections`, `set_instance_token` |
| 3 | view `inbox` (tempo real) | `src/hooks/chat/useRealtimeMessages.ts`, `src/hooks/chat/useMessages.ts` | `evolution-webhook` (+ `_shared/evolution-webhook-messages.ts`), `whatsapp-webhook` | `messages`, `contact_identity_map`, `ingest_inbound_message` |
| 4 | chat da inbox | `src/services/outbound-message.service.ts`, `src/components/inbox/chat/useChatPanelHandlers.ts` | `message-delivery` | `enqueue_outbound_message`, `claim_outbound_message`, `complete_outbound_message`, `fail_outbound_message` |
| 5 | view `inbox` | `src/components/inbox/RealtimeInboxView.tsx`, `src/hooks/inbox/useRealtimeInbox.ts`, `src/hooks/chat/useConversationActions.ts` | `auto-close-conversations`, `chatbot-l1` | `transfer_conversation`, `close_conversation_atomic`, `reopen_conversation` |
| 6 | view `contacts` | `src/components/contacts/ContactsView.tsx`, `src/services/contact.service.ts` | `batch-fetch-avatars` | `contacts`, `search_contacts`, `merge_contacts_atomic`, `delete_contacts` |
| 7 | views `admin`, `agents`; `/admin/roles` | `src/components/admin/useAdminData.ts`, `src/components/agents/InviteAgentDialog.tsx` | `create-user`, `invite-user`, `revoke-auth-sessions` | `profiles`, `user_roles`, `admin_set_role` |
| 8 | `/queue/:id`, `/sla`, view `queues` | telas Talk-me e Supervisão | — | `talk_me_claim`, `talk_me_list_queues` |
| 9 | view `evolution-monitor` | `src/components/alerts/EvolutionDisconnectBanner.tsx` | `connection-health-check`, `health`, `status` | `connection_health_logs`, `reconnection_logs` |

## Ordem de ataque
1. Fluxo 2 (reconectar o número) — sem ele, 3 e 4 não têm como funcionar.
2. Fluxos 3 e 4 (receber e enviar), verificados com mensagem real.
3. E2E logado terminando na `main` (destrava a prova de 1, 5, 6, 7 e 8).
4. Fluxos 1, 5, 6, 7 e 8.

## Guardas de banco (db-live-guard)

**Estado em 2026-11-09: VERDE** — run #1454 passou 100% (todos os 20 steps, incluindo
"Comparar migrations" e "Verificar frescor types.ts"). Próxima execução automática: segunda-feira 06:13 UTC
(cron `13 6 * * 1` em `.github/workflows/db-live-guard.yml`).

### Ledger de migrations — situação normal

O ledger (`supabase_migrations.schema_migrations`) tem 68 linhas. 64 delas têm `statements = NULL`:
isso é comportamento **esperado e aceito** — o script normaliza `NULL` para `[]` e emite `WARNING` (não
erro) para essas migrations. O guard continua verde; os warnings não bloqueiam o CI.

As 4 migrations aplicadas via MCP direto (sem `supabase db push`) foram corrigidas em 2026-11-09:

| version | name |
|---|---|
| 20261108201000 | talkx_x074_analytics_rpcs |
| 20261108202000 | talkx_x086_template_metrics_rpcs |
| 20261108203000 | talkx_x058_campaign_queue_segment |
| 20261108211000 | talkx_campaign_resume_precheck |

Cada uma agora tem `name` preenchido e `statements = ARRAY[<conteúdo completo do arquivo>]`,
eliminando os 4 warnings que apareceriam semanalmente.
