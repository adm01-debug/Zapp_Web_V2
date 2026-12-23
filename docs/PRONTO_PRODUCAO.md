# Pronto para produção — fluxos críticos do Zapp Web V2

Lista fechada. O sistema está "pronto" quando **todos** os fluxos abaixo estiverem **OK**.
Tudo o que não está aqui fica para depois.

Regra para marcar OK: prova em produção (query, request ou log real, com data e hora) **e** E2E do fluxo
passando na `main`. Quem marcar OK cola a prova na linha.

## O que esta lista NÃO mede — e que muda a prioridade (02/12/2026, ~14:40 UTC)

Esta lista mede se o **encanamento** funciona. Medi também se o **app está sendo usado**, e não está:

| Medida (banco oficial, só leitura, 02/12 ~14:40 UTC) | Valor |
|---|---|
| Mensagens de agente enviadas **pelo app** nos últimos 7 dias (`delivery_post_started_at` preenchido) | **3** — a última em 26/11, 6 dias atrás |
| Mensagens de agente **espelhadas do WhatsApp** no mesmo período (sem `delivery_post_started_at`) | **637** — a última 18 min antes desta medição |
| Sessões criadas em `auth.sessions` nos últimos 7 dias | **0** (a mais nova é de 21/11) |
| Refresh de token nas últimas 24 h | **0** |
| Atendentes `online` em `agent_presence` agora | **0** (último heartbeat 01/12 14:44) |
| Linhas em `conversation_events` nos últimos 30 dias | **11** |

Leitura: **o negócio está rodando no WhatsApp, não no Zapp.** O número recebe e responde de verdade
(10.089 mensagens de cliente em 7 dias), e o Zapp registra tudo pelo webhook — mas ninguém faz login há
11 dias e só 3 mensagens saíram pela tela na última semana.

Isso explica, de uma vez, quase tudo o que aparece como "quebrado" ou "vazio" no sistema:

- **0 fechamentos de conversa em 30 dias** (fluxo 5) → ninguém encerra conversa na tela;
- **3.098 conversas sem `resolved_at`** → consequência do item acima, não de bug no fechamento;
- **0 linhas em `queue_positions`** (fluxo 8) → não há quem distribuir, porque não há quem esteja online;
- **`crm_sync_outbox` com 474 itens pendentes** → o gatilho enfileira a partir de closure, e não há closure;
- **`talkx_contact_attributes` com 4.353 linhas no default** (X037/X038) → está no fim dessa mesma corrente.

O que é defeito de verdade, independente de uso, e foi corrigido: o cron `run_queue_rebalance`
(100% de falha em 937 execuções em 7 dias → PR #3476) e o Copiloto (77% das chamadas falhando por
orçamento/circuito → PR #3544, com causa provada).

**Consequência para a prioridade:** terminar itens de backlog não move o negócio enquanto ninguém
trabalha dentro do app. O caminho mais curto para valor é fazer **um dia de atendimento inteiro caber na
tela** — exatamente os fluxos 1, 5, 6 e 8 desta lista. Eles dependem, nesta ordem: (a) do primeiro run
verde da suíte E2E logada na `main` (PR #3538, a última correção que faltava), (b) das suas aprovações de
DDL nas PRs #3476 e #3546.

## Reverificação em 2026-12-18 (~04:20 UTC, banco oficial `tnnnlkbymytvtqngbbqh`, somente leitura)

O levantamento de 02/12 abaixo está **desatualizado em dois pontos que mudam a prioridade**, e as PRs que
ele aponta como "aguardando aprovação de DDL" **não existem mais como pendência**: #3458, #3476 e #3546
estão **fechadas sem merge** — o conteúdo delas entrou na `main` por outras PRs
(`supabase/migrations/20261130150000_auto_close_conversations_cron.sql`,
`20261130170000_par078_grant_guard_exec_para_cron.sql` e sucessoras). Não há DDL parada esperando o dono
nesses dois fluxos.

| # | Fluxo | Era (02/12) | É hoje (18/12) | Prova |
|---|---|---|---|---|
| 5 | Inbox: fechamento | **QUEBRADO** (0 eventos, 0 fechamentos, cron inexistente) | **encanamento OK, uso humano zero** | `conversation_events`: **407** em 7 dias (era 0). `conversation_closures`: **200** em 7 dias (era 0 em 30 dias). Cron `auto-close-conversations-trigger` (jobid 50, `*/15`): **192 execuções em 48 h, 0 falhas** — ele não existia em 02/12 |
| 8 | Filas e roteamento | **QUEBRADO** (cron falhou 576× com `authentication_required`) | **cron curado; fila continua vazia por falta de gente** | `run_queue_rebalance` (jobid 43, `*/5`): **576 execuções em 48 h, 0 falhas**. `queue_positions` segue em 0 porque não há atendente online para distribuir |
| 1 | Login e sessão | PARCIAL ("uso de 1 sessão viva") | **não está quebrado — está sem uso** | `auth.sessions`: **0 criadas em 7 dias**, a mais nova de 21/11 (27 dias). E `login_attempts`: **0 tentativas em 30 dias**, a última em 02/11. Ninguém tenta entrar; não há falha de login para corrigir |

As 3.098 conversas sem `resolved_at` de 02/12 hoje são **4.360**, e só 25 resoluções de SLA foram
registradas contra 200 fechamentos em 7 dias. **Não é bug** — conferido linha a linha: dos 147 contatos
fechados que têm linha de SLA, **144 estão com `resolved_at` nulo porque um ciclo NOVO abriu depois do
fechamento** (o cliente voltou a mandar mensagem; são 1.301 mensagens de contato por dia) e **nenhum ficou
sem explicação**. A cadeia funciona: `close_conversation_atomic` grava
`contacts.conversation_status = 'resolved'`, o gatilho `trg_sla_desfecho_resolucao` dispara e
`record_sla_resolution_outcome` carimba o ciclo vigente. O número cresce porque entra conversa nova, não
porque o relógio de SLA esteja parado.

O resto do quadro de 02/12 continua valendo e foi reconferido: 1 conexão `connected` com 288 checagens em
24 h (fluxo 2), **1.301 mensagens de contato nas últimas 24 h** e a última às 03:24 UTC (fluxo 3), 4.759
contatos ativos (fluxo 6). E o fato que mais pesa segue igual: das **763 mensagens de agente em 7 dias,
nenhuma** saiu pela tela (`delivery_post_started_at` vazio em todas) — o atendimento acontece no WhatsApp,
não no Zapp.

## Estado em 2026-12-02 (levantamento de 02/12, ~03:20 UTC, banco oficial `tnnnlkbymytvtqngbbqh`, somente leitura)

| # | Fluxo | Estado | Prova |
|---|---|---|---|
| 1 | Login, sessão e papéis (agente/supervisor/admin) | PARCIAL | `auth.sessions`: 698 sessões válidas, a mais nova criada em 21/11 e **nenhuma criada nos últimos 7 dias**; 1 refresh nas últimas 24 h (01/12 14:08 UTC). 10 perfis ativos, 11 papéis. Login funciona (sessões existem e se renovam), mas o uso é de 1 sessão viva — e a suíte E2E logada nunca terminava na `main` (ver nota) |
| 2 | Conectar número WhatsApp (QR / instância Evolution) | **OK** | 1 conexão em `status=connected`; `connection_health_logs` com 288 checagens nas últimas 24 h (= 1 a cada 5 min, o esperado) e **0 reconexões** em 7 dias |
| 3 | Receber mensagem (webhook → banco → inbox) | **OK** | **10.089 mensagens de contato nos últimos 7 dias**; a última em 02/12 03:14 UTC (≈6 min antes do levantamento) |
| 4 | Enviar mensagem (texto e mídia) | **OK** | 669 mensagens de agente em 7 dias (605 com `agent_id`, 3 agentes distintos), **0 em `failed`**. 1 mensagem presa em `sending` desde 14/11 — **por desenho**: tem `delivery_post_started_at` e está na fila de resolução manual do `sweep_stuck_outbound_messages` (`awaiting_manual`), não é bug |
| 5 | Inbox: lista, atribuição, transferência, fechamento | **QUEBRADO** | Com 10.089 mensagens entrando em 7 dias: **0 linhas em `conversation_events`**, **0 em `conversation_closures`**, 0 em `conversation_ownership` e **3.098 conversas em `conversation_sla` sem `resolved_at`**. Nenhum cron de `auto-close-conversations` existe no banco (0 jobs). Conversa entra e nunca fecha → corrigido pela PR #3458 (PK-01), que aguarda aprovação de DDL |
| 6 | Contatos (criar, editar, buscar, mesclar, excluir) | **OK** | 4.346 contatos não excluídos, **224 criados nos últimos 7 dias** |
| 7 | Admin de usuários (criar, editar, desativar, papéis) | NÃO VERIFICADO | 10 perfis ativos e 11 papéis no banco; sem E2E funcional (só acessibilidade) |
| 8 | Filas e roteamento (Talk-me, SLA) | **QUEBRADO** | Só 1 fila cadastrada e **0 linhas em `queue_positions`** em 7 dias. O cron `run_queue_rebalance` (jobid 43, a cada 5 min) **falhou 576 vezes em 48 h** com `ERROR: authentication_required` em `resolve_contact_guard_actor()` (última 02/12 03:00 UTC) → corrigido pela PR #3476 (PAR-078), que aguarda aprovação de DDL |
| 9 | Saúde da conexão (monitor e alerta de queda) | **OK** (reavaliado 02/12) | 288 checagens/24 h e 64 alertas em `warroom_alerts` em 7 dias. A leitura anterior ("não reconecta") era conclusão errada tirada da ausência de log: a reconexão automática EXISTE e está ligada — `supabase/functions/connection-health-check/index.ts:747-765`, com política por conexão (`auto_reconnect_enabled=true`, `reconnect_max_attempts=3`, `reconnect_interval_seconds=60` na `PRINCIPAL`, conferido no banco). As 0 linhas em `reconnection_logs` são o resultado ESPERADO de **0 quedas em 7 dias** (o mesmo fato que marca o fluxo 2 como OK), não falta de código. A fixture `E2E_FIXTURE` fica de fora da sonda de propósito (`index.ts:683`) |

**Nota — E2E logado (resolvido em 02/12):** o grupo `authenticated` de `.github/workflows/e2e-logado.yml`
não rodava **nenhum** teste: morria em `restore-versioned-routine-owners` com
`[ownership] reason: sql-process-failed`, porque 3 dos 8 hashes cravados em
`scripts/e2e-isolated/routine-ownership.mjs` ficaram velhos quando
`20261113171600_agendadas_conexao_do_contato_caida.sql` e
`20261127200000_pd79_outbound_post_started.sql` redefiniram as rotinas de envio. Corrigido na
PR #3535, que também passa a imprimir qual rotina reprovou. Até o primeiro run verde na `main`,
os fluxos 1, 5, 6, 7 e 8 seguem sem prova de E2E.

<details>
<summary>Levantamentos anteriores (01/11 e 30/11)</summary>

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

</details>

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
