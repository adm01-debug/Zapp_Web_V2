# 07 · REGRAS DE NEGÓCIO

> Gerado automaticamente por AI Context Sync v1.3.2 · commit `7419a37db9` · branch `main` · 2026-12-30 21:04 UTC
> Não edite à mão — regras humanas vão em `manual/`.

## A. Regras escritas por humanos (`manual/` — prioridade máxima, nunca sobrescrito)

### regras.md

# Regras de negócio — decididas pelo dono do produto

> Escrito por humanos (entrevista com o dono, 2026-11-03). Entra em `07-REGRAS-DE-NEGOCIO.md` seção A com
> prioridade sobre o que foi extraído do código. Cada regra diz se **já existe no código** (com a evidência)
> ou se é **decisão pendente de implementação** — agente que for mexer nesses fluxos deve respeitar a
> decisão, não o comportamento atual.

## 2. Atores / perfis e o que cada um pode fazer

Papéis reais do sistema (enum `app_role`, `src/lib/appRole.ts:13`): **`admin` · `supervisor` · `agent`**. O rótulo `special_agent` ainda existe no enum do banco até a migration `20261113172000_remove_enum_special_agent` ser aplicada (PR aguardando o dono); nenhuma função, policy ou tela o usa.
`leader`, `owner` e `customer` **não são papéis**: `owner`/`admin`/`member` são papéis *dentro de um grupo do Team Chat*
(`team_conversation_members.member_role`, migration `20260927270019`); "líder" = supervisor. Medido em 2026-11-03:
4 admins, 3 supervisores, 4 agentes, 0 `special_agent`.

| Perfil | Pode | Não pode |
|---|---|---|
| **admin** | **Só ele** cria e remove a infraestrutura do atendimento: conexões WhatsApp, filas e membros, usuários e seus papéis (`user_roles`), horário comercial, SLA (`sla_configurations`), limites de campanha (`talkx_settings`), automações, chatbot, templates, blacklist, `app_settings`, provedores de IA, bloqueio de IP/país, logs de auditoria. **Único** que apaga dados em massa (contatos, campanhas, playbooks, logs). | — |
| **supervisor** | Tudo do agente **mais**: enxerga e intervém em **qualquer** conversa e contato (reatribui, muda status, encerra — `is_admin_or_supervisor` em ~120 funções); configura regras de SLA, automações e relatórios agendados; amplia a visibilidade de um agente (`agent_visibility_grants`); vê tentativas de login; **dispara campanhas** (`confirm_talkx_campaign_launch` → `talkx_confirm_launch_unauthorized` para quem não é admin/supervisor). | Criar ou apagar conexão, fila ou usuário; mexer em configuração global. |
| **agent** | Só o que é dele ou da sua fila (`can_edit_contact` = atendente dono **ou** membro da fila): cria contato, envia mensagem, cria/edita suas tarefas, agendamentos e **rascunhos** de campanha. | Ver ou mexer em conversa que não é sua nem da sua fila; mudar o próprio papel/permissões (`prevent_profile_privilege_escalation`); apagar contato ou mensagem; alterar qualquer configuração; **disparar** campanha. |
| **special_agent** | **Papel excluído por decisão do dono (2026-11-03).** Era agent + flag `profiles.can_download`; a flag continua existindo no agente comum (protegida por `20261012032331`). Nenhum agente de IA deve atribuir, tratar ou exibir esse papel. Já removido de funções, policies, CHECK de `profiles.role`, `effective_role`, `src/` e edges (`20261103201500`, #2692); o último resíduo — o rótulo no enum `app_role` — sai com `20261113172000_remove_enum_special_agent` (DDL em produção, PR aguardando o dono). | **removido** — 0 usuários |

Evidência: 18 policies RLS citam só `admin`, 10 tabelas só admin lê; funções `effective_role`, `is_admin`,
`is_admin_or_supervisor`, `can_edit_contact`, `require_contact_edit_permission` (banco ao vivo, 2026-11-03).

## 4. Ciclo de vida / estados e transições permitidas

### 4.1 Conversa (`contacts.conversation_status`)

| Regra | Estado | Evidência |
|---|---|---|
| Estados: `open`, `waiting`, `resolved`, `archived`. Transições permitidas: open → waiting/resolved/archived · waiting → open/resolved · resolved → open/archived · archived → open. | **existe** | `supabase/migrations/20260905090000_contacts_fsm_trigger.sql` |
| **Conversa `waiting` (Aguardando) não pode ir direto para `archived`** (decisão do dono, 2026-11-13): sem atendente, ela sumiria da fila sem ninguém atender. Precisa ser atendida (`open`) ou encerrada (`resolved`) antes; só então pode ser arquivada. O banco recusa com `conversation_waiting_cannot_be_archived` (gatilho de FSM e `set_conversation_status`/`set_conversations_status`); a tela esconde "Arquivar" nas conversas aguardando e o arquivamento em lote pula essas conversas e avisa quantas ficaram de fora. Supera a ADR-005 neste ponto. | **existe** (PR #3037) | `supabase/migrations/20261113171300_conversation_status_regras_e_so_por_rpc.sql`; `src/hooks/inbox/conversationArchive.ts` (`canArchiveConversation`) |
| Quem muda status: admin/supervisor, ou o atendente dono da conversa / membro da fila dela (`can_edit_contact`). | **existe** | `supabase/migrations/20260930090000_harden_status_and_wa_tag_rpc_authorization.sql` (`set_conversation_status`, `require_contact_edit_permission`) |
| Cliente manda mensagem em conversa `resolved`/`archived` → reabre sozinha: volta para `open` **com o mesmo atendente** se ela tinha dono; sem dono vai para `waiting`. Decisão do dono: manter — as conversas tendem a ficar sempre com os mesmos atendentes, e isso é desejado. | **existe** | `supabase/migrations/20261013210003_reabre_conversa_com_nova_mensagem.sql` (`trg_conversation_reopen_on_inbound`) |
| Tempo sem resposta do atendente **não** muda o status para `waiting`. Continua como está. | **decisão** (nada a implementar) | — |
| **SLA de primeira resposta** (decisão 2026-11-03): padrão quando a fila não tem configuração = **amarelo aos 15 min, vermelho aos 30 min**, contando **só em horário comercial** (seg–sex 08:00–18:00; fora dele o relógio para). Amarelo: só a tela do atendente. Vermelho: **push para atendente e supervisor**. **1 h** sem resposta: **e-mail ao supervisor**. **Admin** é avisado quando a **mesma fila** tem **3 ou mais** conversas no vermelho ao mesmo tempo (fila sem gente, não atendente lento). | **parcial** — alertas na tela existem; minutos padrão, pausa fora do horário, push/e-mail e regra do admin são **pendentes** | `sla_alert_events` (`20261011180337`, severidades `warning`/`breached`, visíveis para dono + admin/supervisor); minutos por fila em `sla_configurations` (`20261005151753`); horário comercial em `talkx_settings.business_hours` |
| Conversa sem nenhuma interação (nem cliente, nem atendente) por **30 dias** → arquivada automaticamente (`archived`). Cliente que escrever depois reabre pela regra acima. | **pendente de implementação** (job `pg_cron` — DDL em produção, exige PR aberta para o dono) | hoje não há job de arquivamento (NÃO VERIFICADO em `cron.job` ao vivo; grep nas migrations não achou) |
| Fechar de novo uma conversa **sem ela ter sido reaberta** desde o último fechamento é rejeitado (`conversation_closure_requires_reopen`). Reabrir e fechar no mesmo dia **é permitido** — o limite "um fechamento por dia" foi removido da operação e vale só nos indicadores. | **existe** | `supabase/migrations/20261007013217_conversation_closures_reopen_same_day.sql:143` (drop do índice diário) e `:175-179` (guarda) |

### 4.2 Conexão WhatsApp (`whatsapp_connections`) — regra dos três níveis

Princípio: **o atendente nunca pode mandar mensagem sem saber que a conexão caiu**, mas queda rápida não
vira alerta para ninguém. A sonda `connection-health-check` roda a cada 5 min (pg_cron) e classifica
`healthy` / `degraded` / `disconnected` com motivos `phantom_session` / `stale_session` / `webhook_silent`
(`supabase/functions/connection-health-check/index.ts`); reconexão automática por conexão usa
`auto_reconnect_enabled`, `reconnect_max_attempts`, `reconnect_interval_seconds` (migration `20261012134000`).

| Nível | Quando | O que acontece | Estado |
|---|---|---|---|
| **0 — queda rápida** | `disconnected`/`degraded` enquanto a reconexão automática ainda tem tentativas (~15 min) | Ninguém recebe push/e-mail. Na tela, conexão em **amarelo** e a caixa de mensagem avisa "sem conexão com o WhatsApp — o envio vai falhar até a conexão voltar". **Hoje o envio falha** (não existe fila offline): `enqueue_outbound_message` recusa com `no_connected_whatsapp_connection` quando não há conexão `connected`. | **implementado** (PR #2677, merge em 2026-11-03): aviso amarelo/vermelho em `src/components/inbox/chat/ConnectionHealthBanner.tsx` + `src/hooks/inbox/useConnectionHealthBanner.ts`. **Lacuna:** o atendente só vê o aviso quando a RPC `get_contact_connection_health` entrar (RLS de `whatsapp_connections` é só admin/supervisor) — DDL pendente |
| **1 — queda confirmada** | reconexão esgotou as tentativas **ou** motivo `phantom_session` (celular desvinculou; precisa de QR Code) | **Admin e supervisores recebem push + e-mail sempre**, independentemente das preferências (`alert_on_disconnected` etc. só **adicionam** gente, nunca tiram). Atendentes e supervisores da conexão veem bloqueio **vermelho**: "WhatsApp desconectado — precisa de um novo QR Code (só o admin conecta). Envios falham até reconectar." | **implementado** (PR #2677, merge em 2026-11-03): `connection-health-check` escala por nível (`decideEscalation`), push + e-mail obrigatórios para admin/supervisor via `user_roles`, opt-in só adiciona; marcadores por canal em `notifications` (`conn-l1:v1:<tipo>:<id>`) |
| **2 — persistente** | > 1 h desconectada | Repete o aviso **de hora em hora só para o admin** (nível 2 implica nível 1). Campanhas pausadas por `connection_lost` **retomam** quando a conexão volta (`onConnectionRecovered` → `transition_talkx_campaign` `start`). | **implementado** (PR #2677, merge em 2026-11-03): chave `conn-l2:v1:<tipo>:<id>:<hora>`. Pausa automática ao cair: já existia (`connection_lost`), NÃO VERIFICADO neste PR |

Regra adicional: `degraded` (webhook mudo) conta como nível 0; se durar **mais de 30 min**, sobe para nível 1 —
webhook mudo por meia hora significa que mensagens de clientes não estão chegando, tão grave quanto não enviar.

Tempos decididos: **15 min** (esgota reconexão) · **30 min** (`degraded` vira nível 1) · **1 h** (nível 2).

Reconexão por QR Code (nível 1 em diante): **só o admin** conecta/escaneia — supervisor e atendente **não** (decisão 2026-11-03, corrigida pelo dono). **Pendente de implementação:** hoje o supervisor ainda vê conexões e consegue pedir QR (`get_connection_qr_code` e `get_connection_instance` usam `is_admin_or_supervisor`; policy `whatsapp_connections: Admin supervisor view connections`). O bloqueio vermelho do atendente/supervisor diz "avise o admin", não oferece o QR. Alerta de nível 1 continua indo para admin **e** supervisor (supervisor precisa saber, mesmo sem poder reconectar).

## 6. Prazos, limites e quotas — Talk X / campanhas

Valores de consentimento: `granted` / `unknown` / `revoked` (não existe `opt_in`;
`supabase/migrations/20261016010744_consent_status_guard.sql:40`).

| Regra | Estado | Evidência |
|---|---|---|
| **Consentimento:** `unknown` **recebe** campanha; `revoked` **nunca** recebe. O setting `require_granted_consent` fica **desligado** (base é de clientes/leads da própria empresa; legítimo interesse com saída fácil). Ligar esse setting hoje zeraria toda campanha: 100% dos contatos ativos estão `unknown`. | **existe** (decisão: manter) | `20261003232707_talkx_lgpd_consentimento_expurgo.sql:32,163`; banco `talkx_settings.require_granted_consent = false` (medido 2026-11-03) |
| **Toda campanha inclui instrução de saída.** Contato que pedir saída ("sair"/"parar") vira `revoked` e entra na supressão por **contato e por telefone** — **nunca mais** entra em campanha, nem se for reimportado com outro cadastro. | **existe** (supressão por telefone); instrução de saída no texto é **regra de uso**, não validada pelo sistema | `20261003232707…sql:449,469` (`talkx_suppress_contact`, eixos `contact_id` e `phone`) |
| **Limite diário: 500 envios por conexão por dia.** Não há limite por hora — o ritmo vem do `speed_profile` (`slow`/`moderate`/`fast`) + intervalo entre envios. | **existe** | banco `talkx_settings.daily_limit_per_connection = 500`; `supabase/functions/talkx-send/index.ts:513-530`; `20260908120000_talkx_segments_templates_events.sql:82` |
| **Horário comercial é o padrão:** seg–sex 08:00–18:00 (America/Sao_Paulo). **Campanha nova nasce com `business_hours_only = true`**; quem quiser enviar fora do horário desliga de propósito. | **pendente de implementação** — hoje o padrão é `false` no banco e no formulário | `20260908120000…sql:74` (`DEFAULT false`); `src/components/talkx/TalkXCampaignScheduled.tsx:204` (`?? false`); janela avaliada por `talkx_engine_window_open` |
| **Legado / telefone inválido nunca entra em campanha:** `deleted_at`, `is_lid_legacy` ou telefone fora de `^[0-9]{10,15}$` ficam fora da audiência. O toggle "Mostrar legados" da tela de contatos **não** os faz entrar em campanha. | **existe** | `20261003232707…sql:347-349` (`talkx_audience_query`) |

Lacuna registrada: `number_reputation.daily_limit` (200, migration `20260409014536…sql:151`) é um contador de
aquecimento de número que **`talkx-send` não consulta** (grep vazio em 2026-11-03) — coluna morta; o único
limite efetivo é o `daily_limit_per_connection`.

## 7. Dados pessoais, retenção e LGPD

| Regra | Estado | Evidência |
|---|---|---|
| **Dados de atendimento** (contato, mensagens, mídia, gravação de chamada em `calls`) **não expiram**: ficam até um admin excluir (`delete_contact` / `delete_contacts` = soft-delete, registrado em `contact_deletion_audit`; eliminação física só via o fluxo LGPD abaixo). Nenhum agente cria job de expurgo nessas tabelas. | **existe** (não há expurgo; decisão: manter) | cron ao vivo 2026-11-03: só logs técnicos têm retenção (`reconnection-logs-retention-30d`, `search-events-retention`, `purge-qr-attempts`, caches) |
| **Histórico de campanha Talk X também fica para sempre** (`talkx_recipients`, cliques, IA, mídia, `talkx_delivery_log`). O expurgo `purge_talkx_expired_data` (chamado por `trigger_talkx_engine_tick`, 1×/dia) obedece os prazos em `talkx_settings`: `retention_days_message/clicks/ai = 36.500` dias (a função não tem "0 = desligado"; NULL cai no padrão 180 — **não** zere nem apague essas chaves) e, desde 2026-11-03, `talkx_delivery_log` segue `retention_days_message` (antes: 30 dias fixos). **Exceção deliberada:** `retention_days_test_sends = 90` — `talkx_test_send_claims` é idempotência operacional (sem `idempotencyKey` do front, `talkx-send` deriva a chave de instância+telefone+template+mídia; guardar o claim para sempre impediria repetir o mesmo teste). Prazo ≤ 0 em qualquer chave é tratado como 1 dia. | **existe** | migrations `20261102042200` (aplicada 2026-11-03, `delivery_log` sem prazo fixo) e `20261102052200` (guarda ≤ 0 + `test_sends` 90; PR #2686) |
| **Pedido de exclusão (LGPD, art. 18): atender em até 15 dias**, eliminando **de verdade** contato + mensagens + mídia + gravações. **Atenção:** a exclusão de admin na tela é **soft-delete** — `delete_contact`/`delete_contacts` só fazem `UPDATE contacts SET deleted_at = now()`; mensagens, mídia e `calls` continuam no banco. Hoje **não existe** eliminação definitiva — é **implementação pendente** (função de purga por contato, só admin, registrada em `contact_deletion_audit`). Até lá, o pedido LGPD **não** pode ser dado como atendido só com a exclusão da tela. "Sair" de campanha (`revoked`) não apaga dados — só bloqueia envio. | **pendente** (hoje só oculta) | `20260929810000_contacts_can_edit_contact_hoisted_params.sql:143-151,177-185`; `src/components/contacts/useContactsCRUD.ts:244-274` |
| **Encerramento automático por inatividade (24 h) fica desligado** — coerente com "sem `waiting`/fechamento por tempo" (§4.1). Único fechamento automático é o arquivamento aos 30 dias (§4.1, pendente). | **existe** (desligado) | `auto_close_config.is_enabled = false`, `inactivity_hours = 24` (banco ao vivo) |

## 8. Decisões já tomadas (o que NÃO mudar e por quê)

- Reabertura automática mantém o atendente anterior — o dono quer continuidade de atendimento.
- Não existe "waiting por inatividade" — `waiting` é só ação humana ou reabertura sem dono.
- Alerta de desconexão nível 1 para admin/supervisor **não é opt-out**.
- **Alerta de conexão sem preferência cadastrada = ligado** (comportamento herdado, `connection-health-check/index.ts` `buildConnectionAlertPrefs`): hoje `connection_alert_preferences` está vazia e os 4 atendentes também recebem push + e-mail no nível 1. **Decisão pendente do dono:** manter (todos avisados) ou padrão desligado para atendente (só admin/supervisor obrigatórios + quem ligar o cartão).
- **Envio com WhatsApp caído: hoje falha, não enfileira** (medido 2026-11-03: `enqueue_outbound_message` → `no_connected_whatsapp_connection`). **Decisão pendente do dono:** (A) manter — aviso na tela + erro de envio, zero DDL; ou (B) fila offline — guardar a mensagem e enviar quando voltar (exige DDL + worker + regra de expiração). Até decidir, a tela diz a verdade: "o envio vai falhar".
- SLA: 15/30 min em horário comercial; push atendente+supervisor no vermelho; e-mail supervisor após 1 h; admin só com 3+ no vermelho na mesma fila.
- **Nenhuma área congelada** (decisão 2026-11-03): qualquer módulo pode ser alterado por agente de IA, seguindo o fluxo de PR do `AGENTS.md` (regra 8 continua valendo para DDL, CI, segredos e deleção).
- Papel `special_agent` **excluído** — só existem admin, supervisor e agent; exportar/baixar é a flag `can_download` do agente.
- Campanhas: `require_granted_consent` fica desligado; `revoked` nunca recebe; 500/dia por conexão; sem limite por hora.
- **Talk X — Retomar campanha pausada: um clique, sem confirmação (decisão do dono, 2026-11-13).** O botão "Retomar" dispara o envio direto, sem diálogo "Retomar campanha?"; o aviso é o do próprio envio (um toast só). Continuam pedindo confirmação: o primeiro disparo ("Confirmar disparo?"), pausar (motivo opcional) e cancelar (irreversível). Implementação: `request({ kind: 'resume' })` em `src/components/talkx/useTalkXLifecycle.tsx` executa sem abrir o diálogo, e o mesmo vale para `TalkXCampaignPaused.tsx` e para o caminho sem `onLifecycle` de `useCampaignRowActions.tsx`; trava E2E `e2e/talkx-launch.spec.ts` (passo 4).
- **Pagamentos (`payment_links`, `contact_purchases`) será removido do sistema** (decisão 2026-11-03). Nenhum agente corrige, estende ou constrói sobre esse módulo; a tarefa pendente é a remoção. Estado medido: as duas tabelas têm **0 linhas** (`inventario/estado/banco.json`), não há edge function de pagamento, e a UI vive em `src/components/inbox/ContactPurchasesPanel.tsx` (aba vendas do inbox), `src/components/contacts/ContactPurchaseHistory.tsx` (painel do contato), `src/hooks/crm/useContactPurchases.ts` e a leitura em `src/hooks/crm/useContactCrm360.ts:181`. Moeda, desconto, expiração e permissões: **não se aplicam**.
- **ZAPP é de uma empresa só (single-tenant)** — decisão 2026-11-03. Não existe isolamento por empresa e **não deve ser criado**: RLS significa só **papel** (admin / supervisor / agent) e **propriedade** (atendente dono ou membro da fila, `can_edit_contact`). Nenhuma policy nova filtra por `company_id` e nenhuma tabela nova o exige. Estado medido: `company_id` existe só em `multiplix_recipients`, **0 policies** o usam e não há tabela `companies` — a coluna é resíduo, não propagar.
- Convites de departamento: só admin cria e apaga (decisão 2026-11-01; `src/hooks/team-chat/README.md`).
- Contato visível = `deleted_at IS NULL` + `is_lid_legacy = false` + telefone `^[0-9]{10,15}$` (decisão D4; `CLAUDE.md` §6).
- **Multiplix: retomar disparo pausado em um clique; iniciar continua com confirmação** (decisão do dono, 2026-11-13). Retomar só continua a fila que já existe; iniciar um rascunho congela público/blocos e gera a fila, sem volta (`src/components/multiplix/MultiplixMonitor.tsx`). Disparo legado sem fila (pausado com `legacy_queue_unmaterialized`, ou qualquer pausado que nunca gerou fila) não tem "Retomar": exige "Iniciar" com confirmação, pelo mesmo `confirm` do rascunho. O banco garante a regra: `transition_multiplix_dispatch` recusa `start` de rascunho ou pausado sem fila com `multiplix_dispatch_confirm_required` (migration `20261114130000`), e o "Iniciar agora" do composer também passa pelo `confirm`. O "Retomado" aparece quando o status vira "enviando" (espera de até 15 s), sem aguardar o lote do worker.
- **Talk X: pausar/cancelar mantêm o diálogo aberto até o servidor responder e mostram o erro no próprio diálogo** (decisão do dono, 2026-11-13). Retomar campanha pausada é um clique, sem diálogo.

## 9. Dúvidas em aberto

1. **Mensagem enviada com WhatsApp caído: falhar (A) ou guardar em fila offline (B)?** — ver §8. Hoje falha.
2. **Atendente recebe push/e-mail de queda de conexão por padrão?** — ver §8. Hoje recebe (padrão ligado sem preferência).

Demais dúvidas: nenhuma (entrevista concluída em 2026-11-03). Novas dúvidas: adicionar aqui e avisar o dono.

## B. Quem pode ver/alterar o quê (RLS — conforme migrations do repo; schema real em `06`)

| Tabela | Política | Comando | Roles | Modo | USING | WITH CHECK |
|---|---|---|---|---|---|---|
| `copilot_presence` | copilot_presence_own | ALL | authenticated | permissive | `profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())` | `profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()) AND session_id IN ( SELECT id FROM public.copilot_sessions WHERE profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()) ) AND expires_at <= now() + interval '5 minutes'` |
| `copilot_presence` | copilot_presence_service | ALL | service_role | permissive | `true` | `true` |
| `copilot_sessions` | copilot_sessions_own | ALL | authenticated | permissive | `profile_id IN ( SELECT id FROM public.profiles WHERE user_id = auth.uid() )` |  |
| `copilot_sessions` | copilot_sessions_service | ALL | service_role | permissive | `true` | `true` |
| `copilot_insights` | copilot_insights_own | SELECT | authenticated | permissive | `session_id IN ( SELECT id FROM public.copilot_sessions WHERE profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()) )` |  |
| `copilot_insights` | copilot_insights_service | ALL | service_role | permissive | `true` | `true` |
| `copilot_insight_feedback` | copilot_insight_feedback_own | ALL | authenticated | permissive | `profile_id IN ( SELECT id FROM public.profiles WHERE user_id = auth.uid() )` | `profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()) AND session_id IN ( SELECT id FROM public.copilot_sessions WHERE profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()) ) AND ( insight_id IS NULL OR insight_id IN ( SELECT id FROM public.copilot_insights WH …` |
| `copilot_insight_feedback` | copilot_insight_feedback_service | ALL | service_role | permissive | `true` | `true` |
| `copilot_retention_aggregates` | copilot_retention_aggregates_service | ALL | service_role | permissive | `true` | `true` |
| `client_wallet_rules` | Authenticated users can view wallet rules | SELECT | authenticated | permissive | `true` |  |
| `calls` | Users can update their calls | UPDATE | authenticated | permissive | `agent_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())` |  |
| `whatsapp_groups` | Authenticated users can view groups | SELECT | public | permissive | `true` |  |
| `whatsapp_groups` | Authenticated users can insert groups | INSERT | public | permissive |  | `true` |
| `whatsapp_groups` | Authenticated users can update groups | UPDATE | public | permissive | `true` |  |
| `whatsapp_groups` | Authenticated users can delete groups | DELETE | public | permissive | `true` |  |
| `whatsapp_groups` | Admins can manage groups | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `ip_whitelist` | Admins can view IP whitelist | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `whatsapp_groups` | Authenticated users can view whatsapp groups | SELECT | authenticated | permissive | `true` |  |
| `whatsapp_groups` | Admins can manage whatsapp groups | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `whatsapp_templates` | Authenticated users can view templates | SELECT | authenticated | permissive | `true` |  |
| `whatsapp_templates` | Admins can manage templates | ALL | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `scheduled_reports` | Admins can manage scheduled reports | ALL | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `auto_close_config` | Authenticated users can view auto-close config | SELECT | authenticated | permissive | `true` |  |
| `auto_close_config` | Admins can manage auto-close config | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `campaigns` | Authenticated can view campaigns | SELECT | authenticated | permissive | `true` |  |
| `campaigns` | Admins can manage campaigns | ALL | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `campaign_contacts` | Admins can manage campaign contacts | ALL | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `chatbot_flows` | Authenticated can view chatbot flows | SELECT | authenticated | permissive | `true` |  |
| `chatbot_flows` | Admins can manage chatbot flows | ALL | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `saved_filters` | Users can view own saved filters | SELECT | authenticated | permissive | `user_id = auth.uid()` |  |
| `saved_filters` | Users can insert own saved filters | INSERT | authenticated | permissive |  | `user_id = auth.uid()` |
| `saved_filters` | Users can update own saved filters | UPDATE | authenticated | permissive | `user_id = auth.uid()` |  |
| `saved_filters` | Users can delete own saved filters | DELETE | authenticated | permissive | `user_id = auth.uid()` |  |
| `whatsapp_connection_queues` | Authenticated can view connection queues | SELECT | authenticated | permissive | `true` |  |
| `agent_skills` | Admins can manage skills | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `queue_skill_requirements` | Authenticated can view queue skills | SELECT | authenticated | permissive | `true` |  |
| `queue_skill_requirements` | Admins can manage queue skills | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `csat_auto_config` | Authenticated can view csat config | SELECT | authenticated | permissive | `true` |  |
| `csat_auto_config` | Admins can manage csat config | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `user_sessions` | Authenticated can insert own sessions | INSERT | authenticated | permissive |  | `user_id = auth.uid()` |
| `user_sessions` | Users can view their own sessions | SELECT | authenticated | permissive | `user_id = auth.uid()` |  |
| `user_sessions` | Users can update their own sessions | UPDATE | authenticated | permissive | `user_id = auth.uid()` |  |
| `user_sessions` | Users can delete their own sessions | DELETE | authenticated | permissive | `user_id = auth.uid()` |  |
| `notifications` | Users can delete own notifications | DELETE | authenticated | permissive | `user_id = auth.uid()` |  |
| `webauthn_challenges` | Users can manage own challenges | ALL | authenticated | permissive | `user_id = auth.uid()` | `user_id = auth.uid()` |
| `security_alerts` | Admins can manage security alerts | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `geo_blocking_settings` | Authenticated can view geo settings | SELECT | authenticated | permissive | `true` |  |
| `geo_blocking_settings` | Admins can manage geo settings | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `allowed_countries` | Admins can view allowed countries | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `blocked_countries` | Admins can view blocked countries | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `away_messages` | Admins can manage away messages | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `away_messages` | Authenticated users can view away messages | SELECT | authenticated | permissive | `true` |  |
| `business_hours` | Admins can manage business hours | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `business_hours` | Authenticated users can view business hours | SELECT | authenticated | permissive | `true` |  |
| `contact_notes` | Authenticated users can insert notes | INSERT | authenticated | permissive |  | `author_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())` |
| `contact_notes` | Users can update their own notes | UPDATE | authenticated | permissive | `author_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())` |  |
| `contact_notes` | Users can delete their own notes | DELETE | authenticated | permissive | `author_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())` |  |
| `contact_notes` | Users can view notes on accessible contacts | SELECT | authenticated | permissive | `contact_id IN ( SELECT c.id FROM contacts c WHERE c.assigned_to IN (SELECT profiles.id FROM profiles WHERE profiles.user_id = auth.uid()) ) OR public.is_admin_or_supervisor(auth.uid())` |  |
| `sales_pipeline_stages` | Admins can manage pipeline stages | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `sales_pipeline_stages` | Authenticated can view pipeline stages | SELECT | authenticated | permissive | `true` |  |
| `knowledge_base_articles` | Admins can manage knowledge base | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `knowledge_base_articles` | Authenticated can view knowledge base | SELECT | authenticated | permissive | `is_published = true OR public.is_admin_or_supervisor(auth.uid())` |  |
| `knowledge_base_files` | Admins can manage kb files | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `followup_sequences` | Admins can manage followup sequences | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `followup_steps` | Admins can manage followup steps | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `whatsapp_flows` | Admins can manage whatsapp flows | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `whatsapp_flows` | Authenticated can view whatsapp flows | SELECT | authenticated | permissive | `true` |  |
| `chatbot_executions` | Admins can manage chatbot executions | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `meta_capi_events` | Admins can manage capi events | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `contact_custom_fields` | Authenticated can update own custom fields | UPDATE | authenticated | permissive | `contact_id IN ( SELECT c.id FROM contacts c WHERE c.assigned_to IN (SELECT id FROM profiles WHERE user_id = auth.uid()) ) OR public.is_admin_or_supervisor(auth.uid())` |  |
| `contact_custom_fields` | Authenticated can delete own custom fields | DELETE | authenticated | permissive | `contact_id IN ( SELECT c.id FROM contacts c WHERE c.assigned_to IN (SELECT id FROM profiles WHERE user_id = auth.uid()) ) OR public.is_admin_or_supervisor(auth.uid())` |  |
| `warroom_alerts` | Admins can update alerts | UPDATE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `conversation_sla` | Admins can update SLA | UPDATE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `whisper_messages` | Users can delete own whisper messages | DELETE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `queue_positions` | Admins can manage queue positions | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `sales_deals` | Users can update assigned deals | UPDATE | authenticated | permissive | `assigned_to IN (SELECT id FROM profiles WHERE user_id = auth.uid()) OR public.is_admin_or_supervisor(auth.uid())` |  |
| `sales_deals` | Admins can delete deals | DELETE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `followup_executions` | Admins can manage followup executions | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `ai_conversation_tags` | Admins can update ai tags | UPDATE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `ai_conversation_tags` | Admins can delete ai tags | DELETE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `contact_tags` | Authenticated can delete contact tags | DELETE | authenticated | permissive | `contact_id IN ( SELECT c.id FROM contacts c WHERE c.assigned_to IN (SELECT id FROM profiles WHERE user_id = auth.uid()) ) OR public.is_admin_or_supervisor(auth.uid())` |  |
| `warroom_alerts` | Admins can insert alerts | INSERT | authenticated | permissive |  | `public.is_admin_or_supervisor(auth.uid())` |
| `rate_limit_logs` | Admins can insert rate limit logs | INSERT | authenticated | permissive |  | `public.is_admin_or_supervisor(auth.uid())` |
| `goals_configurations` | Users can view their own goals | SELECT | authenticated | permissive | `profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid()) OR public.is_admin_or_supervisor(auth.uid())` |  |
| `goals_configurations` | Users can manage their own goals | ALL | authenticated | permissive | `profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid()) OR public.is_admin_or_supervisor(auth.uid())` | `profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid()) OR public.is_admin_or_supervisor(auth.uid())` |
| `ip_whitelist` | Admins can manage IP whitelist | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `message_templates` | Users can view their templates and global ones | SELECT | authenticated | permissive | `user_id = auth.uid() OR is_global = true` |  |
| `message_templates` | Users can create their own templates | INSERT | authenticated | permissive |  | `user_id = auth.uid()` |
| `message_templates` | Users can update their own templates | UPDATE | authenticated | permissive | `user_id = auth.uid()` |  |
| `message_templates` | Users can delete their own templates | DELETE | authenticated | permissive | `user_id = auth.uid()` |  |
| `mfa_sessions` | Users can manage own MFA sessions | ALL | authenticated | permissive | `user_id = auth.uid()` | `user_id = auth.uid()` |
| `passkey_credentials` | Users can view own passkeys | SELECT | authenticated | permissive | `user_id = auth.uid()` |  |
| `passkey_credentials` | Users can update own passkeys | UPDATE | authenticated | permissive | `user_id = auth.uid()` |  |
| `passkey_credentials` | Users can delete own passkeys | DELETE | authenticated | permissive | `user_id = auth.uid()` |  |
| `products` | Authenticated users can view products | SELECT | authenticated | permissive | `true` |  |
| `products` | Admins can manage products | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `queue_goals` | Authenticated users can view queue goals | SELECT | authenticated | permissive | `true` |  |
| `queue_goals` | Admins can manage queue goals | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `queue_members` | Authenticated users can view queue members | SELECT | authenticated | permissive | `true` |  |
| `queue_members` | Admins can manage queue members | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `queues` | Authenticated users can view queues | SELECT | authenticated | permissive | `true` |  |
| `queues` | Admins can manage queues | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `rate_limit_logs` | Admins can view rate limit logs | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `scheduled_messages` | Users can view their scheduled messages | SELECT | authenticated | permissive | `created_by IN (SELECT id FROM profiles WHERE user_id = auth.uid()) OR public.is_admin_or_supervisor(auth.uid())` |  |
| `scheduled_messages` | Users can delete their scheduled messages | DELETE | authenticated | permissive | `created_by IN (SELECT id FROM profiles WHERE user_id = auth.uid()) OR public.is_admin_or_supervisor(auth.uid())` |  |
| `sla_configurations` | Authenticated users can view SLA configurations | SELECT | authenticated | permissive | `true` |  |
| `sla_configurations` | Admins can manage SLA configurations | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `tags` | Authenticated users can view tags | SELECT | authenticated | permissive | `true` |  |
| `tags` | Admins can manage tags | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `user_devices` | Users can view their own devices | SELECT | authenticated | permissive | `user_id = auth.uid()` |  |
| `user_devices` | Users can insert their own devices | INSERT | authenticated | permissive |  | `user_id = auth.uid()` |
| `user_devices` | Users can update their own devices | UPDATE | authenticated | permissive | `user_id = auth.uid()` |  |
| `user_devices` | Users can delete their own devices | DELETE | authenticated | permissive | `user_id = auth.uid()` |  |
| `user_settings` | Users can view their own settings | SELECT | authenticated | permissive | `user_id = auth.uid()` |  |
| `user_settings` | Users can insert their own settings | INSERT | authenticated | permissive |  | `user_id = auth.uid()` |
| `user_settings` | Users can update their own settings | UPDATE | authenticated | permissive | `user_id = auth.uid()` |  |
| `tags` | Users can insert tags | INSERT | authenticated | permissive |  | `created_by IS NULL OR created_by IN (SELECT id FROM profiles WHERE user_id = auth.uid()) OR public.is_admin_or_supervisor(auth.uid())` |
| `csat_surveys` | Users can insert CSAT surveys | INSERT | authenticated | permissive |  | `agent_id IS NULL OR agent_id IN (SELECT id FROM profiles WHERE user_id = auth.uid()) OR public.is_admin_or_supervisor(auth.uid())` |
| `sales_deals` | Users can insert deals | INSERT | authenticated | permissive |  | `assigned_to IS NULL OR assigned_to IN (SELECT id FROM profiles WHERE user_id = auth.uid()) OR public.is_admin_or_supervisor(auth.uid())` |
| `conversation_sla` | Admins can insert SLA | INSERT | authenticated | permissive |  | `public.is_admin_or_supervisor(auth.uid())` |
| `client_wallet_rules` | Admins can manage wallet rules | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `whisper_messages` | Users can view own whisper messages | SELECT | authenticated | permissive | `sender_id IN (SELECT id FROM profiles WHERE user_id = auth.uid()) OR target_agent_id IN (SELECT id FROM profiles WHERE user_id = auth.uid()) OR public.is_admin_or_supervisor(auth.uid())` |  |
| `entity_versions` | Admins can view entity versions | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `calls` | Users can view own calls | SELECT | authenticated | permissive | `agent_id IN (SELECT id FROM profiles WHERE user_id = auth.uid()) OR public.is_admin_or_supervisor(auth.uid())` |  |
| `csat_surveys` | Users can view own CSAT surveys | SELECT | authenticated | permissive | `agent_id IN (SELECT id FROM profiles WHERE user_id = auth.uid()) OR public.is_admin_or_supervisor(auth.uid())` |  |
| `ai_conversation_tags` | Users can insert ai tags for assigned contacts | INSERT | authenticated | permissive |  | `contact_id IN ( SELECT c.id FROM contacts c WHERE c.assigned_to IN (SELECT id FROM profiles WHERE user_id = auth.uid()) ) OR public.is_admin_or_supervisor(auth.uid())` |
| `contact_custom_fields` | Users can insert custom fields for assigned contacts | INSERT | authenticated | permissive |  | `contact_id IN ( SELECT c.id FROM contacts c WHERE c.assigned_to IN (SELECT id FROM profiles WHERE user_id = auth.uid()) ) OR public.is_admin_or_supervisor(auth.uid())` |
| `contact_tags` | Users can insert tags for assigned contacts | INSERT | authenticated | permissive |  | `contact_id IN ( SELECT c.id FROM contacts c WHERE c.assigned_to IN (SELECT id FROM profiles WHERE user_id = auth.uid()) ) OR public.is_admin_or_supervisor(auth.uid())` |
| `stickers` | Authenticated users can view stickers | SELECT | authenticated | permissive | `true` |  |
| `automations` | Authenticated users can read automations | SELECT | authenticated | permissive | `true` |  |
| `automations` | Admin/supervisor can create automations | INSERT | authenticated | permissive |  | `public.is_admin_or_supervisor(auth.uid())` |
| `automations` | Admin/supervisor can delete automations | DELETE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `automations` | Admin/supervisor can update automations | UPDATE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `contact_custom_fields` | Authenticated can view custom fields | SELECT | authenticated | permissive | `contact_id IN ( SELECT c.id FROM contacts c WHERE c.assigned_to IN ( SELECT p.id FROM profiles p WHERE p.user_id = auth.uid() ) ) OR is_admin_or_supervisor(auth.uid())` |  |
| `chatbot_executions` | Authenticated can view chatbot executions | SELECT | authenticated | permissive | `contact_id IN ( SELECT c.id FROM contacts c WHERE c.assigned_to IN (SELECT p.id FROM profiles p WHERE p.user_id = auth.uid()) ) OR is_admin_or_supervisor(auth.uid())` |  |
| `deal_activities` | Admins can view deal activities | SELECT | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `followup_executions` | Authenticated can view followup executions | SELECT | authenticated | permissive | `contact_id IN ( SELECT c.id FROM contacts c WHERE c.assigned_to IN (SELECT p.id FROM profiles p WHERE p.user_id = auth.uid()) ) OR is_admin_or_supervisor(auth.uid())` |  |
| `rate_limit_configs` | Admins can read rate limit configs | SELECT | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `contact_tags` | Users can view contact tags | SELECT | authenticated | permissive | `contact_id IN (SELECT c.id FROM contacts c WHERE c.assigned_to IN (SELECT p.id FROM profiles p WHERE p.user_id = auth.uid())) OR is_admin_or_supervisor(auth.uid())` |  |
| `queue_positions` | Users can view queue positions | SELECT | authenticated | permissive | `contact_id IN (SELECT c.id FROM contacts c WHERE c.assigned_to IN (SELECT p.id FROM profiles p WHERE p.user_id = auth.uid())) OR is_admin_or_supervisor(auth.uid())` |  |
| `agent_stats` | Users can view agent stats | SELECT | authenticated | permissive | `profile_id IN (SELECT p.id FROM profiles p WHERE p.user_id = auth.uid()) OR is_admin_or_supervisor(auth.uid())` |  |
| `warroom_alerts` | Admins can view warroom alerts | SELECT | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `knowledge_base_files` | Users can view knowledge base files | SELECT | authenticated | permissive | `article_id IN (SELECT a.id FROM knowledge_base_articles a WHERE a.is_published = true) OR is_admin_or_supervisor(auth.uid())` |  |
| `stickers` | Sticker insert with ownership | INSERT | authenticated | permissive |  | `uploaded_by = auth.uid()::text OR is_admin_or_supervisor(auth.uid())` |
| `stickers` | Sticker update with ownership | UPDATE | authenticated | permissive | `uploaded_by = auth.uid()::text OR is_admin_or_supervisor(auth.uid())` | `uploaded_by = auth.uid()::text OR is_admin_or_supervisor(auth.uid())` |
| `stickers` | Sticker delete with ownership | DELETE | authenticated | permissive | `uploaded_by = auth.uid()::text OR is_admin_or_supervisor(auth.uid())` |  |
| `channel_routing_rules` | Admins can manage routing rules | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `channel_routing_rules` | Authenticated can view routing rules | SELECT | authenticated | permissive | `true` |  |
| `audio_memes` | Authenticated users can read audio memes | SELECT | authenticated | permissive | `true` |  |
| `audio_memes` | Users can delete own audio memes | DELETE | authenticated | permissive | `uploaded_by = auth.uid() OR public.is_admin_or_supervisor(auth.uid())` |  |
| `custom_emojis` | Authenticated users can view custom emojis | SELECT | authenticated | permissive | `true` |  |
| `custom_emojis` | Users can delete own or admin custom emojis | DELETE | authenticated | permissive | `(uploaded_by = auth.uid()) OR is_admin_or_supervisor(auth.uid())` |  |
| `connection_health_logs` | Admins can view health logs | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `webhook_rate_limits` | Admins can view rate limits | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `whatsapp_connections` | Admins can insert connections | INSERT | authenticated | permissive |  | `public.is_admin_or_supervisor(auth.uid())` |
| `whatsapp_connections` | Admins can update connections | UPDATE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `audio_memes` | Authenticated users can insert audio memes | INSERT | authenticated | permissive |  | `uploaded_by = auth.uid()` |
| `audio_memes` | Authenticated users can update audio memes | UPDATE | authenticated | permissive | `(uploaded_by = auth.uid()) OR is_admin_or_supervisor(auth.uid())` | `(uploaded_by = auth.uid()) OR is_admin_or_supervisor(auth.uid())` |
| `custom_emojis` | Authenticated users can insert custom emojis | INSERT | authenticated | permissive |  | `uploaded_by = auth.uid()` |
| `custom_emojis` | Authenticated users can update custom emojis | UPDATE | authenticated | permissive | `(uploaded_by = auth.uid()) OR is_admin_or_supervisor(auth.uid())` | `(uploaded_by = auth.uid()) OR is_admin_or_supervisor(auth.uid())` |
| `sicoob_contact_mapping` | Authenticated users can insert sicoob mappings | INSERT | authenticated | permissive |  | `is_admin_or_supervisor(auth.uid())` |
| `query_telemetry` | Admins can delete telemetry | DELETE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `agent_visibility_grants` | Admins and supervisors can manage visibility grants | ALL | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` | `public.is_admin_or_supervisor(auth.uid())` |
| `messages` | Users can update messages from their assigned contacts | UPDATE | authenticated | permissive | `contact_id IN ( SELECT c.id FROM public.contacts c WHERE c.assigned_to IN (SELECT public.get_visible_agent_ids(auth.uid())) ) OR public.is_admin_or_supervisor(auth.uid())` |  |
| `profiles` | Admin supervisor can view all profiles | SELECT | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `query_telemetry` | Users can insert own telemetry | INSERT | authenticated | permissive |  | `user_id = auth.uid()` |
| `sales_deals` | Users can view assigned or admin deals | SELECT | authenticated | permissive | `is_admin_or_supervisor(auth.uid()) OR assigned_to IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())` |  |
| `whatsapp_connections` | Admin supervisor view connections | SELECT | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `profiles` | Users can insert their own profile safely | INSERT | authenticated | permissive |  | `auth.uid() = user_id AND (role IS NULL OR role = 'agent') AND (access_level IS NULL OR access_level = 'basic') AND (permissions IS NULL OR permissions = '{}'::jsonb)` |
| `agent_achievements` | Users can view own or admin all achievements | SELECT | authenticated | permissive | `profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()) OR is_admin_or_supervisor(auth.uid())` |  |
| `agent_skills` | Users can view own or admin all skills | SELECT | authenticated | permissive | `profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid()) OR is_admin_or_supervisor(auth.uid())` |  |
| `nps_surveys` | Admins can update NPS surveys | UPDATE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `nps_surveys` | Admins can delete NPS surveys | DELETE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `saved_filters` | Users can view shared filters | SELECT | authenticated | permissive | `is_shared = true` |  |
| `nps_surveys` | Admins and own agents can view NPS surveys | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid()) OR agent_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1)` |  |
| `email_threads` | Users can delete threads of own accounts | DELETE | authenticated | permissive | `EXISTS (SELECT 1 FROM public.gmail_accounts ga WHERE ga.id = gmail_account_id AND ga.user_id = auth.uid())` |  |
| `email_labels` | Users can view labels of own accounts | SELECT | authenticated | permissive | `EXISTS (SELECT 1 FROM public.gmail_accounts ga WHERE ga.id = gmail_account_id AND (ga.user_id = auth.uid() OR public.is_admin_or_supervisor(auth.uid())))` |  |
| `email_labels` | Users can manage labels of own accounts | ALL | authenticated | permissive | `EXISTS (SELECT 1 FROM public.gmail_accounts ga WHERE ga.id = gmail_account_id AND ga.user_id = auth.uid())` |  |
| `performance_snapshots` | Admins can view all performance snapshots | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `performance_snapshots` | Users can view own performance snapshots | SELECT | authenticated | permissive | `profile_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1)` |  |
| `performance_snapshots` | Users can insert own performance snapshots | INSERT | authenticated | permissive |  | `profile_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1)` |
| `performance_snapshots` | Admins can delete performance snapshots | DELETE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `user_service_accounts` | Users can view own service accounts | SELECT | authenticated | permissive | `auth.uid() = user_id` |  |
| `user_service_accounts` | Admins can view all service accounts | SELECT | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `deal_activities` | Agents can view activities on their deals | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid()) OR performed_by = public.get_profile_id_for_user(auth.uid()) OR deal_id IN ( SELECT sd.id FROM public.sales_deals sd WHERE sd.assigned_to = public.get_profile_id_for_user(auth.uid()) )` |  |
| `login_attempts` | Block authenticated inserts on login_attempts | INSERT | authenticated | permissive |  | `false` |
| `login_attempts` | Block authenticated updates on login_attempts | UPDATE | authenticated | permissive | `false` |  |
| `login_attempts` | Only admins can delete login attempts | DELETE | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `audit_logs` | Block authenticated inserts on audit_logs | INSERT | authenticated | permissive |  | `false` |
| `webauthn_challenges` | Block anon access to webauthn challenges | ALL | anon | permissive | `false` | `false` |
| `warroom_alerts` | Admins can delete warroom alerts | DELETE | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `user_devices` | Admins can view all user devices | SELECT | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `agent_stats` | Only admins can update agent stats | UPDATE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `nps_surveys` | Users can create own NPS surveys | INSERT | authenticated | permissive |  | `agent_id IS NOT NULL AND agent_id IN ( SELECT id FROM public.profiles WHERE user_id = auth.uid() )` |
| `team_conversations` | Members can view their conversations | SELECT | authenticated | permissive | `public.is_team_conversation_member(auth.uid(), id) OR created_by = (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1)` |  |
| `team_conversations` | Authenticated users can create conversations | INSERT | authenticated | permissive |  | `created_by = (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1)` |
| `team_messages` | Members can view conversation messages | SELECT | authenticated | permissive | `public.is_team_conversation_member(auth.uid(), conversation_id)` |  |
| `team_messages` | Members can send messages | INSERT | authenticated | permissive |  | `public.is_team_conversation_member(auth.uid(), conversation_id) AND sender_id = (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1)` |
| `team_messages` | Senders can delete own messages | DELETE | authenticated | permissive | `sender_id = (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1)` |  |
| `contacts` | Users can insert contacts | INSERT | authenticated | permissive |  | `public.is_admin_or_supervisor(auth.uid()) OR ( assigned_to IS NOT NULL AND assigned_to IN ( SELECT id FROM public.profiles WHERE user_id = auth.uid() ) )` |
| `audit_logs` | Block authenticated deletes on audit_logs | DELETE | authenticated | permissive | `false` |  |
| `audit_logs` | Block authenticated updates on audit_logs | UPDATE | authenticated | permissive | `false` |  |
| `entity_versions` | Block authenticated version inserts | INSERT | authenticated | permissive |  | `false` |
| `profiles` | Admins can update any profile | UPDATE | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` | `is_admin_or_supervisor(auth.uid())` |
| `profiles` | Users can update own profile | UPDATE | authenticated | permissive | `auth.uid() = user_id` | `auth.uid() = user_id` |
| `user_service_accounts` | Only admins can insert service accounts | INSERT | authenticated | permissive |  | `is_admin_or_supervisor(auth.uid())` |
| `user_service_accounts` | Only admins can update service accounts | UPDATE | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `user_service_accounts` | Only admins can delete service accounts | DELETE | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `ai_usage_logs` | Admins can view all AI usage logs | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `ai_usage_logs` | Service role can insert AI usage logs | INSERT | service_role | permissive |  | `true` |
| `ai_usage_logs` | Users can view own AI usage logs | SELECT | authenticated | permissive | `user_id = auth.uid()` |  |
| `voice_command_logs` | Users can insert own voice logs | INSERT | authenticated | permissive |  | `auth.uid() = user_id` |
| `voice_command_logs` | Users can read own voice logs | SELECT | authenticated | permissive | `auth.uid() = user_id` |  |
| `sla_rules` | Authenticated users can view SLA rules | SELECT | authenticated | permissive | `true` |  |
| `sla_rules` | Admins and supervisors can insert SLA rules | INSERT | authenticated | permissive |  | `public.is_admin_or_supervisor(auth.uid())` |
| `sla_rules` | Admins and supervisors can update SLA rules | UPDATE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `sla_rules` | Admins and supervisors can delete SLA rules | DELETE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `talkx_campaigns` | Users can view own campaigns | SELECT | authenticated | permissive | `created_by = (SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1)` |  |
| `talkx_campaigns` | Admins can view all campaigns | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `talkx_recipients` | Users can view recipients of own campaigns | SELECT | authenticated | permissive | `EXISTS ( SELECT 1 FROM public.talkx_campaigns tc WHERE tc.id = campaign_id AND (tc.created_by = (SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1) OR public.is_admin_or_supervisor(auth.uid())) )` |  |
| `talkx_recipients` | Users can insert recipients to own campaigns | INSERT | authenticated | permissive |  | `EXISTS ( SELECT 1 FROM public.talkx_campaigns tc WHERE tc.id = campaign_id AND tc.created_by = (SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1) )` |
| `talkx_recipients` | Users can update recipients of own campaigns | UPDATE | authenticated | permissive | `EXISTS ( SELECT 1 FROM public.talkx_campaigns tc WHERE tc.id = campaign_id AND tc.created_by = (SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1) )` |  |
| `talkx_recipients` | Users can delete recipients of own campaigns | DELETE | authenticated | permissive | `EXISTS ( SELECT 1 FROM public.talkx_campaigns tc WHERE tc.id = campaign_id AND tc.created_by = (SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1) AND tc.status = 'draft' )` |  |
| `conversation_snoozes` | Users can view own snoozes | SELECT | authenticated | permissive | `snoozed_by IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())` |  |
| `conversation_snoozes` | Users can delete own snoozes | DELETE | authenticated | permissive | `snoozed_by IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())` |  |
| `reminders` | Users can manage own reminders | ALL | authenticated | permissive | `profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())` |  |
| `playbooks` | Authenticated can view playbooks | SELECT | authenticated | permissive | `true` |  |
| `playbooks` | Admins can manage playbooks | INSERT | authenticated | permissive |  | `public.is_admin_or_supervisor(auth.uid())` |
| `playbooks` | Admins can update playbooks | UPDATE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `playbooks` | Admins can delete playbooks | DELETE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `number_reputation` | Authenticated can view reputation | SELECT | authenticated | permissive | `true` |  |
| `conversation_memory` | Agents can insert memory for their contacts | INSERT | authenticated | permissive |  | `public.is_contact_visible_to_user(contact_id, auth.uid())` |
| `conversation_memory` | Agents can update memory for their contacts | UPDATE | authenticated | permissive | `public.is_contact_visible_to_user(contact_id, auth.uid())` |  |
| `number_reputation` | Admins can insert reputation | INSERT | authenticated | permissive |  | `public.is_admin_or_supervisor(auth.uid())` |
| `number_reputation` | Admins can update reputation | UPDATE | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `talkx_blacklist` | Admins can add to blacklist | INSERT | authenticated | permissive |  | `public.is_admin_or_supervisor(auth.uid())` |
| `training_sessions` | Users can view own training sessions | SELECT | authenticated | permissive | `profile_id = get_profile_id_for_user(auth.uid()) OR is_admin_or_supervisor(auth.uid())` |  |
| `training_sessions` | Users can insert own training sessions | INSERT | authenticated | permissive |  | `profile_id = get_profile_id_for_user(auth.uid()) OR is_admin_or_supervisor(auth.uid())` |
| `training_sessions` | Users can update own training sessions | UPDATE | authenticated | permissive | `profile_id = get_profile_id_for_user(auth.uid()) OR is_admin_or_supervisor(auth.uid())` |  |
| `training_sessions` | Users can delete own training sessions | DELETE | authenticated | permissive | `profile_id = get_profile_id_for_user(auth.uid()) OR is_admin_or_supervisor(auth.uid())` |  |
| `crisis_room_alerts` | Authenticated can view crisis alerts | SELECT | authenticated | permissive | `auth.uid() IS NOT NULL` |  |
| `crisis_room_alerts` | Admins can insert crisis alerts | INSERT | authenticated | permissive |  | `is_admin_or_supervisor(auth.uid())` |
| `crisis_room_alerts` | Admins can update crisis alerts | UPDATE | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `crisis_room_alerts` | Admins can delete crisis alerts | DELETE | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `campaign_ab_variants` | Authenticated can view AB variants | SELECT | authenticated | permissive | `auth.uid() IS NOT NULL` |  |
| `campaign_ab_variants` | Campaign owners or admins can insert AB variants | INSERT | authenticated | permissive |  | `EXISTS ( SELECT 1 FROM public.campaigns c WHERE c.id = campaign_id AND (c.created_by = get_profile_id_for_user(auth.uid()) OR is_admin_or_supervisor(auth.uid())) )` |
| `campaign_ab_variants` | Campaign owners or admins can update AB variants | UPDATE | authenticated | permissive | `EXISTS ( SELECT 1 FROM public.campaigns c WHERE c.id = campaign_id AND (c.created_by = get_profile_id_for_user(auth.uid()) OR is_admin_or_supervisor(auth.uid())) )` |  |
| `campaign_ab_variants` | Campaign owners or admins can delete AB variants | DELETE | authenticated | permissive | `EXISTS ( SELECT 1 FROM public.campaigns c WHERE c.id = campaign_id AND (c.created_by = get_profile_id_for_user(auth.uid()) OR is_admin_or_supervisor(auth.uid())) )` |  |
| `conversation_memory` | Agents or admins can view memory | SELECT | authenticated | permissive | `is_contact_visible_to_user(contact_id, auth.uid()) OR is_admin_or_supervisor(auth.uid())` |  |
| `conversation_closures` | Agents or admins can view closures | SELECT | authenticated | permissive | `is_contact_visible_to_user(contact_id, auth.uid()) OR is_admin_or_supervisor(auth.uid())` |  |
| `conversation_events` | Agents or admins can view conversation events | SELECT | authenticated | permissive | `is_contact_visible_to_user(contact_id, auth.uid()) OR is_admin_or_supervisor(auth.uid())` |  |
| `ai_conversation_tags` | Agents can delete tags on assigned contacts | DELETE | authenticated | permissive | `EXISTS ( SELECT 1 FROM public.contacts c JOIN public.profiles p ON p.id = c.assigned_to WHERE c.id = ai_conversation_tags.contact_id AND p.user_id = auth.uid() ) OR public.is_admin_or_supervisor(auth.uid())` |  |
| `talkx_blacklist` | Only admins can view blacklist | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `campaigns` | Campaigns visible to admins or creator | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid()) OR created_by = (SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1)` |  |
| `sla_rules` | SLA rules visible to admins only | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `geo_blocking_settings` | Geo blocking visible to admins only | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `client_wallet_rules` | Wallet rules visible to admins only | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `automations` | Automations visible to admins only | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `queue_members` | Queue members visible to admins or self | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid()) OR profile_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1)` |  |
| `audit_logs` | Block direct audit log inserts | INSERT | authenticated | permissive |  | `false` |
| `user_roles` | Users view own roles, admins view all | SELECT | authenticated | permissive | `user_id = auth.uid() OR is_admin_or_supervisor(auth.uid())` |  |
| `gmail_accounts` | Users can view their own gmail accounts | SELECT | authenticated | permissive | `user_id = auth.uid()` |  |
| `message_reactions` | Users can view reactions on accessible messages | SELECT | authenticated | permissive | `message_id IN ( SELECT m.id FROM messages m WHERE m.contact_id IN ( SELECT c.id FROM contacts c WHERE c.assigned_to IN ( SELECT p.id FROM profiles p WHERE p.user_id = auth.uid() ) OR c.assigned_to IS NULL ) ) OR is_admin_or_supervisor(auth.uid())` |  |
| `storage.objects` | Admins can delete team chat files | DELETE | authenticated | permissive | `((bucket_id = 'team-chat-files'::text) AND is_admin_or_supervisor(auth.uid()))` |  |
| `storage.objects` | Anyone can view stickers | SELECT | authenticated | permissive | `(bucket_id = 'stickers'::text)` |  |
| `storage.objects` | Auth upload custom emojis owned | INSERT | authenticated | permissive |  | `((bucket_id = 'custom-emojis'::text) AND (is_admin_or_supervisor(auth.uid()) OR ((storage.foldername(name))[1] = (auth.uid())::text)))` |
| `storage.objects` | Auth upload stickers owned | INSERT | authenticated | permissive |  | `((bucket_id = 'stickers'::text) AND (is_admin_or_supervisor(auth.uid()) OR ((storage.foldername(name))[1] = (auth.uid())::text)))` |
| `storage.objects` | Public read audio memes | SELECT | authenticated | permissive | `(bucket_id = 'audio-memes'::text)` |  |
| `storage.objects` | Public read for custom emojis | SELECT | authenticated | permissive | `(bucket_id = 'custom-emojis'::text)` |  |
| `storage.objects` | Users can delete own audio messages | DELETE | authenticated | permissive | `((bucket_id = 'audio-messages'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text))` |  |
| `storage.objects` | Users can delete own custom emojis | DELETE | authenticated | permissive | `((bucket_id = 'custom-emojis'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text))` |  |
| `storage.objects` | Users can delete own stickers | DELETE | authenticated | permissive | `((bucket_id = 'stickers'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text))` |  |
| `storage.objects` | Users can delete their own avatar | DELETE | authenticated | permissive | `((bucket_id = 'avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text))` |  |
| `storage.objects` | Users can delete their own or assigned media | DELETE | authenticated | permissive | `((bucket_id = 'whatsapp-media'::text) AND (is_admin_or_supervisor(auth.uid()) OR ((storage.foldername(name))[1] IN ( SELECT (c.id)::text AS id FROM contacts c WHERE (c.assigned_to IN (SELECT p.id FROM profiles p WHERE (p.user_id = auth.uid()))) )) OR ((storage.foldername(name))[1] = (auth.uid())::te …` |  |
| `storage.objects` | Users can update own audio messages | UPDATE | authenticated | permissive | `((bucket_id = 'audio-messages'::text) AND (is_admin_or_supervisor(auth.uid()) OR ((storage.foldername(name))[1] IN ( SELECT (c.id)::text AS id FROM contacts c WHERE (c.assigned_to IN (SELECT p.id FROM profiles p WHERE (p.user_id = auth.uid()))) ))))` |  |
| `storage.objects` | Users can update own custom emojis | UPDATE | authenticated | permissive | `((bucket_id = 'custom-emojis'::text) AND (is_admin_or_supervisor(auth.uid()) OR ((storage.foldername(name))[1] = (auth.uid())::text)))` |  |
| `storage.objects` | Users can update own stickers | UPDATE | authenticated | permissive | `((bucket_id = 'stickers'::text) AND (is_admin_or_supervisor(auth.uid()) OR ((storage.foldername(name))[1] = (auth.uid())::text)))` |  |
| `storage.objects` | Users can upload assigned audio messages | INSERT | authenticated | permissive |  | `((bucket_id = 'audio-messages'::text) AND (is_admin_or_supervisor(auth.uid()) OR ((storage.foldername(name))[1] IN ( SELECT (c.id)::text AS id FROM contacts c WHERE (c.assigned_to IN (SELECT p.id FROM profiles p WHERE (p.user_id = auth.uid()))) )) OR ((storage.foldername(name))[1] = (auth.uid())::te …` |
| `storage.objects` | Users can upload assigned whatsapp media | INSERT | authenticated | permissive |  | `((bucket_id = 'whatsapp-media'::text) AND (is_admin_or_supervisor(auth.uid()) OR ((storage.foldername(name))[1] IN ( SELECT (c.id)::text AS id FROM contacts c WHERE (c.assigned_to IN (SELECT p.id FROM profiles p WHERE (p.user_id = auth.uid()))) )) OR ((storage.foldername(name))[1] = (auth.uid())::te …` |
| `audio_meme_favorites` | Users manage own meme favorites | ALL | authenticated | permissive | `user_id = auth.uid()` | `user_id = auth.uid()` |
| `link_preview_cache_metrics` | Admins/supervisors can read metrics | SELECT | authenticated | permissive | `public.is_admin_or_supervisor(auth.uid())` |  |
| `link_preview_cache_metrics` | service_role inserts cache metrics | INSERT | service_role | permissive |  | `true` |
| `email_attachments` | Users can view attachments of own accounts | SELECT | authenticated | permissive | `EXISTS ( SELECT 1 FROM public.email_messages em JOIN public.gmail_accounts ga ON ga.id = em.gmail_account_id WHERE em.id = email_attachments.email_message_id AND (ga.user_id = auth.uid() OR is_admin_or_supervisor(auth.uid())) )` |  |
| `email_attachments` | service_role inserts email attachments | INSERT | service_role | permissive |  | `true` |
| `permissions` | Admins can manage permissions | ALL | authenticated | permissive | `is_admin(auth.uid())` | `is_admin(auth.uid())` |
| `role_permissions` | Admins can manage role permissions | ALL | authenticated | permissive | `is_admin(auth.uid())` | `is_admin(auth.uid())` |
| `permissions` | Admin supervisor can view permissions | SELECT | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `role_permissions` | Admin supervisor can view role permissions | SELECT | authenticated | permissive | `is_admin_or_supervisor(auth.uid())` |  |
| `conversation_sla` | conversation_sla_select_policy | SELECT | authenticated | permissive | `is_admin_or_supervisor(auth.uid()) OR contact_id IN ( SELECT c.id FROM public.contacts c WHERE c.assigned_to IN (SELECT get_visible_agent_ids(auth.uid())) )` |  |
| `blocked_ips` | Admins can insert blocked IPs | INSERT | authenticated | permissive |  | `is_admin(auth.uid())` |
| `blocked_ips` | Admins can update blocked IPs | UPDATE | authenticated | permissive | `is_admin(auth.uid())` |  |
| `blocked_ips` | Admins can delete blocked IPs | DELETE | authenticated | permissive | `is_admin(auth.uid())` |  |
| `blocked_countries` | Admins can insert blocked countries | INSERT | authenticated | permissive |  | `is_admin(auth.uid())` |
| `blocked_countries` | Admins can delete blocked countries | DELETE | authenticated | permissive | `is_admin(auth.uid())` |  |
| `allowed_countries` | Admins can insert allowed countries | INSERT | authenticated | permissive |  | `is_admin(auth.uid())` |
| `allowed_countries` | Admins can delete allowed countries | DELETE | authenticated | permissive | `is_admin(auth.uid())` |  |
| `connection_health_logs` | Admins can insert health logs | INSERT | authenticated | permissive |  | `is_admin(auth.uid())` |
| `connection_health_logs` | Admins can delete health logs | DELETE | authenticated | permissive | `is_admin(auth.uid())` |  |
| `rate_limit_configs` | Admins can manage rate limit configs | ALL | authenticated | permissive | `is_admin(auth.uid())` | `is_admin(auth.uid())` |
| `webhook_rate_limits` | Admins can insert rate limits | INSERT | authenticated | permissive |  | `is_admin(auth.uid())` |
| … +354 linhas — lista completa em `context.json` | | | | | | |

## C. Restrições de dados (obrigatório / único / default / CHECK / FK / calculada)

| Tabela | Coluna | Regra |
|---|---|---|
| `copilot_presence` | `session_id` | obrigatório; FK → copilot_sessions.id ON DELETE CASCADE |
| `copilot_presence` | `profile_id` | obrigatório; FK → profiles.id |
| `copilot_presence` | `expires_at` | default now() |
| `copilot_presence` | `(tabela)` | PRIMARY KEY (session_id, profile_id) |
| `copilot_sessions` | `id` | PK; default gen_random_uuid() |
| `copilot_sessions` | `conversation_id` | obrigatório |
| `copilot_sessions` | `contact_id` | obrigatório |
| `copilot_sessions` | `profile_id` | obrigatório; FK → users.id |
| `copilot_sessions` | `brinde_meter` | default 0; CHECK brinde_meter >= 0 AND brinde_meter <= 6 |
| `copilot_sessions` | `sale_stage` | default 'novo_contato'; CHECK sale_stage IN ( 'novo_contato','qualificando','apresentando','negociando', 'fechando','pos_venda','perdido' ) |
| `copilot_sessions` | `temperature` | default 0; CHECK temperature >= 0 AND temperature <= 100 |
| `copilot_sessions` | `state_version` | default 1 |
| `copilot_sessions` | `started_at` | default now() |
| `copilot_sessions` | `created_at` | default now() |
| `copilot_sessions` | `updated_at` | default now() |
| `copilot_sessions` | `brinde_evidence` | default '{"B":null |
| `copilot_sessions` | `comm_style` | default '{}' |
| `copilot_sessions` | `decision_role` | CHECK decision_role IN ('buyer','user','approver','intermediary','unknown') |
| `copilot_sessions` | `stakeholders` | default '[]' |
| `copilot_sessions` | `brinde_state` | default '{}'::jsonb |
| `copilot_sessions` | `(tabela)` | UNIQUE (conversation_id) |
| `copilot_insights` | `id` | PK; default gen_random_uuid() |
| `copilot_insights` | `session_id` | obrigatório; FK → copilot_sessions.id ON DELETE CASCADE |
| `copilot_insights` | `profile_id` | obrigatório; FK → users.id |
| `copilot_insights` | `insight_type` | obrigatório; CHECK insight_type IN ( 'suggestion','alert','next_action','objection','brinde_field', 'temperature_change','stage_change','attachment','follow_up','other' ) |
| `copilot_insights` | `content` | obrigatório |
| `copilot_insights` | `source` | default 'local'; CHECK source IN ('local','edge','cache') |
| `copilot_insights` | `state_version` | default 1 |
| `copilot_insights` | `created_at` | default now() |
| `copilot_insights` | `tier` | default 1; CHECK tier IN (1, 2) |
| `messages` | `id` | PK; default gen_random_uuid() |
| `messages` | `contact_id` | FK → contacts.id ON DELETE CASCADE |
| `messages` | `content` | obrigatório |
| `messages` | `created_at` | obrigatório |
| `messages` | `delivery_attempt_count` | obrigatório |
| `messages` | `is_edited` | obrigatório |
| `messages` | `message_type` | obrigatório |
| `messages` | `sender` | obrigatório |
| `messages` | `updated_at` | obrigatório |
| `copilot_insight_feedback` | `id` | PK; default gen_random_uuid() |
| `copilot_insight_feedback` | `insight_id` | FK → copilot_insights.id ON DELETE SET NULL |
| `copilot_insight_feedback` | `session_id` | obrigatório; FK → copilot_sessions.id ON DELETE CASCADE |
| `copilot_insight_feedback` | `profile_id` | obrigatório; FK → profiles.id |
| `copilot_insight_feedback` | `action` | obrigatório; CHECK action IN ('used_as_is','edited_and_used','discarded','marked_wrong') |
| `copilot_insight_feedback` | `created_at` | default now() |
| `copilot_retention_aggregates` | `id` | PK; default gen_random_uuid() |
| `copilot_retention_aggregates` | `profile_id` | obrigatório; FK → users.id ON DELETE CASCADE |
| `copilot_retention_aggregates` | `agg_date` | obrigatório |
| `copilot_retention_aggregates` | `sessions_opened` | default 0 |
| `copilot_retention_aggregates` | `ticks_processed` | default 0 |
| `copilot_retention_aggregates` | `insights_gen` | default 0 |
| `copilot_retention_aggregates` | `brinde_complete` | default 0 |
| `copilot_retention_aggregates` | `created_at` | default now() |
| `copilot_retention_aggregates` | `updated_at` | default now() |
| `copilot_retention_aggregates` | `(tabela)` | UNIQUE (profile_id, agg_date) |
| `profiles` | `id` | PK; default gen_random_uuid() |
| `profiles` | `user_id` | obrigatório; único; FK → users.id ON DELETE CASCADE |
| `profiles` | `name` | obrigatório |
| `profiles` | `role` | default 'agent' |
| `profiles` | `permissions` | default '{}'::jsonb |
| `profiles` | `access_level` | default 'active' |
| `profiles` | `is_active` | default true |
| `profiles` | `can_download` | obrigatório |
| `profiles` | `created_at` | obrigatório |
| `profiles` | `updated_at` | obrigatório |
| `whatsapp_connections` | `id` | PK; default gen_random_uuid() |
| `whatsapp_connections` | `auto_reconnect_enabled` | obrigatório |
| `whatsapp_connections` | `capabilities` | obrigatório |
| `whatsapp_connections` | `created_at` | obrigatório |
| `whatsapp_connections` | `name` | obrigatório |
| `whatsapp_connections` | `phone_number` | obrigatório |
| `whatsapp_connections` | `reconnect_interval_seconds` | obrigatório |
| `whatsapp_connections` | `reconnect_max_attempts` | obrigatório |
| `whatsapp_connections` | `updated_at` | obrigatório |
| `contacts` | `id` | PK; default gen_random_uuid() |
| `contacts` | `conversation_status` | obrigatório |
| `contacts` | `created_at` | obrigatório |
| `contacts` | `is_lid_legacy` | obrigatório |
| `contacts` | `name` | obrigatório |
| `contacts` | `phone` | obrigatório |
| `contacts` | `updated_at` | obrigatório |
| `client_wallet_rules` | `id` | PK; default gen_random_uuid() |
| `client_wallet_rules` | `name` | obrigatório |
| `client_wallet_rules` | `agent_id` | obrigatório; FK → profiles.id ON DELETE CASCADE |
| `client_wallet_rules` | `whatsapp_connection_id` | FK → whatsapp_connections.id ON DELETE CASCADE |
| `client_wallet_rules` | `priority` | default 0 |
| `client_wallet_rules` | `is_active` | default true |
| `client_wallet_rules` | `created_at` | default now() |
| `user_roles` | `id` | PK; default gen_random_uuid() |
| `user_roles` | `user_id` | obrigatório |
| `user_roles` | `role` | obrigatório |
| `user_roles` | `created_at` | obrigatório |
| `user_roles` | `(tabela)` | UNIQUE (user_id, role) |
| `audit_logs` | `id` | PK; default gen_random_uuid() |
| `audit_logs` | `user_id` | FK → users.id ON DELETE SET NULL |
| `audit_logs` | `action` | obrigatório |
| `audit_logs` | `details` | default '{}' |
| `audit_logs` | `created_at` | default now() |
| `audit_logs` | `(tabela)` | constraint audit_logs_action_not_empty CHECK (length(btrim(action)) > 0) |
| `calls` | `id` | PK; default gen_random_uuid() |
| `calls` | `contact_id` | FK → contacts.id ON DELETE SET NULL |
| `calls` | `agent_id` | FK → profiles.id ON DELETE SET NULL |
| `calls` | `whatsapp_connection_id` | FK → whatsapp_connections.id ON DELETE SET NULL |
| `calls` | `direction` | obrigatório; CHECK direction IN ('inbound', 'outbound') |
| `calls` | `status` | default 'ringing'; CHECK status IN ('ringing', 'answered', 'ended', 'missed', 'busy', 'failed') |
| `calls` | `started_at` | default now() |
| `calls` | `created_at` | default now() |
| `calls` | `recording_status` | obrigatório |
| `calls` | `(tabela)` | constraint calls_provider_event_id_length CHECK (provider_event_id IS NULL OR char_length(provider_event_id) BETWEEN 1 AND 200) NOT VALID |
| `calls` | `(tabela)` | constraint calls_channel_check check (channel is null or channel in ('voip', 'whatsapp')) not valid |
| `calls` | `(tabela)` | constraint calls_recording_status_check check (recording_status in ('none', 'pending', 'available', 'failed')) not valid |
| `calls` | `(tabela)` | constraint calls_end_reason_check check (end_reason is null or end_reason in ( 'completed', 'hangup_local', 'hangup_remote', 'no_answer', 'busy', 'busy_here', 'cancelled', 'cancelled_remote', 'declined', 'failed', 'timeout' )) not valid |
| `calls` | `(tabela)` | constraint calls_status_check check (status = any (array[ 'ringing', 'answered', 'ended', 'missed', 'busy', 'failed', 'cancelled', 'declined' ])) not valid |
| `whatsapp_groups` | `id` | PK; default gen_random_uuid() |
| `whatsapp_groups` | `created_at` | obrigatório |
| `whatsapp_groups` | `group_id` | obrigatório |
| `whatsapp_groups` | `name` | obrigatório |
| `whatsapp_groups` | `updated_at` | obrigatório |
| `message_templates` | `id` | PK; default gen_random_uuid() |
| `message_templates` | `is_global` | default false |
| `message_templates` | `content` | obrigatório |
| `message_templates` | `created_at` | obrigatório |
| `message_templates` | `title` | obrigatório |
| `message_templates` | `updated_at` | obrigatório |
| `agent_stats` | `id` | PK; default gen_random_uuid() |
| `agent_stats` | `profile_id` | obrigatório; FK → profiles.id ON DELETE CASCADE |
| `agent_stats` | `xp` | default 0 |
| `agent_stats` | `level` | default 1 |
| `agent_stats` | `achievements_count` | default 0 |
| `agent_stats` | `messages_sent` | default 0 |
| `agent_stats` | `messages_received` | default 0 |
| `agent_stats` | `conversations_resolved` | default 0 |
| `agent_stats` | `customer_satisfaction_score` | default 0 |
| `agent_stats` | `current_streak` | default 0 |
| `agent_stats` | `best_streak` | default 0 |
| `agent_stats` | `created_at` | default now() |
| `agent_stats` | `updated_at` | default now() |
| `agent_stats` | `(tabela)` | UNIQUE(profile_id) |
| `agent_stats` | `(tabela)` | constraint chk_xp_non_negative CHECK (xp >= 0) NOT VALID |
| `agent_stats` | `(tabela)` | constraint chk_level_min_one CHECK (level >= 1) NOT VAFIDD |
| `agent_stats` | `(tabela)` | constraint chk_xp_non_negative CHECK (xp >= 0) NOT VALID |
| `agent_stats` | `(tabela)` | constraint chk_level_min_one CHECK (level >= 1) NOT VALID |
| `agent_achievements` | `id` | PK; default gen_random_uuid() |
| `agent_achievements` | `profile_id` | obrigatório; FK → profiles.id ON DELETE CASCADE |
| `agent_achievements` | `achievement_type` | obrigatório |
| `agent_achievements` | `achievement_name` | obrigatório |
| `agent_achievements` | `xp_earned` | default 0 |
| `agent_achievements` | `earned_at` | default now() |
| `sla_configurations` | `id` | PK; default gen_random_uuid() |
| `sla_configurations` | `created_at` | obrigatório |
| `sla_configurations` | `first_response_minutes` | obrigatório |
| `sla_configurations` | `name` | obrigatório |
| `sla_configurations` | `priority` | obrigatório |
| `sla_configurations` | `resolution_minutes` | obrigatório |
| `sla_configurations` | `updated_at` | obrigatório |
| `conversation_sla` | `id` | PK; default gen_random_uuid() |
| `conversation_sla` | `created_at` | obrigatório |
| `conversation_sla` | `first_message_at` | obrigatório |
| `conversation_sla` | `updated_at` | obrigatório |
| `queues` | `id` | PK; default gen_random_uuid() |
| `queues` | `color` | obrigatório |
| `queues` | `created_at` | obrigatório |
| `queues` | `distribution` | obrigatório |
| `queues` | `name` | obrigatório |
| `queues` | `paused` | obrigatório |
| `queues` | `sticky_enabled` | obrigatório |
| `queues` | `updated_at` | obrigatório |
| `queue_members` | `id` | PK; default gen_random_uuid() |
| `queue_members` | `queue_id` | obrigatório; FK → queues.id ON DELETE CASCADE |
| `queue_members` | `profile_id` | obrigatório; FK → profiles.id ON DELETE CASCADE |
| `queue_members` | `is_active` | default true |
| `queue_members` | `created_at` | obrigatório |
| `queue_goals` | `id` | PK; default gen_random_uuid() |
| `queue_goals` | `created_at` | obrigatório |
| `queue_goals` | `queue_id` | obrigatório |
| `queue_goals` | `updated_at` | obrigatório |
| `products` | `id` | PK; default gen_random_uuid() |
| `products` | `created_at` | obrigatório |
| `products` | `currency` | obrigatório |
| `products` | `name` | obrigatório |
| `products` | `price` | obrigatório |
| `products` | `updated_at` | obrigatório |
| `user_settings` | `id` | PK; default gen_random_uuid() |
| `user_settings` | `created_at` | obrigatório |
| `user_settings` | `onboarding_completed` | obrigatório |
| `user_settings` | `sound_volume` | obrigatório |
| `user_settings` | `updated_at` | obrigatório |
| `contact_notes` | `id` | PK; default gen_random_uuid() |
| `contact_notes` | `contact_id` | FK → contacts.id ON DELETE CASCADE |
| `contact_notes` | `author_id` | FK → profiles.id ON DELETE CASCADE |
| `contact_notes` | `category` | obrigatório |
| `contact_notes` | `content` | obrigatório |
| `contact_notes` | `created_at` | obrigatório |
| `contact_notes` | `is_done` | obrigatório |
| `contact_notes` | `is_pinned` | obrigatório |
| `contact_notes` | `promise_status` | obrigatório |
| `contact_notes` | `updated_at` | obrigatório |
| `business_hours` | `id` | PK; default gen_random_uuid() |
| `business_hours` | `whatsapp_connection_id` | obrigatório; FK → whatsapp_connections.id ON DELETE CASCADE |
| `business_hours` | `day_of_week` | obrigatório; CHECK day_of_week >= 0 AND day_of_week <= 6 |
| `business_hours` | `is_open` | default true |
| `business_hours` | `open_time` | default '09:00:00' |
| `business_hours` | `close_time` | default '18:00:00' |
| `business_hours` | `created_at` | default now() |
| `business_hours` | `updated_at` | default now() |
| `business_hours` | `(tabela)` | UNIQUE(whatsapp_connection_id, day_of_week) |
| `away_messages` | `id` | PK; default gen_random_uuid() |
| `away_messages` | `whatsapp_connection_id` | obrigatório; único; FK → whatsapp_connections.id ON DELETE CASCADE |
| `away_messages` | `content` | default 'Estamos |
| `away_messages` | `is_enabled` | default true |
| `away_messages` | `created_at` | default now() |
| `away_messages` | `updated_at` | default now() |
| `message_reactions` | `id` | PK; default gen_random_uuid() |
| `message_reactions` | `created_at` | obrigatório |
| `message_reactions` | `emoji` | obrigatório |
| `message_reactions` | `message_id` | obrigatório |
| `scheduled_messages` | `id` | PK; default gen_random_uuid() |
| `scheduled_messages` | `contact_id` | obrigatório |
| `scheduled_messages` | `content` | obrigatório |
| `scheduled_messages` | `created_at` | obrigatório |
| `scheduled_messages` | `message_type` | obrigatório |
| `scheduled_messages` | `scheduled_at` | obrigatório |
| `scheduled_messages` | `status` | obrigatório |
| `scheduled_messages` | `updated_at` | obrigatório |
| `conversation_analyses` | `id` | PK; default gen_random_uuid() |
| `conversation_analyses` | `contact_id` | obrigatório; FK → contacts.id ON DELETE CASCADE |
| `conversation_analyses` | `analyzed_by` | FK → profiles.id |
| `conversation_analyses` | `summary` | obrigatório |
| `conversation_analyses` | `status` | default 'pendente' |
| `conversation_analyses` | `key_points` | default '{}' |
| `conversation_analyses` | `next_steps` | default '{}' |
| `conversation_analyses` | `sentiment_score` | default null |
| `conversation_analyses` | `topics` | default '{}' |
| `conversation_analyses` | `customer_satisfaction` | default null |
| `conversation_analyses` | `message_count` | default 0 |
| `conversation_analyses` | `created_at` | default now() |
| `conversation_analyses` | `department` | default 'outros' |
| `conversation_analyses` | `analysis_version` | obrigatório |
| `conversation_analyses` | `analyzed_at` | obrigatório |
| `conversation_analyses` | `(tabela)` | constraint conversation_analyses_sentiment_canonical check (public.ai_is_canonical_sentiment(sentiment)) not valid |
| `conversation_analyses` | `(tabela)` | constraint conversation_analyses_urgency_canonical check (public.ai_is_canonical_urgency(urgency)) not valid |
| `conversation_analyses` | `(tabela)` | constraint conversation_analyses_churn_risk_canonical check (public.ai_is_canonical_churn_risk(churn_risk)) not valid |
| `goals_configurations` | `id` | PK; default gen_random_uuid() |
| `goals_configurations` | `created_at` | obrigatório |
| `goals_configurations` | `daily_target` | obrigatório |
| `goals_configurations` | `goal_type` | obrigatório |
| `goals_configurations` | `monthly_target` | obrigatório |
| `goals_configurations` | `updated_at` | obrigatório |
| `goals_configurations` | `weekly_target` | obrigatório |
| `notifications` | `id` | PK; default gen_random_uuid() |
| `notifications` | `user_id` | obrigatório |
| `notifications` | `type` | obrigatório |
| `notifications` | `title` | obrigatório |
| `notifications` | `message` | obrigatório |
| `notifications` | `metadata` | default '{}'::jsonb |
| `notifications` | `dedupe_key` | único |
| `notifications` | `is_read` | default false |
| `notifications` | `created_at` | default now() |
| `rate_limit_configs` | `id` | PK; default gen_random_uuid() |
| `rate_limit_configs` | `block_duration_minutes` | obrigatório |
| `rate_limit_configs` | `created_at` | obrigatório |
| `rate_limit_configs` | `endpoint_pattern` | obrigatório |
| `rate_limit_configs` | `max_requests` | obrigatório |
| `rate_limit_configs` | `name` | obrigatório |
| `rate_limit_configs` | `updated_at` | obrigatório |
| `rate_limit_configs` | `window_seconds` | obrigatório |
| `rate_limit_logs` | `id` | PK; default gen_random_uuid() |
| `rate_limit_logs` | `created_at` | obrigatório |
| `rate_limit_logs` | `endpoint` | obrigatório |
| `rate_limit_logs` | `ip_address` | obrigatório |
| `rate_limit_logs` | `request_count` | obrigatório |
| `blocked_ips` | `id` | PK; default gen_random_uuid() |
| `blocked_ips` | `blocked_at` | obrigatório |
| `blocked_ips` | `created_at` | obrigatório |
| `blocked_ips` | `ip_address` | obrigatório |
| `blocked_ips` | `reason` | obrigatório |
| `ip_whitelist` | `id` | PK; default gen_random_uuid() |
| `ip_whitelist` | `created_at` | obrigatório |
| `ip_whitelist` | `ip_address` | obrigatório |
| `mfa_sessions` | `id` | PK; default gen_random_uuid() |
| `mfa_sessions` | `created_at` | obrigatório |
| `mfa_sessions` | `expires_at` | obrigatório |
| `mfa_sessions` | `factor_id` | obrigatório |
| `security_alerts` | `id` | PK; default gen_random_uuid() |
| `security_alerts` | `alert_type` | obrigatório |
| `security_alerts` | `severity` | default 'medium' |
| `security_alerts` | `title` | obrigatório |
| `security_alerts` | `user_id` | FK → users.id ON DELETE SET NULL |
| `security_alerts` | `metadata` | default '{}' |
| `security_alerts` | `is_resolved` | default false |
| `security_alerts` | `resolved_by` | FK → users.id ON DELETE SET NULL |
| `security_alerts` | `created_at` | default now() |
| `permissions` | `id` | PK; default gen_random_uuid() |
| `permissions` | `category` | obrigatório |
| `permissions` | `created_at` | obrigatório |
| `permissions` | `name` | obrigatório |
| `role_permissions` | `id` | PK; default gen_random_uuid() |
| `role_permissions` | `created_at` | obrigatório |
| `role_permissions` | `permission_id` | obrigatório |
| `role_permissions` | `role` | obrigatório |
| … +1893 linhas — lista completa em `context.json` | | |

## D. Automações no banco (triggers e funções — regras que rodam sozinhas)

| Trigger | Quando | Tabela | Executa | Condição |
|---|---|---|---|---|
| trg_touch_copilot_sessions | BEFORE UPDATE | `copilot_sessions` | `touch_copilot_sessions_updated_at` |  |
| copilot_insight_feedback_retention_guard | BEFORE INSERT OR UPDATE | `copilot_insight_feedback` | `guard_copilot_insight_feedback_retained_at` |  |
| on_auth_user_created | AFTER INSERT | `auth.users` | `handle_new_user` |  |
| on_auth_user_created_role | AFTER INSERT | `auth.users` | `handle_new_user_role` |  |
| on_contact_created_auto_assign | BEFORE INSERT | `contacts` | `auto_assign_contact` |  |
| on_contact_queue_auto_assign | BEFORE INSERT | `contacts` | `auto_assign_to_queue_agent` |  |
| on_profile_created_init_stats | AFTER INSERT | `profiles` | `init_agent_stats` |  |
| on_device_update_last_seen | BEFORE UPDATE | `user_devices` | `update_device_last_seen` |  |
| update_contacts_updated_at | BEFORE UPDATE | `contacts` | `update_updated_at_column` |  |
| update_profiles_updated_at | BEFORE UPDATE | `profiles` | `update_updated_at_column` |  |
| update_tags_updated_at | BEFORE UPDATE | `tags` | `update_updated_at_column` |  |
| update_whatsapp_connections_updated_at | BEFORE UPDATE | `whatsapp_connections` | `update_updated_at_column` |  |
| update_whatsapp_groups_updated_at | BEFORE UPDATE | `whatsapp_groups` | `update_updated_at_column` |  |
| update_products_updated_at | BEFORE UPDATE | `products` | `update_updated_at_column` |  |
| update_campaigns_updated_at | BEFORE UPDATE | `campaigns` | `update_updated_at_column` |  |
| update_chatbot_flows_updated_at | BEFORE UPDATE | `chatbot_flows` | `update_updated_at_column` |  |
| update_sla_configurations_updated_at | BEFORE UPDATE | `sla_configurations` | `update_updated_at_column` |  |
| update_user_settings_updated_at | BEFORE UPDATE | `user_settings` | `update_updated_at_column` |  |
| update_business_hours_updated_at | BEFORE UPDATE | `business_hours` | `update_updated_at_column` |  |
| update_away_messages_updated_at | BEFORE UPDATE | `away_messages` | `update_updated_at_column` |  |
| update_scheduled_messages_updated_at | BEFORE UPDATE | `scheduled_messages` | `update_updated_at_column` |  |
| update_whatsapp_templates_updated_at | BEFORE UPDATE | `whatsapp_templates` | `update_updated_at_column` |  |
| update_contact_notes_updated_at | BEFORE UPDATE | `contact_notes` | `update_updated_at_column` |  |
| update_agent_stats_updated_at | BEFORE UPDATE | `agent_stats` | `update_updated_at_column` |  |
| update_queue_goals_updated_at | BEFORE UPDATE | `queue_goals` | `update_updated_at_column` |  |
| update_auto_close_config_updated_at | BEFORE UPDATE | `auto_close_config` | `update_updated_at_column` |  |
| update_scheduled_reports_updated_at | BEFORE UPDATE | `scheduled_reports` | `update_updated_at_column` |  |
| update_conversation_sla_updated_at | BEFORE UPDATE | `conversation_sla` | `update_updated_at_column` |  |
| update_goals_configurations_updated_at | BEFORE UPDATE | `goals_configurations` | `update_updated_at_column` |  |
| update_geo_blocking_settings_updated_at | BEFORE UPDATE | `geo_blocking_settings` | `update_updated_at_column` |  |
| update_message_templates_updated_at | BEFORE UPDATE | `message_templates` | `update_updated_at_column` |  |
| update_saved_filters_updated_at | BEFORE UPDATE | `saved_filters` | `update_updated_at_column` |  |
| ensure_single_default_filter_trigger | BEFORE INSERT OR UPDATE | `saved_filters` | `ensure_single_default_filter` |  |
| update_contact_custom_fields_updated_at | BEFORE UPDATE | `contact_custom_fields` | `update_updated_at_column` |  |
| trigger_global_settings_updated_at | BEFORE UPDATE | `global_settings` | `update_global_settings_updated_at` |  |
| update_sales_deals_updated_at | BEFORE UPDATE | `sales_deals` | `update_updated_at_column` |  |
| update_payment_links_updated_at | BEFORE UPDATE | `payment_links` | `update_updated_at_column` |  |
| update_kb_articles_updated_at | BEFORE UPDATE | `knowledge_base_articles` | `update_updated_at_column` |  |
| update_whatsapp_flows_updated_at | BEFORE UPDATE | `whatsapp_flows` | `update_updated_at_column` |  |
| update_pipeline_stages_updated_at | BEFORE UPDATE | `sales_pipeline_stages` | `update_updated_at_column` |  |
| update_automations_updated_at | BEFORE UPDATE | `automations` | `update_updated_at_column` |  |
| update_scheduled_report_configs_updated_at | BEFORE UPDATE | `scheduled_report_configs` | `update_updated_at_column` |  |
| prevent_privilege_escalation | BEFORE UPDATE | `profiles` | `prevent_profile_privilege_escalation` |  |
| update_channel_connections_updated_at | BEFORE UPDATE | `channel_connections` | `update_updated_at_column` |  |
| update_team_conversations_updated_at | BEFORE UPDATE | `team_conversations` | `update_updated_at_column` |  |
| update_team_messages_updated_at | BEFORE UPDATE | `team_messages` | `update_updated_at_column` |  |
| update_gmail_accounts_updated_at | BEFORE UPDATE | `gmail_accounts` | `update_updated_at_column` |  |
| update_email_threads_updated_at | BEFORE UPDATE | `email_threads` | `update_updated_at_column` |  |
| update_user_service_accounts_updated_at | BEFORE UPDATE | `user_service_accounts` | `update_updated_at_column` |  |
| clear_qr_on_connect_trigger | BEFORE UPDATE OF STATUS | `whatsapp_connections` | `clear_qr_on_connect` |  |
| update_sla_rules_updated_at | BEFORE UPDATE | `sla_rules` | `update_updated_at_column` |  |
| update_ai_providers_updated_at | BEFORE UPDATE | `ai_providers` | `update_updated_at_column` |  |
| ensure_single_default_ai_provider | BEFORE INSERT OR UPDATE | `ai_providers` | `ensure_single_default_ai_provider` |  |
| update_talkx_campaigns_updated_at | BEFORE UPDATE | `talkx_campaigns` | `update_updated_at_column` |  |
| update_talkx_recipients_updated_at | BEFORE UPDATE | `talkx_recipients` | `update_updated_at_column` |  |
| update_conversation_tasks_updated_at | BEFORE UPDATE | `conversation_tasks` | `update_updated_at_column` |  |
| update_conversation_memory_updated_at | BEFORE UPDATE | `conversation_memory` | `update_updated_at_column` |  |
| update_playbooks_updated_at | BEFORE UPDATE | `playbooks` | `update_updated_at_column` |  |
| update_number_reputation_updated_at | BEFORE UPDATE | `number_reputation` | `update_updated_at_column` |  |
| update_contact_purchases_updated_at | BEFORE UPDATE | `contact_purchases` | `update_updated_at_column` |  |
| trg_log_assignment_change | AFTER UPDATE | `contacts` | `log_assignment_change` |  |
| trg_normalize_contact_phone | BEFORE INSERT OR UPDATE OF PHONE | `contacts` | `normalize_contact_phone` |  |
| update_link_preview_cache_updated_at | BEFORE UPDATE | `link_preview_cache` | `update_updated_at_column` |  |
| audit_role_permissions_changes | AFTER INSERT OR DELETE | `role_permissions` | `audit_role_permissions_changes` |  |
| sync_profile_role | AFTER INSERT OR UPDATE OR DELETE | `user_roles` | `sync_profile_role_from_user_roles` |  |
| update_level_on_xp_insert | BEFORE INSERT | `agent_stats` | `update_agent_level` |  |
| trg_messages_sla_first_response | AFTER INSERT OR UPDATE OF STATUS | `messages` | `messages_sla_first_response_trigger` | `NEW.contact_id IS NOT NULL AND NEW.sender = 'agent' AND NEW.status = 'sent'` |
| feature_flags_set_updated_at | BEFORE UPDATE | `feature_flags` | `update_updated_at_column` |  |
| trg_contacts_fsm_transition | BEFORE UPDATE | `contacts` | `enforce_conversation_status_transition` | `OLD.conversation_status IS DISTINCT FROM NEW.conversation_status` |
| update_talkx_segments_updated_at | BEFORE UPDATE | `talkx_segments` | `update_updated_at_column` |  |
| trg_enqueue_crm_sync_from_closure | AFTER INSERT | `conversation_closures` | `enqueue_crm_sync_from_closure` |  |
| trg_redact_crm_sync_on_contact_delete | BEFORE DELETE | `contacts` | `redact_crm_sync_on_contact_delete` |  |
| trg_validate_talkx_template_input | BEFORE INSERT OR UPDATE | `talkx_templates` | `validate_talkx_template_input` |  |
| update_talkx_templates_updated_at | BEFORE UPDATE | `talkx_templates` | `set_talkx_template_updated_at` |  |
| trg_guard_talkx_template_update | BEFORE UPDATE | `talkx_templates` | `guard_talkx_template_update` |  |
| trg_guard_talkx_template_version_immutable | BEFORE INSERT OR UPDATE OR DELETE | `talkx_template_versions` | `guard_talkx_template_version_immutable` |  |
| trg_guard_message_delivery_internal_fields | BEFORE INSERT OR UPDATE | `messages` | `guard_message_delivery_internal_fields` |  |
| trg_guard_conversation_closure_request_id | BEFORE INSERT OR UPDATE | `conversation_closures` | `guard_conversation_closure_request_id` |  |
| trg_guard_conversation_event_closure_id | BEFORE INSERT OR UPDATE | `conversation_events` | `guard_conversation_event_closure_id` |  |
| enforce_talkx_recipient_snapshot_mutability | BEFORE INSERT OR UPDATE OR DELETE | `talkx_recipients` | `enforce_talkx_recipient_snapshot_mutability` |  |
| trg_talkx_template_use_count | AFTER INSERT OR UPDATE OF STATUS | `talkx_campaigns` | `trg_talkx_increment_template_use_count` |  |
| trg_talkx_replied_count | AFTER UPDATE OF REPLIED_AT | `talkx_recipients` | `trg_talkx_increment_replied_count` |  |
| trg_prevent_conversation_task_field_forgery | BEFORE UPDATE | `conversation_tasks` | `prevent_conversation_task_field_forgery` | `NEW.contact_id IS DISTINCT FROM OLD.contact_id OR NEW.assigned_to IS DISTINCT FROM OLD.assigned_to OR NEW.created_by IS DISTINCT FROM OLD.created_by` |
| trg_prevent_contact_queue_hijack | BEFORE UPDATE | `contacts` | `prevent_contact_queue_hijack` | `NEW.queue_id IS DISTINCT FROM OLD.queue_id` |
| trg_prevent_contact_assignee_hijack | BEFORE UPDATE | `contacts` | `prevent_contact_assignee_hijack` | `NEW.assigned_to IS DISTINCT FROM OLD.assigned_to` |
| trg_gamification_on_message_sent | AFTER INSERT | `messages` | `handle_message_gamification` |  |
| trg_set_scheduled_report_config_owner | BEFORE INSERT | `scheduled_report_configs` | `set_scheduled_report_config_owner` |  |
| update_multiplix_dispatches_updated_at | BEFORE UPDATE | `multiplix_dispatches` | `update_updated_at_column` |  |
| update_multiplix_recipients_updated_at | BEFORE UPDATE | `multiplix_recipients` | `update_updated_at_column` |  |
| after_team_message_insert_bump_conversation | AFTER INSERT | `team_messages` | `bump_conversation_updated_at` |  |
| update_multiplix_blocks_updated_at | BEFORE UPDATE | `multiplix_blocks` | `update_updated_at_column` |  |
| trg_gamification_on_closure | AFTER INSERT OR UPDATE OF CLOSED_BY | `conversation_closures` | `handle_conversation_closure_gamification` |  |
| on_agent_stats_update_level | BEFORE UPDATE OF XP | `agent_stats` | `update_agent_level` |  |
| trg_sync_contact_status_on_closure | AFTER INSERT | `conversation_closures` | `sync_contact_status_on_closure` |  |
| trg_task_state_change | BEFORE UPDATE | `conversation_tasks` | `conversation_task_state_trigger` | `NEW.status IS DISTINCT FROM OLD.status` |
| trg_task_set_assignee | BEFORE INSERT | `conversation_tasks` | `conversation_task_set_assignee` |  |
| team_message_receipts_update_guard_trig | BEFORE UPDATE | `team_message_receipts` | `team_message_receipts_update_guard` |  |
| department_audit_logs_fill_profile_name_trig | BEFORE INSERT | `department_audit_logs` | `department_audit_logs_fill_profile_name` |  |
| team_messages_validate_reply_to_trig | BEFORE INSERT OR UPDATE | `team_messages` | `team_messages_validate_reply_to` |  |
| team_messages_edit_guard_trig | BEFORE UPDATE OF CONTENT | `team_messages` | `team_messages_edit_guard` |  |
| team_reactions_dedup_trig | BEFORE INSERT | `team_message_reactions` | `team_reactions_dedup_guard` |  |
| team_receipts_no_own_sender_trig | BEFORE INSERT | `team_message_receipts` | `team_receipts_no_own_sender` |  |
| enforce_multiplix_dispatch_mutability | BEFORE INSERT OR UPDATE OR DELETE | `multiplix_dispatches` | `enforce_multiplix_dispatch_mutability` |  |
| enforce_multiplix_recipient_mutability | BEFORE INSERT OR UPDATE OR DELETE | `multiplix_recipients` | `enforce_multiplix_recipient_mutability` |  |
| trg_audit_contact_deletion_change | AFTER UPDATE OF DELETED_AT | `contacts` | `audit_contact_deletion_change` |  |
| trg_audit_contact_purge | AFTER DELETE | `contacts` | `audit_contact_deletion_change` |  |
| update_multiplix_delivery_items_updated_at | BEFORE UPDATE | `multiplix_delivery_items` | `update_updated_at_column` |  |
| trg_guard_multiplix_event_immutable | BEFORE UPDATE OR DELETE | `multiplix_events` | `guard_multiplix_event_immutable` |  |
| trg_multiplix_audiences_validate_shared_roles | BEFORE INSERT OR UPDATE | `multiplix_audiences` | `multiplix_audiences_validate_shared_roles` |  |
| update_multiplix_audiences_updated_at | BEFORE UPDATE | `multiplix_audiences` | `update_updated_at_column` |  |
| trg_multiplix_bump_version_on_dispatch_edit | BEFORE UPDATE | `multiplix_dispatches` | `multiplix_bump_version_on_dispatch_edit` |  |
| trg_multiplix_bump_version_on_block_change | AFTER INSERT OR UPDATE OR DELETE | `multiplix_blocks` | `multiplix_bump_version_on_block_change` |  |
| record_talkx_campaign_lifecycle_event | AFTER INSERT OR UPDATE | `talkx_campaigns` | `record_talkx_campaign_lifecycle_event` |  |
| trg_user_sessions_auth_session_guard | BEFORE INSERT OR UPDATE OF AUTH_SESSION_ID | `user_sessions` | `trg_user_sessions_auth_session_guard` |  |
| trg_revoke_sessions_on_profile_deactivate | AFTER UPDATE OF IS_ACTIVE | `profiles` | `trg_revoke_sessions_on_profile_deactivate` |  |
| trg_guard_message_provenance_fields | BEFORE INSERT OR UPDATE | `messages` | `guard_message_provenance_fields` |  |
| trg_talkx_recipients_status_changed_at | BEFORE UPDATE OF STATUS | `talkx_recipients` | `set_talkx_recipient_status_changed_at` |  |
| enforce_talkx_campaign_mutability | BEFORE INSERT OR DELETE OR UPDATE | `talkx_campaigns` | `enforce_talkx_campaign_mutability` |  |
| guard_talkx_campaign_recurrence_series | BEFORE INSERT OR UPDATE | `talkx_campaigns` | `guard_talkx_campaign_recurrence_series` |  |
| message_reactions_normalize_author | BEFORE INSERT OR UPDATE | `message_reactions` | `message_reactions_normalize_author` |  |
| department_invitations_code_format_insert_trg | BEFORE INSERT | `department_invitations` | `enforce_department_invitations_code_format_on_insert` |  |
| trg_reject_repeated_conversation_closure_without_reopen | BEFORE INSERT | `conversation_closures` | `reject_repeated_conversation_closure_without_reopen` |  |
| talkx_segment_versions_trim | AFTER INSERT | `talkx_segment_versions` | `talkx_segment_versions_trim` |  |
| talkx_segments_usage_guard | BEFORE UPDATE OR DELETE | `talkx_segments` | `talkx_segment_block_in_use` |  |
| trg_prevent_call_contact_redirect | BEFORE UPDATE | `calls` | `prevent_call_contact_redirect` | `NEW.contact_id IS DISTINCT FROM OLD.contact_id` |
| team_receipts_fill_conversation_id_trig | BEFORE INSERT OR UPDATE | `team_message_receipts` | `team_receipts_fill_conversation_id` |  |
| trg_talkx_recipients_failed_at | BEFORE INSERT OR UPDATE OF STATUS | `talkx_recipients` | `trg_talkx_recipients_failed_at` |  |
| trg_conversation_events_default_performed_by | BEFORE INSERT | `conversation_events` | `conversation_events_default_performed_by` |  |
| trg_conversation_event_assign_performed_by | BEFORE INSERT | `conversation_events` | `conversation_event_assign_performed_by` |  |
| message_pins_force_contact_id | BEFORE INSERT OR UPDATE | `message_pins` | `message_pins_force_contact_id` |  |
| sla_alert_preferences_set_updated_at | BEFORE UPDATE | `sla_alert_preferences` | `update_updated_at_column` |  |
| queues_prevent_overflow_cycle | BEFORE INSERT OR UPDATE OF OVERFLOW_QUEUE_ID | `queues` | `queues_prevent_overflow_cycle` |  |
| queue_overflow_rewrite | AFTER INSERT OR UPDATE OF QUEUE_ID | `contacts` | `queue_overflow_rewrite` |  |
| trg_task_rearm_on_remind_change | BEFORE UPDATE OF REMIND_AT | `conversation_tasks` | `conversation_task_rearm_on_remind_change` | `NEW.remind_at IS DISTINCT FROM OLD.remind_at` |
| prevent_can_download_escalation | BEFORE UPDATE | `profiles` | `prevent_can_download_escalation` |  |
| set_email_signatures_updated_at | BEFORE UPDATE | `email_signatures` | `update_updated_at_column` |  |
| trg_audit_contact_block_change | AFTER UPDATE OF BLOCKED_AT | `contacts` | `audit_contact_block_change` |  |
| set_connection_alert_preferences_updated_at | BEFORE UPDATE | `connection_alert_preferences` | `update_updated_at_column` |  |
| trg_conversation_reopen_on_inbound | AFTER INSERT | `messages` | `handle_inbound_message_reopen` | `new.sender = 'contact' and new.contact_id is not null and new.is_deleted is not true` |
| trg_voip_profile_credentials_updated_at | BEFORE UPDATE | `voip_profile_credentials` | `update_updated_at_column` |  |
| guard_contact_purchase_identity_insert | BEFORE INSERT | `contact_purchases` | `guard_contact_purchase_identity` |  |
| audit_queues_config | AFTER INSERT OR UPDATE OR DELETE | `queues` | `audit_operational_config` |  |
| audit_queue_members_config | AFTER INSERT OR UPDATE OR DELETE | `queue_members` | `audit_operational_config` |  |
| audit_connection_queues_config | AFTER INSERT OR UPDATE OR DELETE | `whatsapp_connection_queues` | `audit_operational_config` |  |
| audit_rate_limit_configs_config | AFTER INSERT OR UPDATE OR DELETE | `rate_limit_configs` | `audit_operational_config` |  |
| trg_contacts_consent_status_guard | BEFORE UPDATE OF CONSENT_STATUS | `contacts` | `enforce_contacts_consent_status_guard` |  |
| trg_messages_stamp_transcribed_at | BEFORE UPDATE | `messages` | `stamp_message_transcribed_at` |  |
| whisper_messages_valida_audio_path | BEFORE INSERT OR UPDATE OF AUDIO_PATH | `whisper_messages` | `whisper_messages_valida_audio_path` |  |
| enforce_saved_filters_inbox_limite_trigger | BEFORE INSERT OR UPDATE | `saved_filters` | `enforce_saved_filters_inbox_limite` |  |
| team_reactions_force_conversation_id_trig | BEFORE INSERT OR UPDATE | `team_message_reactions` | `team_reactions_force_conversation_id` |  |
| trg_copilot_sessions_updated_at | BEFORE UPDATE | `copilot_sessions` | `copilot_sessions_updated_at` |  |
| talkx_suppression_reasons_guard_trigger | BEFORE INSERT OR UPDATE | `talkx_suppression_reasons` | `talkx_suppression_reasons_guard` |  |
| trg_talkx_blacklist_reason_active | BEFORE INSERT OR UPDATE OF REASON_CODE | `talkx_blacklist` | `talkx_blacklist_reason_active_guard` |  |
| trg_talkx_blacklist_audit | BEFORE INSERT OR UPDATE | `talkx_blacklist` | `talkx_blacklist_audit_trigger` |  |
| trg_talkx_blacklist_no_delete | BEFORE DELETE | `talkx_blacklist` | `talkx_blacklist_no_delete` |  |
| trg_conversation_closures_force_author | BEFORE INSERT OR UPDATE OF CLOSED_BY | `conversation_closures` | `force_conversation_closure_author` |  |
| trg_contacts_conversation_status_rpc_only | BEFORE UPDATE OF CONVERSATION_STATUS | `contacts` | `guard_conversation_status_direct_update` | `OLD.conversation_status IS DISTINCT FROM NEW.conversation_status` |
| trg_copilot_tick_on_contact_message | AFTER INSERT | `messages` | `enqueue_copilot_tick_on_contact_message` | `NEW.sender = 'contact'` |
| trg_guard_talkx_template_delete | BEFORE DELETE | `talkx_templates` | `guard_talkx_template_delete` |  |
| talkx_contact_attr_mirror_ins | AFTER INSERT | `contacts` | `talkx_sync_contact_attribute_mirror` |  |
| talkx_seller_name_on_profile_upd | AFTER UPDATE OF NAME | `profiles` | `talkx_sync_seller_name_on_profile` |  |
| trg_scheduled_report_configs_owner | BEFORE INSERT OR UPDATE OF CREATED_BY | `scheduled_report_configs` | `scheduled_report_configs_set_owner` |  |
| goals_configurations_historico | AFTER INSERT OR UPDATE | `goals_configurations` | `goals_configurations_historico` |  |
| trg_run_automations_on_inbound | AFTER INSERT | `messages` | `trg_run_automations_on_inbound` |  |
| trg_run_automations_on_tag_added | AFTER UPDATE OF TAGS | `contacts` | `trg_run_automations_on_tag_added` |  |
| trg_enroll_followup_on_close | AFTER INSERT | `conversation_closures` | `trg_enroll_followup_on_close` |  |
| trg_enqueue_csat_on_closure | AFTER INSERT | `conversation_closures` | `fn_enqueue_csat_on_closure` |  |
| trg_playbooks_entity_versions | AFTER INSERT OR UPDATE OR DELETE | `playbooks` | `entity_versions_snapshot` |  |
| trg_sla_desfecho_resolucao | AFTER UPDATE OF CONVERSATION_STATUS | `contacts` | `trg_sla_desfecho_resolucao` |  |
| trg_messages_pausa_bot_humano | AFTER INSERT | `messages` | `messages_pausa_bot_quando_humano_responde` | `NEW.sender = 'agent' AND NEW.agent_id IS NOT NULL AND NEW.contact_id IS NOT NULL` |
| trg_cliente_respondeu_outbox | AFTER INSERT | `messages` | `cliente_respondeu_outbox_enfileirar` |  |
| evento_inbox_colaborador | AFTER INSERT | `evento_inbox` | `evento_inbox_efeito_colaborador` |  |
| trg_zapp_publica_sinalizou_fechamento | BEFORE UPDATE | `contacts` | `zapp_publicar_sinalizou_fechamento` | `new.conversation_status = 'resolved' and old.conversation_status is distinct from 'resolved'` |
| trg_zapp_limpa_sinal_ao_reabrir | BEFORE UPDATE | `contacts` | `zapp_limpar_sinal_ao_reabrir` | `old.conversation_status = 'resolved' and new.conversation_status is distinct from 'resolved'` |
| evento_inbox_pedido_formalizado | AFTER INSERT | `evento_inbox` | `evento_inbox_efeito_pedido_formalizado` |  |
| trg_perfil_alteracao_pela_tabela | BEFORE UPDATE | `profiles` | `perfil_alteracao_pela_tabela` |  |
| copilot_sessions_protege_dono_trig | BEFORE INSERT OR UPDATE | `copilot_sessions` | `copilot_sessions_protege_dono` |  |
| copilot_sessao_segue_atendente_trig | AFTER UPDATE OF ASSIGNED_TO | `contacts` | `copilot_sessao_segue_atendente` | `NEW.assigned_to IS DISTINCT FROM OLD.assigned_to` |
| trg_confere_endereco_de_anexo | BEFORE INSERT | `messages` | `confere_endereco_de_anexo` | `NEW.sender = 'agent' AND NEW.media_url IS NOT NULL` |
| mensagens_historico_sem_truncate | BEFORE TRUNCATE | `mensagens_historico` | `historico_nao_se_apaga` |  |
| historico_conversas_protegida | BEFORE DELETE | `historico_conversas` | `historico_nao_se_apaga` |  |
| historico_arquivos_protegida | BEFORE DELETE | `historico_arquivos` | `historico_nao_se_apaga` |  |
| tarefas_antes_de_gravar | BEFORE INSERT OR UPDATE | `tarefas` | `tarefas_antes_de_gravar` |  |
| tarefas_registrar_evento | AFTER INSERT OR UPDATE | `tarefas` | `tarefas_registrar_evento` |  |
| tarefas_conferir_checklist | BEFORE UPDATE | `tarefas` | `tarefas_conferir_checklist` |  |
| tarefas_conferir_fechamento | BEFORE INSERT OR UPDATE | `tarefas` | `tarefas_conferir_fechamento` |  |
| tarefas_conferir_coluna | BEFORE INSERT OR UPDATE | `tarefas` | `tarefas_conferir_coluna` |  |
| tarefas_robo_antes_de_gravar | BEFORE INSERT OR UPDATE | `tarefa_robos` | `tarefas_robo_antes_de_gravar` |  |
| tarefas_robo_guardar_versao | AFTER INSERT OR UPDATE | `tarefa_robos` | `tarefas_robo_guardar_versao` |  |
| tarefas_robos_disparar | AFTER INSERT OR UPDATE | `tarefas` | `tarefas_robos_disparar` |  |
| tarefas_robos_disparar_comentario | AFTER INSERT | `tarefa_comentarios` | `tarefas_robos_disparar_comentario` |  |
| update_queues_updated_at | BEFORE UPDATE | `queues` | `update_updated_at_column` |  |
| update_rate_limit_configs_updated_at | BEFORE UPDATE | `rate_limit_configs` | `update_updated_at_column` |  |
| update_messages_updated_at | BEFORE UPDATE | `messages` | `update_updated_at_column` |  |
| sanitize_reset_request_trigger | BEFORE INSERT | `password_reset_requests` | `sanitize_reset_request` |  |
| trg_rate_limit_reset | BEFORE INSERT | `password_reset_requests` | `rate_limit_reset_requests` |  |

Erros lançados por funções SQL (`RAISE EXCEPTION` = regra de negócio no banco):

| Função | Mensagem | Origem |
|---|---|---|
| `get_channel_credentials_safe` | Access denied: admin role required | `supabase/migrations/20260404173531_a535b696-2e46-42d5-84bb-9ee0ed43fa83.sql` |
| `protect_reset_token` | Cannot modify reset_token via client | `supabase/migrations/20260411111338_3f9f51ba-865c-498d-92f2-dfa981aae78e.sql` |
| `fn_toggle_user_meme_favorite` | Not authenticated | `supabase/migrations/20260619191426_101f55ed-e160-462e-9c33-a7f8f2dae8cf.sql` |
| `fn_send_audio_meme` | Not authenticated | `supabase/migrations/20260619191426_101f55ed-e160-462e-9c33-a7f8f2dae8cf.sql` |
| `fn_send_audio_meme` | Meme not found | `supabase/migrations/20260619191426_101f55ed-e160-462e-9c33-a7f8f2dae8cf.sql` |
| `decrypt_gmail_token` | gmail_encryption_key ausente no vault; decrypt_gmail_token abortado | `supabase/migrations/20260903180000_fix_gmail_pgcrypto_schema.sql` |
| `encrypt_gmail_token` | gmail_encryption_key ausente no vault; encrypt_gmail_token abortado | `supabase/migrations/20260903180000_fix_gmail_pgcrypto_schema.sql` |
| `mark_first_response` | nao autorizado para o contato % | `supabase/migrations/20260903225000_sla_first_response_v2.sql` |
| `get_identity_matrix` | Access denied: admin or supervisor role required | `supabase/migrations/20260904320000_fix_critical_security_functions.sql` |
| `complete_crm_sync_outbox` | crm_sync_outbox_lease_lost | `supabase/migrations/20260908220000_harden_crm_sync_outbox_leases.sql` |
| `upsert_crm_contact_link_guarded` | insufficient_privilege | `supabase/migrations/20260909120000_validate_crm_outbox_acl_and_atomic_merge.sql` |
| `upsert_crm_contact_link_guarded` | invalid_crm_link | `supabase/migrations/20260909120000_validate_crm_outbox_acl_and_atomic_merge.sql` |
| `upsert_crm_contact_link_guarded` | contact_not_found | `supabase/migrations/20260909120000_validate_crm_outbox_acl_and_atomic_merge.sql` |
| `upsert_crm_contact_link_guarded` | crm_contact_link_conflict | `supabase/migrations/20260909120000_validate_crm_outbox_acl_and_atomic_merge.sql` |
| `upsert_crm_contact_link_guarded` | crm_contact_link_conflict | `supabase/migrations/20260909120000_validate_crm_outbox_acl_and_atomic_merge.sql` |
| `cleanup_crm_sync_outbox` | insufficient_privilege | `supabase/migrations/20260909120000_validate_crm_outbox_acl_and_atomic_merge.sql` |
| `validate_talkx_template_input` | invalid_talkx_template | `supabase/migrations/20260909210000_canonicalize_talkx_template_history.sql` |
| `increment_talkx_template_use` | authentication_required | `supabase/migrations/20260909210000_canonicalize_talkx_template_history.sql` |
| `increment_talkx_template_use` | talkx_template_not_found | `supabase/migrations/20260909210000_canonicalize_talkx_template_history.sql` |
| `guard_talkx_template_version_immutable` | talkx_template_history_requires_authorized_rpc | `supabase/migrations/20260909210000_canonicalize_talkx_template_history.sql` |
| `guard_conversation_closure_request_id` | closure_request_id_internal_field_forbidden | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `guard_conversation_event_closure_id` | event_closure_id_internal_field_forbidden | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `complete_outbound_message` | service_role_required | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `complete_outbound_message` | invalid_delivery_completion | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `complete_outbound_message` | outbound_message_not_found | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `complete_outbound_message` | outbound_delivery_claim_conflict | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `fail_outbound_message` | service_role_required | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `fail_outbound_message` | invalid_delivery_failure | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `fail_outbound_message` | outbound_message_not_found | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `fail_outbound_message` | outbound_delivery_claim_conflict | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `close_conversation_atomic` | authentication_required | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `close_conversation_atomic` | invalid_conversation_closure | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `close_conversation_atomic` | contact_not_authorized | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `close_conversation_atomic` | contact_not_authorized | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `close_conversation_atomic` | contact_not_found | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `close_conversation_atomic` | active_profile_not_found | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `close_conversation_atomic` | contact_not_authorized | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `close_conversation_atomic` | closure_request_id_reused_with_different_payload | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `close_conversation_atomic` | closure_event_invariant_broken | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `close_conversation_atomic` | invalid_transition % -> resolved | `supabase/migrations/20260909220000_add_message_delivery_and_atomic_closure_rpcs.sql` |
| `talkx_recipient_is_suppressed` | service_role_required | `supabase/migrations/20260912110000_harden_talkx_delivery_receipts.sql` |
| `release_talkx_recipient_claim` | service_role_required | `supabase/migrations/20260912110000_harden_talkx_delivery_receipts.sql` |
| `release_talkx_recipient_claim` | invalid_talkx_delivery_claim_release | `supabase/migrations/20260912110000_harden_talkx_delivery_receipts.sql` |
| `mark_talkx_recipient_dispatch_started` | service_role_required | `supabase/migrations/20260912110000_harden_talkx_delivery_receipts.sql` |
| `mark_talkx_recipient_dispatch_started` | invalid_talkx_provider_dispatch | `supabase/migrations/20260912110000_harden_talkx_delivery_receipts.sql` |
| `mark_talkx_recipient_dispatch_started` | talkx_delivery_claim_conflict | `supabase/migrations/20260912110000_harden_talkx_delivery_receipts.sql` |
| `reschedule_talkx_recipient` | service_role_required | `supabase/migrations/20260916210000_talkx_e91_resilience.sql` |
| `reschedule_talkx_recipient` | talkx_delivery_claim_conflict | `supabase/migrations/20260916210000_talkx_e91_resilience.sql` |
| `persist_sentiment_alert` | sentiment alert details do not match analysis | `supabase/migrations/20260922220000_atomic_call_and_sentiment_notifications.sql` |
| `persist_sentiment_alert` | sentiment notification title and message are required | `supabase/migrations/20260922220000_atomic_call_and_sentiment_notifications.sql` |
| `persist_sentiment_alert` | sentiment audit identity conflict | `supabase/migrations/20260922220000_atomic_call_and_sentiment_notifications.sql` |
| `persist_sentiment_alert` | sentiment notification identity conflict | `supabase/migrations/20260922220000_atomic_call_and_sentiment_notifications.sql` |
| `get_instance_token` | service_role_required | `supabase/migrations/20260925190000_whatsapp_connections_instance_token_vault.sql` |
| `set_instance_token` | service_role_required | `supabase/migrations/20260925190000_whatsapp_connections_instance_token_vault.sql` |
| `set_instance_token` | invalid_instance_token | `supabase/migrations/20260925190000_whatsapp_connections_instance_token_vault.sql` |
| `mark_multiplix_recipient_dispatch_started` | service_role_required | `supabase/migrations/20260926180000_multiplix_send_engine.sql` |
| `mark_multiplix_recipient_dispatch_started` | invalid_multiplix_provider_dispatch | `supabase/migrations/20260926180000_multiplix_send_engine.sql` |
| `mark_multiplix_recipient_dispatch_started` | multiplix_delivery_claim_conflict | `supabase/migrations/20260926180000_multiplix_send_engine.sql` |
| `persist_multiplix_recipient_message_snapshot` | service_role_required | `supabase/migrations/20260926180000_multiplix_send_engine.sql` |
| `persist_multiplix_recipient_message_snapshot` | invalid_multiplix_recipient_message_snapshot | `supabase/migrations/20260926180000_multiplix_send_engine.sql` |
| `persist_multiplix_recipient_message_snapshot` | multiplix_delivery_claim_conflict | `supabase/migrations/20260926180000_multiplix_send_engine.sql` |
| `complete_multiplix_recipient` | service_role_required | `supabase/migrations/20260926180000_multiplix_send_engine.sql` |
| `complete_multiplix_recipient` | invalid_multiplix_delivery_completion | `supabase/migrations/20260926180000_multiplix_send_engine.sql` |
| `complete_multiplix_recipient` | multiplix_delivery_claim_conflict | `supabase/migrations/20260926180000_multiplix_send_engine.sql` |
| `release_multiplix_recipient_claim` | service_role_required | `supabase/migrations/20260926180000_multiplix_send_engine.sql` |
| `release_multiplix_recipient_claim` | invalid_multiplix_delivery_claim_release | `supabase/migrations/20260926180000_multiplix_send_engine.sql` |
| `reschedule_multiplix_recipient` | service_role_required | `supabase/migrations/20260926180000_multiplix_send_engine.sql` |
| `reschedule_multiplix_recipient` | multiplix_delivery_claim_conflict | `supabase/migrations/20260926180000_multiplix_send_engine.sql` |
| `record_multiplix_recipient_delivered` | service_role_required | `supabase/migrations/20260926430000_multiplix_delivery_receipts.sql` |
| `record_multiplix_recipient_delivered` | invalid_multiplix_delivery_ack | `supabase/migrations/20260926430000_multiplix_delivery_receipts.sql` |
| `upsert_my_call` | perfil nao encontrado para o usuario autenticado | `supabase/migrations/20260926800000_calls_telefonia_v2.sql` |
| `upsert_my_call` | direcao invalida | `supabase/migrations/20260926800000_calls_telefonia_v2.sql` |
| `upsert_my_call` | chamada pertence a outro agente | `supabase/migrations/20260926800000_calls_telefonia_v2.sql` |
| `set_call_agent_notes` | perfil nao encontrado para o usuario autenticado | `supabase/migrations/20260927100000_fix_set_call_agent_notes_null_owner.sql` |
| `set_call_agent_notes` | chamada nao encontrada | `supabase/migrations/20260927100000_fix_set_call_agent_notes_null_owner.sql` |
| `set_call_agent_notes` | not allowed | `supabase/migrations/20260927100000_fix_set_call_agent_notes_null_owner.sql` |
| `grant_agent_achievement` | permission denied | `supabase/migrations/20260928110000_fix_grant_agent_achievement_conflict_target.sql` |
| `grant_agent_achievement` | p_xp_reward cannot be negative, got % | `supabase/migrations/20260928110000_fix_grant_agent_achievement_conflict_target.sql` |
| `grant_agent_achievement` | p_xp_reward exceeds single-call maximum of 500, got % | `supabase/migrations/20260928110000_fix_grant_agent_achievement_conflict_target.sql` |
| `grant_agent_achievement` | achievement type % requires service_role or admin privileges | `supabase/migrations/20260928110000_fix_grant_agent_achievement_conflict_target.sql` |
| `claim_multiplix_recipient` | service_role_required | `supabase/migrations/20260929600000_multiplix_send_engine_fixes.sql` |
| `claim_multiplix_recipient` | invalid_multiplix_delivery_claim | `supabase/migrations/20260929600000_multiplix_send_engine_fixes.sql` |
| `sweep_multiplix_stuck_recipients` | service_role_required | `supabase/migrations/20260929600000_multiplix_send_engine_fixes.sql` |
| `sweep_multiplix_stuck_recipients` | invalid_multiplix_sweep_limit | `supabase/migrations/20260929600000_multiplix_send_engine_fixes.sql` |
| `require_contact_global_admin` | authentication_required | `supabase/migrations/20260930090000_harden_status_and_wa_tag_rpc_authorization.sql` |
| `require_contact_global_admin` | admin_required | `supabase/migrations/20260930090000_harden_status_and_wa_tag_rpc_authorization.sql` |
| `add_wa_tag_if_not_exists` | permission denied | `supabase/migrations/20260930090000_harden_status_and_wa_tag_rpc_authorization.sql` |
| `remove_wa_tag_by_prefix` | permission denied | `supabase/migrations/20260930090000_harden_status_and_wa_tag_rpc_authorization.sql` |
| `notify_due_tasks` | service_role_required | `supabase/migrations/20260930141000_harden_notify_due_tasks_rpc_authorization.sql` |
| `toggle_team_reaction` | not_authenticated | `supabase/migrations/20260930260000_team_reaction_membership_guard.sql` |
| `toggle_team_reaction` | not_member | `supabase/migrations/20260930260000_team_reaction_membership_guard.sql` |
| `enforce_multiplix_dispatch_mutability` | multiplix_guard_auth_role_undefined | `supabase/migrations/20260930300000_multiplix_guards_fail_closed.sql` |
| `enforce_multiplix_dispatch_mutability` | multiplix_dispatch_insert_must_be_draft | `supabase/migrations/20260930300000_multiplix_guards_fail_closed.sql` |
| `enforce_multiplix_dispatch_mutability` | multiplix_delivery_state_managed_by_worker | `supabase/migrations/20260930300000_multiplix_guards_fail_closed.sql` |
| `enforce_multiplix_dispatch_mutability` | multiplix_dispatch_delete_denied | `supabase/migrations/20260930300000_multiplix_guards_fail_closed.sql` |
| `enforce_multiplix_dispatch_mutability` | multiplix_dispatch_owner_immutable | `supabase/migrations/20260930300000_multiplix_guards_fail_closed.sql` |
| `enforce_multiplix_dispatch_mutability` | multiplix_dispatch_transition_denied | `supabase/migrations/20260930300000_multiplix_guards_fail_closed.sql` |
| `enforce_multiplix_dispatch_mutability` | multiplix_dispatch_content_locked | `supabase/migrations/20260930300000_multiplix_guards_fail_closed.sql` |
| `enforce_multiplix_dispatch_mutability` | multiplix_dispatch_schedule_locked | `supabase/migrations/20260930300000_multiplix_guards_fail_closed.sql` |
| `enforce_multiplix_dispatch_mutability` | multiplix_delivery_state_managed_by_worker | `supabase/migrations/20260930300000_multiplix_guards_fail_closed.sql` |
| `enforce_multiplix_recipient_mutability` | multiplix_guard_auth_role_undefined | `supabase/migrations/20260930300000_multiplix_guards_fail_closed.sql` |
| `enforce_multiplix_recipient_mutability` | multiplix_recipient_update_denied | `supabase/migrations/20260930300000_multiplix_guards_fail_closed.sql` |
| `enforce_multiplix_recipient_mutability` | multiplix_recipient_%_requires_draft | `supabase/migrations/20260930300000_multiplix_guards_fail_closed.sql` |
| `talk_me_claim` | authentication_required | `supabase/migrations/20260930310000_harden_talk_me_authorization_and_groups.sql` |
| `talk_me_claim` | talk_me_unavailable | `supabase/migrations/20260930310000_harden_talk_me_authorization_and_groups.sql` |
| `talk_me_claim` | talk_me_unavailable | `supabase/migrations/20260930310000_harden_talk_me_authorization_and_groups.sql` |
| `talk_me_claim` | talk_me_unavailable | `supabase/migrations/20260930310000_harden_talk_me_authorization_and_groups.sql` |
| `talk_me_claim` | talk_me_unavailable | `supabase/migrations/20260930310000_harden_talk_me_authorization_and_groups.sql` |
| `enforce_talkx_recipient_snapshot_mutability` | talkx_guard_auth_role_undefined | `supabase/migrations/20260930420000_talkx_guards_fail_closed.sql` |
| `enforce_talkx_recipient_snapshot_mutability` | talkx_recipient_snapshot_required | `supabase/migrations/20260930420000_talkx_guards_fail_closed.sql` |
| `apply_zapp_cron_secrets_l5` | cron_secret_l5: connection_health_check_cron_secret ausente ou fora do formato (esperado 32 bytes em hex = 64 caracteres) | `supabase/migrations/20260930430000_cron_sem_dml_direto_v2.sql` |
| `apply_zapp_cron_secrets_l5` | cron_secret_l5: avatars_refresh_cron_secret ausente ou fora do formato (esperado 32 bytes em hex = 64 caracteres) | `supabase/migrations/20260930430000_cron_sem_dml_direto_v2.sql` |
| `apply_zapp_cron_secrets_l5` | cron_secret_l5: existe job (connection-health-check/avatars-refresh) de outro dono: % | `supabase/migrations/20260930430000_cron_sem_dml_direto_v2.sql` |
| `resolve_contact_guard_actor` | invalid_auth_context | `supabase/migrations/20260930460000_harden_talk_me_client_table_privileges.sql` |
| `resolve_contact_guard_actor` | authentication_required | `supabase/migrations/20260930460000_harden_talk_me_client_table_privileges.sql` |
| `prevent_contact_queue_hijack` | Sem permissao para mover contato para esta fila | `supabase/migrations/20260930460000_harden_talk_me_client_table_privileges.sql` |
| `prevent_contact_assignee_hijack` | Sem permissao para atribuir contato a este agente | `supabase/migrations/20260930460000_harden_talk_me_client_table_privileges.sql` |
| `prevent_contact_assignee_hijack` | Sem permissao para atribuir contato a este agente | `supabase/migrations/20260930460000_harden_talk_me_client_table_privileges.sql` |
| `mark_team_conversation_read` | not_authenticated | `supabase/migrations/20260930470000_team_receipts_membership_guard.sql` |
| `mark_team_conversation_read` | not_member | `supabase/migrations/20260930470000_team_receipts_membership_guard.sql` |
| `talkx_campaign_report` | talkx_campaign_report: campanha % nao encontrada ou inacessivel | `supabase/migrations/20260930680000_talkx_v17_read_at.sql` |
| `talkx_campaign_report` | talkx_campaign_report: campanha % nao encontrada ou inacessivel | `supabase/migrations/20260930680000_talkx_v17_read_at.sql` |
| `multiplix_create_draft` | service_role_required | `supabase/migrations/20261001211230_f31_multiplix_dispatch_recipient_columns.sql` |
| `multiplix_create_draft` | multiplix_draft_name_required | `supabase/migrations/20261001211230_f31_multiplix_dispatch_recipient_columns.sql` |
| `multiplix_create_draft` | multiplix_draft_template_required | `supabase/migrations/20261001211230_f31_multiplix_dispatch_recipient_columns.sql` |
| `multiplix_create_draft` | multiplix_draft_request_identity_required | `supabase/migrations/20261001211230_f31_multiplix_dispatch_recipient_columns.sql` |
| `multiplix_create_draft` | multiplix_draft_owner_not_found | `supabase/migrations/20261001211230_f31_multiplix_dispatch_recipient_columns.sql` |
| `multiplix_create_draft` | multiplix_draft_schedule_must_be_future | `supabase/migrations/20261001211230_f31_multiplix_dispatch_recipient_columns.sql` |
| `multiplix_create_draft` | multiplix_draft_recipients_required | `supabase/migrations/20261001211230_f31_multiplix_dispatch_recipient_columns.sql` |
| `multiplix_create_draft` | multiplix_draft_no_eligible_recipients | `supabase/migrations/20261001211230_f31_multiplix_dispatch_recipient_columns.sql` |
| `multiplix_create_draft` | multiplix_over_recipient_limit: % acima do teto de % (confirme explicitamente) | `supabase/migrations/20261001211230_f31_multiplix_dispatch_recipient_columns.sql` |
| `claim_multiplix_item` | service_role_required | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `claim_multiplix_item` | invalid_multiplix_delivery_claim | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `mark_multiplix_item_dispatch_started` | service_role_required | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `mark_multiplix_item_dispatch_started` | invalid_multiplix_provider_dispatch | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `mark_multiplix_item_dispatch_started` | multiplix_delivery_claim_conflict | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `persist_multiplix_item_message_snapshot` | service_role_required | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `persist_multiplix_item_message_snapshot` | invalid_multiplix_item_message_snapshot | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `persist_multiplix_item_message_snapshot` | multiplix_delivery_claim_conflict | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `record_multiplix_item_sent` | service_role_required | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `record_multiplix_item_sent` | invalid_multiplix_delivery_receipt | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `record_multiplix_item_sent` | multiplix_provider_receipt_already_recorded | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `record_multiplix_item_sent` | multiplix_delivery_claim_conflict | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `complete_multiplix_item` | service_role_required | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `complete_multiplix_item` | invalid_multiplix_delivery_completion | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `complete_multiplix_item` | multiplix_delivery_claim_conflict | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `release_multiplix_item_claim` | service_role_required | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `release_multiplix_item_claim` | invalid_multiplix_delivery_claim_release | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `reschedule_multiplix_item` | service_role_required | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `reschedule_multiplix_item` | multiplix_delivery_claim_conflict | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `sweep_multiplix_stuck_items` | service_role_required | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `sweep_multiplix_stuck_items` | invalid_multiplix_sweep_limit | `supabase/migrations/20261001231230_f32b_multiplix_item_queue_rpcs.sql` |
| `reorder_multiplix_blocks` | service_role_required | `supabase/migrations/20261001241230_f33_multiplix_blocks_content.sql` |
| `reorder_multiplix_blocks` | invalid_multiplix_block_reorder | `supabase/migrations/20261001241230_f33_multiplix_blocks_content.sql` |
| `reorder_multiplix_blocks` | multiplix_block_reorder_null_id | `supabase/migrations/20261001241230_f33_multiplix_blocks_content.sql` |
| `reorder_multiplix_blocks` | multiplix_block_reorder_duplicate_ids | `supabase/migrations/20261001241230_f33_multiplix_blocks_content.sql` |
| `reorder_multiplix_blocks` | multiplix_block_reorder_set_mismatch | `supabase/migrations/20261001241230_f33_multiplix_blocks_content.sql` |
| `reorder_multiplix_blocks` | multiplix_block_reorder_foreign_block | `supabase/migrations/20261001241230_f33_multiplix_blocks_content.sql` |
| `reorder_multiplix_blocks` | multiplix_block_reorder_range_overflow | `supabase/migrations/20261001241230_f33_multiplix_blocks_content.sql` |
| `guard_multiplix_event_immutable` | multiplix_event_delete_denied | `supabase/migrations/20261001251230_f34_multiplix_events_append_only.sql` |
| `guard_multiplix_event_immutable` | multiplix_event_immutable | `supabase/migrations/20261001251230_f34_multiplix_events_append_only.sql` |
| `multiplix_audiences_validate_shared_roles` | multiplix_audiences.shared_with_roles: papel "%" fora do catalogo app_role. Validos: % | `supabase/migrations/20261001261230_f35_multiplix_audiences.sql` |
| `claim_talkx_campaign_worker` | service_role_required | `supabase/migrations/20261001311230_talkx_campaign_worker_lease.sql` |
| `claim_talkx_campaign_worker` | invalid_talkx_campaign_claim | `supabase/migrations/20261001311230_talkx_campaign_worker_lease.sql` |
| `release_talkx_campaign_worker` | service_role_required | `supabase/migrations/20261001311230_talkx_campaign_worker_lease.sql` |
| `release_talkx_campaign_worker` | invalid_talkx_campaign_release | `supabase/migrations/20261001311230_talkx_campaign_worker_lease.sql` |
| `sweep_talkx_stuck_recipients` | service_role_required | `supabase/migrations/20261001391230_talkx_engine_tick.sql` |
| `sweep_talkx_stuck_recipients` | invalid_talkx_sweep_limit | `supabase/migrations/20261001391230_talkx_engine_tick.sql` |
| `kick_talkx_campaign` | service_role_required | `supabase/migrations/20261001391230_talkx_engine_tick.sql` |
| `kick_talkx_campaign` | invalid_talkx_campaign_id | `supabase/migrations/20261001391230_talkx_engine_tick.sql` |
| `ai_budget_reserve` | ai_budget_reserve: p_idempotency_key obrigatorio | `supabase/migrations/20261002361230_ia043_ia044_rate_limit_e_orcamento.sql` |
| `ai_budget_reserve` | ai_budget_reserve: p_function_name obrigatorio | `supabase/migrations/20261002361230_ia043_ia044_rate_limit_e_orcamento.sql` |
| `ai_budget_reserve` | ai_budget_reserve: p_estimated_tokens invalido | `supabase/migrations/20261002361230_ia043_ia044_rate_limit_e_orcamento.sql` |
| `ai_budget_reserve` | ai_budget_reserve: p_limit_tokens invalido | `supabase/migrations/20261002361230_ia043_ia044_rate_limit_e_orcamento.sql` |
| `ai_budget_reserve` | ai_budget_reserve: p_ttl_ms invalido | `supabase/migrations/20261002361230_ia043_ia044_rate_limit_e_orcamento.sql` |
| `enqueue_ai_job` | service_role_required | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql` |
| `enqueue_ai_job` | invalid_ai_job_idempotency_key | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql` |
| `enqueue_ai_job` | invalid_ai_job_kind | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql` |
| `enqueue_ai_job` | invalid_ai_job_function_name | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql` |
| `enqueue_ai_job` | invalid_ai_job_priority | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql` |
| `enqueue_ai_job` | invalid_ai_job_max_attempts | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql` |
| `heartbeat_ai_job` | service_role_required | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql` |
| `heartbeat_ai_job` | invalid_ai_job_heartbeat | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql` |
| `heartbeat_ai_job` | invalid_ai_job_lease | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql` |
| `finish_ai_job` | service_role_required | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql` |
| `finish_ai_job` | invalid_ai_job_finish | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql` |
| `finish_ai_job` | invalid_ai_job_status | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql` |
| `finish_ai_job` | invalid_ai_job_transition | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql` |
| `cancel_ai_job` | service_role_required | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql` |
| `cancel_ai_job` | invalid_ai_job_cancel | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql` |
| `replace_talkx_draft_recipients` | authentication_required | `supabase/migrations/20261002421230_talkx_audience_snapshot.sql` |
| `replace_talkx_draft_recipients` | invalid_talkx_recipient_snapshot | `supabase/migrations/20261002421230_talkx_audience_snapshot.sql` |
| `replace_talkx_draft_recipients` | invalid_talkx_recipient_id | `supabase/migrations/20261002421230_talkx_audience_snapshot.sql` |
| `replace_talkx_draft_recipients` | active_profile_not_found | `supabase/migrations/20261002421230_talkx_audience_snapshot.sql` |
| `replace_talkx_draft_recipients` | talkx_campaign_role_required | `supabase/migrations/20261002421230_talkx_audience_snapshot.sql` |
| `replace_talkx_draft_recipients` | talkx_campaign_not_authorized | `supabase/migrations/20261002421230_talkx_audience_snapshot.sql` |
| `replace_talkx_draft_recipients` | talkx_recipients_locked | `supabase/migrations/20261002421230_talkx_audience_snapshot.sql` |
| `replace_talkx_draft_recipients` | talkx_recipient_not_authorized | `supabase/migrations/20261002421230_talkx_audience_snapshot.sql` |
| `replace_talkx_draft_recipients` | talkx_recipient_not_eligible | `supabase/migrations/20261002421230_talkx_audience_snapshot.sql` |
| `record_incoming_call_event` | invalid incoming call status | `supabase/migrations/20261002531230_t26_record_incoming_call_event_direction.sql` |
| `record_incoming_call_event` | provider event id exceeds 200 characters | `supabase/migrations/20261002531230_t26_record_incoming_call_event_direction.sql` |
| `record_incoming_call_event` | only ringing calls can create notifications | `supabase/migrations/20261002531230_t26_record_incoming_call_event_direction.sql` |
| `record_incoming_call_event` | incoming call contact not found | `supabase/migrations/20261002531230_t26_record_incoming_call_event_direction.sql` |
| `record_incoming_call_event` | incoming call connection does not match contact | `supabase/migrations/20261002531230_t26_record_incoming_call_event_direction.sql` |
| `record_incoming_call_event` | incoming call notification identity conflict | `supabase/migrations/20261002531230_t26_record_incoming_call_event_direction.sql` |
| `record_multiplix_item_delivered` | service_role_required | `supabase/migrations/20261002561230_f58_reconcile_item_receipts.sql` |
| `record_multiplix_item_delivered` | invalid_multiplix_delivery_ack | `supabase/migrations/20261002561230_f58_reconcile_item_receipts.sql` |
| `record_multiplix_item_delivered` | invalid_multiplix_delivery_event | `supabase/migrations/20261002561230_f58_reconcile_item_receipts.sql` |
| `list_multiplix_claimable_items` | service_role_required | `supabase/migrations/20261002621230_f55_claimable_items_por_bloco.sql` |
| `list_multiplix_claimable_items` | invalid_multiplix_claimable_list | `supabase/migrations/20261002621230_f55_claimable_items_por_bloco.sql` |
| `heartbeat_multiplix_item` | service_role_required | `supabase/migrations/20261002621230_f55_claimable_items_por_bloco.sql` |
| `heartbeat_multiplix_item` | invalid_multiplix_item_heartbeat | `supabase/migrations/20261002621230_f55_claimable_items_por_bloco.sql` |
| `list_multiplix_dead_letters` | multiplix_dead_letters_forbidden | `supabase/migrations/20261002651230_f59_dead_letters_consultavel.sql` |
| `count_multiplix_dead_letters` | multiplix_dead_letters_forbidden | `supabase/migrations/20261002651230_f59_dead_letters_consultavel.sql` |
| `pause_dispatches_for_connection` | multiplix_connection_required | `supabase/migrations/20261002671230_f60_conexao_capacidades_e_risco.sql` |
| `register_multiplix_connection_failure` | multiplix_connection_required | `supabase/migrations/20261002671230_f60_conexao_capacidades_e_risco.sql` |
| `talkx_upsert_link` | talkx_link_not_authorized | `supabase/migrations/20261002691230_talkx_v4_x021_links_conversoes_investimento.sql` |
| `talkx_upsert_link` | talkx_link_campaign_not_found | `supabase/migrations/20261002691230_talkx_v4_x021_links_conversoes_investimento.sql` |
| `talkx_upsert_link` | talkx_link_campaign_not_editable | `supabase/migrations/20261002691230_talkx_v4_x021_links_conversoes_investimento.sql` |
| `talkx_upsert_link` | talkx_link_invalid_label | `supabase/migrations/20261002691230_talkx_v4_x021_links_conversoes_investimento.sql` |
| `talkx_upsert_link` | talkx_link_invalid_target | `supabase/migrations/20261002691230_talkx_v4_x021_links_conversoes_investimento.sql` |
| `talkx_upsert_link` | talkx_link_not_found | `supabase/migrations/20261002691230_talkx_v4_x021_links_conversoes_investimento.sql` |
| `talkx_delete_link` | talkx_link_not_authorized | `supabase/migrations/20261002691230_talkx_v4_x021_links_conversoes_investimento.sql` |
| `talkx_delete_link` | talkx_link_not_found | `supabase/migrations/20261002691230_talkx_v4_x021_links_conversoes_investimento.sql` |
| `talkx_delete_link` | talkx_link_campaign_not_editable | `supabase/migrations/20261002691230_talkx_v4_x021_links_conversoes_investimento.sql` |
| `talkx_delete_link` | talkx_link_has_clicks | `supabase/migrations/20261002691230_talkx_v4_x021_links_conversoes_investimento.sql` |
| `talkx_set_campaign_investment` | talkx_investment_not_authorized | `supabase/migrations/20261002691230_talkx_v4_x021_links_conversoes_investimento.sql` |
| `talkx_set_campaign_investment` | talkx_investment_negative | `supabase/migrations/20261002691230_talkx_v4_x021_links_conversoes_investimento.sql` |
| `talkx_set_campaign_investment` | talkx_investment_campaign_not_found | `supabase/migrations/20261002691230_talkx_v4_x021_links_conversoes_investimento.sql` |
| `link_email_crm_contact_guarded` | insufficient_privilege | `supabase/migrations/20261003151520_add_manual_email_crm_link_guard.sql` |
| `link_email_crm_contact_guarded` | invalid_crm_link | `supabase/migrations/20261003151520_add_manual_email_crm_link_guard.sql` |
| `link_email_crm_contact_guarded` | contact_not_found | `supabase/migrations/20261003151520_add_manual_email_crm_link_guard.sql` |
| `link_email_crm_contact_guarded` | crm_contact_link_conflict | `supabase/migrations/20261003151520_add_manual_email_crm_link_guard.sql` |
| `link_email_crm_contact_guarded` | crm_contact_link_conflict | `supabase/migrations/20261003151520_add_manual_email_crm_link_guard.sql` |
| `get_conversation_tab_counts` | contact is not visible to current user | `supabase/migrations/20261003162707_fix_conversation_tab_counts_files_total.sql` |
| `complete_talkx_campaign_if_drained` | service_role_required | `supabase/migrations/20261003172707_talkx_lifecycle_events_delta.sql` |
| `complete_talkx_campaign_if_drained` | invalid_talkx_campaign_id | `supabase/migrations/20261003172707_talkx_lifecycle_events_delta.sql` |
| `complete_talkx_campaign_if_drained` | talkx_campaign_not_found | `supabase/migrations/20261003172707_talkx_lifecycle_events_delta.sql` |
| `claim_talkx_recipient` | service_role_required | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `claim_talkx_recipient` | invalid_talkx_delivery_claim | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `complete_talkx_recipient` | service_role_required | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `complete_talkx_recipient` | invalid_talkx_delivery_completion | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `complete_talkx_recipient` | talkx_delivery_claim_conflict | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `log_talkx_campaign_checklist` | authentication_required | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `log_talkx_campaign_checklist` | active_profile_not_found | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `log_talkx_campaign_checklist` | invalid_talkx_checklist_payload | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `log_talkx_campaign_checklist` | invalid_talkx_checklist_payload | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `log_talkx_campaign_checklist` | invalid_talkx_checklist_payload | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `log_talkx_campaign_checklist` | talkx_campaign_not_found | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `log_talkx_campaign_checklist` | talkx_campaign_not_authorized | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `duplicate_talkx_campaign` | authentication_required | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `duplicate_talkx_campaign` | active_profile_not_found | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `duplicate_talkx_campaign` | talkx_campaign_role_required | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `duplicate_talkx_campaign` | talkx_campaign_not_found | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `duplicate_talkx_campaign` | talkx_campaign_not_found | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `duplicate_talkx_campaign` | talkx_campaign_not_authorized | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `delete_talkx_campaign` | authentication_required | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `delete_talkx_campaign` | active_profile_not_found | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `delete_talkx_campaign` | talkx_campaign_role_required | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `delete_talkx_campaign` | talkx_campaign_not_found | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `delete_talkx_campaign` | talkx_campaign_not_found | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `delete_talkx_campaign` | talkx_campaign_not_authorized | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `delete_talkx_campaign` | talkx_campaign_not_deletable | `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql` |
| `record_talkx_recipient_receipt` | service_role_required | `supabase/migrations/20261003212707_talkx_receipts_replies.sql` |
| `record_talkx_recipient_receipt` | invalid_talkx_delivery_ack | `supabase/migrations/20261003212707_talkx_receipts_replies.sql` |
| `record_talkx_recipient_receipt` | invalid_talkx_delivery_event | `supabase/migrations/20261003212707_talkx_receipts_replies.sql` |
| `talkx_campaign_reply_stats` | invalid_talkx_campaign | `supabase/migrations/20261003212707_talkx_receipts_replies.sql` |
| `talkx_campaign_reply_stats` | talkx_reply_stats_role_required | `supabase/migrations/20261003212707_talkx_receipts_replies.sql` |
| `add_agent_xp` | permission denied | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `add_agent_xp` | p_xp must be a positive integer, got % | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `add_agent_xp` | p_xp exceeds single-call maximum of 500, got % | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `cleanup_expired_challenges` | cleanup_expired_challenges: operacao restrita a service_role | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `cleanup_link_preview_cache` | cleanup_link_preview_cache: operacao restrita a service_role | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `clear_login_attempts` | clear_login_attempts: operacao nao autorizada para role=% email=% | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `get_team_inbox` | not_authenticated | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `increment_agent_messages` | permission denied | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `increment_agent_messages` | p_type must be ''sent'' or ''received'', got % | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `prevent_conversation_task_field_forgery` | Sem permissao para atribuir este contato a task | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `prevent_conversation_task_field_forgery` | Sem permissao para alterar responsavel ou criador da task | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `record_multiplix_recipient_sent` | service_role_required | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `record_multiplix_recipient_sent` | invalid_multiplix_delivery_receipt | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `record_multiplix_recipient_sent` | multiplix_provider_receipt_already_recorded | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `record_multiplix_recipient_sent` | multiplix_delivery_claim_conflict | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `search_team_messages` | not_authenticated | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `search_team_messages` | not_member | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `set_team_member_pref` | not_authenticated | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `set_team_member_pref` | not_member | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `store_gmail_tokens` | store_gmail_tokens: p_access_token vazio para conta % | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `store_gmail_tokens` | store_gmail_tokens: conta % nao encontrada | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `team_message_receipts_update_guard` | Cannot downgrade receipt status from read | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `team_messages_edit_guard` | only sender can edit message | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `team_messages_edit_guard` | edit window expired (48h) | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `team_messages_validate_reply_to` | reply_to_id must belong to same conversation | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `team_receipts_no_own_sender` | sender cannot create receipt for own message | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `trg_user_sessions_auth_session_guard` | auth_session_id nao pertence a este usuario | `supabase/migrations/20261004181921_revoke_auth_sessions.sql` |
| `revoke_auth_sessions` | scope invalido | `supabase/migrations/20261004181921_revoke_auth_sessions.sql` |
| `revoke_auth_sessions` | scope global exige target_user_id | `supabase/migrations/20261004181921_revoke_auth_sessions.sql` |
| `revoke_auth_sessions` | scope local exige actor_user_id e target_session_id | `supabase/migrations/20261004181921_revoke_auth_sessions.sql` |
| `revoke_auth_sessions` | scope others exige actor_user_id e preserve_session_id | `supabase/migrations/20261004181921_revoke_auth_sessions.sql` |
| `set_team_member_role` | invalid role: % | `supabase/migrations/20261004185228_team_membership_bootstrap_owner_grants.sql` |
| … +900 linhas — lista completa em `context.json` | | |

## E. Estados, máquinas de estado e transições

### E.1 Colunas de status no banco

| Tabela | Coluna | Valores permitidos (enum/CHECK) | Default |
|---|---|---|---|
| `copilot_sessions` | `sale_stage` | `apresentando`, `fechando`, `negociando`, `novo_contato`, `perdido`, `pos_venda`, `qualificando` | `novo_contato` |
| `copilot_sessions` | `state_version` | **livre (sem enum/CHECK)** | `1` |
| `copilot_sessions` | `brinde_state` | **livre (sem enum/CHECK)** |  |
| `copilot_insights` | `state_version` | **livre (sem enum/CHECK)** | `1` |
| `messages` | `status` | **livre (sem enum/CHECK)** |  |
| `messages` | `transcription_status` | **livre (sem enum/CHECK)** |  |
| `whatsapp_connections` | `health_status` | **livre (sem enum/CHECK)** |  |
| `whatsapp_connections` | `status` | **livre (sem enum/CHECK)** |  |
| `contacts` | `consent_status` | **livre (sem enum/CHECK)** |  |
| `contacts` | `conversation_status` | **livre (sem enum/CHECK)** |  |
| `contacts` | `presence_status` | **livre (sem enum/CHECK)** |  |
| `contacts` | `state` | **livre (sem enum/CHECK)** |  |
| `calls` | `status` | `answered`, `busy`, `cancelled`, `declined`, `ended`, `failed`, `missed`, `ringing` | `ringing` |
| `calls` | `recording_status` | `available`, `failed`, `none`, `pending` |  |
| `contact_notes` | `promise_status` | **livre (sem enum/CHECK)** |  |
| `scheduled_messages` | `status` | **livre (sem enum/CHECK)** |  |
| `conversation_analyses` | `status` | **livre (sem enum/CHECK)** | `pendente` |
| `password_reset_requests` | `status` | `approved`, `pending`, `rejected` | `pending` |
| `whatsapp_templates` | `status` | **livre (sem enum/CHECK)** | `draft` |
| `csat_surveys` | `status` | **livre (sem enum/CHECK)** |  |
| `campaigns` | `status` | `cancelled`, `completed`, `draft`, `paused`, `scheduled`, `sending` | `draft` |
| `campaign_contacts` | `status` | `delivered`, `failed`, `pending`, `read`, `sent` | `pending` |
| `chatbot_executions` | `status` | `cancelled`, `completed`, `failed`, `paused`, `running` | `running` |
| `sales_deals` | `status` | **livre (sem enum/CHECK)** | `open` |
| `knowledge_base_articles` | `embedding_status` | **livre (sem enum/CHECK)** | `pending` |
| `knowledge_base_files` | `processing_status` | **livre (sem enum/CHECK)** | `pending` |
| `whatsapp_flows` | `status` | **livre (sem enum/CHECK)** | `draft` |
| `followup_steps` | `step_order` | **livre (sem enum/CHECK)** | `1` |
| `followup_executions` | `current_step` | **livre (sem enum/CHECK)** | `0` |
| `followup_executions` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `scheduled_report_configs` | `last_delivery_status` | `failed`, `forbidden`, `partial`, `sent` |  |
| `scheduled_report_configs` | `last_attempt_status` | **livre (sem enum/CHECK)** |  |
| `channel_connections` | `status` | **livre (sem enum/CHECK)** | `disconnected` |
| `connection_health_logs` | `status` | **livre (sem enum/CHECK)** | `unknown` |
| `team_messages` | `status` | `delivered`, `failed`, `read`, `sent` | `sent` |
| `gmail_accounts` | `sync_status` | **livre (sem enum/CHECK)** |  |
| `email_threads` | `status` | **livre (sem enum/CHECK)** | `open` |
| `ai_usage_logs` | `status` | **livre (sem enum/CHECK)** | `success` |
| `talkx_campaigns` | `status` | **livre (sem enum/CHECK)** |  |
| `talkx_campaigns` | `draft_step` | **livre (sem enum/CHECK)** |  |
| `talkx_recipients` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `conversation_tasks` | `status` | **livre (sem enum/CHECK)** |  |
| `number_reputation` | `warmup_status` | **livre (sem enum/CHECK)** | `none` |
| `training_sessions` | `status` | **livre (sem enum/CHECK)** | `in_progress` |
| `ops.hermes_change_log` | `status` | **livre (sem enum/CHECK)** | `planejado` |
| `talkx_segments` | `status` | `active`, `draft`, `inactive` | `active` |
| `talkx_templates` | `status` | `approved`, `draft`, `review` | `approved` |
| `crm_sync_outbox` | `status` | `dead_letter`, `failed`, `pending`, `processing`, `succeeded` | `pending` |
| `catalog_send_events` | `status` | `failed`, `partial`, `sent` |  |
| `agent_presence` | `status` | `away`, `offline`, `online` | `online` |
| `multiplix_dispatches` | `status` | `cancelled`, `completed`, `draft`, `failed`, `paused`, `scheduled`, `sending` |  |
| `multiplix_recipients` | `status` | `delivered`, `failed`, `pending`, `sending`, `sent`, `skipped` |  |
| `team_message_receipts` | `status` | `delivered`, `read` | `delivered` |
| `department_invitations` | `status` | `accepted`, `expired`, `pending`, `revoked` | `pending` |
| `multiplix_delivery_items` | `status` | `pending`, `sending`, `sent`, `delivered`, `read`, `failed`, `failed_transient`, `skipped`, `cancelled`, `outcome_unknown` | `pending` |
| `ai_jobs` | `status` | `cancelled`, `failed`, `outcome_unknown`, `partial`, `queued`, `running`, `succeeded` | `queued` |
| `talkx_campaign_segments` | `status` | `done`, `paused`, `pending`, `sending` | `pending` |
| `talkx_delivery_log` | `stage` | `claim`, `complete`, `dispatch`, `reconcile`, `suppress_check` |  |
| `talkx_delivery_log` | `http_status` | **livre (sem enum/CHECK)** |  |
| `gmail_oauth_states` | `state` | **livre (sem enum/CHECK)** |  |
| `talkx_ai_requests` | `status` | `error`, `ok` |  |
| `talkx_template_versions` | `status` | **livre (sem enum/CHECK)** | `draft` |
| `ai_budget_reservations` | `status` | `expired`, `released`, `reserved`, `settled` | `reserved` |
| `searchbox_budget_alert_emails` | `status` | `failed`, `pending`, `sent`, `uncertain` | `pending` |
| `searchbox_budget_alert_emails` | `http_status` | **livre (sem enum/CHECK)** |  |
| `talkx_contact_attributes` | `state` | **livre (sem enum/CHECK)** |  |
| `talkx_contact_attributes` | `funnel_stage` | **livre (sem enum/CHECK)** |  |
| `talkx_contact_attributes` | `relationship_stage` | **livre (sem enum/CHECK)** |  |
| `talkx_test_sends` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `talkx_ddd_regions` | `state` | **livre (sem enum/CHECK)** |  |
| `message_attempts` | `provider_status` | **livre (sem enum/CHECK)** |  |
| `message_reports` | `status` | `dismissed`, `open`, `resolved` | `open` |
| `qr_attempts` | `status` | `connected`, `error`, `expired`, `pending` |  |
| `copilot_objection_catalog` | `status` | **livre (sem enum/CHECK)** | `pending_review` |
| `scheduled_report_attempts` | `status` | `duplicate`, `failed`, `partial`, `sent` |  |
| `scheduled_report_attempts` | `http_status` | **livre (sem enum/CHECK)** |  |
| `contact_consent_history` | `from_status` | `granted`, `revoked`, `unknown` |  |
| `contact_consent_history` | `to_status` | `granted`, `revoked`, `unknown` |  |
| `talkx_crm_link_issues` | `status` | `conflict`, `error`, `invalid_phone`, `no_match`, `no_phone` |  |
| `ai_usage_incidents` | `status` | `aberto`, `reconhecido`, `resolvido` | `aberto` |
| `ai_capability_blocks` | `status` | `bloqueada`, `liberada` | `bloqueada` |
| `external_message_log` | `status` | `failed`, `sending`, `sent` |  |
| `cliente_respondeu_outbox` | `status` | `entregue`, `esgotado`, `pendente` | `pendente` |
| `cliente_respondeu_outbox` | `ultimo_http_status` | **livre (sem enum/CHECK)** |  |
| `acesso_usuario` | `situacao` | **livre (sem enum/CHECK)** |  |
| `tarefa_colunas` | `status` | `backlog`, `cancelled`, `doing`, `done`, `todo`, `waiting` |  |
| `tarefas` | `status` | `backlog`, `cancelled`, `doing`, `done`, `todo`, `waiting` | `todo` |
| `tarefas` | `status_mudou_em` | **livre (sem enum/CHECK)** | `now` |
| `tarefa_robo_execucoes` | `status` | `erro`, `ignorada`, `morta`, `ok`, `pendente` | `pendente` |
| `tarefa_robo_passos` | `status` | `desfeito`, `erro`, `ok`, `pulado`, `sem_destino` |  |
| `outbox_entregas` | `status` | `entregue`, `enviando`, `erro`, `morto`, `pendente` | `pendente` |
| `pode_fechar_sinais` | `status` | `falhou`, `publicado`, `sem_destino` |  |
| `talkx_compra_evento` | `status` | `acima_do_teto`, `atribuida`, `duplicada`, `falhou`, `sem_contato`, `sem_envio_na_janela`, `sem_valor` |  |
| `historico_conversas` | `situacao` | `criado`, `existente`, `grupo`, `pendente` |  |
| `_zapp_mig133_log` | `status` | **livre (sem enum/CHECK)** |  |

### E.2 Mapas de transição declarados no código

- **contactsFichaTransition** (`src/components/contacts/contactsMotion.ts`):
  ```ts
  duration: contactsDurations.hover, ease: contactsEase.standard,
  ```
- **routeTransitions** (`src/components/transitions/transitionConfig.ts`):
  ```ts
  '/auth': { variant: 'fade', duration: 0.25 }, '/forgot-password': { variant: 'fade', duration: 0.2 }, '/reset-password': { variant: 'fade', duration: 0.2 }, '/verify-email': { variant: 'fade', duration: 0.2 }, '/2fa': { variant: 'zoom', duration: 0.25 }, '/install': { variant: 'slide', direction: 'up', duration: 0.3 }, '/queue': { variant: 'slide', direction: 'right', duration: 0.28 }, '/queues': { variant: 'slide', direction: 'right', duration: 0.28 }, '/sla': { variant: 'zoom', duration: 0.3 }, '/admin': { variant: 'slide', direction: 'left', duration: 0.28 }, '/chat-popup': { variant: 'zoom', duration: 0.25 },
  ```
- **defaultTransition** (`src/components/transitions/transitionConfig.ts`):
  ```ts
  variant: 'fade', duration: 0.2,
  ```
- **zappTransition** (`src/lib/motion.ts`):
  ```ts
  fast: { duration: zappMotion.duration.fast, ease: zappMotion.ease.standard, } satisfies Transition, normal: { duration: zappMotion.duration.normal, ease: zappMotion.ease.enter, } satisfies Transition, panel: { duration: zappMotion.duration.moderate, ease: zappMotion.ease.enter, } satisfies Transition,
  ```
- **AI_JOB_TRANSITIONS** (`src/lib/aiJobs/status.ts`):
  ```ts
  queued: ['running', 'cancelled'], running: ['partial', 'succeeded', 'failed', 'cancelled', 'outcome_unknown'], partial: ['running', 'succeeded', 'failed', 'cancelled', 'outcome_unknown'], succeeded: [], failed: [], cancelled: [], outcome_unknown: [],
  ```
- **NEXT_STEPS_TOOL_SCHEMA** (`supabase/functions/_shared/ai-conversation-pipeline.ts`):
  ```ts
  type: "array", items: { type: "string" }, description: "Actionable next steps",
  ```
- **AI_JOB_TRANSITIONS** (`supabase/functions/_shared/ai-jobs.ts`):
  ```ts
  queued: ["running", "cancelled"], running: ["partial", "succeeded", "failed", "cancelled", "outcome_unknown"], partial: ["running", "succeeded", "failed", "cancelled", "outcome_unknown"], succeeded: [], failed: [], cancelled: [], outcome_unknown: [],
  ```
- **allowedParams** (`supabase/functions/_shared/crm-integration-contract.ts`):
  ```ts
  get_companies_by_phones_batch: new Set(['p_phones']), get_contact_360_by_phone: new Set(['p_phone']), get_contact_intelligence_by_phone: new Set(['p_phone']), get_contact_sidebar_by_phone: new Set(['p_phone']), search_contacts_advanced: new Set([ 'p_search', 'p_vendedor', 'p_ramo', 'p_rfm_segment', 'p_estado', 'p_cliente_ativado', 'p_ja_comprou', 'p_sort_by', 'p_page', 'p_page_size', ]),
  ```

### E.3 Valores de status usados no código (escreve / compara / filtra)

| Campo | Valor | Uso | Onde |
|---|---|---|---|
| `type` | `ACCEPT` | compara, escreve | `src/lib/calls/session.ts`<br>`src/providers/CallSessionProvider.tsx` |
| `type` | `ADD_TOAST` | compara, escreve | `src/hooks/ui/use-toast.ts` |
| `type` | `BODY` | escreve | `src/components/catalog/metaTemplatePayload.ts` |
| `type` | `CANCEL_REMOTE` | compara, escreve | `src/lib/calls/session.ts`<br>`src/providers/CallSessionProvider.tsx` |
| `type` | `CLAIM` | compara, escreve | `src/components/admin/dedupeEntreAbas.ts`<br>`src/lib/calls/tabLeaderStore.ts`<br>`src/lib/crossTabDrainLock.ts`<br>`src/lib/crossTabSendDedupe.ts` |
| `type` | `CLEAR` | compara, escreve | `src/components/inbox/location-picker/useAddressAutocomplete.ts` |
| `type` | `CLOSE` | compara, escreve | `src/components/inbox/ChatPanel.tsx` |
| `type` | `CheckboxGroup` | compara, escreve | `src/components/whatsapp-flows/FlowComponentPreview.tsx`<br>`src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx` |
| `type` | `DIAL` | compara, escreve | `src/lib/calls/session.ts`<br>`src/providers/CallSessionProvider.tsx` |
| `type` | `DISMISS_TOAST` | compara, escreve | `src/hooks/ui/use-toast.ts` |
| `type` | `DatePicker` | compara, escreve | `src/components/whatsapp-flows/FlowComponentPreview.tsx`<br>`src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx` |
| `type` | `Dropdown` | compara, escreve | `src/components/whatsapp-flows/FlowComponentPreview.tsx`<br>`src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx` |
| `type` | `ESTABLISHED` | compara, escreve | `src/lib/calls/session.ts`<br>`src/providers/CallSessionProvider.tsx` |
| `type` | `Error` | escreve | `src/lib/sentryTransport.ts`<br>`supabase/functions/_shared/sentry-transport.ts` |
| `type` | `FAILED` | compara, escreve | `src/lib/calls/session.ts`<br>`src/providers/CallSessionProvider.tsx` |
| `type` | `FOOTER` | escreve | `src/components/catalog/metaTemplatePayload.ts` |
| `type` | `Footer` | compara, escreve | `src/components/whatsapp-flows/FlowComponentPreview.tsx`<br>`src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx` |
| `type` | `HANGUP_LOCAL` | compara, escreve | `src/lib/calls/session.ts`<br>`src/providers/CallSessionProvider.tsx` |
| `type` | `HANGUP_REMOTE` | compara, escreve | `src/lib/calls/session.ts`<br>`src/providers/CallSessionProvider.tsx` |
| `type` | `HEADER` | escreve | `src/components/catalog/metaTemplatePayload.ts` |
| `type` | `HEARTBEAT` | compara, escreve | `src/lib/calls/tabLeaderStore.ts` |
| `type` | `HIGHLIGHT` | compara, escreve | `src/components/inbox/location-picker/useAddressAutocomplete.ts` |
| `type` | `INVITE_RECEIVED` | compara, escreve | `src/lib/calls/session.ts`<br>`src/providers/CallSessionProvider.tsx` |
| `type` | `NOTIFICATION_CLICK` | compara | `src/hooks/chat/useTeamChatNotifications.ts`<br>`src/hooks/system/useSecurityPushNotifications.ts` |
| `type` | `OPEN` | compara, escreve | `src/components/inbox/ChatPanel.tsx` |
| `type` | `REJECT` | compara, escreve | `src/lib/calls/session.ts`<br>`src/providers/CallSessionProvider.tsx` |
| `type` | `RELEASE` | compara, escreve | `src/lib/calls/tabLeaderStore.ts`<br>`src/lib/crossTabDrainLock.ts`<br>`src/lib/crossTabSendDedupe.ts` |
| `type` | `REMOVE_TOAST` | compara, escreve | `src/hooks/ui/use-toast.ts` |
| `type` | `RESET` | compara, escreve | `src/components/calls/PostCallSummary.tsx`<br>`src/components/inbox/ChatPanel.tsx`<br>`src/lib/calls/session.ts`<br>`src/providers/CallSessionProvider.tsx` |
| `type` | `RETRIEVE_END` | compara, escreve | `src/components/inbox/location-picker/useAddressAutocomplete.ts` |
| `type` | `RETRIEVE_ERROR` | compara, escreve | `src/components/inbox/location-picker/useAddressAutocomplete.ts` |
| `type` | `RETRIEVE_START` | compara, escreve | `src/components/inbox/location-picker/useAddressAutocomplete.ts` |
| `type` | `RETRY` | compara, escreve | `src/components/inbox/location-picker/useAddressAutocomplete.ts` |
| `type` | `RINGING` | compara, escreve | `src/lib/calls/session.ts`<br>`src/providers/CallSessionProvider.tsx` |
| `type` | `RadioButtonsGroup` | compara, escreve | `src/components/whatsapp-flows/FlowComponentPreview.tsx`<br>`src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx` |
| `type` | `SECURITY_ACTION` | compara | `src/hooks/system/useSecurityPushNotifications.ts` |
| `type` | `SET_QUERY` | compara, escreve | `src/components/inbox/location-picker/useAddressAutocomplete.ts` |
| `type` | `SUGGEST_BLOCKED` | compara, escreve | `src/components/inbox/location-picker/useAddressAutocomplete.ts` |
| `type` | `SUGGEST_ERROR` | compara, escreve | `src/components/inbox/location-picker/useAddressAutocomplete.ts` |
| `type` | `SUGGEST_START` | compara, escreve | `src/components/inbox/location-picker/useAddressAutocomplete.ts` |
| `type` | `SUGGEST_SUCCESS` | compara, escreve | `src/components/inbox/location-picker/useAddressAutocomplete.ts` |
| `type` | `TIMEOUT` | compara, escreve | `src/lib/calls/session.ts`<br>`src/providers/CallSessionProvider.tsx` |
| `type` | `TOGGLE` | compara, escreve | `src/components/inbox/ChatPanel.tsx` |
| `type` | `TextArea` | compara, escreve | `src/components/whatsapp-flows/FlowComponentPreview.tsx`<br>`src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx` |
| `type` | `TextBody` | compara, escreve | `src/components/whatsapp-flows/FlowComponentPreview.tsx`<br>`src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx` |
| `type` | `TextHeading` | compara, escreve | `src/components/whatsapp-flows/FlowComponentPreview.tsx`<br>`src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx` |
| `type` | `TextInput` | compara, escreve | `src/components/whatsapp-flows/FlowComponentPreview.tsx`<br>`src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx` |
| `type` | `TextSubheading` | compara | `src/components/whatsapp-flows/FlowComponentPreview.tsx` |
| `type` | `UPDATE_TOAST` | compara, escreve | `src/hooks/ui/use-toast.ts` |
| `type` | `achievements` | compara, escreve | `src/components/dashboard/DashboardWidgetRenderer.tsx`<br>`src/hooks/analytics/useDashboardWidgets.ts` |
| `type` | `action` | compara | `src/components/chatbot/ChatbotFlowEditor.tsx`<br>`src/components/chatbot/ChatbotNodeDialogs.tsx`<br>`src/components/chatbot/chatbotNodeConfig.ts`<br>`src/components/inbox/search/GlobalSearchResults.tsx` |
| `type` | `activateGroup` | compara, escreve | `src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `active` | escreve | `src/hooks/auth/useAuth.tsx` |
| `type` | `activity` | compara, escreve | `src/components/dashboard/DashboardWidgetRenderer.tsx`<br>`src/hooks/analytics/useDashboardWidgets.ts` |
| `type` | `add` | compara, escreve | `src/components/inbox/chat/AITextDiffPreview.tsx`<br>`src/lib/textDiff.ts` |
| `type` | `addGroup` | compara, escreve | `src/components/talkx/segments/TalkXSegmentBuilder.tsx`<br>`src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `addRule` | compara, escreve | `src/components/talkx/segments/TalkXSegmentBuilder.tsx`<br>`src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `add_tag` | escreve | `src/components/automations/automationConstants.ts` |
| `type` | `advanced` | compara, escreve | `src/components/catalog/ExternalProductManagement.tsx` |
| `type` | `agent` | compara, escreve | `src/components/inbox/BulkActionsToolbar.tsx`<br>`src/components/inbox/ChatPanel.tsx`<br>`src/hooks/chat/useConversationActions.ts`<br>`src/hooks/inbox/useInboxBulkActions.ts` |
| `type` | `ai-stats` | compara, escreve | `src/components/dashboard/DashboardWidgetRenderer.tsx`<br>`src/hooks/analytics/useDashboardWidgets.ts` |
| `type` | `all` | compara, escreve | `src/components/contacts/useContactsViewState.ts`<br>`src/components/inbox/tabs/JourneyTab.tsx`<br>`src/components/inbox/tabs/journey/JourneyFilters.tsx`<br>`src/hooks/chat/useConversationHistoryTimeline.ts` |
| `type` | `array` | escreve | `analise-prs/resgate-261115/auditoria/ferramentas/auditar-pr.js`<br>`analise-prs/resgate-261115/auditoria/ferramentas/auditar-veredito.js`<br>`supabase/functions/_shared/ai-conversation-pipeline.ts`<br>`supabase/functions/ai-conversation-analysis/index.ts`<br>`supabase/functions/ai-conversation-summary/index.ts` |
| `type` | `asset` | escreve | `vite.config.ts` |
| `type` | `assign_agent` | escreve | `src/components/automations/automationConstants.ts` |
| `type` | `assigned` | escreve | `src/components/contacts/ContactActivityTimeline.tsx` |
| `type` | `audio` | compara | `src/components/inbox/ForwardMessageDialog.tsx`<br>`src/components/inbox/ReplyQuote.tsx`<br>`src/components/inbox/chat/HistoricoBubble.tsx`<br>`src/components/inbox/chat/MessageBubble.tsx`<br>`src/components/inbox/chat/useChatPanelHandlers.ts`<br>… +12 |
| `type` | `audio_meme` | compara | `src/components/team-chat/teamChatParts.tsx` |
| `type` | `audio_memes` | compara | `src/components/settings/MediaLibraryAdmin.tsx`<br>`src/components/settings/media-library/useMediaLibrary.ts`<br>`src/components/settings/media-library/useMediaUpload.ts` |
| `type` | `audio_recorded` | compara | `supabase/functions/_shared/multiplix-content.ts`<br>`supabase/functions/multiplix-dispatch/actions/inspect.ts` |
| `type` | `authentication` | escreve, filtra | `supabase/functions/webauthn/index.ts` |
| `type` | `avatar` | compara | `src/components/ui/micro-interactions/skeletons.tsx` |
| `type` | `body` | escreve | `src/components/catalog/sendTemplatePayload.ts` |
| `type` | `bold` | compara, escreve | `src/components/inbox/MessagePreview.tsx` |
| `type` | `boolean` | escreve | `analise-prs/resgate-261115/auditoria/ferramentas/auditar-pr.js`<br>`analise-prs/resgate-261115/auditoria/ferramentas/auditar-veredito.js`<br>`supabase/functions/voice-agent/index.ts` |
| `type` | `broadcast` | escreve | `src/hooks/team-chat/useTeamTyping.ts`<br>`supabase/functions/_shared/evolution-webhook-handlers.ts` |
| `type` | `business_hours` | escreve | `src/components/automations/automationConstants.ts` |
| `type` | `button` | escreve | `src/types/chat.ts` |
| `type` | `buttons` | compara | `src/components/inbox/InteractiveMessage.tsx` |
| `type` | `buy_signal` | escreve | `supabase/functions/_shared/copilot-tick.ts` |
| `type` | `call` | compara, escreve | `src/components/inbox/InteractiveMessage.tsx`<br>`src/components/inbox/InteractiveMessageBuilder.tsx`<br>`src/components/inbox/interactive-builder/ButtonTypeHelpers.tsx`<br>`src/components/inbox/interactive-builder/useInteractiveMessage.ts`<br>`src/lib/journey/mappers.ts`<br>… +1 |
| `type` | `card` | compara, escreve | `src/components/ui/micro-interactions/skeletons.tsx`<br>`src/hooks/copilot/useDataMasking.ts`<br>`src/hooks/copilot/usePIIDetector.ts` |
| `type` | `category` | compara, escreve | `src/components/catalog/ExternalProductManagement.tsx` |
| `type` | `cep` | escreve | `src/hooks/copilot/useDataMasking.ts` |
| `type` | `challenges` | compara, escreve | `src/components/dashboard/DashboardWidgetRenderer.tsx`<br>`src/components/dashboard/overview/GamificationSection.tsx`<br>`src/hooks/analytics/useDashboardWidgets.ts` |
| `type` | `chat` | compara | `src/components/performance/LazyRoutes.tsx` |
| `type` | `circle` | compara | `src/components/effects/Confetti.tsx` |
| `type` | `clear` | compara, escreve | `src/components/catalog/ExternalProductManagement.tsx`<br>`src/components/talkx/segments/TalkXSegmentBuilder.tsx`<br>`src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `close_conversation` | compara, escreve | `src/components/automations/automationConstants.ts` |
| `type` | `cnpj` | escreve | `src/hooks/copilot/useDataMasking.ts`<br>`src/hooks/copilot/usePIIDetector.ts` |
| `type` | `code` | compara, escreve | `src/components/inbox/MessagePreview.tsx` |
| `type` | `company` | compara, escreve | `src/components/contacts/ContactSearchWithSuggestions.tsx` |
| `type` | `competitor_mention` | escreve | `supabase/functions/_shared/copilot-tick.ts` |
| `type` | `complete_tasks` | escreve | `src/hooks/chat/useNextBestAction.ts` |
| `type` | `condition` | compara | `src/components/chatbot/ChatbotFlowEditor.tsx`<br>`src/components/chatbot/ChatbotNodeDialogs.tsx`<br>`src/components/chatbot/chatbotNodeConfig.ts` |
| `type` | `confetti` | compara, escreve | `src/components/effects/Confetti.tsx` |
| `type` | `connection` | compara, escreve | `src/hooks/chat/useConversationActions.ts`<br>`src/hooks/system/useDiagnosticsData.ts` |
| `type` | `connection_alert` | escreve | `supabase/functions/connection-health-check/index.ts` |
| `type` | `contact` | compara, escreve | `src/components/inbox/chat/useChatPanelHandlers.ts`<br>`src/components/inbox/search/GlobalSearchResults.tsx`<br>`src/components/inbox/useGlobalSearchData.ts`<br>`src/hooks/chat/useForwardMedia.ts`<br>`src/hooks/chat/useForwardMessage.ts` |
| `type` | `counter` | escreve | `supabase/functions/_shared/observability.ts` |
| `type` | `cpf` | escreve | `src/hooks/copilot/useDataMasking.ts`<br>`src/hooks/copilot/usePIIDetector.ts` |
| `type` | `created` | escreve | `src/components/contacts/ContactActivityTimeline.tsx` |
| `type` | `critical` | compara, escreve | `src/components/dashboard/WarRoomDashboard.tsx`<br>`src/components/dashboard/war-room/WarRoomAlertRow.tsx`<br>`src/hooks/business/useWarRoomData.ts` |
| `type` | `crm` | compara, escreve | `src/components/inbox/search/GlobalSearchResults.tsx`<br>`src/components/inbox/useGlobalSearchData.ts` |
| `type` | `crosssell` | escreve | `src/hooks/copilot/useUpsellSuggestion.ts` |
| `type` | `csp-violation` | compara, escreve | `supabase/functions/csp-report/index.ts` |
| `type` | `custom_emojis` | compara | `src/components/settings/media-library/useMediaLibrary.ts` |
| `type` | `customer_escalation` | escreve | `src/hooks/copilot/useLearningMoment.ts` |
| `type` | `dashboard` | compara | `src/components/performance/LazyRoutes.tsx` |
| `type` | `data_unavailable` | escreve | `src/hooks/chat/useNextBestAction.ts` |
| `type` | `date` | compara, escreve | `src/components/email/EmailChatThread.tsx` |
| `type` | `deadline_request` | escreve | `supabase/functions/_shared/copilot-tick.ts` |
| `type` | `deal` | escreve | `src/lib/journey/mappers.ts` |
| `type` | `del` | compara, escreve | `src/components/inbox/chat/AITextDiffPreview.tsx`<br>`src/lib/textDiff.ts` |
| `type` | `delay` | compara | `src/components/chatbot/ChatbotFlowEditor.tsx`<br>`src/components/chatbot/ChatbotNodeDialogs.tsx` |
| `type` | `delete` | compara, escreve | `src/components/team-chat/useTeamChatPanel.ts`<br>`src/hooks/team-chat/useTeamMessages.ts` |
| `type` | `department` | compara | `src/components/team-chat/useTeamChatPanel.ts`<br>`src/hooks/team-chat/useTeamChatMutations.ts`<br>`src/lib/teamChatRules.ts` |
| `type` | `description` | compara, escreve | `src/components/talkx/segments/TalkXSegmentBuilder.tsx`<br>`src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `detail` | escreve | `src/lib/journey/mappers.ts` |
| `type` | `direct` | compara, escreve | `src/components/inbox/AISuggestions.tsx`<br>`src/components/team-chat/TeamConversationList.tsx`<br>`src/components/team-chat/TeamMemberDetails.tsx`<br>`src/hooks/team-chat/useTeamChatMutations.ts`<br>`src/hooks/team-chat/useTeamConversations.ts`<br>… +1 |
| `type` | `document` | compara, escreve | `src/components/inbox/ForwardMessageDialog.tsx`<br>`src/components/inbox/MediaPreview.tsx`<br>`src/components/inbox/ReplyQuote.tsx`<br>`src/components/inbox/chat/MessageBubble.tsx`<br>`src/components/inbox/chat/useChatPanelHandlers.ts`<br>… +7 |
| `type` | `duplicateGroup` | compara, escreve | `src/components/talkx/segments/TalkXSegmentBuilder.tsx`<br>`src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `email` | escreve | `src/hooks/copilot/useDataMasking.ts`<br>`src/hooks/copilot/usePIIDetector.ts`<br>`src/lib/journey/mappers.ts` |
| `type` | `email_change` | compara | `src/pages/VerifyEmail.tsx` |
| `type` | `emoji` | compara | `src/components/team-chat/teamChatParts.tsx` |
| `type` | `empathetic` | compara | `src/components/inbox/AISuggestions.tsx` |
| `type` | `equal` | escreve | `src/lib/textDiff.ts` |
| `type` | `error` | compara, escreve | `src/components/contacts/ContactEmptyState.tsx`<br>`src/hooks/ui/useLoadingState.ts` |
| `type` | `escalate` | escreve | `src/hooks/chat/useNextBestAction.ts` |
| `type` | `event` | escreve | `src/lib/sentryTransport.ts`<br>`src/lib/web-vitals.ts`<br>`supabase/functions/_shared/sentry-transport.ts` |
| `type` | `explicit` | compara, escreve | `src/components/copilot/RadarPhase10Panel.tsx`<br>`src/hooks/copilot/usePurchaseSignals.ts` |
| `type` | `featured` | compara, escreve | `src/components/catalog/ExternalProductManagement.tsx` |
| `type` | `file` | compara | `src/components/inbox/chat/useChatPanelHandlers.ts` |
| `type` | `filtered-empty` | compara | `src/components/contacts/ContactEmptyState.tsx` |
| `type` | `first-input` | escreve | `src/hooks/analytics/usePerformanceOptimizations.ts`<br>`src/lib/web-vitals.ts` |
| `type` | `first_response` | compara | `src/hooks/sla/slaAlertPreferences.ts` |
| `type` | `follow_up` | escreve | `src/hooks/chat/useNextBestAction.ts` |
| `type` | `followup` | compara | `src/components/inbox/AISuggestions.tsx` |
| `type` | `form` | compara | `src/components/performance/LazyRoutes.tsx` |
| `type` | `fulfill_promise` | escreve | `src/hooks/chat/useNextBestAction.ts` |
| `type` | `function` | escreve | `supabase/functions/_shared/ai-conversation-pipeline.ts`<br>`supabase/functions/voice-agent/index.ts` |
| `type` | `gauge` | escreve | `supabase/functions/metrics/index.ts` |
| `type` | `ghosted` | escreve | `src/hooks/copilot/useStallDetector.ts` |
| `type` | `goal` | escreve | `src/hooks/analytics/useGoalNotifications.ts` |
| `type` | `group` | compara | `src/components/team-chat/TeamChatHeader.tsx`<br>`src/components/team-chat/TeamConversationList.tsx`<br>`src/components/team-chat/TeamMemberDetails.tsx`<br>`src/components/team-chat/useTeamChatPanel.ts`<br>`src/hooks/chat/useForwardMessage.ts`<br>… +2 |
| `type` | `health_fail` | compara | `src/components/monitoring/MonitoringEventTimeline.tsx` |
| `type` | `health_ok` | compara | `src/components/monitoring/MonitoringEventTimeline.tsx` |
| `type` | `hour` | compara | `src/lib/localDay.ts` |
| `type` | `idle` | compara, escreve | `src/hooks/ui/useLoadingState.ts` |
| `type` | `image` | compara, escreve | `src/components/inbox/AIConversationAssistant.tsx`<br>`src/components/inbox/ForwardMessageDialog.tsx`<br>`src/components/inbox/InteractiveMessage.tsx`<br>`src/components/inbox/LinkPreview.tsx`<br>`src/components/inbox/ReplyQuote.tsx`<br>… +14 |
| `type` | `image_url` | compara, escreve | `analise-prs/resgate-regra8-261118/supabase/functions/ai-multimodal-analysis/index.ts`<br>`supabase/functions/_shared/ai-generate.ts`<br>`supabase/functions/_shared/ai-image-input.ts`<br>`supabase/functions/ai-multimodal-analysis/index.ts`<br>`supabase/functions/classify-emoji/index.ts`<br>… +1 |
| `type` | `implicit` | escreve | `src/hooks/copilot/usePurchaseSignals.ts` |
| `type` | `inactive` | escreve | `src/hooks/auth/useAuth.tsx` |
| `type` | `incoming_call` | compara, escreve | `src/hooks/communication/useIncomingCallListener.ts`<br>`supabase/functions/_shared/notification-events.ts` |
| `type` | `info` | escreve | `src/hooks/system/useNotifications.ts` |
| `type` | `input_audio` | escreve | `supabase/functions/_shared/ai-audio-input.ts`<br>`supabase/functions/ai-transcribe-audio/openrouter-stt.ts`<br>`supabase/functions/classify-audio-meme/index.ts` |
| `type` | `integer` | escreve | `analise-prs/resgate-261115/auditoria/ferramentas/auditar-pr.js`<br>`analise-prs/resgate-261115/auditoria/ferramentas/auditar-veredito.js` |
| `type` | `interactive` | compara | `src/components/inbox/ForwardMessageDialog.tsx`<br>`src/components/inbox/chat/MessageBubble.tsx` |
| `type` | `isNew` | compara, escreve | `src/components/catalog/ExternalProductManagement.tsx` |
| `type` | `italic` | compara, escreve | `src/components/inbox/MessagePreview.tsx` |
| `type` | `keyword` | escreve | `src/components/automations/automationConstants.ts` |
| `type` | `konami` | compara, escreve | `src/components/effects/EasterEggs.tsx` |
| `type` | `largest-contentful-paint` | escreve | `src/hooks/analytics/usePerformanceOptimizations.ts`<br>`src/lib/web-vitals.ts` |
| `type` | `layout-shift` | escreve | `src/hooks/analytics/usePerformanceOptimizations.ts`<br>`src/lib/web-vitals.ts` |
| `type` | `leaderboard` | compara, escreve | `src/components/dashboard/DashboardWidgetRenderer.tsx`<br>`src/components/dashboard/overview/GamificationSection.tsx`<br>`src/hooks/analytics/useDashboardWidgets.ts` |
| `type` | `level_up` | escreve | `src/components/gamification/AchievementToast.tsx` |
| `type` | `link` | compara, escreve | `src/components/gmail/EmailRichTextEditor.tsx`<br>`src/components/inbox/MessagePreview.tsx`<br>`src/components/talkx/TalkXInteractiveEditor.tsx`<br>`src/components/talkx/talkxInteractive.ts`<br>`supabase/functions/_shared/talkx-interactive-send.ts` |
| `type` | `links` | escreve | `src/hooks/integrations/useTalkXInsights.ts` |
| `type` | `list` | compara | `src/components/inbox/InteractiveMessage.tsx`<br>`src/components/inbox/chat/RichTextToolbar.tsx`<br>`src/components/inbox/chat/useChatPanelHandlers.ts`<br>`src/components/performance/LazyRoutes.tsx` |
| `type` | `list-item` | compara | `src/components/ui/micro-interactions/skeletons.tsx` |
| `type` | `load` | compara, escreve | `src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `loading` | compara, escreve | `src/components/ui/accessible-toast.tsx`<br>`src/components/ui/micro-interactions/feedback.tsx`<br>`src/hooks/ui/useLoadingState.ts` |
| `type` | `location` | compara | `src/components/inbox/ReplyQuote.tsx`<br>`src/components/inbox/chat/HistoricoBubble.tsx`<br>`src/components/inbox/chat/MessageBubble.tsx` |
| `type` | `logo_sent` | escreve | `supabase/functions/_shared/copilot-tick.ts` |
| `type` | `longtask` | escreve | `src/lib/web-vitals.ts` |
| `type` | `lowStock` | compara, escreve | `src/components/catalog/ExternalProductManagement.tsx` |
| `type` | `magiclink` | escreve | `src/hooks/auth/useAuthForm.ts`<br>`supabase/functions/webauthn/index.ts` |
| `type` | `message` | compara, escreve | `src/components/chatbot/ChatbotNodeDialogs.tsx`<br>`src/components/email/EmailChatThread.tsx`<br>`src/components/inbox/RealtimeInboxView.tsx`<br>`src/components/inbox/search/GlobalSearchResults.tsx`<br>`src/components/inbox/tabs/JourneyTab.tsx`<br>… +4 |
| `type` | `message_in` | compara | `src/components/monitoring/MonitoringEventTimeline.tsx` |
| `type` | `message_out` | compara | `src/components/monitoring/MonitoringEventTimeline.tsx` |
| `type` | `message_sent` | escreve | `src/components/contacts/ContactActivityTimeline.tsx` |
| `type` | `mini-games` | compara, escreve | `src/components/dashboard/DashboardWidgetRenderer.tsx`<br>`src/hooks/analytics/useDashboardWidgets.ts` |
| `type` | `missed_upsell` | escreve | `src/hooks/copilot/useLearningMoment.ts` |
| `type` | `moveGroup` | compara, escreve | `src/components/talkx/segments/TalkXSegmentBuilder.tsx`<br>`src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `name` | compara, escreve | `src/components/talkx/segments/TalkXSegmentBuilder.tsx`<br>`src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `new_message` | escreve | `src/components/automations/automationConstants.ts` |
| `type` | `new_objection` | escreve | `src/hooks/copilot/useLearningMoment.ts` |
| `type` | `no-contacts` | compara, escreve | `src/components/contacts/ContactEmptyState.tsx` |
| `type` | `no-results` | compara | `src/components/contacts/ContactEmptyState.tsx` |
| `type` | `note` | escreve | `src/components/contacts/ContactActivityTimeline.tsx`<br>`src/lib/journey/mappers.ts` |
| `type` | `number` | escreve | `supabase/functions/ai-conversation-analysis/index.ts`<br>`supabase/functions/ai-conversation-summary/index.ts` |
| `type` | `object` | escreve | `analise-prs/resgate-261115/auditoria/ferramentas/auditar-pr.js`<br>`analise-prs/resgate-261115/auditoria/ferramentas/auditar-veredito.js`<br>`supabase/functions/_shared/ai-conversation-pipeline.ts`<br>`supabase/functions/ai-conversation-analysis/index.ts`<br>`supabase/functions/ai-conversation-summary/index.ts`<br>… +1 |
| `type` | `objection` | escreve | `supabase/functions/_shared/copilot-tick.ts` |
| `type` | `onlyInStock` | compara, escreve | `src/components/catalog/ExternalProductManagement.tsx` |
| `type` | `ordered-list` | compara | `src/components/inbox/chat/RichTextToolbar.tsx` |
| `type` | `paint` | escreve | `src/hooks/analytics/usePerformanceOptimizations.ts`<br>`src/lib/web-vitals.ts` |
| `type` | `party` | compara | `src/components/effects/EasterEggs.tsx` |
| `type` | `phone` | compara, escreve | `src/components/inbox/InteractiveMessage.tsx`<br>`src/hooks/copilot/useDataMasking.ts`<br>`src/hooks/copilot/usePIIDetector.ts` |
| `type` | `price_negotiation_won` | escreve | `src/hooks/copilot/useLearningMoment.ts` |
| `type` | `price_request` | escreve | `supabase/functions/_shared/copilot-tick.ts` |
| `type` | `ptt` | escreve | `supabase/functions/_shared/evolution-go-routes.ts` |
| `type` | `ptv` | escreve | `supabase/functions/_shared/evolution-go-routes.ts` |
| `type` | `public-key` | compara, escreve | `supabase/functions/webauthn/index.ts` |
| `type` | `question` | compara | `src/components/chatbot/ChatbotFlowEditor.tsx`<br>`src/components/chatbot/ChatbotNodeDialogs.tsx` |
| `type` | `queue` | compara | `src/components/inbox/ChatPanel.tsx`<br>`src/hooks/chat/useConversationActions.ts`<br>`src/hooks/inbox/useInboxBulkActions.ts` |
| `type` | `queues` | compara, escreve | `src/components/dashboard/DashboardWidgetRenderer.tsx`<br>`src/hooks/analytics/useDashboardWidgets.ts` |
| `type` | `reactivation` | escreve | `src/hooks/integrations/useTalkXInsights.ts` |
| `type` | `readself` | compara | `supabase/functions/_shared/evolution-go-adapter.ts` |
| `type` | `redo` | compara, escreve | `src/components/talkx/segments/TalkXSegmentBuilder.tsx`<br>`src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `registration` | escreve, filtra | `supabase/functions/webauthn/index.ts` |
| `type` | `reminder_due` | compara | `src/components/notifications/NotificationItem.tsx`<br>`src/hooks/system/useNotifications.ts` |
| `type` | `remove` | compara | `supabase/functions/_shared/evolution-webhook-handlers.ts` |
| `type` | `removeGroup` | compara, escreve | `src/components/talkx/segments/TalkXSegmentBuilder.tsx`<br>`src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `removeRule` | compara, escreve | `src/components/talkx/segments/TalkXSegmentBuilder.tsx`<br>`src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `reply` | compara, escreve | `src/components/inbox/InteractiveMessage.tsx`<br>`src/components/inbox/InteractiveMessageBuilder.tsx`<br>`src/components/inbox/interactive-builder/ButtonTypeHelpers.tsx`<br>`src/components/inbox/interactive-builder/useInteractiveMessage.ts`<br>`src/components/talkx/TalkXInteractiveEditor.tsx`<br>… +4 |
| `type` | `reset` | compara, escreve | `src/components/talkx/segments/TalkXSegmentBuilder.tsx`<br>`src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `resolve_pending` | escreve | `src/hooks/chat/useNextBestAction.ts` |
| `type` | `respond` | escreve | `src/hooks/chat/useNextBestAction.ts` |
| `type` | `right_to_be_forgotten` | escreve | `src/components/compliance/LGPDComplianceView.tsx` |
| `type` | `sales` | compara, escreve | `src/components/admin/TrainingMode.tsx` |
| `type` | `script` | compara | `src/hooks/performance/useDataOptimization.ts` |
| `type` | `search` | compara, escreve | `src/components/catalog/ExternalProductManagement.tsx` |
| `type` | `security` | escreve | `supabase/functions/send-rate-limit-alert/index.ts` |
| `type` | `segment` | escreve | `src/hooks/integrations/useTalkXInsights.ts` |
| `type` | `select` | escreve | `src/lib/zappSchemas.ts` |
| `type` | `send_message` | escreve | `src/components/automations/automationConstants.ts` |
| `type` | `send_notification` | escreve | `src/components/automations/automationConstants.ts` |
| `type` | `sentiment_alert` | compara, escreve | `src/hooks/inbox/useRealtimeSentimentAlerts.ts`<br>`supabase/functions/_shared/notification-events.ts`<br>`supabase/functions/sentiment-alert/index.ts` |
| `type` | `setMatch` | compara, escreve | `src/components/talkx/segments/TalkXSegmentBuilder.tsx`<br>`src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `signup` | compara, escreve | `src/pages/VerifyEmail.tsx` |
| `type` | `silent` | escreve | `src/hooks/copilot/useStallDetector.ts` |
| `type` | `sort` | compara, escreve | `src/components/catalog/ExternalProductManagement.tsx` |
| `type` | `spring` | escreve | `src/components/calls/IncomingCallAlert.tsx`<br>`src/components/contacts/ContactDialogs.tsx`<br>`src/components/contacts/ContactTypeTabs.tsx`<br>`src/components/contacts/ContactViewSwitcher.tsx`<br>`src/components/dashboard/DashboardWidgetRenderer.tsx`<br>… +49 |
| `type` | `star` | compara | `src/components/effects/Confetti.tsx` |
| `type` | `start` | compara, escreve | `src/components/chatbot/ChatbotFlowEditor.tsx`<br>`src/hooks/integrations/useChatbotFlows.ts` |
| `type` | `stat` | compara | `src/components/ui/micro-interactions/skeletons.tsx` |
| `type` | `stats` | compara, escreve | `src/components/dashboard/DashboardWidgetRenderer.tsx`<br>`src/hooks/analytics/useDashboardWidgets.ts` |
| `type` | `sticker` | compara | `src/components/inbox/MediaPreview.tsx`<br>`src/components/inbox/ReplyQuote.tsx`<br>`src/components/inbox/chat/HistoricoBubble.tsx`<br>`src/components/inbox/chat/MessageBubble.tsx`<br>`src/components/inbox/media-gallery/MediaPreviewDialog.tsx`<br>… +4 |
| `type` | `stickers` | compara | `src/components/settings/media-library/useMediaLibrary.ts`<br>`src/components/settings/media-library/useMediaUpload.ts` |
| `type` | `string` | compara, escreve | `analise-prs/resgate-261115/auditoria/ferramentas/auditar-pr.js`<br>`analise-prs/resgate-261115/auditoria/ferramentas/auditar-veredito.js`<br>`supabase/functions/_shared/ai-conversation-pipeline.ts`<br>`supabase/functions/ai-conversation-analysis/index.ts`<br>`supabase/functions/ai-conversation-summary/index.ts`<br>… +4 |
| `type` | `style` | compara | `src/hooks/performance/useDataOptimization.ts` |
| `type` | `success` | compara, escreve | `src/components/ui/micro-interactions/feedback.tsx`<br>`src/hooks/auth/useAuth.tsx`<br>`src/hooks/ui/useLoadingState.ts` |
| `type` | `successful_close` | escreve | `src/hooks/copilot/useLearningMoment.ts` |
| `type` | `suggestRules` | compara, escreve | `src/components/talkx/segments/TalkXSegmentBuilder.tsx`<br>`src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `suggestion` | escreve | `src/components/inbox/copilot/InsightCard.tsx` |
| `type` | `supplier` | compara, escreve | `src/components/catalog/ExternalProductManagement.tsx` |
| `type` | `support` | escreve | `src/components/admin/TrainingMode.tsx` |
| `type` | `svg` | escreve | `supabase/functions/evolution-api/index.ts` |
| `type` | `system` | compara, escreve | `src/hooks/system/useDiagnosticsData.ts`<br>`supabase/functions/_shared/gmail-helpers.ts`<br>`supabase/functions/gmail-sync/index.ts` |
| `type` | `tag` | escreve | `src/components/contacts/ContactSearchWithSuggestions.tsx` |
| `type` | `tag_added` | escreve | `src/components/automations/automationConstants.ts` |
| `type` | `task` | escreve | `src/lib/journey/mappers.ts` |
| `type` | `team_chat` | compara, escreve | `src/hooks/chat/useTeamChatNotifications.ts` |
| `type` | `template` | escreve | `src/hooks/integrations/useTalkXInsights.ts` |
| `type` | `text` | compara, escreve | `analise-prs/resgate-regra8-261118/supabase/functions/ai-multimodal-analysis/index.ts`<br>`src/components/catalog/sendTemplatePayload.ts`<br>`src/components/gmail/EmailRichTextEditor.tsx`<br>`src/components/inbox/AdvancedMessageMenu.tsx`<br>`src/components/inbox/ForwardMessageDialog.tsx`<br>… +18 |
| `type` | `time_inactive` | escreve | `src/components/automations/automationConstants.ts` |
| `type` | `timing` | escreve | `src/hooks/integrations/useTalkXInsights.ts` |
| `type` | `todos` | compara, escreve | `src/hooks/sla/useSlaAlertEvents.ts` |
| `type` | `totp` | escreve | `src/hooks/auth/useMFA.ts` |
| `type` | `transcription` | compara, escreve | `src/components/inbox/search/GlobalSearchResults.tsx`<br>`src/components/inbox/useGlobalSearchData.ts` |
| `type` | `transfer` | compara | `src/components/chatbot/ChatbotFlowEditor.tsx`<br>`src/components/chatbot/ChatbotNodeDialogs.tsx`<br>`src/components/chatbot/chatbotNodeConfig.ts` |
| `type` | `unanswered_question` | escreve | `supabase/functions/_shared/copilot-tick.ts` |
| `type` | `unavailable` | compara | `src/components/contacts/ContactEmptyState.tsx` |
| `type` | `undo` | compara, escreve | `src/components/talkx/segments/TalkXSegmentBuilder.tsx`<br>`src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `unsupported` | compara | `src/components/inbox/chat/MessageBubble.tsx`<br>`src/components/inbox/chat/MessageBubbleUnsupported.tsx`<br>`src/types/chat.ts` |
| `type` | `update` | escreve | `src/hooks/team-chat/useTeamMessages.ts` |
| `type` | `updateRule` | compara, escreve | `src/components/talkx/segments/TalkXSegmentBuilder.tsx`<br>`src/components/talkx/segments/segmentBuilderReducer.ts` |
| `type` | `updated` | compara | `src/hooks/auth/useAuth.tsx` |
| `type` | `upsell` | compara, escreve | `src/components/copilot/UpsellCard.tsx`<br>`src/hooks/chat/useNextBestAction.ts`<br>`src/hooks/copilot/useUpsellSuggestion.ts` |
| `type` | `urgent_conversation` | escreve | `supabase/functions/ai-auto-tag/index.ts` |
| `type` | `url` | compara, escreve | `src/components/inbox/InteractiveMessage.tsx`<br>`src/components/inbox/InteractiveMessageBuilder.tsx`<br>`src/components/inbox/interactive-builder/ButtonTypeHelpers.tsx`<br>`src/components/inbox/interactive-builder/useInteractiveMessage.ts`<br>`supabase/functions/message-delivery/index.ts` |
| `type` | `video` | compara, escreve | `src/components/inbox/ForwardMessageDialog.tsx`<br>`src/components/inbox/LinkPreview.tsx`<br>`src/components/inbox/MediaPreview.tsx`<br>`src/components/inbox/ReplyQuote.tsx`<br>`src/components/inbox/chat/HistoricoBubble.tsx`<br>… +9 |
| `type` | `voice_ai` | compara | `supabase/functions/_shared/multiplix-content.ts`<br>`supabase/functions/multiplix-dispatch/actions/inspect.ts` |
| `type` | `waiting_contacts` | escreve | `src/hooks/business/useQueueGoals.ts` |
| `type` | `websearch` | escreve | `supabase/functions/promogifts-catalog/index.ts` |
| `type` | `website` | escreve | `src/components/inbox/LinkPreview.tsx` |
| `type` | `whatsapp` | escreve | `src/components/inbox/contact-details/ContactActionButtons.tsx` |
| `phase` | `Auditar` | escreve | `analise-prs/resgate-261115/auditoria/ferramentas/auditar-pr.js`<br>`analise-prs/resgate-261115/auditoria/ferramentas/auditar-veredito.js` |
| `phase` | `Confirmar` | escreve | `analise-prs/resgate-261115/auditoria/ferramentas/auditar-pr.js`<br>`analise-prs/resgate-261115/auditoria/ferramentas/auditar-veredito.js` |
| `phase` | `booting` | compara | `src/components/voice/VoiceOrb.tsx`<br>`src/components/voice/VoiceTranscriptArea.tsx`<br>`src/components/voice/usePhaseColors.ts` |
| `phase` | `error` | compara | `src/components/voice/VoiceOrb.tsx`<br>`src/components/voice/VoiceSearchOverlay.tsx`<br>`src/components/voice/usePhaseColors.ts` |
| `phase` | `idle` | compara | `src/components/voice/VoiceOrb.tsx`<br>`src/components/voice/VoiceSearchOverlay.tsx`<br>`src/components/voice/usePhaseColors.ts` |
| `phase` | `listening` | compara | `src/components/voice/AudioFrequencyVisualizer.tsx`<br>`src/components/voice/VoiceOrb.tsx`<br>`src/components/voice/VoiceSearchOverlay.tsx`<br>`src/components/voice/usePhaseColors.ts` |
| `phase` | `processing` | compara | `src/components/voice/AudioFrequencyVisualizer.tsx`<br>`src/components/voice/VoiceOrb.tsx`<br>`src/components/voice/VoiceSearchOverlay.tsx`<br>`src/components/voice/VoiceTranscriptArea.tsx`<br>`src/components/voice/usePhaseColors.ts` |
| `phase` | `speaking` | compara | `src/components/voice/AudioFrequencyVisualizer.tsx`<br>`src/components/voice/VoiceOrb.tsx`<br>`src/components/voice/VoiceSearchOverlay.tsx`<br>`src/components/voice/usePhaseColors.ts` |
| `state` | `CHANNEL_ERROR` | compara | `src/hooks/system/useDiagnosticsData.ts` |
| `state` | `CLOSED` | compara | `src/hooks/system/useDiagnosticsData.ts` |
| `state` | `Established` | compara | `src/lib/calls/adapters/CallEngine.ts`<br>`src/lib/calls/adapters/SipCallAdapter.ts` |
| `state` | `Establishing` | compara | `src/lib/calls/adapters/CallEngine.ts` |
| `state` | `Registered` | compara | `src/hooks/sip/useSipConnection.ts` |
| `state` | `SUBSCRIBED` | compara | `src/hooks/system/useDiagnosticsData.ts` |
| `state` | `TIMED_OUT` | compara | `src/hooks/system/useDiagnosticsData.ts` |
| `state` | `Terminated` | compara | `src/hooks/sip/useSipConnection.ts`<br>`src/lib/calls/adapters/CallEngine.ts` |
| `state` | `Unregistered` | compara | `src/hooks/sip/useSipConnection.ts` |
| `state` | `active` | compara | `src/components/inbox/contact-details/StoryViewer.tsx` |
| `state` | `ativa` | compara | `src/components/monitoring/MonitoringInstancePauses.tsx` |
| `state` | `available` | compara | `supabase/functions/_shared/evolution-webhook-handlers.ts` |
| `state` | `close` | compara | `supabase/functions/connection-health-check/index.ts`<br>`supabase/functions/evolution-api/index.ts` |
| `state` | `closed` | compara, escreve | `src/components/monitoring/hooks/useMonitoringNotifications.ts`<br>`src/hooks/chat/useTypingPresence.ts`<br>`supabase/functions/_shared/ai-circuit.ts` |
| `state` | `confirmed` | compara, escreve | `supabase/functions/_shared/effect-reconcile.ts` |
| … +329 linhas — lista completa em `context.json` | | | |

### E.4 Enums e listas de valores

| Nome | Valores | Onde |
|---|---|---|
| app_role | `admin`, `supervisor`, `special_agent`, `agent` | banco |
| channel_type | `whatsapp`, `instagram`, `telegram`, `messenger`, `webchat`, `email` | banco |
| service_account_type | `google_sheets`, `google_docs`, `google_calendar`, `google_drive`, `dropbox` | banco |
| ai_provider_type | `lovable_ai`, `openai_compatible`, `google_gemini`, `custom_webhook`, `custom_agent` | banco |
| multiplix_dispatch_status | `draft`, `scheduled`, `sending`, `paused`, `completed`, `completed_with_failures`, `failed`, `cancelled` | banco |
| multiplix_recipient_status | `pending`, `sending`, `sent`, `delivered`, `read`, `failed`, `skipped`, `cancelled`, `outcome_unknown` | banco |
| multiplix_item_status | `pending`, `sending`, `sent`, `delivered`, `read`, `failed`, `failed_transient`, `skipped`, `cancelled`, `outcome_unknown` | banco |
| multiplix_block_type | `text`, `voice_ai`, `audio_recorded`, `file` | banco |
| multiplix_eligibility | `eligible`, `no_destination`, `suppressed`, `out_of_scope`, `media_pending`, `connection_unavailable`, `requires_template` | banco |
| talkx_blacklist_reason | `opt_out`, `bounce`, `spam`, `manual`, `other` | banco |
| CHAVE_BLOQUEIOS_DE_LOGIN | 'admin-login-attempts' | `src/components/admin/useBloqueiosDeLogin.ts` |
| CHAVE_LINK_PREVIEW_CACHE_METRICS | 'admin-link-preview-cache-metrics' | `src/components/admin/useLinkPreviewCacheMetrics.ts` |
| CHAVE_RETENCAO_LGPD | 'admin-retencao-lgpd' | `src/components/admin/useRetencaoLgpd.ts` |
| CHAVE_TAREFAS_AGENDADAS | 'admin-cron-jobs' | `src/components/admin/useTarefasAgendadas.ts` |
| TriggerConfigInput | keywords \| number \| text | `src/components/automations/automationConstants.ts` |
| CanalDeSaida | voip \| whatsapp | `src/components/calls/NewCallPanel.tsx` |
| PERIODOS | { value: 'hoje', label: 'Hoje' }, { value: 'ontem', label: 'Ontem' }, { value: '7d', label: '7 dias' }, { value: '30d', label: '30 dias' }, { value: 'mes', label: 'Este mês' }, { value: 'mes_passado', label: 'Mês passado' }, | `src/components/calls/periodos.ts` |
| CatalogRailAlertId | sync \| low_stock | `src/components/catalog/CatalogRail.tsx` |
| CatalogRailFilterKey | in_stock \| featured \| new_30d | `src/components/catalog/CatalogRail.tsx` |
| CATALOG_RAIL_TIPS | 'Use "Enviar" no card para mandar o produto direto no WhatsApp do contato.', 'Filtre por "Em destaque" para montar uma seleção pronta antes da reunião.', 'O filtro "Novidades" traz o que o fornecedor marcou como novidade e ainda está no prazo — bom para prospecção.', 'Estoque baixo aparece no rail: … | `src/components/catalog/CatalogRail.tsx` |
| ProductBadgeKind | out \| bestseller \| new \| featured \| instock | `src/components/catalog/catalogShared.tsx` |
| MessageTemplate | formal \| informal \| promo | `src/components/catalog/sendProductUtils.ts` |
| SendMode | product \| variant | `src/components/catalog/sendProductUtils.ts` |
| EDGE_CONDITIONS | { value: 'true', label: 'Verdadeiro' }, { value: 'false', label: 'Falso' }, | `src/components/chatbot/chatbotNodeConfig.ts` |
| PRESENCE_OPTIONS | { value: 'available', label: 'Disponível (online)' }, { value: 'unavailable', label: 'Indisponível (offline)' }, | `src/components/connections/instancePresenceOptions.ts` |
| ContactViewMode | grid \| list \| table \| map \| kanban \| analytics | `src/components/contacts/ContactViewSwitcher.tsx` |
| AlertLevel | ok \| warning \| critical | `src/components/copilot/SpeedToLeadAlert.tsx` |
| TransparencyLabelVariant | inline \| banner \| badge | `src/components/copilot/TransparencyLabel.tsx` |
| SystemHealthGrade | excelente \| bom \| atencao \| critico | `src/components/dashboard/systemHealth.ts` |
| SystemHealthTone | success \| info \| warning \| danger | `src/components/dashboard/systemHealth.ts` |
| SystemHealthItemStatus | ok \| warn \| bad | `src/components/dashboard/systemHealth.ts` |
| SystemHealthItemId | connections \| failures \| stalled | `src/components/dashboard/systemHealth.ts` |
| GoalStatusTone | success \| primary \| warning \| destructive | `src/components/dashboard/goals/goalsStatus.ts` |
| TrendDirection | up \| down \| neutral | `src/components/dashboard/metrics/types.ts` |
| MetricSize | sm \| md \| lg \| xl | `src/components/dashboard/metrics/types.ts` |
| MetricVariant | default \| success \| warning \| danger \| info | `src/components/dashboard/metrics/types.ts` |
| MOTIVATION_PHRASES | 'Disciplina hoje, resultados amanhã.', 'Cada conversa é uma oportunidade.', 'Constância vence intensidade.', 'Um passo de cada vez, sempre em frente.', 'Excelência é hábito, não acidente.', 'Foco no cliente, resultado garantido.', 'Hoje é um bom dia para superar ontem.', | `src/components/dashboard/overview/motivationPhrases.ts` |
| SLARateTone | success \| warning \| destructive | `src/components/dashboard/sla/slaRate.ts` |
| FeatureState | active \| disabled | `src/components/docs/featuresSectionsData.ts` |
| AchievementType | fast_response \| streak \| first_message \| resolution \| perfect_rating \| level_up \| daily_goal \| speed_demon \| achievement | `src/components/gamification/AchievementToast.tsx` |
| GameType | speed-typing \| quiz \| response-match \| emoji-decode | `src/components/gamification/miniGamesData.ts` |
| EPHEMERAL_OPTIONS | { value: '0', label: 'Desligado' }, { value: '86400', label: '24 horas' }, { value: '604800', label: '7 dias' }, { value: '7776000', label: '90 dias' }, | `src/components/groups/groupEvolutionOptions.ts` |
| MediaVolumeControlVariant | bubble \| overlay \| sidebar | `src/components/inbox/MediaVolumeControl.tsx` |
| TransferTargetType | agent \| queue | `src/components/inbox/TransferDialog.tsx` |
| ResultType | message \| contact \| transcription \| action \| crm | `src/components/inbox/useGlobalSearchData.ts` |
| DateFilter | all \| today \| 7days \| 30days \| 90days | `src/components/inbox/useGlobalSearchData.ts` |
| MediaTypeFilter | all \| text \| image \| video \| audio \| document \| link | `src/components/inbox/useGlobalSearchData.ts` |
| AnalysisPeriod | all \| last_interaction \| today \| 3d \| 7d \| 14d \| 30d \| 90d \| custom | `src/components/inbox/ai-tools/PeriodFilterSelector.tsx` |
| ConversationTab | chat \| files \| ia \| crm \| orders \| history \| tasks \| notes | `src/components/inbox/chat/ConversationTabs.tsx` |
| DialogKey | quickReplies \| slashCommands \| transferDialog \| scheduleDialog \| callDialog \| globalSearch \| chatSearch \| interactiveBuilder \| forwardDialog \| locationPicker \| aiAssistant \| catalogDirect \| whisper \| templatesWithVars \| realtimeTranscription \| closeDialog | `src/components/inbox/chat/dialogKeys.ts` |
| ActiveTool | chatSearch \| objections \| university \| aiAssistant \| summary | `src/components/inbox/chat/dialogKeys.ts` |
| SendTimelineState | done \| current \| pending \| error | `src/components/inbox/chat/messageSendTimeline.ts` |
| EstadoDeEnvio | queued \| inFlight \| failed | `src/components/inbox/chat/messageSendTimeline.ts` |
| MorphState | idle \| loading \| success \| error | `src/components/inbox/chat/motion/MorphButton.tsx` |
| MotionTone | info \| primary \| success \| warning \| destructive \| whatsapp | `src/components/inbox/chat/motion/tone.ts` |
| StoryMediaKind | image \| video \| text | `src/components/inbox/contact-details/storyUtils.ts` |
| SidebarSectionTone | blue \| purple \| green | `src/components/inbox/contact-details/sidebar/SidebarSection.tsx` |
| SinguDetailKind | metaprograms \| fears \| decision \| budget \| influencers \| rapport \| objections | `src/components/inbox/contact-details/sidebar/SinguProfileDetailSheet.tsx` |
| SIDEBAR_SECTIONS | 'professional', 'personal', 'singu', 'intelligence', 'delivery', 'memoria', 'atendimento', 'crm360', 'sla-timeline', 'campos' | `src/components/inbox/contact-details/sidebar/sidebarSections.ts` |
| ReopenAction | reopen \| unarchive | `src/components/inbox/conversation-list/ConversationReopenDialog.tsx` |
| MainTab | open \| resolved \| search | `src/components/inbox/conversation-list/StatusChips.tsx` |
| SubTab | attending \| waiting | `src/components/inbox/conversation-list/StatusChips.tsx` |
| ChipTab | all \| unread \| attending \| waiting \| resolved \| archived | `src/components/inbox/conversation-list/StatusChips.tsx` |
| SearchStatus | idle \| typing \| loading \| ok \| empty \| error \| paused | `src/components/inbox/location-picker/useAddressAutocomplete.ts` |
| LocationOrigin | suggest \| forward \| click \| gps | `src/components/inbox/location-picker/useLocationPicker.ts` |
| FileThumbSize | card \| row \| cell | `src/components/inbox/tabs/FileThumb.tsx` |
| KpiTone | blue \| green \| purple \| yellow \| red | `src/components/inbox/tabs/KpiStrip.tsx` |
| SenderAvatarSize | sm \| md | `src/components/inbox/tabs/SenderAvatar.tsx` |
| DocumentFamily | pdf \| sheet \| doc \| ppt \| archive \| generic | `src/components/inbox/tabs/fileDisplay.ts` |
| GlowToken | primary \| success \| warning \| info \| muted | `src/components/inbox/tabs/journey/motion/presets.ts` |
| TimePeriod | 1h \| 6h \| 12h \| 24h \| 7d | `src/components/monitoring/hooks/types.ts` |
| AlertSeverity | critical \| warning | `src/components/monitoring/hooks/useConnectionIncidents.ts` |
| INSTANCE_PAUSES_QUERY_KEY | 'instance-pauses' | `src/components/monitoring/hooks/useInstancePauses.ts` |
| MetricStatus | good \| warning \| critical | `src/components/performance/metricThresholds.ts` |
| PeriodOption | 7d \| 14d \| 30d \| custom | `src/components/queues/PeriodSelector.tsx` |
| QueueDistribution | least_busy \| round_robin \| skill | `src/components/queues/queueDistribution.ts` |
| ProviderType | lovable_ai \| openai_compatible \| google_gemini \| custom_webhook \| custom_agent | `src/components/settings/ai-providers/types.ts` |
| MediaType | stickers \| audio_memes \| custom_emojis | `src/components/settings/media-library/useMediaLibrary.ts` |
| PRESET_FIXED_OVERRIDES | 'gradient-success' | `src/components/settings/theme/presets.ts` |
| AudienceFilterKey | contact_status \| company \| funnel_stage \| seller \| rfm \| location | `src/components/talkx/TalkXAudienceFilters.tsx` |
| TalkXPreviewMode | raw \| resolved | `src/components/talkx/TalkXMessagePreview.tsx` |
| TalkXTopView | tabs \| wizard \| monitor \| scheduled \| running \| paused \| report | `src/components/talkx/TalkXView.tsx` |
| AnalyticsPeriod | 7d \| 30d \| 90d \| month \| custom | `src/components/talkx/talkxAnalyticsFilters.ts` |
| TalkxInteractiveButtonType | reply \| link | `src/components/talkx/talkxInteractive.ts` |
| TalkxInteractiveMode | none \| buttons \| poll | `src/components/talkx/talkxInteractive.ts` |
| TalkXScreen | monitor \| scheduled \| running \| paused \| report | `src/components/talkx/talkxRoute.ts` |
| TALKX_TABS | 'overview', 'segments', 'templates', 'suppression', 'monitor', 'analytics' | `src/components/talkx/talkxRoute.ts` |
| TALKX_PAUSED_TABS | 'visao-geral', 'segmentos', 'destinatarios', 'mensagens', 'agendamentos', 'analises', 'historico', 'configuracoes', | `src/components/talkx/talkxRoute.ts` |
| ConflictAction | skip \| overwrite \| copy | `src/components/talkx/talkxTemplateFile.ts` |
| TalkXTemplateTab | conteudo \| ab \| historico | `src/components/talkx/talkxTemplateRoute.ts` |
| AudienceSource | contacts \| segment \| crm360 | `src/components/talkx/useCampaignEditor.ts` |
| CampaignRowActionId | view \| edit \| start \| pause \| resume \| duplicate \| cancel \| delete | `src/components/talkx/useCampaignRowActions.tsx` |
| CampaignRowConfirmKind | start \| pause \| duplicate \| cancel \| delete | `src/components/talkx/useCampaignRowActions.tsx` |
| TalkXLifecycleKind | start \| pause \| resume \| cancel \| schedule | `src/components/talkx/useTalkXLifecycle.tsx` |
| TalkxMediaType | image \| video \| document \| audio | `src/components/talkx/useTalkXMediaUpload.ts` |
| TALKX_MEDIA_MIME_TYPES | 'image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'audio/ogg', 'audio/mpeg', 'audio/mp4', | `src/components/talkx/useTalkXMediaUpload.ts` |
| WizardAudienceStatus | server \| loading \| error \| manual \| manualNarrows \| none | `src/components/talkx/useWizardAudienceSummary.ts` |
| PerformancePeriod | 7d \| 30d \| 90d | `src/components/talkx/analytics/AnalyticsPerformanceChart.tsx` |
| TalkXHelpKind | artigo \| guia | `src/components/talkx/help/talkxHelpIndex.ts` |
| TalkXHelpLevel | Iniciante \| Intermediário \| Avançado | `src/components/talkx/help/talkxHelpIndex.ts` |
| PillTone | success \| danger \| warning \| info \| violet \| muted | `src/components/talkx/kit/constants.ts` |
| TileColor | blue \| red \| green \| violet \| amber | `src/components/talkx/kit/constants.ts` |
| TEMPLATE_CATEGORIES | 'boas-vindas', 'vendas', 'promocao', 'follow-up', 'pos-venda', 'reativacao', 'catalogo', 'sazonal', 'financeiro', 'geral', | `src/components/talkx/kit/constants.ts` |
| VARIABLE_KEYS | '{{nome}}', '{{nome_completo}}', '{{apelido}}', '{{empresa}}', '{{saudacao}}', '{{vendedor}}', '{{data_atual}}', '{{data}}', '{{telefone}}', '{{link}}' | `src/components/talkx/kit/constants.ts` |
| TalkXTone | primary \| danger \| success \| violet | `src/components/talkx/kit/dialogs.tsx` |
| TALKX_FORCED_STATES | 'empty', 'loading', 'error', 'crm', 'wa', 'perm' | `src/components/talkx/kit/forcedState.ts` |
| InsightType | timing \| template \| reactivation \| links \| segment | `src/components/talkx/kit/insight.tsx` |
| InsightPriority | high \| medium \| low | `src/components/talkx/kit/insight.tsx` |
| KpiComparisonKind | relative \| points | `src/components/talkx/kit/kpi.tsx` |
| KpiVisual | bars \| ring \| none | `src/components/talkx/kit/kpi.tsx` |
| TalkXSortDir | asc \| desc | `src/components/talkx/kit/table.tsx` |
| TalkXReportGranularity | day \| hour | `src/components/talkx/report/talkxReportCharts.ts` |
| TalkXReportFunnelStepKey | sent \| delivered \| replied \| clicked \| converted | `src/components/talkx/report/talkxReportCharts.ts` |
| TalkXReportHeatmapMetric | replied \| sent \| clicked | `src/components/talkx/report/talkxReportCharts.ts` |
| TalkXSegmentsSubtab | preview \| overlap | `src/components/talkx/segments/talkxSegmentsRoute.ts` |
| LEDGER_STATUS | 'suprimido', 'expirado', 'removido', 'todos' | `src/components/talkx/suppression/talkxSuppressionLedger.ts` |
| TalkXCronState | sem_agendamento \| parado \| falhando \| em_dia | `src/components/talkx/tracking/talkxCronRuns.ts` |
| TalkXDataJobState | desativado \| em_execucao \| nunca_executou \| atrasado \| em_dia | `src/components/talkx/tracking/talkxDataJobs.ts` |
| TalkXWorkerState | sending \| stalled \| paused_manual \| paused_auto \| done \| idle | `src/components/talkx/tracking/talkxHealth.ts` |
| SUMMARY_WINDOWS | { id: '24h', label: 'Últimas 24 horas', minutes: 1440 }, { id: '12h', label: 'Últimas 12 horas', minutes: 720 }, { id: '6h', label: 'Últimas 6 horas', minutes: 360 }, | `src/components/talkx/tracking/talkxSentSummary.ts` |
| TalkXServerInsightId | best-window \| segment-lift \| best-template \| low-clicks | `src/components/talkx/tracking/talkxServerInsights.ts` |
| TalkXServerInsightPriority | high \| medium \| low | `src/components/talkx/tracking/talkxServerInsights.ts` |
| TransitionVariantName | none \| fade \| slide \| zoom \| flip \| parallax | `src/components/transitions/transitionVariants.ts` |
| SlideDirection | left \| right \| up \| down | `src/components/transitions/transitionVariants.ts` |
| FlipAxis | x \| y | `src/components/transitions/transitionVariants.ts` |
| CommandCategory | navigation \| action \| search \| recent \| talkx | `src/components/ui/command-palette-data.tsx` |
| InfoOrigin | gerado \| calculado \| manual \| importado | `src/components/ui/info-origin-badge.tsx` |
| BrindeLetter | B \| R \| I \| N \| D \| E | `src/data/copilot/brinde-questions.ts` |
| FaseVenda | inicio \| meio \| fim | `src/data/copilot/sale-stages.ts` |
| SALE_STAGES | 'novo_contato', 'qualificando', 'apresentando', 'negociando', 'fechando', 'pos_venda', 'perdido', | `src/data/copilot/sale-stages.ts` |
| PlayCategory | descoberta \| ancoragem \| urgencia \| fechamento \| relacionamento \| objection | `src/data/copilot/winning-plays.ts` |
| SaleStage | E1 \| E2 \| E3 \| E4 \| E5 \| E6 | `src/data/copilot/winning-plays.ts` |
| BrindeLetter | B \| R \| I \| N \| D \| E | `src/data/copilot/winning-plays.ts` |
| UnidadeDoLimiar | tokens \| fracao \| desconhecida | `src/hooks/admin/useAiAlertThresholds.ts` |
| CHAVE_KILL_SWITCH_IA | 'admin-ai-kill-switch' | `src/hooks/admin/useAiKillSwitch.ts` |
| CrmSyncGravidade | parado \| desligado \| atencao \| ok | `src/hooks/admin/useCrmSyncHealth.ts` |
| PublicoDeRota | collaborator \| group | `src/hooks/admin/useExternalChannelRouting.ts` |
| ROTAS_QUERY_KEY | 'admin', 'external-channel-routing' | `src/hooks/admin/useExternalChannelRouting.ts` |
| JanelaFilaIa | 24h \| 7d \| 30d | `src/hooks/admin/useFilaIa.ts` |
| CHAVE_MATRIZ_DE_IDENTIDADES | 'admin-identity-matrix' | `src/hooks/admin/useMatrizDeIdentidades.ts` |
| JanelaMetricas | 24h \| 7d \| 30d | `src/hooks/admin/useMetricasOperacao.ts` |
| EstadoEdge | ok \| fora \| negado \| erro | `src/hooks/admin/useSaudeSistema.ts` |
| OPEN_CONVERSATION_STATUSES | 'open', 'waiting', 'pending' | `src/hooks/admin/useSupervisorQueue.ts` |
| DEPARA_QUERY_KEY | 'admin', 'tarefa-times-dp' | `src/hooks/admin/useTarefaTimesDp.ts` |
| JanelaUtilidadeIa | 24h \| 7d \| 30d | `src/hooks/admin/useUtilidadeIa.ts` |
| CHAVE_VISAO_GERAL_DE_DEPARTAMENTOS | 'admin-departments-overview' | `src/hooks/admin/useVisaoGeralDeDepartamentos.ts` |
| AGENT_PENDING_COUNTS_KEY | 'agents-pending-counts' | `src/hooks/agents/useAgentPendingCounts.ts` |
| AGENT_RECENT_SENDS_KEY | 'agents-recent-sends' | `src/hooks/agents/useAgentRecentSends.ts` |
| AGENT_WORKLOAD_KEY | 'agents-workload' | `src/hooks/agents/useAgentWorkload.ts` |
| JANELAS_ORCAMENTO | 7, 30, 90 | `src/hooks/analytics/useAIBudgetSummary.ts` |
| TimeFilter | 1h \| 6h \| 24h \| 7d \| 30d | `src/hooks/analytics/useAIUsageDashboard.ts` |
| WidgetSize | small \| medium \| large \| full | `src/hooks/analytics/useDashboardWidgets.ts` |
| InsightPeriod | 24h \| 7d \| 30d | `src/hooks/analytics/useRecentAnalyses.ts` |
| Atividade | venda \| compra \| atendimento \| supervisao | `src/hooks/assistant/useAssistantProfile.ts` |
| AjudaPreferida | sempre \| relevante \| sob_demanda | `src/hooks/assistant/useAssistantProfile.ts` |
| TomPreferido | direto \| consultivo \| formal | `src/hooks/assistant/useAssistantProfile.ts` |
| MFA_TOTP_QUERY_KEY | 'mfa-verified-totp' | `src/hooks/auth/useMFA.ts` |
| ReauthMotivo | senha_incorreta \| conta_bloqueada \| indisponivel \| rede \| codigo_necessario \| codigo_incorreto | `src/hooks/auth/useReauthentication.ts` |
| OWN_PROFILE_QUERY_KEY | 'profile' | `src/hooks/auth/useSecureProfile.ts` |
| CSATPeriod | today \| week \| month | `src/hooks/business/useCSATDispatchStats.ts` |
| CRISIS_ALERTS_QUERY_KEY | 'crisis-room-alerts' | `src/hooks/business/useCrisisRoomAlerts.ts` |
| CrisisMetricKey | unanswered_messages \| queue_ratio \| sla_breached \| online_agents | `src/hooks/business/useCrisisRoomMetrics.ts` |
| CrisisSeverity | ok \| warning \| critical \| unknown | `src/hooks/business/useCrisisRoomMetrics.ts` |
| CRISIS_ROOM_QUERY_KEY | 'crisis-room-snapshot' | `src/hooks/business/useCrisisRoomMetrics.ts` |
| QUEUE_GOAL_BANDS | 50, 75, 100 | `src/hooks/business/useQueueGoals.ts` |
| QUEUE_GOAL_BANDS_INVERTED | 25, 50, 75 | `src/hooks/business/useQueueGoals.ts` |
| SNOOZE_DURATIONS | '1h', '3h', 'tomorrow', 'nextweek' | `src/hooks/chat/snoozeDurations.ts` |
| AutomationSuggestionFailure | quota \| network \| other | `src/hooks/chat/useAutomationSuggestions.ts` |
| SearchFilter | all \| text \| image \| video \| audio \| document \| link | `src/hooks/chat/useChatSearch.ts` |
| DatePreset | all \| last_interaction \| today \| 3d \| 7d \| 14d \| 30d \| 90d \| custom | `src/hooks/chat/useChatSearch.ts` |
| ContactMediaKind | image \| video \| audio \| document \| sticker | `src/hooks/chat/useContactMedia.ts` |
| TimelineEventKind | message_in \| message_out \| note \| transfer \| assign \| file \| task \| deal \| close \| reopen \| call | `src/hooks/chat/useConversationHistoryTimeline.ts` |
| TimelineTypeFilter | all \| messages \| notes \| tasks \| transfers \| files \| deals \| calls | `src/hooks/chat/useConversationHistoryTimeline.ts` |
| FilesViewMode | grid \| list \| table | `src/hooks/chat/useFilesViewState.ts` |
| FilesSort | recent \| old \| biggest \| alpha | `src/hooks/chat/useFilesViewState.ts` |
| FILES_COLUMNS | 3, 4, 5, 6, 8 | `src/hooks/chat/useFilesViewState.ts` |
| ForwardTargetType | contact \| group | `src/hooks/chat/useForwardMedia.ts` |
| ForwardMediaKind | image \| video \| audio \| document | `src/hooks/chat/useForwardMedia.ts` |
| PdfThumbnailEstado | loading \| ready \| sem-previa \| erro | `src/hooks/chat/usePdfThumbnail.ts` |
| ProductAvailability | disponivel \| confirmar | `src/hooks/chat/useRecommendedProducts.ts` |
| ReportReason | spam \| improprio \| urgencia \| outro | `src/hooks/chat/useReportMessage.ts` |
| ScheduledMessageStatus | pending \| sent \| failed \| cancelled | `src/hooks/chat/useScheduledMessages.ts` |
| REPORT_TYPES | { value: 'dashboard_summary', label: 'Resumo do Dashboard', icon: 'BarChart3', description: 'Métricas gerais de atendimento' }, { value: 'agent_performance', label: 'Performance de Agentes', icon: 'Users', description: 'Relatório individual por agente' }, { value: 'conversation_analytics', label: 'A … | `src/hooks/chat/useScheduledReports.ts` |
| FREQUENCIES | { value: 'daily', label: 'Diário', description: 'Todos os dias às 8h' }, { value: 'weekly', label: 'Semanal', description: 'Toda segunda-feira às 8h' }, { value: 'monthly', label: 'Mensal', description: 'Primeiro dia do mês às 8h' }, | `src/hooks/chat/useScheduledReports.ts` |
| FORMATS | { value: 'pdf', label: 'PDF' }, { value: 'excel', label: 'Excel' }, | `src/hooks/chat/useScheduledReports.ts` |
| MotivoRecusaSussurro | contato_invalido \| sem_responsavel \| sem_perfil \| falha | `src/hooks/chat/useWhisperMessagesMutation.ts` |
| JourneyActorViewKind | self \| user \| contact \| system | `src/hooks/chat/journey/useJourneyActors.ts` |
| SpeechErrorCode | permission \| no-speech \| network \| device \| unknown | `src/hooks/communication/useSpeechToText.ts` |
| SinalConclusao | transicao_de_status \| carimbo_recente \| ausente | `src/hooks/communication/useTranscriptionNotifications.ts` |
| MotivoAviso | responsavel_proprio \| sem_responsavel \| responsavel_desconhecido \| consulta_sem_resposta \| outro_responsavel | `src/hooks/communication/useTranscriptionNotifications.ts` |
| CapabilityState | unset \| yes \| no | `src/hooks/connections/useConnectionCapabilities.ts` |
| SaveCapabilitiesResult | saved \| denied \| error | `src/hooks/connections/useConnectionCapabilities.ts` |
| CAPABILITY_KEYS | { cap: 'ptt', label: 'Áudio / nota de voz' }, { cap: 'image', label: 'Imagem' }, { cap: 'video', label: 'Vídeo' }, { cap: 'document', label: 'Documento' }, | `src/hooks/connections/useConnectionCapabilities.ts` |
| INSTANCE_PAUSES_CONEXOES_KEY | ...INSTANCE_PAUSES_QUERY_KEY, 'conexoes' | `src/hooks/connections/useInstancePauseControls.ts` |
| CONTACTS_V2_AREAS | 'toolbar', 'cards', 'detalhe', 'empresa', 'edicao', 'protecao' | `src/hooks/contacts/useContactsV2Flags.ts` |
| AttachmentType | catalog \| product_photo \| price_table \| mockup | `src/hooks/copilot/useAttachmentSuggestion.ts` |
| AudioToneType | angry \| frustrated \| enthusiastic \| neutral \| uncertain | `src/hooks/copilot/useAudioTone.ts` |
| BiasCategory | unrealistic_promise \| competitor_derogation \| excessive_informality \| pressure_tactic \| exclusionary_language | `src/hooks/copilot/useBiasChecker.ts` |
| EditLevel | igual \| pouco \| muito | `src/hooks/copilot/useCopilotFeedback.ts` |
| FeedbackRating | positive \| negative | `src/hooks/copilot/useCopilotFeedback.ts` |
| FeedbackReason | errou_fato \| tom_errado \| fora_de_hora \| generica | `src/hooks/copilot/useCopilotFeedback.ts` |
| HELP_QUEUE_KEY | 'copilot-help-queue' | `src/hooks/copilot/useCopilotHelpRequests.ts` |
| SuggestionOutcome | accepted \| edited \| rejected \| ignored | `src/hooks/copilot/useCopilotLearning.ts` |
| OutcomeKind | closed \| lost | `src/hooks/copilot/useCopilotOutcome.ts` |
| JANELAS_DIAS | 7, 14, 30 | `src/hooks/copilot/useCopilotRetention.ts` |
| BrindeLetter | B \| R \| I \| N \| D \| E | `src/hooks/copilot/useCopilotSession.ts` |
| InsightPriority | critical \| high \| medium \| low | `src/hooks/copilot/useCopilotSupervisor.ts` |
| InsightSource | objection \| purchase_signal \| speed_to_lead \| guardrail \| silence \| loss_risk \| discount_guardrail \| deadline | `src/hooks/copilot/useCopilotSupervisor.ts` |
| DeadlineFeasibility | ok \| tight \| impossible | `src/hooks/copilot/useDeadlineCalculator.ts` |
| LeadTemperature | cold \| warm \| hot | `src/hooks/copilot/useLeadThermometer.ts` |
| LearningMomentType | new_objection \| unknown_product \| successful_close \| missed_upsell \| price_negotiation_won \| customer_escalation | `src/hooks/copilot/useLearningMoment.ts` |
| LearningTag | exemplar \| anti_pattern \| objection_win \| closing_technique | `src/hooks/copilot/useLearningMoments.ts` |
| SuggestionPath | avancar \| descobrir \| relacionar | `src/hooks/copilot/useLiveSuggestions.ts` |
| LogoFormat | vector \| raster_hq \| raster_lq \| unknown | `src/hooks/copilot/useLogoAnalysis.ts` |
| LogoComplexity | simple \| medium \| complex | `src/hooks/copilot/useLogoAnalysis.ts` |
| LossRiskLevel | low \| medium \| high | `src/hooks/copilot/useLossRiskDetector.ts` |
| PrivacyRisk | none \| low \| medium \| high | `src/hooks/copilot/useMediaPrivacy.ts` |
| ObjectionCatalogStatus | pending_review \| approved \| rejected | `src/hooks/copilot/useObjectionCatalog.ts` |
| ObjeçãoType | preco \| prazo \| quantidade_minima \| concorrente \| chefe \| qualidade \| frete \| generica | `src/hooks/copilot/useObjectionHandler.ts` |
| PIIType | cpf \| cnpj \| phone \| email \| card \| address | `src/hooks/copilot/usePIIDetector.ts` |
| RadarMode | mini \| normal \| focus | `src/hooks/copilot/useRadarPanel.ts` |
| RADAR_CARD_IDS | 'stage', 'brinde', 'suggestions', 'next_step', 'alerts', 'products', 'decision_maker', | `src/hooks/copilot/useRadarPanel.ts` |
| RolePlayCharacter | hr-budget-constrained \| marketing-deadline-pressure \| procurement-skeptical \| ceo-time-limited \| reseller-price-hunter | `src/hooks/copilot/useRolePlaySimulator.ts` |
| ResponseUrgency | ok \| slow \| critical | `src/hooks/copilot/useSpeedToLead.ts` |
| StallType | thinking \| busy \| silent \| ghosted | `src/hooks/copilot/useStallDetector.ts` |
| EscalationLevel | none \| high \| critical | `src/hooks/copilot/useUrgencyEscalation.ts` |
| VendorLevel | junior \| pleno \| senior \| supervisor | `src/hooks/copilot/useVendorAuthorization.ts` |
| SensitiveAction | discount_above_10 \| discount_above_20 \| payment_extension \| price_history_view \| bulk_negotiation \| competitor_price_match \| free_mockup | `src/hooks/copilot/useVendorAuthorization.ts` |
| DictationState | idle \| recording \| transcribing \| generating \| error | `src/hooks/copilot/useVoiceDictation.ts` |
| PresenceStatus | online \| away \| offline | `src/hooks/crm/useAgentPresence.ts` |
| ConsentStatus | granted \| unknown \| revoked | `src/hooks/crm/useContactConsentHistory.ts` |
| ContactNoteCategory | note \| fact \| objection \| promise | `src/hooks/crm/useContactNotes.ts` |
| PromiseStatus | proposta \| confirmada \| alterada \| cancelada \| cumprida | `src/hooks/crm/useContactNotes.ts` |
| MemoryItemOrigem | humano \| ia | `src/hooks/crm/useConversationMemory.ts` |
| MemoryItemNatureza | declarado \| hipotese \| confirmado | `src/hooks/crm/useConversationMemory.ts` |
| ConversationMemoryStatus | loading \| ok \| empty \| error | `src/hooks/crm/useConversationMemory.ts` |
| EmailContactContextStatus | disabled \| loading \| not_linked \| ambiguous \| permission_denied \| error \| available | `src/hooks/crm/useEmailContactContext.ts` |
| EstadoSalvamento | parado \| salvando \| erro | `src/hooks/crm/useSalvarConversationMemory.ts` |
| DAILY_KPIS_PERIODS | 7, 30, 90 | `src/hooks/dashboard/useDailyMetricsKpis.ts` |
| ACOES_INDISPONIVEIS_NO_GO | 'toggle-ephemeral', 'invite-info', 'send-template', 'set-presence', 'get-settings', | `src/hooks/evolution/acaoIndisponivelNoGo.ts` |
| HttpMethod | GET \| POST \| PUT \| PATCH \| DELETE | `src/hooks/evolution/useEvolutionApiCore.ts` |
| EvolutionFlavor | go \| v2 | `src/hooks/evolution/useEvolutionFlavor.ts` |
| FeedbackType | success \| error \| warning \| info \| loading | `src/hooks/feedback/feedbackTypes.ts` |
| GmailSyncStatus | pending \| syncing \| synced \| error \| reauth_required | `src/hooks/gmail/gmailTypes.ts` |
| ContactUnreadEmailsStatus | idle \| loading \| ok \| erro | `src/hooks/gmail/useContactUnreadEmails.ts` |
| UnreadEmailCountStatus | loading \| ok \| erro | `src/hooks/gmail/useUnreadEmailCount.ts` |
| GROUP_CATEGORIES | { value: 'orcamentos', label: 'Orçamentos \| Fornecedores', color: 'text-info', icon: '📋' }, { value: 'aprovacao', label: 'Aprovação \| Fornecedores', color: 'text-success', icon: '✅' }, { value: 'os', label: 'O.S. \| Fornecedores', color: 'text-warning', icon: '🔧' }, { value: 'acerto', label: 'Acerto … | `src/hooks/groups/types.ts` |
| ConversationStatus | open \| waiting \| resolved \| archived | `src/hooks/inbox/conversationArchive.ts` |
| ConnectionBannerLevel | ok \| warn \| down | `src/hooks/inbox/useConnectionHealthBanner.ts` |
| INBOX_FILTER_PRESETS_QUERY_KEY | 'saved-filters', INBOX_FILTER_PRESET_ENTITY, | `src/hooks/inbox/useInboxFilterPresets.ts` |
| InboxScope | department \| all | `src/hooks/inbox/useInboxScopePermissions.ts` |
| QrAttemptStatus | pending \| connected \| expired \| error | `src/hooks/inbox/useQrAttempts.ts` |
| RecuperacaoMidiaStatus | ok \| ja_permanente \| indisponivel \| negado \| erro | `src/hooks/inbox/useRecuperarMidia.ts` |
| CatalogSendStatus | sent \| partial \| failed | `src/hooks/integrations/useCatalogContactSearch.ts` |
| CatalogSendTemplate | formal \| informal \| promo \| custom | `src/hooks/integrations/useCatalogContactSearch.ts` |
| CATALOG_SEND_EVENTS_KEY | 'catalog-send-events' | `src/hooks/integrations/useCatalogRecentSends.ts` |
| EMAIL_SIGNATURES_QUERY_KEY | 'email-signatures' | `src/hooks/integrations/useEmailSignatures.ts` |
| EmailThreadForContactStatus | loading \| found \| none \| error | `src/hooks/integrations/useEmailThreadForContact.ts` |
| CatalogErrorCode | CATALOG_UPSTREAM_ERROR \| CATALOG_NOT_CONFIGURED \| CATALOG_CREDENTIALS_INVALID \| CATALOG_INTERNAL_ERROR \| CATALOG_RATE_LIMITED | `src/hooks/integrations/useExternalCatalog.ts` |
| EmailThreadStatusFilter | open \| pending \| resolved \| archived | `src/hooks/integrations/useGmail.ts` |
| GmailLabelListVisibility | labelShow \| labelShowIfUnread \| labelHide | `src/hooks/integrations/useGmailLabels.ts` |
| GmailLabelMessageListVisibility | show \| hide | `src/hooks/integrations/useGmailLabels.ts` |
| DraftAutosaveStatus | idle \| saving \| saved \| error | `src/hooks/integrations/useMultiplixDraftAutosave.ts` |
| MULTIPLIX_PRESSAO_KEY | 'multiplix-pressao' | `src/hooks/integrations/useMultiplixPressao.ts` |
| MultiplixReplyAttribution | linked \| inferred | `src/hooks/integrations/useMultiplixReplies.ts` |
| MultiplixRepliesStatus | idle \| loading \| error \| empty \| ready | `src/hooks/integrations/useMultiplixReplies.ts` |
| MULTIPLIX_SAVED_AUDIENCES_KEY | 'multiplix-saved-audiences' | `src/hooks/integrations/useMultiplixSavedAudiences.ts` |
| QuarantineFilter | all \| pending \| allowed \| deleted \| whitelisted | `src/hooks/integrations/useQuarantineMedia.ts` |
| QuarantineDecision | allowed \| deleted \| whitelisted | `src/hooks/integrations/useQuarantineMedia.ts` |
| TalkXRecurrenceFrequency | daily \| weekly | `src/hooks/integrations/useTalkX.ts` |
| TalkXAbMetric | reply_rate \| click_rate \| delivery_rate | `src/hooks/integrations/useTalkXAbStats.ts` |
| TalkXHeatmapRpcMetric | sent \| delivered \| replied \| responded | `src/hooks/integrations/useTalkXCampaignHeatmap.ts` |
| TalkXCampaignSortField | name \| status \| sent_count \| scheduled_at \| created_at | `src/hooks/integrations/useTalkXCampaignList.ts` |
| TALKX_CAMPAIGN_PAGE_SIZES | 10, 20, 50 | `src/hooks/integrations/useTalkXCampaignList.ts` |
| TALKX_CAMPAIGN_SEARCH_COLUMNS | 'name', 'description', 'message_template' | `src/hooks/integrations/useTalkXCampaignList.ts` |
| TalkXCrmLinkIssueStatus | no_phone \| invalid_phone \| no_match \| conflict \| error | `src/hooks/integrations/useTalkXCrmLinkBatch.ts` |
| TalkXAlertTone | danger \| warning \| info | `src/hooks/integrations/useTalkXEngineAlerts.ts` |
| TalkXEventType | created \| updated \| scheduled \| started \| paused \| resumed \| cancelled \| completed \| note | `src/hooks/integrations/useTalkXEvents.ts` |
| TalkXClientEventType | note \| checklist \| segments_reviewed | `src/hooks/integrations/useTalkXEvents.ts` |
| TalkXInsightAction | new-campaign \| templates \| campaigns | `src/hooks/integrations/useTalkXInsights.ts` |
| TalkXLaunchCheckSeverity | ok \| warn \| block | `src/hooks/integrations/useTalkXLaunchChecks.ts` |
| TalkXLiveStatus | connecting \| live \| degraded \| offline | `src/hooks/integrations/useTalkXLiveChannel.ts` |
| TalkXOptoutMatchMode | exact \| contains | `src/hooks/integrations/useTalkXOptoutKeywords.ts` |
| CHAVE_PALAVRAS_SAIDA | 'talkx-optout-keywords' | `src/hooks/integrations/useTalkXOptoutKeywords.ts` |
| TalkXResumeChecklistItemKey | segments \| templates \| limits \| schedule \| autoresponse | `src/hooks/integrations/useTalkXResumeChecklist.ts` |
| TalkXResumeChecklistVerification | auto \| manual | `src/hooks/integrations/useTalkXResumeChecklist.ts` |
| TalkXResumeChecklistStatus | ok \| attention \| pending \| done \| unknown | `src/hooks/integrations/useTalkXResumeChecklist.ts` |
| RuleField | tags \| company \| contact_type \| conversation_status \| channel_type \| consent_status \| lead_score \| risk_score \| ai_priority \| ai_sentiment \| lead_origin \| updated_at \| created_at \| email \| city \| state \| assigned_to \| group_category \| real_sector \| real_uf \| relationship_stage \| rfm_segment | `src/hooks/integrations/useTalkXSegments.ts` |
| RuleOp | eq \| neq \| contains \| not_contains \| gt \| gte \| lt \| lte \| in_last_days \| not_in_last_days \| is_set \| is_empty | `src/hooks/integrations/useTalkXSegments.ts` |
| SegmentJoin | and \| or | `src/hooks/integrations/useTalkXSegments.ts` |
| TalkXSegmentBulkAction | draft \| activate \| deactivate \| archive \| tag | `src/hooks/integrations/useTalkXSegments.ts` |
| TalkXSegmentsViewMode | list \| grid | `src/hooks/integrations/useTalkXSegments.ts` |
| LIBRARY_STATS_QUERY_KEY | 'talkx-segment-library-stats', SEGMENT_TIMEZONE | `src/hooks/integrations/useTalkXSegments.ts` |
| SEGMENT_LIBRARY_PAGE_SIZES | 8, 10, 20, 50 | `src/hooks/integrations/useTalkXSegments.ts` |
| TalkXResumeBlocker | connection_not_connected \| outside_send_window \| recipients_suppressed | `src/hooks/integrations/useTalkXServerResumePrecheck.ts` |
| SuppressionActivityAction | add \| remove \| update \| import \| export | `src/hooks/integrations/useTalkXSuppression.ts` |
| SUPPRESSION_ACTIVITY_EVENT_TYPES | 'suppression_add', 'suppression_remove', 'suppression_update', 'suppression_import', 'suppression_export', | `src/hooks/integrations/useTalkXSuppression.ts` |
| SuppressionReasonTone | informativo \| alerta \| crítico | `src/hooks/integrations/useTalkXSuppressionReasons.ts` |
| SUPPRESSION_REASONS_QUERY_KEY | 'talkx-suppression-reasons' | `src/hooks/integrations/useTalkXSuppressionReasons.ts` |
| TALKX_TEMPLATE_STATS_PERIODS | 7, 30, 90 | `src/hooks/integrations/useTalkXTemplateStats.ts` |
| … +261 linhas — lista completa em `context.json` | | |

## F. Validações de entrada

### F.1 Schemas Zod

- **loginSchema** (`src/hooks/auth/useAuthForm.ts`, z.object):
  ```ts
  { email: z.string().email('Email inválido'), password: z.string().min(1, 'Senha é obrigatória'), }
  ```
- **slaRowSchema** (`src/hooks/sla/useSLANotifications.ts`, z.object):
  ```ts
  { id: z.string().uuid(), contact_id: z.string().uuid().nullable(), first_message_at: z.string(), first_response_at: z.string().nullable(), first_response_breached: z.boolean().nullable(), sla_configuration_id: z.string().uuid().nullable().optional(), }
  ```
- **slaRuleScopeSchema** (`src/hooks/sla/useSLANotifications.ts`, z.object):
  ```ts
  { contact_id: z.string().uuid().nullable().optional(), company: z.string().nullable().optional(), job_title: z.string().nullable().optional(), contact_type: z.string().nullable().optional(), queue_id: z.string().uuid().nullable().optional(), agent_id: z.string().uuid().nullable().optional(), metadata: z .object({ notify_on_warning: z.boolean().nullish(), escalation_notes: z.string().nullish(), }) .nullish(), }
  ```
- **contatoSchema** (`src/lib/zappSchemas.ts`, z.object):
  ```ts
  { nome: z.string().min(1), telefone: z.string().min(10), email: z.string().email().optional(), tags: z.array(z.string()).optional(), grupo_id: z.string().uuid().optional(), ativo: z.coerce.boolean().default(true), ultimo_contato: z.string().optional(), }
  ```
- **campanhaSchema** (`src/lib/zappSchemas.ts`, z.object):
  ```ts
  { nome: z.string().min(1), descricao: z.string().optional(), mensagem: z.string().min(1), data_envio: z.string().optional(), status: z.enum(['rascunho', 'agendada', 'enviando', 'concluida', 'cancelada']).default('rascunho'), total_contatos: z.coerce.number().int().min(0).default(0), enviados: z.coerce.number().int().min(0).default(0), erros: z.coerce.number().int().min(0).default(0), }
  ```
- **emailSchema** (`src/pages/ForgotPassword.tsx`, z.string):
  ```ts
  
  ```
- **passwordSchema** (`src/pages/ResetPassword.tsx`, z.string):
  ```ts
  
  ```
- **departmentSchema** (`supabase/functions/_shared/ai-response-contracts.ts`, z.enum):
  ```ts
  DEPARTMENT_VALUES
  ```
- **conversationStatusSchema** (`supabase/functions/_shared/ai-response-contracts.ts`, z.enum):
  ```ts
  CONVERSATION_STATUS_VALUES
  ```
- **churnRiskSchema** (`supabase/functions/_shared/ai-response-contracts.ts`, z.enum):
  ```ts
  CHURN_RISK_VALUES
  ```
- **sentimentSchema** (`supabase/functions/_shared/ai-response-contracts.ts`, z.enum):
  ```ts
  asEnumValues(SENTIMENT_VALUES)
  ```
- **urgencySchema** (`supabase/functions/_shared/ai-response-contracts.ts`, z.enum):
  ```ts
  asEnumValues(URGENCY_VALUES)
  ```
- **AgentPerformanceSchema** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { empathy: z.number().min(1).max(10), clarity: z.number().min(1).max(10), efficiency: z.number().min(1).max(10), knowledge: z.number().min(1).max(10), }
  ```
- **ConversationAnalysisOutput** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { department: departmentSchema, relationshipType: z.string(), summary: z.string().min(1), status: conversationStatusSchema, keyPoints: z.array(z.string()).max(5), nextSteps: z.array(z.string()), sentiment: sentimentSchema, sentimentScore: z.number().min(0).max(100).optional(), customerSatisfaction: z.number().min(1).max(5).optional(), topics: z.array(z.string()).max(5), urgency: urgencySchema, agentPerformance: AgentPerformanceSchema.optional(), churnRisk: churnRiskSchema.optional(), salesOpportunity: z.string().nullable().optional(), }
  ```
- **SuggestedReplyItemSchema** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { type: z.string(), text: z.string().min(1), emoji: z.string().optional(), // `source` é pedido pelo prompt (título do artigo da KB) e exibido pela // interface. Sem a chave aqui, o parse o descartaria em silêncio e a fonte // sumiria da tela — sem erro nenhum. source: z.string().nullable().optional(), }
  ```
- **SuggestedRepliesOutput** (`supabase/functions/_shared/ai-response-contracts.ts`, z.array):
  ```ts
  SuggestedReplyItemSchema
  ```
- **SuggestedRepliesEnvelope** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { suggestions: SuggestedRepliesOutput, }
  ```
- **AutoTagItemSchema** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { name: z.string().min(1), // Confiança OPCIONAL: ausente é ausente. O consumidor grava `null` (a coluna // aceita null) em vez de inventar 0 — o código antigo coagia // `Number(t.confidence) || 0`. Quando vem, é número em 0-1 (não percentual). confidence: z.number().min(0).max(1).optional(), }
  ```
- **AutoTagOutput** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { tags: z.array(AutoTagItemSchema), }
  ```
- **ChatbotL1Output** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { handled: z.boolean(), response: z.string().min(1), transfer_to_human: z.boolean(), transfer_reason: z.string().nullable().optional(), confidence: z.number().min(0).max(1).optional(), matched_article: z.string().nullable().optional(), // IA-087: id do artigo citado. Tolerante de propósito — tipo errado aqui NÃO // pode virar `invalid_output` (calaria o bot); a validação contra os artigos // injetados acontece depois, em `validateCitation`. matched_article_id: z.unknown().optional(), detected_intent: z.string().nullable().optional(), detected_sentiment: sentimentSchema.optional(), }
  ```
- **ObjectionHandlerEnvelope** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { objectionType: z.enum(['preco', 'prazo', 'quantidade_minima', 'concorrente', 'chefe', 'qualidade', 'frete', 'generica']), isSmokescreen: z.boolean(), confidence: z.number().min(0).max(1), brindeLetter: z.enum(['B', 'R', 'I', 'N', 'D', 'E']).optional(), script: z.array(z.string().min(1)).min(1), suggestedReply: z.string().min(1), coaching: z.string().optional(), }
  ```
- **PriceAnchorEnvelope** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { triggered: z.boolean(), strategy: z.string().optional(), anchorScript: z.string(), costPerUseScript: z.string(), reframing: z.string().optional(), confidence: z.number().min(0).max(1), }
  ```
- **LossRiskEnvelope** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { level: z.enum(['low', 'medium', 'high']), riskScore: z.number().min(0).max(100), signals: z.array(z.string()), recoveryAction: z.string(), script: z.string(), urgency: z.enum(['now', 'today', 'this_week', 'monitor']), }
  ```
- **DeadlineCalculatorEnvelope** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { feasibility: z.enum(['ok', 'tight', 'impossible']), productionDays: z.number().int().min(0), daysUntilEvent: z.number().int().nullable(), lastOrderDate: z.string().nullable(), message: z.string().min(1), alternatives: z.array(z.string()), urgencyLevel: z.enum(['low', 'medium', 'high', 'critical']), }
  ```
- **LeadTemperatureEnvelope** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { temperature: z.number().min(0).max(100), temperatureLabel: z.enum(['cold', 'warm', 'hot']), interestScore: z.number().min(0).max(100), urgencyScore: z.number().min(0).max(100), capacityScore: z.number().min(0).max(100), signals: z.array(z.string()), recommendedAction: z.string().min(1), nextBestOffer: z.string(), }
  ```
- **ProductRecommendationItemSchema** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { product: z.string().min(1), category: z.string().min(1), reasoning: z.string(), estimatedPrice: z.string(), confidence: z.number().min(0).max(1), urgency: z.enum(['low', 'medium', 'high']), }
  ```
- **ProductRecommendationEnvelope** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { recommendations: z.array(ProductRecommendationItemSchema).min(1).max(3), topPick: z.string().min(1), upsellOpportunity: z.string(), }
  ```
- **MultimodalAnalysisEnvelope** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { description: z.string().min(1), extractedText: z.array(z.string()), dominantColors: z.array(z.string()), keyElements: z.array(z.string()), brandingOpportunity: z.string(), suggestedReply: z.string().min(1), confidence: z.number().min(0).max(1), }
  ```
- **TranscriptionProviderOutput** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { text: z.string() }
  ```
- **VoiceAgentRawOutput** (`supabase/functions/_shared/ai-response-contracts.ts`, z.object):
  ```ts
  { action: z.enum(VOICE_AGENT_ACTIONS), response: z.string().trim().min(1), data: z.record(z.unknown()).nullable().optional(), }
  ```
- **CopilotTier1Schema** (`supabase/functions/_shared/copilot-tick.ts`, z.object):
  ```ts
  { sale_stage: tolerante(z.enum(SALE_STAGES)), temperature: tolerante(z.number().int().min(0).max(100)), brinde: tolerante(z.object({ budget: tolerante(texto(120)), responsible: tolerante(texto(120)), intention: tolerante(texto(200)), quantity: tolerante(z.number().int().positive().max(10_000_000)), deadline: tolerante(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)), delivery: tolerante(texto(200)), }).partial()), brinde_evidence: z.record(tolerante(texto(300))) .catch({}) .transform((r) => { const limpo: Record<string, string> = {}; for (const [k, v] of Object.entries(r)) if (typeof v === "string") limpo[k] = v; return Object.keys(limpo).length > 0 ? limpo : undefined; }) .optional() .catch(undefined), intent: tolerante(texto(80)), sentiment: tolerante(texto(40)), comm_style: tolerante(texto(80)) …
  ```
- **CopilotTier2Schema** (`supabase/functions/_shared/copilot-tick.ts`, z.object):
  ```ts
  { next_action: texto(160).optional(), suggestions: z.array(z.object({ path: z.enum(SUGGESTION_PATHS), text: texto(300), play_name: texto(80).optional(), sources: z.array(z.object({ text: texto(300), letter: z.enum(["B", "R", "I", "N", "D", "E"]).optional(), })).max(6).optional(), split_messages: z.array(texto(300)).max(3).optional(), })).min(1).max(3), }
  ```
- **AiKbIngestSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { fileId: z.string().uuid('fileId invalido'), }
  ```
- **AssistantGatewaySchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { query: z.string({ required_error: "Informe o pedido em 'query'." }).trim().min(1, "Informe o pedido em 'query'."), }
  ```
- **AutomationSuggestReplySchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { contact_id: z.string().uuid('contact_id ausente ou inválido.'), }
  ```
- **ClienteRespondeuDestinoSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { sistema: z.string().trim().regex( /^[a-z][a-z0-9_-]{1,40}$/, 'sistema deve casar ^[a-z][a-z0-9_-]{1,40}$ (minimo 2 caracteres).', ), url: z.string().trim().regex(/^https:\/\//, 'url deve comecar com https://.'), segredo: z.string().min(32, 'segredo deve ter ao menos 32 caracteres.'), }
  ```
- **CopilotLiveTickSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { conversation_id: z.string().min(1, 'conversation_id is required'), }
  ```
- **CspReportSchema** (`supabase/functions/_shared/request-contracts.ts`, z.union):
  ```ts
  [ z.object({ 'csp-report': z.record(z.unknown()) }).passthrough(), z.array(z.unknown()).min(1), ]
  ```
- **FetchLinkPreviewSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { url: z.string().min(1, 'Missing "url" string in body'), }
  ```
- **GetCallRecordingSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { callId: z.string({ invalid_type_error: 'callId obrigatorio' }).min(1, 'callId obrigatorio'), }
  ```
- **MessageDeliverySchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { messageId: z.string().uuid('messageId must be a UUID'), }
  ```
- **MultiplixSendSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { dispatchId: z.string().min(1, 'dispatchId required'), action: z.enum(['start', 'pause', 'cancel']).nullish(), }
  ```
- **TalkxReportSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { campaignId: z.string().min(1, 'missing_campaignId'), }
  ```
- **VoiceCopilotActionSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { action: z.string().min(1), params: z.record(z.unknown()).nullish(), }
  ```
- **RecoverCorruptedAudiosSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { batch_size: z.number().int().min(1).max(1000).optional(), offset: z.number().int().min(0).optional(), dry_run: z.boolean().optional(), }
  ```
- **RecoverMessageMediaSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { message_id: z.string().uuid('message_id inválido'), }
  ```
- **VoiceAgentTranscriptSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { transcript: texto(2000), }
  ```
- **WebhookDiagnosticSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object, encadeia superRefine):
  ```ts
  { action: z.string().min(1).nullish(), instanceName: z.string().nullish(), }
  ```
  - Regras cruzadas (refine): “instanceName é obrigatório para o autoteste.”
- **WebhookReplaySchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { limit: z.number().nullish(), endpoint: texto(200).nullish(), }
  ```
- **ConnectionHealthCheckSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { instanceName: z.string().trim() .refine((nome) => nome === '' || INSTANCE_NAME_RE.test(nome), 'Nome de instância inválido.') .nullish(), }
  ```
  - Regras cruzadas (refine): “Nome de instância inválido.”
- **EvolutionSyncSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object, encadeia superRefine):
  ```ts
  { action: z.enum(EVOLUTION_SYNC_ACTIONS).nullish(), instanceName: z.string().nullish(), contactPhone: z.string().optional(), webhookUrl: z.string().optional(), }
  ```
  - Regras cruzadas (refine): “contactPhone é obrigatório para sync-messages”
- **ExternalDbReadSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { action: z.undefined({ invalid_type_error: 'Action is not allowed' }), table: z.enum(['evolution_contacts', 'evolution_messages', 'media_quarantine']), // Z018: `select` com `(` permitiria injeção de função PostgREST. select: z.string().refine((v) => !v.includes('('), 'Invalid select parameter').optional(), countMode: z.enum(['exact', 'planned', 'estimated']).optional(), filters: z.array(z.object({ column: identificador('Invalid filter'), operator: z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in']), value: z.unknown(), })).optional(), order: z.object({ column: identificador('Invalid order parameter'), ascending: z.boolean().nullish(), }).optional(), }
  ```
  - Regras cruzadas (refine): “Invalid select parameter”
- **ExternalDbUpdateSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { action: z.literal('update'), table: z.literal('media_quarantine'), data: z.object({ decision: z.enum(['allowed', 'deleted', 'whitelisted']), reviewed_at: z.unknown(), }).strict(), match: z.object({ id: z.string().min(1) }).strict(), }
  ```
- **InviteUserSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { email: z.string().email('Email inválido').max(255), role: z.enum(PAPEIS).optional().default('agent'), }
  ```
- **CreateUserSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { email: z.string().email('Email inválido').max(255), // R2-AUTH-016c: a política de senha do app (ResetPassword.tsx / // useAuthForm.ts) é min 8 + maiúscula + minúscula + número + especial. // Antes o servidor só exigia 8 caracteres, então a tela aprovava e a Edge // criava conta com senha fora da política. Mesmas mensagens pt-BR do app, // na mesma ordem das regras. password: z .string() .min(8, 'Mínimo 8 caracteres') .max(128) .regex(/[A-Z]/, 'Deve conter letra maiúscula') .regex(/[a-z]/, 'Deve conter letra minúscula') .regex(/[0-9]/, 'Deve conter número') .regex(/[^A-Za-z0-9]/, 'Deve conter caractere especial'), name: z.string().min(1, 'Nome é obrigatório').max(255), nickname: z.string().max(100).optional(), signature: z.string().max(500).optional(), job_title: z.string().max(255).opti …
  ```
- **TalkxSendSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object, encadeia superRefine):
  ```ts
  { action: z.enum(['test', 'retry', 'start', 'pause', 'cancel', 'continue'], { errorMap: () => ({ message: 'Invalid campaign action' }), }).nullish(), campaignId: z.string().nullish(), recipientId: z.string().nullish(), templateContent: z.string().nullish(), phone: z.string().nullish(), connectionId: z.string().nullish(), mediaUrl: z.string().nullish(), mediaType: z.string().nullish(), idempotencyKey: z.string().nullish(), reason: z.string().nullish(), }
  ```
  - Regras cruzadas (refine): “templateContent obrigatorio”
- **TalkxConversionV2Schema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { action: z.literal('convert'), recipient_id: z.string().uuid(), external_ref: z.string().trim().min(1), value: z.number().finite().min(0).nullish(), currency: z.string().nullish(), link_id: z.string().uuid().nullish(), occurred_at: z.string().nullish(), }
  ```
- **GmailPubSubSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { message: z.object({ data: z.string().min(1), messageId: z.string().optional(), publishTime: z.string().optional(), }), subscription: z.string().optional(), }
  ```
- **GmailNotificationSchema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { emailAddress: z.string().min(1), historyId: z.union([z.string().min(1), z.number()]), }
  ```
- **destinoWhatsApp** (`supabase/functions/_shared/request-contracts.ts`, z.string, encadeia refine):
  ```ts
  
  ```
  - Regras cruzadas (refine): “number deve ser telefone (10 a 15 dígitos) ou JID de grupo (@g.us)”
- **IntegrationSendTextV2Schema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { ...envioIntegracao, text: texto(4096), }
  ```
- **IntegrationSendMediaV2Schema** (`supabase/functions/_shared/request-contracts.ts`, z.object):
  ```ts
  { ...envioIntegracao, media: z.string().min(1), mimetype: z.string().startsWith('image/', 'mimetype deve começar com image/'), caption: z.string().nullish(), }
  ```
- **UUIDSchema** (`supabase/functions/_shared/schemas.ts`, z.string):
  ```ts
  
  ```
- **EmailSchema** (`supabase/functions/_shared/schemas.ts`, z.string):
  ```ts
  
  ```
- **MessageSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { id: z.string().max(100).optional(), sender: z.string().max(50).optional(), content: z.string().max(5000).optional(), created_at: z.string().max(40).optional(), /** O front envia `type`; `message_type` é aceito como legado. */ type: z.string().max(50).optional(), message_type: z.string().max(50).optional(), mediaUrl: z.string().max(2048).optional(), }
  ```
- **AiSuggestReplySchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { messages: z.array(MessageSchema).max(50).optional(), contactName: z.string().max(200).optional().default('Cliente'), contactId: z.string().uuid().optional().nullable(), context: z.string().max(500).optional(), requestId: z.string().uuid("requestId must be a valid UUID").optional(), }
  ```
- **AiEnhanceMessageSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { message: z.string().min(1, "Mensagem é obrigatória").max(4096), tone: z.enum(['professional', 'casual', 'persuasive', 'empathetic', 'concise', 'detailed']).optional().default('professional'), contactName: z.string().max(200).optional(), requestId: z.string().uuid("requestId must be a valid UUID").optional(), }
  ```
- **AiAutoTagSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { contactId: z.string().uuid().optional().nullable(), messages: z.array(MessageSchema).max(100).optional(), // IA-102 — simulação: devolve a classificação e a decisão de fila sem gravar // etiquetas, contato ou notificações (consome a cota de IA normalmente). dryRun: z.boolean().optional(), }
  ```
- **AiChurnAnalysisSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { contactIds: z.array(z.string().uuid()).min(1, "contactIds é obrigatório").max(50), }
  ```
- **AiClassifyTicketsSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { limit: z.number().int().min(1).max(200).optional().default(50), }
  ```
- **AiObjectionHandlerSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { messages: z.array(MessageSchema).max(50), clientText: z.string().max(2000).optional(), context: z.string().max(500).optional(), requestId: z.string().uuid().optional(), }
  ```
- **AiPriceAnchorSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { messages: z.array(MessageSchema).max(50), clientText: z.string().max(2000).optional(), productType: z.string().max(100).optional(), unitPrice: z.number().min(0).optional(), context: z.string().max(500).optional(), requestId: z.string().uuid().optional(), }
  ```
- **AiLossRiskSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { messages: z.array(MessageSchema).max(50), daysSinceLastContact: z.number().int().min(0).optional(), context: z.string().max(500).optional(), requestId: z.string().uuid().optional(), }
  ```
- **AiDeadlineCalculatorSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { messages: z.array(MessageSchema).max(50), eventDate: z.string().optional(), productType: z.string().max(100).optional(), context: z.string().max(500).optional(), requestId: z.string().uuid().optional(), }
  ```
- **AiLeadTemperatureSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { messages: z.array(MessageSchema).max(50), context: z.string().max(500).optional(), requestId: z.string().uuid().optional(), }
  ```
- **AiProductRecommendationSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { messages: z.array(MessageSchema).max(50), eventType: z.string().max(100).optional(), budget: z.number().min(0).optional(), quantity: z.number().int().min(1).optional(), context: z.string().max(500).optional(), requestId: z.string().uuid().optional(), }
  ```
- **AiMultimodalAnalysisSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { imageUrl: z.string().url(), context: z.string().max(500).optional(), conversationContext: z.string().max(1000).optional(), requestId: z.string().uuid().optional(), }
  ```
- **ElevenLabsTTSSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { text: z.string().min(1, "Text is required").max(5000), voiceId: z.string().max(100).refine(isAllowedElevenLabsVoiceId, { message: ELEVENLABS_VOICE_NOT_ALLOWED }).optional(), modelId: z.string().max(100).refine(isAllowedElevenLabsTtsModel, { message: ELEVENLABS_MODEL_NOT_ALLOWED }).optional(), languageCode: z.string().max(10).optional(), applyTextNormalization: z.string().max(20).optional(), }
  ```
- **ElevenLabsSFXSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { prompt: z.string().min(1, "Prompt is required").max(2000), duration: z.number().min(1).max(300).optional(), mode: z.enum(['sfx', 'music']).optional().default('sfx'), }
  ```
- **ElevenLabsDialogueSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { script: z.array(z.object({ voice_id: z.string().min(1, "voice_id is required").max(100).refine(isAllowedElevenLabsVoiceId, { message: ELEVENLABS_VOICE_NOT_ALLOWED }), text: z.string().min(1, "text is required").max(5000), })).min(1, "Script is required"), languageCode: z.string().max(10).optional().default('pt'), }
  ```
  - Regras cruzadas (refine): “text is required”
- **ElevenLabsVoiceDesignPreviewSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { action: z.literal('preview').optional(), description: z.string().min(1, "Voice description is required").max(1000), text: z.string().max(2000).optional(), }
  ```
- **ElevenLabsVoiceDesignCreateSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { action: z.literal('create'), voice_name: z.string().min(1, "Voice name is required").max(255), voice_description: z.string().max(1000).optional(), generated_voice_id: z.string().min(1, "Generated voice ID is required").max(255), labels: z.record(z.string()).optional(), }
  ```
- **TranscribeAudioSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { audioUrl: z.string().url("URL do áudio inválida").max(2048), messageId: z.string().max(100).optional(), languageCode: z.enum(ALLOWED_LANGUAGES, { errorMap: () => ({ message: `Idioma não suportado: use um de ${ALLOWED_LANGUAGES.join(', ')}` }), }).optional().default('por'), enableDiarization: z.boolean().optional().default(false), tagAudioEvents: z.boolean().optional().default(true), }
  ```
- **ClassifyAudioMemeSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { audio_url: z.string().url().max(2048).optional().nullable(), file_name: z.string().max(500).optional().nullable(), }
  ```
- **ClassifyEmojiSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { image_url: z.string().url().max(2048).optional().nullable(), file_name: z.string().max(500).optional().nullable(), }
  ```
- **ClassifyStickerSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { image_url: z.string().url().max(2048).optional().nullable(), }
  ```
- **SendEmailSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { to: z.union([z.string().email(), z.array(z.string().email()).min(1).max(50)]), subject: z.string().min(1, "Subject is required").max(500), html: z.string().max(100000).optional(), text: z.string().max(100000).optional(), from: z.string().max(255).optional(), reply_to: z.string().email().optional(), cc: z.array(z.string().email()).max(20).optional(), bcc: z.array(z.string().email()).max(20).optional(), attachments: z.array(z.object({ filename: z.string().max(255), content: z.string(), // base64 content_type: z.string().max(100).optional(), })).max(10).optional(), }
  ```
- **SentimentAlertSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { contactId: z.string().uuid(), contactName: z.string().max(200), sentimentScore: z.number().min(0).max(100), previousScore: z.number().min(0).max(100).optional(), analysisId: z.string().uuid(), agentEmail: z.string().email().optional(), threshold: z.number().min(0).max(100).optional().default(30), consecutiveRequired: z.number().int().min(1).max(10).optional().default(2), }
  ```
- **RateLimitAlertSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { ip_address: z.string().max(45), endpoint: z.string().max(500), request_count: z.number().int().min(1), blocked: z.boolean(), }
  ```
- **ApprovePasswordResetSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { requestId: z.string().uuid("requestId must be a valid UUID"), action: z.enum(["approve", "reject"]), rejectionReason: z.string().max(500).optional(), }
  ```
- **ChatbotL1Schema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { contactId: z.string().uuid("contactId must be a valid UUID"), message: z.string().min(1, "Message is required").max(5000), connectionId: z.string().uuid().optional().nullable(), }
  ```
- **DetectNewDeviceSchema** (`supabase/functions/_shared/schemas.ts`, z.object):
  ```ts
  { device_fingerprint: z.string().min(1).max(500), browser: z.string().max(200), os: z.string().max(200), device_name: z.string().max(200), }
  ```
- **EnvelopeSchema** (`supabase/functions/_shared/promo-tarefas/eventos.ts`, z.object):
  ```ts
  { evento_id: z.string().regex(UUID), tipo: z.string().regex(TIPO), dados: z.unknown() .transform((v) => v ?? {}) .pipe(z.record(z.unknown())), ids: z.unknown() .transform((v) => v ?? {}) .pipe( z.record(z.string()).superRefine((ids, ctx) => { for (const chave of Object.keys(ids)) { if (!NOME_ID.test(chave)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: chave }); } }), ), ocorrido_em: z.unknown() .transform((v) => v ?? null) .pipe(z.union([z.null(), z.string().refine((s) => !Number.isNaN(Date.parse(s)))])), versao: z.unknown().transform((v) => (typeof v === 'number' ? v : 1)), origem: z.unknown().transform((v) => (typeof v === 'string' ? v : null)), correlacao_id: z.unknown().transform((v) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)), }
  ```
- **AiProxySchema** (`supabase/functions/ai-proxy/index.ts`, z.object):
  ```ts
  { messages: z.array(z.object({ role: z.string().max(50), // IA-036: partes não-textuais (vision) precisam CHEGAR aqui para serem recusadas // com código (`UNSUPPORTED_MODALITY`) em vez de virarem 400 genérico de schema. content: z.union([z.string().max(50000), z.array(z.any())]), })).min(1).max(100), // SL-014/B5 — o cliente não escolhe destino nem modelo: o campo `model` saiu do schema // (o modelo é o do cadastro do provedor) e `provider_id` só é destino no diagnóstico de // provedor (`test:true`, restrito a admin/supervisor). Fora dele a requisição é recusada // com 400 — nunca atendida por outro provedor em silêncio. use_for: z.enum(['copilot', 'analysis', 'summary', 'tagging', 'auto_reply']).default('copilot'), provider_id: z.string().uuid().optional(), tools: z.any().optional(), tool …
  ```
- **GmailLabelColorSchema** (`supabase/functions/gmail-sync/index.ts`, z.object):
  ```ts
  { backgroundColor: z.string().regex(GMAIL_LABEL_HEX_RE, "color.backgroundColor deve ser hex #RRGGBB"), textColor: z.string().regex(GMAIL_LABEL_HEX_RE, "color.textColor deve ser hex #RRGGBB"), }
  ```
- **GmailSyncActionSchema** (`supabase/functions/gmail-sync/index.ts`, z.object, encadeia superRefine):
  ```ts
  { message_id: z.string().max(200).regex(GMAIL_RESOURCE_ID_RE).optional(), attachment_id: z.string().max(200).regex(GMAIL_RESOURCE_ID_RE).optional(), action: z.enum(['sync-labels', 'sync-inbox', 'sync-incremental', 'get-thread', 'setup-watch', 'get-attachment', 'create-label', 'update-label', 'delete-label']), account_id: z.string().uuid("account_id must be a valid UUID"), query: z.string().max(500).optional(), maxResults: z.number().int().min(1).max(200).optional(), thread_id: z.string().max(200).regex(GMAIL_RESOURCE_ID_RE).optional(), topic_name: z.string().max(500).optional(), // Gerenciamento de marcadores do Gmail (create/update/delete-label). label_id: z.string().max(200).regex(GMAIL_RESOURCE_ID_RE).optional(), name: z.string().max(GMAIL_LABEL_NAME_MAX).optional(), color: GmailLabelCo …
  ```
  - Regras cruzadas (refine): “name é obrigatório para criar um marcador”
- **AudienceRole** (`supabase/functions/multiplix-audience/index.ts`, z.enum):
  ```ts
  ['cliente', 'fornecedor', 'transportadora']
  ```
- **FiltersSchema** (`supabase/functions/multiplix-audience/index.ts`, z.object):
  ```ts
  { roles: z.array(AudienceRole).max(3).optional(), ramo: z.string().max(200).optional(), uf: z.string().length(2).optional(), search: z.string().max(200).optional(), }
  ```
- **ResolveParamsSchema** (`supabase/functions/multiplix-audience/index.ts`, z.object, encadeia refine):
  ```ts
  { company_ids: z.array(z.string().uuid()).max(RESOLVE_REQUEST_MAX_IDS).default([]), contact_ids: z.array(z.string().uuid()).max(RESOLVE_REQUEST_MAX_IDS).default([]), }
  ```
  - Regras cruzadas (refine): “Informe ao menos um company_id ou contact_id”
- **CreateDraftParamsSchema** (`supabase/functions/multiplix-audience/index.ts`, z.object, encadeia refine):
  ```ts
  { name: z.string().trim().min(1).max(200), message_template: z.string().min(1).max(65_536), company_ids: z.array(z.string().uuid()).max(RESOLVE_REQUEST_MAX_IDS).default([]), contact_ids: z.array(z.string().uuid()).max(RESOLVE_REQUEST_MAX_IDS).default([]), client_request_id: z.string().uuid(), whatsapp_connection_id: z.string().uuid().nullish(), scheduled_at: z.string().datetime({ offset: true }).nullish(), confirm_over_limit: z.boolean().optional().default(false), }
  ```
  - Regras cruzadas (refine): “Informe ao menos um company_id ou contact_id”
- **RequestSchema** (`supabase/functions/multiplix-audience/index.ts`, z.object):
  ```ts
  { action: z.enum(['list_ramos', 'list_ufs', 'search', 'count', 'resolve', 'create_draft']), params: z.record(z.unknown()).optional().default({}), }
  ```
- **DraftCreateSchema** (`supabase/functions/multiplix-dispatch/index.ts`, z.object, encadeia refine):
  ```ts
  { name: z.string().trim().min(1).max(200), message_template: z.string().min(1).max(65_536), company_ids: z.array(z.string().uuid()).max(RESOLVE_REQUEST_MAX_IDS).default([]), contact_ids: z.array(z.string().uuid()).max(RESOLVE_REQUEST_MAX_IDS).default([]), client_request_id: z.string().uuid(), whatsapp_connection_id: z.string().uuid().nullish(), scheduled_at: z.string().datetime({ offset: true }).nullish(), confirm_over_limit: z.boolean().optional().default(false), }
  ```
  - Regras cruzadas (refine): “Informe ao menos um company_id ou contact_id”
- **DraftGetSchema** (`supabase/functions/multiplix-dispatch/index.ts`, z.object):
  ```ts
  { dispatch_id: z.string().uuid() }
  ```
- **DraftUpdateSchema** (`supabase/functions/multiplix-dispatch/index.ts`, z.object):
  ```ts
  { dispatch_id: z.string().uuid(), name: z.string().min(1).max(200).optional(), // F79: espelho do bloco de texto. O envio le `multiplix_blocks`; sem este // campo o `message_template` ficaria congelado no texto da criacao e qualquer // relatorio/leitor da coluna veria a mensagem antiga. message_template: z.string().min(1).max(65_536).optional(), whatsapp_connection_id: z.string().uuid().nullish(), scheduled_at: z.string().datetime().nullish(), }
  ```
- **DraftDiscardSchema** (`supabase/functions/multiplix-dispatch/index.ts`, z.object):
  ```ts
  { dispatch_id: z.string().uuid() }
  ```
- **envelope** (`supabase/functions/multiplix-dispatch/index.ts`, z.object):
  ```ts
  { action: z.string().min(1).max(64), payload: z.record(z.unknown()).default({}) }
  ```
- **UUID** (`supabase/functions/multiplix-dispatch/actions/audience.ts`, z.string):
  ```ts
  
  ```
- **UuidArray** (`supabase/functions/multiplix-dispatch/actions/audience.ts`, z.array):
  ```ts
  UUID
  ```
- **IdSetSchema** (`supabase/functions/multiplix-dispatch/actions/audience.ts`, z.object):
  ```ts
  { company_ids: UuidArray.optional().default([]), contact_ids: UuidArray.optional().default([]), }
  ```
- **AudienceFiltersSchema** (`supabase/functions/multiplix-dispatch/actions/audience.ts`, z.object):
  ```ts
  { roles: z.array(z.enum(['cliente', 'fornecedor', 'transportadora'])).max(3).optional(), ramo: z.string().max(200).optional(), uf: z.string().length(2).optional(), search: z.string().max(200).optional(), }
  ```
- **AudienceSelectSchema** (`supabase/functions/multiplix-dispatch/actions/audience.ts`, z.object):
  ```ts
  { manual: IdSetSchema.optional(), publics: z.array(PublicSchema).max(50).optional().default([]), filters: AudienceFiltersSchema.optional(), exclude: IdSetSchema.optional(), primary_per_company: z.boolean().optional().default(false), select_all: z.boolean().optional().default(false), }
  ```
- **AudienceSaveSchema** (`supabase/functions/multiplix-dispatch/actions/audience.ts`, z.object, encadeia superRefine):
  ```ts
  { name: z.string().trim().min(1).max(200), kind: z.enum(['rule', 'static_list']), definition: AudienceFiltersSchema.optional(), members: IdSetSchema.optional(), }
  ```
  - Regras cruzadas (refine): “kind=rule exige definition com ao menos um filtro”
- **AudienceApplySchema** (`supabase/functions/multiplix-dispatch/actions/audience.ts`, z.object):
  ```ts
  { audience_id: UUID, manual: IdSetSchema.optional(), filters: AudienceFiltersSchema.optional(), exclude: IdSetSchema.optional(), primary_per_company: z.boolean().optional().default(false), select_all: z.boolean().optional().default(false), }
  ```
- **BlockTypeSchema** (`supabase/functions/multiplix-dispatch/actions/blocks.ts`, z.enum):
  ```ts
  ['text', 'voice_ai', 'audio_recorded', 'file']
  ```
- **PersonalizationModeSchema** (`supabase/functions/multiplix-dispatch/actions/blocks.ts`, z.enum):
  ```ts
  ['same_audio', 'personalized']
  ```
- **VoiceSchema** (`supabase/functions/multiplix-dispatch/actions/blocks.ts`, z.object):
  ```ts
  { script: z.string().max(20_000).nullish(), voice_id: z.string().max(200).nullish(), }
  ```
- **MediaSchema** (`supabase/functions/multiplix-dispatch/actions/blocks.ts`, z.object):
  ```ts
  { url: z.string().max(4_000).nullish(), caption: z.string().max(4_000).nullish(), }
  ```
- **AssetSchema** (`supabase/functions/multiplix-dispatch/actions/blocks.ts`, z.object):
  ```ts
  { asset_id: z.string().uuid().nullish() }
  ```
- **ContentSchema** (`supabase/functions/multiplix-dispatch/actions/blocks.ts`, z.object):
  ```ts
  { // F79: o texto do bloco e a MESMA mensagem do `message_template`, cujo teto // e 65.536 (DraftCreateSchema aqui e MAX_TEXT_CHARS do kernel). Com 20.000 o // editor aceitava uma mensagem que `blocks.upsert` recusava: o rascunho nao // conseguia ser atualizado e o operador perdia o texto. text: z.string().max(65_536).nullish(), voice: VoiceSchema.nullish(), media: MediaSchema.nullish(), asset: AssetSchema.nullish(), }
  ```
- **BlocksUpsertSchema** (`supabase/functions/multiplix-dispatch/actions/blocks.ts`, z.object):
  ```ts
  { dispatch_id: z.string().uuid(), block_id: z.string().uuid().optional(), block_type: BlockTypeSchema.optional(), content: ContentSchema.optional(), personalization_mode: PersonalizationModeSchema.nullish(), asset_id: z.string().uuid().nullish(), }
  ```
- **BlocksDeleteSchema** (`supabase/functions/multiplix-dispatch/actions/blocks.ts`, z.object):
  ```ts
  { dispatch_id: z.string().uuid(), block_id: z.string().uuid(), }
  ```
- **BlocksReorderSchema** (`supabase/functions/multiplix-dispatch/actions/blocks.ts`, z.object):
  ```ts
  { dispatch_id: z.string().uuid(), block_ids: z.array(z.string().uuid()).min(1), }
  ```
- **UuidSchema** (`supabase/functions/multiplix-dispatch/actions/inspect.ts`, z.string):
  ```ts
  
  ```
- **PreviewSchema** (`supabase/functions/multiplix-dispatch/actions/inspect.ts`, z.object):
  ```ts
  { dispatch_id: UuidSchema, recipient_id: UuidSchema, }
  ```
- **ValidateSchema** (`supabase/functions/multiplix-dispatch/actions/inspect.ts`, z.object):
  ```ts
  { dispatch_id: UuidSchema, /** Destinatario de amostra; sem ele, o primeiro do disparo. */ recipient_id: UuidSchema.optional(), }
  ```
- **AudienceSchema** (`supabase/functions/multiplix-dispatch/actions/inspect.ts`, z.object, encadeia optional):
  ```ts
  { roles: z.array(z.enum(['cliente', 'fornecedor', 'transportadora'])).max(3).optional(), uf: z.string().length(2).optional(), ramo: z.string().max(200).optional(), search: z.string().max(200).optional(), /** Nome da lista de exclusao (a "lista X" que a frase cita). */ exclude_list: z.string().max(200).optional(), }
  ```
- **SummarySchema** (`supabase/functions/multiplix-dispatch/actions/inspect.ts`, z.object):
  ```ts
  { dispatch_id: UuidSchema, audience: AudienceSchema, }
  ```
- **EstimateSchema** (`supabase/functions/multiplix-dispatch/actions/inspect.ts`, z.object):
  ```ts
  { dispatch_id: UuidSchema, audience: AudienceSchema, }
  ```
- **ConfirmSchema** (`supabase/functions/multiplix-dispatch/actions/lifecycle.ts`, z.object):
  ```ts
  { dispatch_id: z.string().uuid(), dispatch_version: z.coerce.number().int().positive(), // `datetime()` do zod nao aceita offset; aceitamos o que o front manda (ISO // com `Z` ou com offset) e deixamos o Postgres normalizar. scheduled_at: z .string() .refine((value) => !Number.isNaN(Date.parse(value)), 'scheduled_at invalido') .nullish(), client_request_id: z.string().uuid().nullish(), }
  ```
  - Regras cruzadas (refine): “scheduled_at invalido”
- **StatusSchema** (`supabase/functions/multiplix-dispatch/actions/lifecycle.ts`, z.object):
  ```ts
  { dispatch_id: z.string().uuid(), include_recipients: z.boolean().optional(), include_blocks: z.boolean().optional(), }
  ```
- **Uuid** (`supabase/functions/multiplix-dispatch/actions/listing.ts`, z.string):
  ```ts
  
  ```
- **DispatchListSchema** (`supabase/functions/multiplix-dispatch/actions/listing.ts`, z.object):
  ```ts
  { limit: z.coerce.number().int().min(1).max(200).optional().default(50), offset: z.coerce.number().int().min(0).optional().default(0), // `dispatch_id` e OPCIONAL e nao cria uma acao nova: permite pedir UM disparo // especifico pela MESMA rota de listagem, para o front resolver o caso de um // disparo que nao esta entre os `limit` mais recentes (ele faz `find(id)` sobre // `data`). O filtro entra no MESMO WHERE do recorte de dono (ver handler), nunca // como um filtro pos-leitura sobre uma pagina ja recortada. dispatch_id: Uuid.optional(), }
  ```
- **RecipientsListSchema** (`supabase/functions/multiplix-dispatch/actions/listing.ts`, z.object):
  ```ts
  { dispatch_id: Uuid, // `status` e um filtro livre sobre o enum `multiplix_recipient_status` // (pending|sending|sent|delivered|read|failed|skipped|cancelled|outcome_unknown); // fica como string limitada para nao travar a resposta se o enum ganhar valor. status: z.string().min(1).max(40).optional(), limit: z.coerce.number().int().min(1).max(1000).optional().default(500), offset: z.coerce.number().int().min(0).optional().default(0), }
  ```
- **requestSchema** (`supabase/functions/multiplix-voices/index.ts`, z.object):
  ```ts
  { action: z.enum(['voices.list', 'assets.sign']), params: z.record(z.unknown()).optional(), }
  ```
- **signParamsSchema** (`supabase/functions/multiplix-voices/index.ts`, z.object):
  ```ts
  { asset_id: z.string().uuid() }
  ```
- **ColorOrMaterialValue** (`supabase/functions/promogifts-catalog/index.ts`, z.union):
  ```ts
  [z.string().max(60), z.array(z.string().max(60)).min(1).max(20)]
  ```
- **ListProductsSchema** (`supabase/functions/promogifts-catalog/index.ts`, z.object, encadeia default):
  ```ts
  { search: z.string().max(200).optional(), category_id: z.string().uuid().optional(), supplier_id: z.string().uuid().optional(), limit: z.number().int().min(1).max(100).default(50), offset: z.number().int().min(0).default(0), order_by: z.enum(ALLOWED_ORDER_FIELDS).default("name"), ascending: z.boolean().default(true), only_active: z.boolean().default(true), only_in_stock: z.boolean().default(false), // CT-73 — `true` por padrão: a grade chama `list_products` SEM `compact`, e // era exatamente esse caminho padrão que a medição de 02/10/2026 pegou com // 81,5 KB por página de 24. O payload enxuto tem de valer por PADRÃO, não só // quando o chamador lembrar de pedir. Quem precisa do payload completo pede // `compact: false` (o detalhe não passa por aqui: usa `get_product`). compact: z.boolean( …
  ```
- **GetProductSchema** (`supabase/functions/promogifts-catalog/index.ts`, z.object):
  ```ts
  { product_id: z.string().uuid("product_id must be a valid UUID"), }
  ```
- **ActionSchema** (`supabase/functions/promogifts-catalog/index.ts`, z.object):
  ```ts
  { action: z.enum(["list_products", "get_product", "list_categories", "list_suppliers", "catalog_stats", "bootstrap"]), params: z.record(z.unknown()).optional().default({}), }
  ```
- **RevokeAuthSessionsSchema** (`supabase/functions/revoke-auth-sessions/index.ts`, z.object):
  ```ts
  { scope: z.enum(["global", "local", "others"]), target_user_id: z.string().uuid().optional(), target_session_id: z.string().uuid().optional(), }
  ```
- **InviteAgentSchema** (`supabase/functions/send-email/index.ts`, z.object):
  ```ts
  { email: z.string().email("Invalid email").max(255), name: z.string().max(200).optional(), role: z.enum(["agent", "supervisor", "admin"]).optional().default("agent"), }
  ```

### F.2 react-hook-form (register/rules)

| Campo | Regras | Arquivo |
|---|---|---|
| `priority` | `setValueAs: (v: string) => Number.parseInt(v, 10) \|\| 0` | `src/components/settings/sla/SLARuleFormDialog.tsx` |

### F.3 Restrições em inputs HTML (required/min/max/pattern)

| Campo | Restrições | Arquivo |
|---|---|---|
| `audit_de` | type=date | `src/components/admin/AdminView.tsx` |
| `audit_ate` | type=date | `src/components/admin/AdminView.tsx` |
| `edit_avatar` | accept=image/* | `src/components/admin/AdminView.tsx` |
| `edit_maxchats` | type=number, min=LIMITE_CHATS_MIN, max=LIMITE_CHATS_MAX | `src/components/admin/AdminView.tsx` |
| `add_email` | type=email | `src/components/admin/AdminView.tsx` |
| `add_senha` | type=password | `src/components/admin/AdminView.tsx` |
| `edit_ramal` | max | `src/components/admin/VoipRamalField.tsx` |
| `edit_sip_senha` | type=password, max | `src/components/admin/VoipRamalField.tsx` |
| `invite-agent-email` | type=email | `src/components/agents/InviteAgentDialog.tsx` |
| `reauth-codigo` | max | `src/components/auth/ReauthDialog.tsx` |
| `pause-minutes` | min, type=number, min=MIN_MINUTES, max=MAX_MINUTES, min | `src/components/connections/InstancePausesPanel.tsx` |
| `pause-reason` | max | `src/components/connections/InstancePausesPanel.tsx` |
| `email` | type=email | `src/components/contacts/ContactForm.tsx` |
| `capital_social` | type=number | `src/components/crm360/CompanyFormDialog.tsx` |
| `data_fundacao` | type=date | `src/components/crm360/CompanyFormDialog.tsx` |
| `data_nascimento` | type=date | `src/components/crm360/ContactFormDialog.tsx` |
| `relationship_score` | type=number, min=0, max=100 | `src/components/crm360/ContactFormDialog.tsx` |
| `poll-selectable` | type=number, min=1, max=maxSelectable | `src/components/inbox/AdvancedMessageMenu.tsx` |
| `inbox-preset-name` | max | `src/components/inbox/InboxSavedFiltersMenu.tsx` |
| `date` | type=date | `src/components/inbox/ScheduleMessageDialog.tsx` |
| `campo-nome` | max | `src/components/inbox/contact-details/ContactCustomFieldsSection.tsx` |
| `campo-valor` | max | `src/components/inbox/contact-details/ContactCustomFieldsSection.tsx` |
| `purge-gmail-confirm-email` | disabled=purge.isPending | `src/components/integrations/GmailIntegrationCard.tsx` |
| `code` | max | `src/components/mfa/MFAEnroll.tsx` |
| `mfa-backup-code` | max | `src/components/mfa/MFAVerify.tsx` |
| `mfa-code` | max | `src/components/mfa/MFAVerify.tsx` |
| `inbox-silence-minutes` | min, type=number, min=INBOX_SILENCE_MIN_MINUTES, max=INBOX_SILENCE_MAX_MINUTES, step=1 | `src/components/monitoring/MonitoringInboxSilence.tsx` |
| `notesId` | max | `src/components/monitoring/MonitoringInstancePauses.tsx` |
| `edit-queue-max-wait` | max, type=number, min=1, max | `src/components/queues/EditQueueDialog.tsx` |
| `edit-queue-max-per-agent` | max, type=number, min=1, step=1, max | `src/components/queues/EditQueueDialog.tsx` |
| `duration` | type=number | `src/components/security/BlockedIPDialogs.tsx` |
| `city-name` | max | `src/components/security/CityWhitelistPanel.tsx` |
| `inactivity-hours` | type=number, min=1, max=168 | `src/components/settings/AutoCloseSettings.tsx` |
| `email-signature-name` | max | `src/components/settings/EmailSignaturesSettings.tsx` |
| `idAniversario` | type=date | `src/components/settings/ProfileDataSettings.tsx` |
| `perfil-aniversario` | type=date | `src/components/settings/ProfileSettings.tsx` |
| `custom-sound-upload` | accept=audio/mp3,audio/wav,audio/ogg,audio/mpeg | `src/components/settings/SoundCustomizationPanel.tsx` |
| `sla-name` | max | `src/components/settings/sla/SLARuleFormDialog.tsx` |
| `sla-fr` | type=number, min=1, max=5, disabled | `src/components/settings/sla/SLARuleFormDialog.tsx` |
| `sla-priority` | type=number, min=0, max=100 | `src/components/settings/sla/SLARuleFormDialog.tsx` |
| `sla-notes` | min, max | `src/components/settings/sla/SLARuleFormDialog.tsx` |
| `talkx-schedule-date` | type=date, min=minimumDate | `src/components/talkx/TalkXCampaignScheduled.tsx` |
| `talkx-repeat-end` | type=date, min=localDate \|\| minimumDate | `src/components/talkx/TalkXCampaignScheduled.tsx` |
| `ab-min-sample` | min, type=number, min=1, max=1000000 | `src/components/talkx/TalkXWizardDelivery.tsx` |
| `evo-key` | type=password | `src/components/team-chat/department-management/DepartmentWhatsAppView.tsx` |
| `official-token` | type=password | `src/components/team-chat/department-management/DepartmentWhatsAppView.tsx` |
| `login-email` | type=email, max | `src/pages/Auth.tsx` |
| `email` | type=email | `src/pages/ForgotPassword.tsx` |
| `reason` | min | `src/pages/ForgotPassword.tsx` |
| `confirmPassword` | type=password | `src/pages/ResetPassword.tsx` |
| `verify-email-resend` | type=email | `src/pages/VerifyEmail.tsx` |

## G. Fórmulas e derivações (como valores são calculados)

### G.1 Colunas calculadas no banco

| Tabela | Coluna | Expressão |
|---|---|---|
| `ai_usage_logs` | `total_tokens` | `input_tokens + output_tokens` |
| `city_whitelist` | `city_key` | `public.normalize_city_name(city_name)` |

### G.2 Views (consultas derivadas)

| View | SELECT |
|---|---|
| `profiles_public` | `SELECT id, user_id, name, avatar_url, is_active, department, job_title FROM public.profiles` |
| `whatsapp_connections_public` | `SELECT id, name, status, is_default FROM public.whatsapp_connections` |
| `password_reset_requests_safe` | `SELECT id, user_id, email, reason, status, reviewed_by, reviewed_at, rejection_reason, token_expires_at, ip_address, user_agent, created_at, updated_at FROM public.password_reset_requests` |
| `login_attempts_safe` | `SELECT id, email, attempt_count, locked_until, last_attempt_at, created_at, updated_at FROM public.login_attempts` |
| `gmail_accounts_safe` | `SELECT id, user_id, email_address, is_active, sync_status, last_sync_at, last_error, token_expires_at, created_at, updated_at FROM public.gmail_accounts` |
| `whatsapp_connections_agent` | `SELECT id, name, status, phone_number, is_default FROM public.whatsapp_connections` |
| `channel_connections_safe` | `SELECT id, channel_type, name, status, is_active, external_account_id, external_page_id, webhook_url, whatsapp_connection_id, created_at, updated_at, created_by FROM public.channel_connections` |
| `whatsapp_connections_safe` | `SELECT id, name, phone_number, status, is_default, CASE WHEN public.has_role(auth.uid(), 'admin'::public.app_role) THEN qr_code ELSE NULL::text END AS qr_code, CASE WHEN public.has_role(auth.uid(), 'admin'::public.app_role) THEN instance_id ELSE NULL::text END AS instance_id, farewell_message, farew …` |
| `talkx_campaign_metrics` | `SELECT id AS campaign_id, segment_id, template_id, status, total_recipients, sent_count, delivered_count, COALESCE(replied_count, 0) AS replied_count, outcome_unknown_count, round( CASE WHEN sent_count > 0 THEN delivered_count::numeric / sent_count::numeric * 100::numeric ELSE 0::numeric END, 1) AS …` |
| `catalog_send_stats` | `with base as ( select created_at::date as dia, agent_id, product_id, product_name, coalesce(status, '') as status from public.catalog_send_events where created_at >= (now() - interval '30 days') ), por_dia as ( select 'dia'::text as grao, dia::text as chave, dia::text as rotulo, count(*) as total, c …` |
| `searchbox_usage_daily` | `SELECT (a.created_at AT TIME ZONE 'America/Sao_Paulo')::date AS dia, count(*) FILTER (WHERE a.action = 'searchbox_session')::integer AS sessoes, count(*) FILTER (WHERE a.action = 'searchbox_cost_guard')::integer AS degradacoes, max(a.created_at) AS ultimo_evento_em FROM public.audit_logs a WHERE a.a …` |
| `team_message_read_state` | `SELECT m.id AS message_id, m.conversation_id, COUNT(DISTINCT tcm.profile_id) AS member_count, COUNT(DISTINCT CASE WHEN r.status = 'read' AND r.profile_id <> m.sender_id THEN r.profile_id END) AS read_count, COUNT(DISTINCT CASE WHEN r.status = 'read' AND r.profile_id <> m.sender_id THEN r.profile_id …` |
| `talkx_campaign_optouts` | `SELECT b.campaign_id, count(*)::bigint AS optout_count, count(*) FILTER (WHERE b.origin = 'auto_optout')::bigint AS auto_optout_count, max(b.created_at) AS last_optout_at FROM public.talkx_blacklist AS b WHERE b.campaign_id IS NOT NULL AND b.reason_code = 'opt_out' GROUP BY b.campaign_id` |
| `talkx_engine_health` | `WITH sending_activity AS ( SELECT c.id AS campaign_id, COALESCE( (SELECT max(r.sent_at) FROM public.talkx_recipients AS r WHERE r.campaign_id = c.id AND r.sent_at IS NOT NULL), c.started_at, c.updated_at ) AS last_activity_at FROM public.talkx_campaigns AS c WHERE c.status = 'sending' ) SELECT 'stal …` |
| `slo_inbound_latency_daily` | `WITH medido AS ( SELECT (s.first_message_at AT TIME ZONE 'America/Sao_Paulo')::date AS dia, EXTRACT(EPOCH FROM (s.first_response_at - s.first_message_at)) AS segundos, COALESCE(s.first_response_breached, false) AS estourou FROM public.conversation_sla s WHERE s.first_message_at IS NOT NULL AND s.fir …` |
| `v_crm_outbox_cadastro_pendente` | `SELECT q.id, q.status, q.normalized_phone, q.cadastro_waits, q.attempt_count, q.last_error_code, q.available_at, q.created_at, q.updated_at FROM public.crm_sync_outbox q WHERE q.last_error_code IN ('CRM_CONTACT_NOT_FOUND', 'CRM_CONTACT_PENDING') AND q.status IN ('pending', 'failed')` |
| `evento_fila_saude` | `select d.nome as destino, d.ativo, count(*) filter (where e.status = 'pendente') as pendentes, count(*) filter (where e.status in ('erro', 'enviando') and e.ultimo_erro is not null) as com_erro, count(*) filter (where e.status = 'morto') as mortos, (select count(*) from public.evento_publicacao_falh …` |
| `pode_fechar_sinais_pendentes` | `select id, external_id, mensagem_id, conversa_id, telefone, gatilho, status, motivo, evento_id, recebido_em, criado_em from public.pode_fechar_sinais where status <> 'publicado' order by criado_em desc` |
| `vw_chaves_sem_dono` | `select tabela, entidade, coluna, dono, sem_chave, total, case when total = 0 then 0::numeric else round(100.0 * sem_chave / total, 2) end as pct_sem_chave from public.chaves_sem_dono()` |

### G.3 Funções de cálculo/decisão no código

- **generateBundle()** — `vite.config.ts`
  ```
  (this as unknown as import('vite').Rollup.PluginContext).emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ buildId }), });
  ```
- **valor(nome)** — `analise-prs/resgate-261118-lote2/scripts/db-audit/compose-confirm-hash.mjs`
  ```
  const i = args.indexOf(nome); return i === -1 ? undefined : args[i + 1];
  ```
- **valor(nome)** — `analise-prs/resgate-regra8-261118/scripts/db-audit/dry-run-plan.mjs`
  ```
  const i = args.indexOf(nome); return i === -1 ? undefined : args[i + 1];
  ```
- **aplicarBranchProtection()** — `analise-prs/variantes-261118/claude_pink__cool-dijkstra-xk9ek2/scripts/ci/aplicar-perimetro.mjs`
  ```
  const bl = baseline.branch_protection_main; const body = { required_status_checks: { strict: bl.strict, checks: bl.required_status_checks.map(i => typeof i === 'string' ? { context: i } : { context: i.context, app_id: i.app_id } ), }, enforce_admins: bl.enforce_admins, required_pull_request_reviews: null, restrictions: null, allow_force_pushes: bl.allow_force_pushes ?? false, required_linear_history: bl.required_linear_history ?? false, }; await gh('PUT', `/repos/${OWNER}/${REPO_NAME}/branches/m …
  ```
- **aplicarMerge()** — `analise-prs/variantes-261118/claude_pink__cool-dijkstra-xk9ek2/scripts/ci/aplicar-perimetro.mjs`
  ```
  const bl = baseline.merge; const body = { allow_squash_merge: bl.allow_squash_merge, allow_merge_commit: bl.allow_merge_commit, allow_rebase_merge: bl.allow_rebase_merge, allow_auto_merge: bl.allow_auto_merge, delete_branch_on_merge: bl.delete_branch_on_merge, squash_merge_commit_message: bl.squash_merge_commit_message, squash_merge_commit_title: bl.squash_merge_commit_title, }; await gh('PATCH', `/repos/${OWNER}/${REPO_NAME}`, body); console.log(' ✓ configurações de merge aplicadas');
  ```
- **aplicarActions()** — `analise-prs/variantes-261118/claude_pink__cool-dijkstra-xk9ek2/scripts/ci/aplicar-perimetro.mjs`
  ```
  const bl = baseline.actions; await gh('PUT', `/repos/${OWNER}/${REPO_NAME}/actions/permissions`, { enabled: bl.enabled, allowed_actions: bl.allowed_actions, }); console.log(' ✓ actions permissions aplicadas');
  ```
- **aplicarWorkflowPermissions()** — `analise-prs/variantes-261118/claude_pink__cool-dijkstra-xk9ek2/scripts/ci/aplicar-perimetro.mjs`
  ```
  const bwp = baseline.workflow_permissions; await gh('PUT', `/repos/${OWNER}/${REPO_NAME}/actions/permissions/workflow`, { default_workflow_permissions: bwp.default_workflow_permissions, can_approve_pull_request_reviews: bwp.can_approve_pull_request_reviews, }); console.log(' ✓ workflow permissions aplicadas');
  ```
- **valorDe(chave: string)** — `src/components/admin/useRetencaoLgpd.ts`
  ```
  porChave.get(chave);
  ```
- **applyServerClassifications(list: ClassifiedTicket[], results: ServerClassification[],)** — `src/components/ai/AutoTicketClassifier.tsx`
  ```
  tickets: ClassifiedTicket[]; appliedCount: number
  ```
- **computeStats(list: ChurnRisk[])** — `src/components/ai/ChurnPredictionDashboard.tsx`
  ```
  total: list.length, critical: list.filter(r => r.riskLevel === 'critical').length, high: list.filter(r => r.riskLevel === 'high').length, medium: list.filter(r => r.riskLevel === 'medium').length, low: list.filter(r => r.riskLevel === 'low').length,
  ```
- **applyAiResults(results: AiChurnResult[])** — `src/components/ai/ChurnPredictionDashboard.tsx`
  ```
  const byContact = new Map(results.map(r => [r.contactId, r])); let appliedCount = 0; const respondidoEm = new Date().toISOString(); const merged = risks.map((risk): ChurnRisk => { const ai = byContact.get(risk.contactId); if (!ai) return risk; appliedCount += 1; return { ...risk, riskScore: ai.riskScore, riskLevel: ai.riskLevel, daysSinceLastMessage: ai.daysSinceLastMessage, totalMessages: ai.totalMessageCount ?? risk.totalMessages, reasons: ai.reasons && ai.reasons.length > 0 ? ai.reasons : ris …
  ```
- **validateTriggerConfig(triggerType: string, config: Record<string, unknown>)** — `src/components/automations/automationConstants.ts`
  ```
  for (const field of triggerConfigFields(triggerType)) { const value = config[field.key]; if (field.input === 'keywords') { if (!Array.isArray(value) || value.length === 0) return field.required; continue; } if (field.input === 'number') { if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) return field.required; continue; } if (typeof value !== 'string' || value.trim() === '') return field.required; } return null;
  ```
- **applySort(key: string)** — `src/components/catalog/ExternalProductManagement.tsx`
  ```
  const opt = SORT_OPTIONS.find((o) => o.order_by + ':' + String(o.ascending) === key); if (!opt) return; dispatch({ type: 'sort', orderBy: opt.order_by, ascending: opt.ascending }); sessionStorage.setItem('catalog.order_by', opt.order_by); sessionStorage.setItem('catalog.ascending', String(opt.ascending)); setPage(0);
  ```
- **formatPrice(price: number)** — `src/components/catalog/catalogShared.tsx`
  ```
  
  ```
- **PriceTag({ value, suggested, size = 'md' }: PriceTagProps)** — `src/components/catalog/catalogShared.tsx`
  ```
  return ( <span className="inline-flex items-baseline gap-2"> <span className={`catalog-price tabular-nums ${PRICE_SIZE_CLASS[size]}`}>{formatPrice(value)}</span> {suggested != null && suggested !== value && ( <span className="text-xs text-muted-foreground line-through tabular-nums">{formatPrice(suggested)}</span> )} </span> );
  ```
- **applyWeekdayTemplate()** — `src/components/connections/BusinessHoursDialog.tsx`
  ```
  setLocalHours((prev) => prev.map((h) => ({ ...h, is_open: h.day_of_week >= 1 && h.day_of_week <= 5, open_time: '08:00', close_time: '18:00', })) ); toast.success('Template de dias úteis aplicado');
  ```
- **telefoneValido(valor: string)** — `src/components/connections/ConnectionsView.tsx`
  ```
  const texto = valor.trim(); if (!texto.startsWith('+')) return false; const digitos = texto.replace(/\D/g, ''); return digitos.startsWith('55') ? digitos.length >= 12 : digitos.length >= 7;
  ```
- **aplicar()** — `src/components/connections/InstancePresenceTab.tsx`
  ```
  setEnviando(true); try { await setPresence(instanceName, presenca); toast.success('Presença atualizada'); } catch (err) { if (isEvolutionNotSupported(err)) { markUnsupported('set-presence'); toast.warning(mensagemNaoSuportado('A troca de presença')); return; } toast.error(err instanceof Error && err.message ? err.message : 'Não foi possível atualizar a presença'); } finally { setEnviando(false); }
  ```
- **validarUrlFoto(valor: string)** — `src/components/connections/InstanceSettingsDialog.tsx`
  ```
  const url = valor.trim(); if (!url) return 'Informe a URL da foto de perfil.'; if (url.length > URL_FOTO_MAX) return `A URL da foto não pode passar de ${URL_FOTO_MAX} caracteres.`; let parsed: URL; try { parsed = new URL(url); } catch { return 'URL inválida: use um endereço http:// ou https://.'; } if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') { return 'A URL da foto precisa começar com http:// ou https://.'; } return null;
  ```
- **aplicarFoto()** — `src/components/connections/InstanceSettingsDialog.tsx`
  ```
  const problema = validarUrlFoto(profile.pictureUrl); if (problema) { toast.error(problema); return; } try { await updateProfilePicture(instanceName, profile.pictureUrl.trim()); toast.success('Foto atualizada!'); } catch { toast.error('Erro ao atualizar foto'); }
  ```
- **formatCurrency(v: number | null)** — `src/components/contacts/CRMContactCard.tsx`
  ```
  
  ```
- **calculateEngagement(messageCount: number, lastMessageAt?: string | null, createdAt?: string)** — `src/components/contacts/ContactEngagementScore.tsx`
  ```
  score: number; level: 'hot' | 'warm' | 'cold' | 'frozen'; label: string; color: string; bgColor: string;
  ```
- **recalcularCoordenada()** — `src/components/contacts/ContactForm.tsx`
  ```
  const alvo = [ values.address, values.address_number, values.neighborhood, values.city, values.state, values.postal_code, ] .filter(Boolean) .join(', '); if (!alvo.trim() || recalculandoCoordenada) return; // A busca fica amarrada ao endereço que a disparou: se o operador reescrever qualquer campo de // endereço enquanto ela está em voo, a resposta perde a correspondência e é descartada (item 2). const assinaturaConsultada = assinaturaEndereco(values); setRecalculandoCoordenada(true); try { cons …
  ```
- **computeDefaults(contacts: Contact[], primaryId: string)** — `src/components/contacts/ContactMergeDialog.tsx`
  ```
  const primaryIdx = contacts.findIndex((c) => c.id === primaryId); const init = {} as Record<FieldKey, number>; FIELDS.forEach((f) => { if (primaryIdx >= 0 && valueOf(contacts[primaryIdx], f.key) !== '') { init[f.key] = primaryIdx; return; } const idx = contacts.findIndex((c) => valueOf(c, f.key) !== ''); init[f.key] = idx >= 0 ? idx : Math.max(primaryIdx, 0); }); return init;
  ```
- **hasValidType(p: FilterPreset)** — `src/components/contacts/FilterPresets.tsx`
  ```
  p.filters.type === undefined || VALID_TAB_TYPES.has(p.filters.type);
  ```
- **canDeleteContact(contact: Pick<Contact, 'can_delete'>)** — `src/components/contacts/contactPermissions.ts`
  ```
  return contact.can_delete !== false;
  ```
- **canDeleteSelectedContacts(selectedIds: string[], contacts: Pick<Contact, 'id' | 'can_delete'>[],)** — `src/components/contacts/contactPermissions.ts`
  ```
  if (selectedIds.length === 0) return undefined; const conhecidos = contacts.filter(c => selectedIds.includes(c.id)); if (conhecidos.length === 0) return undefined; return conhecidos.some(c => canDeleteContact(c));
  ```
- **canMergeContacts(adminAccess: boolean | null | undefined)** — `src/components/contacts/contactPermissions.ts`
  ```
  return adminAccess !== false;
  ```
- **canChangeSelectedContactsType(selectedIds: string[], contacts: Pick<Contact, 'id' | 'can_delete'>[],)** — `src/components/contacts/contactPermissions.ts`
  ```
  return canDeleteSelectedContacts(selectedIds, contacts);
  ```
- **totalNaBase(totalAcumulado12s: number[])** — `src/components/contacts/contactsBaseSeries.ts`
  ```
  return totalAcumulado12s.length > 0 ? totalAcumulado12s[totalAcumulado12s.length - 1] : null;
  ```
- **validateEmail(email: string)** — `src/components/contacts/useContactFormValidation.ts`
  ```
  if (!email) return true; return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  ```
- **validatePhone(phone: string)** — `src/components/contacts/useContactFormValidation.ts`
  ```
  const cleaned = phone.replace(/\D/g, ''); return cleaned.length >= 10 && cleaned.length <= 15;
  ```
- **DiscountGuardrailBanner({ result, onSelectAlternative, onDismiss, className }: DiscountGuardrailBannerProps)** — `src/components/copilot/DiscountGuardrailBanner.tsx`
  ```
  if (!result.detected) return null; return ( <div className={cn('rounded-lg border border-red-400/30 bg-red-50/50 dark:bg-red-900/10 p-3', className)}> <div className="flex items-start justify-between"> <div className="flex items-center gap-1.5"> <ShieldAlert className="w-3.5 h-3.5 text-red-500 shrink-0" /> <span className="text-xs font-medium text-red-700 dark:text-red-400"> {result.warningMessage} </span> </div> <button type="button" onClick={onDismiss} className="text-muted-foreground hover:te …
  ```
- **validateGoal(goal: GoalConfig)** — `src/components/dashboard/GoalsConfigDialog.tsx`
  ```
  const errors: string[] = []; const { daily_target: daily, weekly_target: weekly, monthly_target: monthly } = goal; if (goal.goal_type === 'resolution_rate' && [daily, weekly, monthly].some((v) => v > MAX_PERCENT_TARGET)) { errors.push('A taxa de resolução deve ficar entre 0% e 100%.'); } if (weekly < daily) { errors.push('A meta semanal não pode ser menor que a diária.'); } if (monthly < weekly) { errors.push('A meta mensal não pode ser menor que a semanal.'); } return errors;
  ```
- **revalidate(patch: Partial<Record<'name' | 'report_type' | 'frequency' | 'recipients', string>>)** — `src/components/dashboard/ScheduledReportsManager.tsx`
  ```
  const values = { name: formName, report_type: formType, frequency: formFrequency, recipients: formRecipients, ...patch }; if (submitted) setFormErrors(validateScheduledReportForm(values));
  ```
- **scoreValue(raw: unknown)** — `src/components/dashboard/SentimentTabContent.tsx`
  ```
  return normalizeScore(raw, { min: 0, max: 100, scale: 'percent' }).value;
  ```
- **ScoreText({ score }: { score: number | null })** — `src/components/dashboard/SentimentTabContent.tsx`
  ```
  return score === null ? <span className="text-muted-foreground">—</span> : <>{score}%</>;
  ```
- **sentimentScoreValue(raw: unknown)** — `src/components/dashboard/useSentimentData.ts`
  ```
  return normalizeScore(raw, { min: 0, max: 100, scale: 'percent' }).value;
  ```
- **RankIndicator({ index }: { index: number })** — `src/components/dashboard/overview/TeamHighlightCard.tsx`
  ```
  if (index < 3) { return <Medal className={cn('w-5 h-5 shrink-0', MEDAL_CLASS[index])} />; } return <span className="w-5 h-5 flex items-center justify-center text-xs font-semibold text-muted-foreground shrink-0">{index + 1}</span>;
  ```
- **applyLink()** — `src/components/gmail/EmailRichTextEditor.tsx`
  ```
  const href = normalizeLink(linkDraft ?? ''); if (!href) { setLinkInvalid(true); return; } if (editor.state.selection.empty && !editor.isActive('link')) { editor.chain().focus().insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run(); } else { editor.chain().focus().extendMarkRange('link').setLink({ href }).run(); } setLinkDraft(null); setLinkInvalid(false);
  ```
- **aplicar()** — `src/components/groups/GroupEvolutionDialogs.tsx`
  ```
  if (!instanceName) { toast.error('Este grupo não tem conexão vinculada.'); return; } if (!duracao) { toast.error('Escolha a duração.'); return; } setAplicando(true); try { await toggleEphemeral(instanceName, groupJid, Number(duracao)); toast.success(duracao === '0' ? 'Mensagens temporárias desligadas' : 'Mensagens temporárias ativadas'); onOpenChange(false); } catch (err) { if (isEvolutionNotSupported(err)) { markUnsupported('toggle-ephemeral'); toast.warning(mensagemNaoSuportado('Mensagens temp …
  ```
- **apply(user: LoggedAgentUser | null | undefined)** — `src/components/inbox/ChatPanel.tsx`
  ```
  const mine = ++seq; if (!user?.id) { if (!cancelled) { setIdentity(null); setResolved(true); } return; } const userId = user.id; const metadataName = typeof user.user_metadata?.name === 'string' ? user.user_metadata.name.trim() : ''; const fallbackName = metadataName || user.email || ''; // O canal abre assim que o `user.id` é conhecido: a chave da presença só // depende dele. O nome do perfil chega depois e atualiza o payload SEM // reabrir o canal — uma consulta lenta (ou travada) a `profiles` …
  ```
- **computeStats(conversations: ConversationWithMessages[], options: FilterOption[],)** — `src/components/inbox/ContactTypeFilter.tsx`
  ```
  const stats: Record<string, FilterStats> = {}; for (const opt of options) { stats[opt.value] = { count: 0, unread: 0 }; } for (const c of conversations) { for (const opt of options) { if (opt.match(c)) { stats[opt.value].count++; if (c.unreadCount > 0) stats[opt.value].unread++; } } } return stats;
  ```
- **generateSummary()** — `src/components/inbox/ConversationSummary.tsx`
  ```
  if (!canGenerateSummary) { toast.error('O período selecionado precisa ter pelo menos 10 mensagens.'); return; } const request = beginRequest(); setIsLoading(true); try { const { data, error } = await supabase.functions.invoke('ai-conversation-summary', { body: { messages: filteredMessages.map(m => ({ sender: m.sender, content: mascararParaIA(m.content), created_at: m.created_at })), contactName, contactId, requestId: request.requestId }, }); // IA-048 — a resposta só vale se contato/período aind …
  ```
- **analysisReferenceTime(analysis: AnalysisFreshnessSource)** — `src/components/inbox/ai-tools/analysisFreshness.ts`
  ```
  const coverage = analysis.coverage; if (coverage && typeof coverage === 'object' && !Array.isArray(coverage)) { const fromCoverage = parseTime((coverage as { lastMessageAt?: unknown }).lastMessageAt); if (fromCoverage !== null) return fromCoverage; } return parseTime(analysis.analyzed_at) ?? parseTime(analysis.created_at);
  ```
- **formatCurrency(v: number | null)** — `src/components/inbox/chat/CrmBadges.tsx`
  ```
  
  ```
- **applyFormat(type: FormatType)** — `src/components/inbox/chat/RichTextToolbar.tsx`
  ```
  const input = inputRef.current; if (!input) return; const { prefix, suffix } = FORMAT_MAP[type]; const start = input.selectionStart ?? inputValue.length; const end = input.selectionEnd ?? inputValue.length; const selectedText = inputValue.substring(start, end); let newValue: string; let newCursorPos: number; if (type === 'list' || type === 'ordered-list') { const lineStart = inputValue.lastIndexOf('\n', start - 1) + 1; newValue = inputValue.substring(0, lineStart) + prefix + inputValue.substring …
  ```
- **podeReenviarComoTexto(mensagem: Message | null | undefined)** — `src/components/inbox/chat/SendErrorBanner.tsx`
  ```
  return !!mensagem && mensagem.type === 'text';
  ```
- **formatCurrency(v: number | null)** — `src/components/inbox/contact-details/Contact360Helpers.tsx`
  ```
  v != null ? `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : null;
  ```
- **formatCurrency(v: number | null)** — `src/components/inbox/contact-details/Contact360Helpers.tsx`
  ```
  v != null ? `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : '—';
  ```
- **scoreClass(score: number | null | undefined)** — `src/components/inbox/contact-details/ContactIntelligencePanel.tsx`
  ```
  if (score == null) return 'text-muted-foreground'; if (score >= 70) return 'text-success'; if (score >= 40) return 'text-warning'; return 'text-muted-foreground';
  ```
- **leadScoreClass(score: number)** — `src/components/inbox/contact-details/LeadRiskScorePanel.tsx`
  ```
  if (score >= 80) return 'text-success'; if (score >= 50) return 'text-warning'; return 'text-destructive';
  ```
- **riskScoreClass(score: number)** — `src/components/inbox/contact-details/LeadRiskScorePanel.tsx`
  ```
  if (score >= 70) return 'text-destructive'; if (score >= 40) return 'text-warning'; return 'text-success';
  ```
- **validValues(parsed: unknown)** — `src/components/inbox/contact-details/sidebar/sidebarSections.ts`
  ```
  if (!Array.isArray(parsed)) return []; return parsed.filter((v): v is string => typeof v === 'string' && KNOWN.has(v));
  ```
- **recalcular()** — `src/components/inbox/location-picker/SuggestionList.tsx`
  ```
  const topo = cascaRef.current?.getBoundingClientRect().top ?? 0; const disponivel = vv.height - topo - 12; setTetoTeclado(disponivel > 0 ? Math.round(disponivel) : null);
  ```
- **formatMoney(value: number)** — `src/components/inbox/tabs/JourneyTab.tsx`
  ```
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  ```
- **Ranking({ ranking }: { ranking: JourneyStatsHeroRankingEntry[] })** — `src/components/inbox/tabs/journey/JourneyStatsHero.tsx`
  ```
  const topo = ranking.slice(0, 3); return ( <div data-testid="journey-stats-hero-ranking" className="flex flex-col gap-2 rounded-xl border border-border/60 bg-card p-3" > <p className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-wider text-muted-foreground"> <Users aria-hidden="true" className="h-3.5 w-3.5" /> Quem atendeu </p> {topo.length === 0 ? ( <p className="text-xs text-muted-foreground">Sem atendimentos no período.</p> ) : ( <ol className="flex flex-col gap-2"> {topo …
  ```
- **RankBadge({ rank, previousRank }: { rank: number; previousRank: number })** — `src/components/leaderboard/LeaderboardHelpers.tsx`
  ```
  const rankChange = previousRank - rank; const getRankStyle = () => { switch (rank) { case 1: return { bg: 'bg-gradient-to-br from-primary to-warning', shadow: 'shadow-glow-primary-sm', icon: Crown, iconColor: 'text-primary-foreground' }; case 2: return { bg: 'bg-gradient-to-br from-slate-400 to-slate-500', shadow: '', icon: Medal, iconColor: 'text-muted-foreground' }; case 3: return { bg: 'bg-gradient-to-br from-warning to-warning/80', shadow: '', icon: Medal, iconColor: 'text-warning-foreground …
  ```
- **generateBackupCodes(count: number = 10)** — `src/components/mfa/MFABackupCodes.tsx`
  ```
  const codes: string[] = []; for (let i = 0; i < count; i++) { const part1 = secureRandomChars(4, BASE36_MAIUSCULO); const part2 = secureRandomChars(4, BASE36_MAIUSCULO); codes.push(`${part1}-${part2}`); } return codes;
  ```
- **ScoreGauge({ score }: { score: number })** — `src/components/monitoring/MonitoringDiagnosticPanel.tsx`
  ```
  const color = score >= 80 ? 'text-emerald-500' : score >= 50 ? 'text-amber-500' : 'text-destructive'; const pc = score >= 80 ? '[&>div]:bg-emerald-500' : score >= 50 ? '[&>div]:bg-amber-500' : '[&>div]:bg-destructive'; return ( <div className="flex items-center gap-4"> <motion.div className={cn('text-5xl font-bold tabular-nums', color)} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200 }}> {score} </motion.div> <div className="fl …
  ```
- **computeUptime24h(rows: HealthLogRow[], now: Date)** — `src/components/monitoring/hooks/useConnectionIncidents.ts`
  ```
  const groups = groupByConnection(inWindow(rows, now)); return Array.from(groups.entries()) .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)) .map(([connectionId, group]) => { const ordered = [...group].sort(byCheckedAsc); const healthy = ordered.filter((r) => isHealthy(r.status)); const fails = ordered.filter((r) => !isHealthy(r.status)); const lastFail = fails.length > 0 ? fails[fails.length - 1] : null; return { connectionId, instanceId: ordered[0].instance_id, percentage: ordered.leng …
  ```
- **computeIncidents(rows: HealthLogRow[], now: Date)** — `src/components/monitoring/hooks/useConnectionIncidents.ts`
  ```
  const groups = groupByConnection(inWindow(rows, now)); const incidents: ConnectionIncident[] = []; for (const [connectionId, group] of Array.from(groups.entries())) { const ordered = [...group].sort(byCheckedAsc); let run: HealthLogRow[] = []; const close = (endedAt: string | null) => { if (run.length === 0) return; const startedAt = run[0].checked_at; const durationMs = Math.max( 0, (endedAt ? Date.parse(endedAt) : now.getTime()) - Date.parse(startedAt), ); incidents.push({ id: `${connectionId} …
  ```
- **computeActiveAlerts(incidents: ConnectionIncident[], rows: HealthLogRow[],)** — `src/components/monitoring/hooks/useConnectionIncidents.ts`
  ```
  return incidents .filter((i) => i.ongoing) .map((incident) => ({ id: incident.id, connectionId: incident.connectionId, instanceId: incident.instanceId, severity: severityFor(incident, rows), title: severityFor(incident, rows) === 'critical' ? 'Conexão indisponível' : 'Conexão instável', since: incident.startedAt, }));
  ```
- **computeUptime(logs: HealthLog[], now: Date)** — `src/components/monitoring/hooks/useMonitoringData.ts`
  ```
  // R2-INF-027: o SLA é das últimas 24h, independente do período selecionado. const dayAgo = new Date(now.getTime() - SLA_WINDOW_MS); const recent = logs.filter(l => new Date(l.checked_at) >= dayAgo); const healthy = recent.filter(l => HEALTHY_STATUSES.includes(l.status)); const lastFail = recent.find(l => !HEALTHY_STATUSES.includes(l.status)); return { // Sem checks na janela não há SLA a aprovar: dado insuficiente (null), nunca 100%. percentage: recent.length > 0 ? Math.round((healthy.length / …
  ```
- **computeInstanceUptimes(logs: HealthLog[], now: Date)** — `src/components/monitoring/hooks/useMonitoringData.ts`
  ```
  const dayAgo = new Date(now.getTime() - SLA_WINDOW_MS); const recent = logs.filter(l => new Date(l.checked_at) >= dayAgo); const map = new Map<string, HealthLog[]>(); recent.forEach(l => map.set(l.instance_id, [...(map.get(l.instance_id) || []), l])); return Array.from(map.entries()).map(([instanceId, instLogs]) => { const h = instLogs.filter(l => HEALTHY_STATUSES.includes(l.status)); const lats = instLogs.filter(l => l.response_time_ms != null).map(l => l.response_time_ms!); const lastErr = ins …
  ```
- **computeSparklines(logs: HealthLog[], msgs: { sender: string; created_at: string }[], now: Date, period: TimePeriod)** — `src/components/monitoring/hooks/useMonitoringData.ts`
  ```
  const r: SparklineData = { messages: [], latency: [], uptime: [] }; const ms = periodMs[period]; const bucketSize = ms / 8; for (let i = 7; i >= 0; i--) { const s = new Date(now.getTime() - (i + 1) * bucketSize); const e = new Date(now.getTime() - i * bucketSize); const hl = logs.filter(l => { const t = new Date(l.checked_at); return t >= s && t < e; }); const hh = hl.filter(l => HEALTHY_STATUSES.includes(l.status)); r.uptime.push(hl.length > 0 ? Math.round((hh.length / hl.length) * 100) : 100); …
  ```
- **applyAudience(audienceId: string, audienceName: string)** — `src/components/multiplix/MultiplixSavedAudiences.tsx`
  ```
  setApplyingId(audienceId); try { const result = await apply.mutateAsync({ audienceId, exclude: { companyIds: excludedIds }, }); const ids = [...new Set(result.recipients.map((r) => r.company_id).filter(Boolean))]; if (ids.length === 0) { toast.info(`O público "${audienceName}" não trouxe nenhuma empresa elegível agora.`); return; } onApply(ids); } catch (e) { toast.error(audienceErrorText(e, 'Não foi possível aplicar o público. Tente de novo.')); } finally { setApplyingId(null); }
  ```
- **applySavedAudience(companyIds: string[])** — `src/components/multiplix/MultiplixView.tsx`
  ```
  const next = new Set(selected); let added = 0; let cut = 0; for (const id of companyIds) { if (excluded.has(id) || next.has(id)) continue; if (next.size >= POLICY_MAX_IDS) { cut += 1; continue; } next.add(id); added += 1; } setSelected(next); if (cut > 0) { toast.error(`Limite de ${fmtInt(POLICY_MAX_IDS)} empresas por disparo: ${fmtInt(cut)} empresa(s) do público ficaram de fora.`); } else { toast.success(`${fmtInt(added)} empresa(s) do público adicionada(s) à seleção.`); }
  ```
- **ScoreGauge({ score }: { score: number })** — `src/components/nps/NPSDashboard.tsx`
  ```
  const color = score >= 50 ? 'text-success' : score >= 0 ? 'text-warning' : 'text-destructive'; const bg = score >= 50 ? 'bg-success/10' : score >= 0 ? 'bg-warning/10' : 'bg-destructive/10'; const label = score >= 70 ? 'Excelente' : score >= 50 ? 'Bom' : score >= 0 ? 'Neutro' : 'Crítico'; return ( <div className={`flex flex-col items-center justify-center p-6 rounded-xl ${bg}`}> <span className={`text-5xl font-bold ${color}`}>{score}</span> <span className="text-sm text-muted-foreground mt-1">NPS …
  ```
- **shouldSkipPrefetch()** — `src/components/performance/hotRoutePrefetch.ts`
  ```
  const nav = navigator as Navigator & { connection?: { effectiveType?: string; saveData?: boolean }; }; const conn = nav.connection; if (!conn) return false; return Boolean(conn.saveData) || conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g';
  ```
- **computeOverallScore(metrics: Array<{ status: MetricStatus }>)** — `src/components/performance/metricThresholds.ts`
  ```
  return Math.round((metrics.filter(m => m.status === 'good').length / Math.max(metrics.length, 1)) * 100);
  ```
- **calculateTrend(current: number, previous: number)** — `src/components/reports/useReportsData.ts`
  ```
  if (!compareEnabled || previous === 0) return undefined; return ((current - previous) / previous) * 100;
  ```
- **aplicarBusca()** — `src/components/security/ContactAuditTrailPanel.tsx`
  ```
  setFiltros((atual) => ({ ...atual, search: termo.trim() }));
  ```
- **aplicarSom(category: CategoryKey, soundId: SoundTypeOption)** — `src/components/settings/SoundCustomizationPanel.tsx`
  ```
  const campo = CATEGORY_SOUND_FIELD[category]; const alteracao: Partial<NotificationSettings> = {}; alteracao[campo] = soundId; updateSettings(alteracao);
  ```
- **paraValor(chave: string, rascunho: string[] | string)** — `src/components/settings/TarefasConfigSettings.tsx`
  ```
  const tipo = CHAVES_EDITAVEIS[chave]; if (tipo === 'lista') return Array.isArray(rascunho) ? rascunho : []; const texto = typeof rascunho === 'string' ? rascunho.trim() : ''; if (tipo === 'numero') { const numero = Number(texto); return texto === '' || !Number.isFinite(numero) ? null : numero; } return texto === '' ? null : texto;
  ```
- **mesmoValor(a: string[] | string, b: string[] | string)** — `src/components/settings/TarefasConfigSettings.tsx`
  ```
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => v === b[i]); return a === b;
  ```
- **applyGxDarkSurfaces(preset: ThemePreset)** — `src/components/settings/theme/presets.ts`
  ```
  const d = preset.dark; d.background = '265 22% 8%'; d.card = '265 22% 12%'; d['card-elevated'] = '265 18% 17%'; d.popover = '265 22% 14%'; d.muted = '265 18% 17%'; d.input = '265 18% 17%'; d.border = '265 18% 22%'; d.secondary = '265 18% 17%'; d.accent = '265 18% 17%'; d.surface = '265 22% 10%'; d['surface-hover'] = '265 18% 17%'; d.divider = '265 18% 22%'; d['sidebar-background'] = '265 24% 10%'; d['sidebar-accent'] = '265 18% 17%'; d['sidebar-border'] = '265 18% 20%'; d.elevated = '265 18% 17% …
  ```
- **applyGxNeonGlow(preset: ThemePreset)** — `src/components/settings/theme/presets.ts`
  ```
  const { light, dark } = preset; light['shadow-glow-primary'] = boostGlowAlpha(light['shadow-glow-primary'], 0.45); light['shadow-glow-secondary'] = boostGlowAlpha(light['shadow-glow-secondary'], 0.4); dark['shadow-glow-primary'] = boostGlowAlpha(dark['shadow-glow-primary'], 0.7); dark['shadow-glow-secondary'] = boostGlowAlpha(dark['shadow-glow-secondary'], 0.65); return preset;
  ```
- **applyGxGlass(preset: ThemePreset, h: number, s: number, l: number)** — `src/components/settings/theme/presets.ts`
  ```
  preset.dark['glass-bg'] = '265 22% 12% / 0.55'; preset.light['glass-bg'] = '0 0% 100% / 0.55'; preset.dark['glass-border'] = `${h} ${Math.min(100, s + 5)}% ${l}% / 0.5`; preset.light['glass-border'] = `${h} ${Math.min(100, s + 5)}% ${l}% / 0.5`; return preset;
  ```
- **applyThemePreset(presetId: string, mode: 'light' | 'dark', opts: { persistCache?: boolean } = {},)** — `src/components/settings/theme/presets.ts`
  ```
  const preset = getPresetById(presetId); if (!preset) return; const root = document.documentElement; root.classList.add('theme-transitioning'); root.dataset.presetId = presetId; const colors = preset[mode]; const cache: Record<string, string> = {}; // Alto contraste manda nas CORES (`.high-contrast`, em src/styles/accessibility.css). // Escrever os tokens do preset aqui — inline, no mesmo `<html>` — venceria a classe e // anularia o modo; então, com o HC ligado, a cor sai do inline e fica só na c …
  ```
- **applyRadius(px: number)** — `src/components/settings/theme/presets.ts`
  ```
  const safe = clampRadius(px); document.documentElement.style.setProperty('--radius', `${safe / 16}rem`);
  ```
- **gerarVariacao()** — `src/components/talkx/TalkXCampaignWizard.tsx`
  ```
  setAvisoIa(null); const texto = ed.messageTemplate.trim(); if (texto === '') { setAvisoIa('Escreva a mensagem antes de pedir uma variação para a IA.'); return; } const variaveisNaMensagem = texto.match(/\{\{[^{}]+\}\}/g) ?? []; iaVariacao.mutate( { kind: 'message_variation', input: { texto }, entity_type: 'talkx_campaign', ...(ed.draftCampaignId ? { entity_id: ed.draftCampaignId } : {}), }, { onSuccess: (resposta) => { const saida = resposta.output; if (typeof saida !== 'string') { setAvisoIa('A …
  ```
- **applyLink(url: string)** — `src/components/talkx/TalkXMediaDropzone.tsx`
  ```
  setLinkUrl(url); const trimmed = url.trim(); if (!trimmed) { onChange(null); return; } onChange({ media_url: trimmed, media_type: mediaTypeFromFileName(trimmed), media_file_name: null, media_size_bytes: null, media_width: null, media_height: null, });
  ```
- **valor(c: TalkXCampaign)** — `src/components/talkx/TalkXOverview.tsx`
  ```
  switch (sort.key) { case 'name': return c.name.toLocaleLowerCase('pt-BR'); case 'segment': return (segments.find((sg) => sg.id === c.segment_id)?.name ?? (c.audience_source === 'crm360' ? 'CRM 360°' : 'Seleção manual')).toLocaleLowerCase('pt-BR'); case 'status': return CAMPAIGN_STATUS[c.status]?.label ?? c.status; case 'progress': return pct(c.sent_count + c.failed_count, c.total_recipients); case 'results': return c.sent_count; case 'date': return new Date(c.scheduled_at ?? c.started_at ?? c.cr …
  ```
- **draftValido(draft: SegmentBuilderContent)** — `src/components/talkx/TalkXSegments.tsx`
  ```
  if (!draft.name.trim()) return false; // Uma condição em branco não pode ir para o banco: recusa com o número exato // do que falta em vez de deixar o botão sem efeito e sem aviso. const rulesError = validateSegmentRules(draft.rules); if (rulesError) { toast.error(rulesError); return false; } return true;
  ```
- **invalidateList()** — `src/components/talkx/TalkXSuppression.tsx`
  ```
  qc.invalidateQueries({ queryKey: ['talkx-blacklist'] }); qc.invalidateQueries({ queryKey: ['talkx-suppression-activity'] });
  ```
- **rebalancearPesos(lista: TemplateVariant[])** — `src/components/talkx/TalkXTemplateEditor.tsx`
  ```
  const base = Math.floor(100 / Math.max(lista.length, 1)); const resto = 100 - base * lista.length; return lista.map((variante, index) => ({ ...variante, weight: base + (index < resto ? 1 : 0) }));
  ```
- **validateTalkxInteractive(value: TalkxInteractive | null | undefined)** — `src/components/talkx/talkxInteractive.ts`
  ```
  const errors: string[] = []; if (!value) return { ok: true, errors }; const hasButtons = Array.isArray(value.buttons) && value.buttons.length > 0; const hasPoll = !!value.poll; if (hasButtons && hasPoll) { errors.push('Escolha botões ou enquete, não os dois.'); } if (Array.isArray(value.buttons)) { if (value.buttons.length > MAX_INTERACTIVE_BUTTONS) { errors.push(`No máximo ${MAX_INTERACTIVE_BUTTONS} botões.`); } value.buttons.forEach((button, index) => { const label = (button?.label ?? '').trim …
  ```
- **validateTalkxMediaFile(file: { name: string; type: string; size: number })** — `src/components/talkx/useTalkXMediaUpload.ts`
  ```
  if (!mediaTypeFromMime(file.type)) { const extension = file.name.split('.').pop()?.toLowerCase(); const hint = extension ? `.${extension}` : 'este tipo'; return { ok: false, error: `Arquivo ${hint} não é aceito. Use imagem, vídeo MP4, PDF, DOCX, XLSX ou áudio.` }; } if (file.size > TALKX_MEDIA_MAX_BYTES) { return { ok: false, error: `O arquivo tem ${formatMediaBytes(file.size)} e passa do limite de 16 MB.` }; } return { ok: true };
  ```
- **rankHelpDoc(doc: TalkXHelpDoc, tokens: string[])** — `src/components/talkx/help/useTalkXHelpSearch.ts`
  ```
  if (tokens.length === 0) return 0; const title = foldHelpText(doc.title); const keywords = foldHelpText(doc.keywords.join(' ')); const body = foldHelpText(doc.body); if (tokens.every((token) => title.includes(token))) return 3; if (tokens.every((token) => title.includes(token) || keywords.includes(token))) return 2; if (tokens.every((token) => title.includes(token) || keywords.includes(token) || body.includes(token))) return 1; return 0;
  ```
- **computeVariation(value: number | string | null | undefined, comparison?: KpiComparison,)** — `src/components/talkx/kit/kpi.tsx`
  ```
  if (!comparison) return null; const cur = comparison.current !== undefined ? comparison.current : value; if (typeof cur !== 'number') return null; const prev = comparison.previous; if (prev == null || prev <= 0) return null; const base = comparison.baseValue ?? prev; if (base < (comparison.minBase ?? 0)) return null; const raw = comparison.kind === 'points' ? cur - prev : ((cur - prev) / base) * 100; const up = raw >= 0; const good = comparison.goodWhen === 'down' ? !up : up; const magnitude = c …
  ```
- **round(n: number)** — `src/components/talkx/report/talkxReportCharts.ts`
  ```
  Math.round(n * 100) / 100;
  ```
- **validaParaGravar()** — `src/components/talkx/segments/TalkXSegmentBuilder.tsx`
  ```
  setShowErrors(true); if (errors.name) { toast.error(errors.name); return false; } if (errors.description) { toast.error(errors.description); return false; } // A condição em branco é barrada por quem publica (a tela de segmentos também // confere antes de gravar); aqui o aviso sai na hora do clique. if (errors.rules) { toast.error(errors.rules); return false; } return true;
  ```
- **applyEdit(state: SegmentBuilderState, next: Partial<SegmentBuilderContent>, editKey: string, at: number,)** — `src/components/talkx/segments/segmentBuilderReducer.ts`
  ```
  const current = builderContent(state); const target: SegmentBuilderContent = { ...current, ...next }; if (sameContent(current, target)) return state; const coalesce = state.lastEditKey === editKey && at - state.lastEditAt <= COALESCE_MS; return { ...state, ...target, past: coalesce ? state.past : pushPast(state.past, current), future: [], lastEditKey: editKey, lastEditAt: at, };
  ```
- **validateSegmentName(name: string, existingNames: string[] = [])** — `src/components/talkx/segments/segmentValidation.ts`
  ```
  const trimmed = (name ?? '').trim(); if (trimmed.length < SEGMENT_NAME_MIN) return `O nome precisa ter ao menos ${SEGMENT_NAME_MIN} caracteres.`; if (trimmed.length > SEGMENT_NAME_MAX) return `O nome pode ter no máximo ${SEGMENT_NAME_MAX} caracteres.`; if (existingNames.some((n) => normalize(n) === normalize(trimmed))) return 'Já existe um segmento com este nome.'; return null;
  ```
- **validateSegmentDescription(description: string)** — `src/components/talkx/segments/segmentValidation.ts`
  ```
  if ((description ?? '').length > SEGMENT_DESCRIPTION_MAX) { return `A descrição pode ter no máximo ${SEGMENT_DESCRIPTION_MAX} caracteres.`; } return null;
  ```
- **validateSegmentRules(rules: SegmentRules)** — `src/components/talkx/segments/segmentValidation.ts`
  ```
  const { incompleteCount } = splitRules(rules); if (incompleteCount > 0) return `Complete ou remova ${incompleteCount} condição(ões) antes de publicar.`; return null;
  ```
- **validateSegment(input: SegmentValidationInput)** — `src/components/talkx/segments/segmentValidation.ts`
  ```
  const errors: SegmentValidationErrors = {}; const name = validateSegmentName(input.name, input.existingNames ?? []); const description = validateSegmentDescription(input.description); const rules = validateSegmentRules(input.rules); if (name) errors.name = name; if (description) errors.description = description; if (rules) errors.rules = rules; return errors;
  ```
- **telefoneValido(valor: string)** — `src/components/talkx/suppression/talkxSuppressionFile.ts`
  ```
  const d = valor.replace(/\D/g, ''); return d.length >= SUPPRESSION_PHONE_MIN_DIGITS && d.length <= SUPPRESSION_PHONE_MAX_DIGITS;
  ```
- **canRetry(recipient: { status: string; manual_retry_count: number | null })** — `src/components/talkx/tracking/TalkXRecipientRowActions.tsx`
  ```
  return (recipient.status === 'failed' || recipient.status === 'skipped') && (recipient.manual_retry_count ?? 0) < 3;
  ```
- **summaryTotals(points: TalkXSentSummaryPoint[])** — `src/components/talkx/tracking/talkxSentSummary.ts`
  ```
  return points.reduce( (acc, p) => ({ sent: acc.sent + (p.sent ?? 0), delivered: acc.delivered + (p.delivered ?? 0), replied: acc.replied + (p.replied ?? 0), }), { sent: 0, delivered: 0, replied: 0 }, );
  ```
- **validTestPhone(raw: string)** — `src/components/talkx/tracking/talkxTestSend.ts`
  ```
  const digits = (raw ?? '').replace(/\D/g, ''); return digits.length >= 10 && digits.length <= 15 ? digits : null;
  ```
- **aplicarTamanhoDoChat(nivel: string)** — `src/components/theme/useChatTextSize.ts`
  ```
  document.documentElement.style.setProperty(CHAT_FONT_SIZE_VAR, `${pxDoNivel(nivel)}px`);
  ```
- **aplicarTamanhoDoChatSalvo()** — `src/components/theme/useChatTextSize.ts`
  ```
  aplicarTamanhoDoChat(nivelSalvo());
  ```
- **valorDoAngulo(angulo: number, min: number, max: number, step: number)** — `src/components/ui/VolumeDial.tsx`
  ```
  const t = posicaoNoArco(angulo); if (t > ARCO_GRAUS) return null; const fracao = t / ARCO_GRAUS; return quantizar(min + fracao * (max - min), min, max, step);
  ```
- **aplicar(proximo: number)** — `src/components/ui/VolumeDial.tsx`
  ```
  const v = limitar(proximo, min, max); if (v !== value) onChange(v);
  ```
- **FeedbackAnimation({ type, show, size = 48 }: FeedbackAnimationProps)** — `src/components/ui/micro-interactions/feedback.tsx`
  ```
  const path = type === 'success' ? 'M7 13l3 3 7-7' : 'M18 6L6 18M6 6l12 12'; return ( <AnimatePresence> {show && ( <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className={cn('rounded-full flex items-center justify-center', type === 'success' ? 'bg-success/20' : 'bg-destructive/20')} style={{ width: size, height: size }} > <motion.svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none" stroke={type === 'success' ? 'hsl(var(--success))' : 'hsl(var …
  ```
- **generateDialogue()** — `src/components/voice/ElevenLabsDialogue.tsx`
  ```
  const validLines = lines.filter(l => l.text.trim()); if (validLines.length < 2) { toast.error('Adicione pelo menos 2 falas com texto'); return; } setGenerating(true); try { const { data: { session } } = await supabase.auth.getSession(); const response = await fetch( `${SUPABASE_URL}/functions/v1/elevenlabs-dialogue`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${session?.access_token || SUPABASE_ANON_KEY}`, }, body: JSON.stri …
  ```
- **generateVoice()** — `src/components/voice/ElevenLabsVoiceDesign.tsx`
  ```
  if (!name.trim()) { toast.error('Dê um nome para a voz'); return; } setGenerating(true); try { const { data: { session } } = await supabase.auth.getSession(); const response = await fetch( `${SUPABASE_URL}/functions/v1/elevenlabs-voice-design`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${session?.access_token || SUPABASE_ANON_KEY}`, }, body: JSON.stringify({ action: 'generate', name, description: `${description}. Gender: ${ …
  ```
- **publicoValido(valor: unknown)** — `src/hooks/admin/useExternalChannelRouting.ts`
  ```
  return valor === 'collaborator' || valor === 'group';
  ```
- **invalidar()** — `src/hooks/admin/useExternalChannelRouting.ts`
  ```
  clienteDeConsultas.invalidateQueries({ queryKey: ROTAS_QUERY_KEY });
  ```
- **invalidar()** — `src/hooks/admin/useTarefaTimesDp.ts`
  ```
  clienteDeConsultas.invalidateQueries({ queryKey: DEPARA_QUERY_KEY });
  ```
- **taxa(valor: unknown)** — `src/hooks/admin/useUtilidadeIa.ts`
  ```
  if (valor === null || valor === undefined) return null; const n = Number(valor); return Number.isFinite(n) ? n : null;
  ```
- **taxaDeResolucao(encerramentos: number, atendidos: number)** — `src/hooks/analytics/goalCounts.ts`
  ```
  if (!atendidos) return null; return Math.min(100, Math.round((encerramentos / atendidos) * 100));
  ```
- **invalidar()** — `src/hooks/analytics/useAIAnomalias.ts`
  ```
  qc.invalidateQueries({ queryKey: ['ai-anomalias'] });
  ```
- **taxaDevolucao(devolvido: number, reservado: number)** — `src/hooks/analytics/useAIBudgetSummary.ts`
  ```
  if (!reservado) return null; return (devolvido / reservado) * 100;
  ```
- **calculateTrend(current: number | null, previous: number | null)** — `src/hooks/analytics/useAIStats.ts`
  ```
  // Sem amostra válida de um dos lados não há variação a afirmar (IA-023): // estável/0 em vez de inventar um número para a média que não existe. if (current === null || previous === null) return { direction: 'stable', change: 0, percentage: 0 }; if (previous === 0 && current === 0) return { direction: 'stable', change: 0, percentage: 0 }; if (previous === 0) return { direction: 'up', change: current, percentage: 0, semBase: true }; const change = current - previous; const percentage = (change / …
  ```
- **gerarCodigosNoNavegador(count: number = QUANTIDADE_CODIGOS_BACKUP)** — `src/hooks/auth/useBackupCodes.ts`
  ```
  const codes: string[] = []; for (let i = 0; i < count; i++) { const part1 = secureRandomChars(4, BASE36_MAIUSCULO); const part2 = secureRandomChars(4, BASE36_MAIUSCULO); codes.push(`${part1}-${part2}`); } return codes;
  ```
- **computeAbandonmentRate(messages: AbandonmentMessage[], windowEnd: Date,)** — `src/hooks/business/useAbandonmentRate.ts`
  ```
  const byContact = new Map<string, AbandonmentMessage[]>(); for (const message of messages) { if (!message.contact_id || !message.created_at) continue; const list = byContact.get(message.contact_id); if (list) list.push(message); else byContact.set(message.contact_id, [message]); } let responded = 0; let abandoned = 0; let waiting = 0; for (const contactMessages of byContact.values()) { for (const session of sessionsOf(contactMessages)) { const clientMessages = session.filter(m => m.sender === 'c …
  ```
- **crisisAlertMessage(signal: CrisisAlertSignal)** — `src/hooks/business/useCrisisRoomAlerts.ts`
  ```
  const nivel = signal.severity === 'critical' ? 'crítico' : 'atenção'; return `${signal.label}: ${signal.value ?? '—'} ${signal.unit} (limite de ${nivel}: ${signal.threshold})`;
  ```
- **crisisSeverity(key: CrisisMetricKey, value: number | null)** — `src/hooks/business/useCrisisRoomMetrics.ts`
  ```
  if (value == null || !Number.isFinite(value)) return 'unknown'; const { attention, critical, lowerIsWorse } = CRISIS_THRESHOLDS[key]; if (lowerIsWorse) { if (value < critical) return 'critical'; if (value < attention) return 'warning'; return 'ok'; } if (value > critical) return 'critical'; if (value > attention) return 'warning'; return 'ok';
  ```
- **generateEmptyDailyData(range: DateRange)** — `src/hooks/business/useQueueAnalytics.ts`
  ```
  const days = eachDayOfInterval({ start: range.from, end: range.to }); return days.map(date => ({ day: format(date, 'dd/MM', { locale: ptBR }), date: format(date, 'yyyy-MM-dd'), mensagens: 0, resolvidos: 0, novos: 0, }));
  ```
- **generateEmptyHourlyData()** — `src/hooks/business/useQueueAnalytics.ts`
  ```
  return Array.from({ length: 12 }, (_, i) => ({ hora: `${8 + i}h`, atendimentos: 0, }));
  ```
- **maisNovoPrimeiro(a: ContactMediaItem, b: ContactMediaItem)** — `src/hooks/chat/useContactMedia.ts`
  ```
  const d = new Date(b.created_at).getTime() - new Date(a.created_at).getTime(); return d !== 0 ? d : a.id < b.id ? 1 : -1;
  ```
- **calculateNextSendAt(frequency: string)** — `src/hooks/chat/useScheduledReports.ts`
  ```
  const now = new Date(); if (frequency === 'daily' || frequency === 'weekly' || frequency === 'monthly') { return nextScheduledSend(frequency, now) ?? now.toISOString(); } return now.toISOString();
  ```
- **aplicarDoStore()** — `src/hooks/communication/useMediaElementVolume.ts`
  ```
  const atual = getSnapshot(); if (manageMuted) applyMediaVolume(element, toGain(atual.volume), atual.muted); else applyMediaVolumeGain(element, toGain(atual.volume));
  ```
- **applyConnections(rows: ConnectionHealth[])** — `src/hooks/connections/useConnectionsHealth.ts`
  ```
  const dropped: DisconnectEvent[] = []; for (const row of rows) { if (!row.healthy && previousStatuses.get(row.id) === HEALTHY_STATUS) { dropped.push({ connectionId: row.id, instanceId: row.instanceId, name: row.name, at: now(), }); } } previousStatuses = new Map(rows.map((row) => [row.id, row.status])); if (dropped.length > 0) { history = [...dropped, ...history].slice(0, HISTORY_MAX_ENTRIES); } setState({ connections: rows, history });
  ```
- **invalidar()** — `src/hooks/contacts/useContactsTrash.ts`
  ```
  void queryClient.invalidateQueries({ queryKey: [CONTACTS_TRASH_KEY] }); onChanged?.();
  ```
- **conversationScoreRecordKey(contactId: string)** — `src/hooks/copilot/useConversationScoreRecord.ts`
  ```
  
  ```
- **usePriceAnchoring({ clientText, messages, }: { clientText: string; messages?: Array<{ content: string; sender: string; created_at?: string)** — `src/hooks/copilot/usePriceAnchoring.ts`
  ```
  aiResult: AiPriceAnchoringResult | null; aiLoading: boolean; aiError: string | null; analyze: () => Promise<void>;
  ```
- **scoreTemplate(template: QuickReplyTemplate, context: SaleContext,)** — `src/hooks/copilot/useSmartTemplates.ts`
  ```
  let score = 0; const text = `${template.title} ${template.content}`.toLowerCase(); const stage = (context.salesStage ?? '').toLowerCase(); const lastMsg = (context.lastClientMessage ?? '').toLowerCase(); // Pontuação por estágio — Bug 6: hasOwnProperty para evitar prototype pollution if (stage && Object.prototype.hasOwnProperty.call(TEMPLATE_STAGE_HINTS, stage)) { for (const kw of TEMPLATE_STAGE_HINTS[stage]) { if (text.includes(kw)) score += 2; } } // Pontuação por palavras da última mensagem d …
  ```
- **invalidateContactsAggregates(queryClient: Pick<QueryClient, 'invalidateQueries'>)** — `src/hooks/crm/contactsAggregates.ts`
  ```
  for (const queryKey of CONTACTS_AGGREGATE_QUERY_KEYS) { queryClient.invalidateQueries({ queryKey: [...queryKey] }); }
  ```
- **recompute()** — `src/hooks/crm/useAgentPresence.ts`
  ```
  const now = Date.now(); const next: Record<string, PresenceStatus> = {}; for (const [userId, row] of Object.entries(rows)) { const stale = now - Date.parse(row.updated_at) > STALE_MS; next[userId] = stale ? 'offline' : row.status; } // Batimento de cada agente (~25s) e o timer de expiração chamam isto o tempo // todo sem que o status mude. Comparação rasa: se nada mudou, mantemos o // MESMO objeto e não emitimos -- senão cada evento re-renderizava // useDashboardData, useWarRoomData, useAgents e …
  ```
- **invalidarAfetadas()** — `src/hooks/crm/useAgentReassignment.ts`
  ```
  
  ```
- **invalidate()** — `src/hooks/crm/useContactNotes.ts`
  ```
  queryClient.invalidateQueries({ queryKey: contactNotesKey(contactId, user?.id) }); queryClient.invalidateQueries({ queryKey: conversationTabCountsKey(contactId) });
  ```
- **calculateNextSendAt(frequency: string)** — `src/hooks/dashboard/useScheduledReportConfigs.ts`
  ```
  
  ```
- **avgScore(row: SentimentTrendRow)** — `src/hooks/dashboard/useSentimentTrend.ts`
  ```
  const media = toNumberOrNull(row.media); if (media !== null) return media / 50 - 1; return toNumberOrNull(row.indice) ?? 0;
  ```
- **calculateLevel(xp: number)** — `src/hooks/gamification/levelUtils.ts`
  ```
  return Math.max(1, Math.floor(Math.sqrt(xp / 50.0)) + 1);
  ```
- **canTouchSupabaseClient()** — `src/hooks/gmail/useUnreadEmailCount.ts`
  ```
  if (import.meta.env.MODE !== 'test') return true; return isVitestMock(supabase.from) || isVitestMock(supabase.channel);
  ```
- **canArchiveConversation(status: string | null | undefined)** — `src/hooks/inbox/conversationArchive.ts`
  ```
  return status !== 'waiting' && status !== 'archived';
  ```
- **invalidarStatusDeConexao()** — `src/hooks/inbox/useConnectionsManager.ts`
  ```
  void queryClient.invalidateQueries({ queryKey: ['talkx-connection-status'] }); void queryClient.invalidateQueries({ queryKey: ['catalog-send-readiness'] });
  ```
- **generateInstanceName(name: string)** — `src/hooks/inbox/useConnectionsManager.ts`
  ```
  
  ```
- **validateInboxPresetName(name: string, presets: InboxFilterPreset[] = [], ignoreId?: string)** — `src/hooks/inbox/useInboxFilterPresets.ts`
  ```
  const value = (name ?? '').trim(); if (value.length === 0) { return { ok: false, value: '', error: 'Informe um nome para o filtro.' }; } if (value.length > PRESET_NAME_MAX_LENGTH) { return { ok: false, value, error: `O nome deve ter no máximo ${PRESET_NAME_MAX_LENGTH} caracteres.`, }; } if (CONTROL_CHARS.test(value)) { return { ok: false, value, error: 'O nome contém caracteres inválidos.' }; } const duplicated = presets.some( (p) => p.id !== ignoreId && (p.name ?? '').trim().toLowerCase() === v …
  ```
- **invalidate()** — `src/hooks/integrations/useEmailSignatures.ts`
  ```
  queryClient.invalidateQueries({ queryKey: EMAIL_SIGNATURES_QUERY_KEY });
  ```
- **shouldRetryGmailSync(failureCount: number, error: unknown)** — `src/hooks/integrations/useGmail.ts`
  ```
  if (failureCount >= 1) return false; const status = error instanceof GmailFunctionError ? error.status : undefined; if (status !== undefined && status >= 400 && status < 500 && status !== 429) return false; return true;
  ```
- **invalidarBuscaDaBase()** — `src/hooks/integrations/useKnowledgeBase.ts`
  ```
  void queryClient.invalidateQueries({ queryKey: ['knowledge-base-search'] });
  ```
- **applyMultiplixAudience(input: MultiplixAudienceApplyInput,)** — `src/hooks/integrations/useMultiplixDispatches.ts`
  ```
  const data = await invokeMultiplixDispatch('audience.apply', buildMultiplixAudienceApplyPayload(input)); return readMultiplixAudienceSelection(data);
  ```
- **readValidate(body: unknown)** — `src/hooks/integrations/useMultiplixReview.ts`
  ```
  const data = unwrapData(body); if (!data || !str(data.dispatch_id)) { throw new Error('multiplix-dispatch: resposta do validate em formato inesperado'); } const summary = asRecord(data.summary) ?? {}; return { ok: data.ok === true, dispatchId: str(data.dispatch_id) as string, sampleRecipientId: str(data.sample_recipient_id), errors: readIssues(data.errors), warnings: readIssues(data.warnings), summary: { substituicaoAprovada: num(summary.substituicao_aprovada), exclusao: num(summary.exclusao), u …
  ```
- **invalidateCampaignViews()** — `src/hooks/integrations/useTalkXCampaignList.ts`
  ```
  // O prefixo alcança a lista paginada, a lista legada (`useTalkX().campaigns`, // que ainda alimenta os KPIs da Visão geral e o indicador "Em andamento") e o // detalhe roteado. void queryClient.invalidateQueries({ queryKey: ['talkx-campaigns'] });
  ```
- **validateTalkxLinkLabel(raw: string)** — `src/hooks/integrations/useTalkXLinks.ts`
  ```
  const label = normalizeTalkxLinkLabel(raw); if (!label) return 'Informe um rótulo para o link.'; if (!TALKX_LINK_LABEL_PATTERN.test(label)) { return 'Use até 40 caracteres: letras minúsculas sem acento, números, "-" ou "_", começando por letra ou número.'; } return null;
  ```
- **validateTalkxLinkTargetUrl(raw: string)** — `src/hooks/integrations/useTalkXLinks.ts`
  ```
  const target = raw.trim(); if (!target) return 'Informe o destino do link.'; if (!target.startsWith('https://')) return 'O destino precisa começar com https://.'; return null;
  ```
- **invalidate()** — `src/hooks/integrations/useTalkXLinks.ts`
  ```
  qc.invalidateQueries({ queryKey });
  ```
- **invalidar()** — `src/hooks/integrations/useTalkXOptoutKeywords.ts`
  ```
  void qc.invalidateQueries({ queryKey: CHAVE_PALAVRAS_SAIDA });
  ```
- **eligibleFromRpc(value: unknown)** — `src/hooks/integrations/useTalkXSegments.ts`
  ```
  if (!value || typeof value !== 'object' || Array.isArray(value)) { throw new Error('Resposta inválida da consulta de audiência.'); } const raw = value as Record<string, unknown>; if (raw.mode !== undefined && raw.mode !== 'count') { throw new Error('Modo inválido na resposta da consulta de audiência.'); } // `typeof === 'number'` antes do inteiro: sem isso, `Number(null)`, // `Number('')`, `Number(false)` e `Number([])` são todos 0, e um `eligible` // nulo — o caso provável num jsonb — voltaria …
  ```
- **valorDoDominio(valor: string | null, dominio: readonly string[])** — `src/hooks/integrations/useTalkXSegments.ts`
  ```
  return valor && dominio.includes(valor) ? valor : 'all';
  ```
- **applySegmentBulkAction(input: { action: TalkXSegmentBulkAction; ids: string[]; tag?: string; })** — `src/hooks/integrations/useTalkXSegments.ts`
  ```
  // Ids únicos, como a própria RPC faz — sem isto um id repetido ficaria "sem // resposta" na hora de casar as linhas devolvidas. const ids = Array.from(new Set(input.ids.filter((id) => typeof id === 'string' && id.trim() !== ''))); if (ids.length === 0) throw new Error('Selecione ao menos um segmento.'); const tag = input.tag?.trim(); // Falha fechada ANTES de chamar o servidor: entrada inválida não aplica nada. if (input.action === 'tag' && !tag) throw new Error('Informe a tag para aplicar em m …
  ```
- **invalidate()** — `src/hooks/integrations/useTalkXSegments.ts`
  ```
  qc.invalidateQueries({ queryKey: ['talkx-segments'] }); // Publicar/editar/excluir segmento muda o estoque e a origem dos KPIs: sem // isto o total do topo fica velho até o próximo recarregamento. qc.invalidateQueries({ queryKey: LIBRARY_STATS_QUERY_KEY });
  ```
- **invalidate()** — `src/hooks/integrations/useTalkXSuppressionReasons.ts`
  ```
  qc.invalidateQueries({ queryKey: SUPPRESSION_REASONS_QUERY_KEY });
  ```
- **invalidate()** — `src/hooks/integrations/useTalkXTemplates.ts`
  ```
  qc.invalidateQueries({ queryKey: ['talkx-templates'] });
  ```
- **computeStatus()** — `src/hooks/realtime/realtimeStatusStore.ts`
  ```
  if (channels.size === 0) return 'idle'; let connected = false; for (const health of channels.values()) { if (health === 'error') return 'disconnected'; if (health === 'connected') connected = true; } return connected ? 'connected' : 'connecting';
  ```
- **applyStatus(next: RealtimeStatus)** — `src/hooks/realtime/realtimeStatusStore.ts`
  ```
  if (next === status) return; status = next; if (next === 'disconnected') { // Um timer só: enquanto o estado não muda, novas quedas não reiniciam a // carência nem acumulam timers. if (graceTimer === null && !notice) { graceTimer = setTimeout(() => { graceTimer = null; notice = true; notify(); }, REALTIME_STALE_GRACE_MS); } } else { clearGrace(); } notify();
  ```
- **calculateStatus(remainingMs: number, totalMs: number, warningMs: number, completed: boolean, completedAt?: Date | null, deadline?: Date)** — `src/hooks/sla/useSLACalculation.ts`
  ```
  status: SLAStatus; remainingMs: number; breached: boolean
  ```
- **compute(params: UseSLACalculationParams, nowMs: number)** — `src/hooks/sla/useSLACalculation.ts`
  ```
  const now = new Date(nowMs); const frDeadline = new Date(params.firstMessageAt.getTime() + params.firstResponseMinutes * 60_000); const totalMs = params.firstResponseMinutes * 60_000; const warningMs = resolveWarningMs(params.warningMinutes, totalMs); const firstResponse = calculateStatus( frDeadline.getTime() - now.getTime(), totalMs, warningMs, !!params.firstResponseAt, params.firstResponseAt, frDeadline ); return { firstResponse, worstStatus: firstResponse.status };
  ```
- **calcTrend(firstHalf: DailyViolation[], secondHalf: DailyViolation[], getVal: (d: DailyViolation)** — `src/hooks/sla/useSLAHistory.ts`
  ```
  number
  ```
- **tipoValido(v: string)** — `src/hooks/sla/useSlaViolations.ts`
  ```
  return (TIPOS as readonly string[]).includes(v);
  ```
- **faixaValida(v: number)** — `src/hooks/sla/useSlaViolations.ts`
  ```
  return (FAIXAS as readonly number[]).includes(v);
  ```
- **shouldNotifyConnectionAlert(preferences: ConnectionAlertPreferences, kind: ConnectionAlertKind,)** — `src/hooks/system/useConnectionAlertPreferences.ts`
  ```
  return kind === 'degraded' ? preferences.alert_on_degraded : preferences.alert_on_disconnected;
  ```
- **apply()** — `src/hooks/system/useDocumentBadge.ts`
  ```
  const base = stripBadgeTitle(document.title); document.title = document.hidden ? formatBadgeTitle(count, base) : base;
  ```
- **calculateStats(data: RateLimitLog[])** — `src/hooks/system/useRateLimitLogs.ts`
  ```
  const totalRequests = data.reduce((sum, log) => sum + log.request_count, 0); const blockedRequests = data.filter(log => log.blocked).length; const uniqueIPs = new Set(data.map(log => log.ip_address)).size; const endpointCounts: Record<string, number> = {}; data.forEach(log => { endpointCounts[log.endpoint] = (endpointCounts[log.endpoint] || 0) + log.request_count; }); const topEndpoints = Object.entries(endpointCounts) .map(([endpoint, count]) => ({ endpoint, count })) .sort((a, b) => b.count - …
  ```
- **campoValido(valor: unknown)** — `src/hooks/talkx/talkxAiSuggestions.ts`
  ```
  return typeof valor === 'string' && RULE_FIELDS.some((f) => f.value === valor);
  ```
- **operadorValido(field: RuleField, op: unknown)** — `src/hooks/talkx/talkxAiSuggestions.ts`
  ```
  if (typeof op !== 'string') return false; const permitidos = RULE_OPS[tipoDoCampo(field)] ?? []; return permitidos.some((o) => o.value === op);
  ```
- **revalidar()** — `src/hooks/team-chat/useTeamMessageReactions.ts`
  ```
  void qc.invalidateQueries({ queryKey: qKey });
  ```
- **revalidar()** — `src/hooks/team-chat/useTeamMessages.ts`
  ```
  void queryClient.invalidateQueries({ queryKey: queryKeys.messages(conversationId) }); void queryClient.invalidateQueries({ queryKey: queryKeys.inbox() });
  ```
- **aplicarGravados(bindings: StoredBindings)** — `src/hooks/ui/useCustomShortcuts.ts`
  ```
  return DEFAULT_SHORTCUTS.map(shortcut => { const custom = bindings?.[shortcut.id]; if (!custom) return shortcut; return { ...shortcut, customKey: custom.key, customModifiers: custom.modifiers }; });
  ```
- **applyThemeToDocument(resolvedTheme: ResolvedTheme, animate = true)** — `src/hooks/ui/useTheme.ts`
  ```
  if (typeof window === 'undefined') return; const root = window.document.documentElement; const body = window.document.body; if (animate) { root.style.setProperty('--theme-transition', '0.3s'); body.classList.add('theme-transitioning'); } root.classList.remove('light', 'dark'); root.classList.add(resolvedTheme); root.style.colorScheme = resolvedTheme; if (animate) { if (transitionTimeout) { window.clearTimeout(transitionTimeout); } transitionTimeout = window.setTimeout(() => { root.style.removePr …
  ```
- **aplicarAtalhoDeVolume(event: AtalhoDeVolume, acoes: AcoesDoAtalho)** — `src/hooks/ui/useVolumeRocker.ts`
  ```
  const { enabled, step, onAdjust, onToggleMute, setOpen } = acoes; if (!enabled) return; // O mesmo teclado chega pelos dois caminhos quando o foco está no botão (o nativo no // container roda antes do React, que escuta na raiz). Sem esta guarda, um ArrowUp // andaria duas casas. if (event.defaultPrevented) return; // Não sequestrar as setas quando o foco está num campo de texto. const target = event.target as HTMLElement | null; if ( target && (target.isContentEditable || target instanceof HTMLI …
  ```
- **gerarImpressaoDispositivo()** — `src/lib/avisoDispositivo.ts`
  ```
  let impressaoCanvas = ''; try { const canvas = document.createElement('canvas'); const ctx = canvas.getContext('2d'); if (ctx) { ctx.textBaseline = 'top'; ctx.font = '14px Arial'; ctx.fillText('fingerprint', 2, 2); } impressaoCanvas = canvas.toDataURL(); } catch { // Ambiente sem canvas: os demais componentes ainda identificam o dispositivo. impressaoCanvas = ''; } const componentes = [ navigator.userAgent, navigator.language, screen.colorDepth, `${screen.width}x${screen.height}`, new Date().get …
  ```
- **generateChartConfig(keys: string[], labels?: Record<string, string>)** — `src/lib/chartColors.ts`
  ```
  label: string; color: string
  ```
- **calcCnpjDigit(digits: number[], weights: number[])** — `src/lib/cnpjUtils.ts`
  ```
  const sum = digits.reduce((acc, digit, i) => acc + digit * weights[i], 0); const remainder = sum % 11; return remainder < 2 ? 0 : 11 - remainder;
  ```
- **calculateContactHealth(input: ContactHealthInput | null | undefined)** — `src/lib/contactHealth.ts`
  ```
  let filledWeight = 0; let evaluatedWeight = 0; let filledCount = 0; let evaluatedCount = 0; const missing: ContactHealthMissingField[] = []; for (const field of CONTACT_HEALTH_FIELDS) { const value = input ? input[field.key] : undefined; // Chave ausente = não avaliado (não pune, não entra em "faltam"). if (value === undefined) continue; evaluatedWeight += field.weight; evaluatedCount += 1; if (isFieldFilled(field.key, value)) { filledWeight += field.weight; filledCount += 1; } else { missing.pu …
  ```
- **generateTabId()** — `src/lib/crossTabDrainLock.ts`
  ```
  try { if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') { return crypto.randomUUID(); } if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') { const sorte = crypto.getRandomValues(new Uint32Array(1))[0]; return `tab-${sorte.toString(36)}`; } } catch { // `crypto` bloqueado: cai no último recurso abaixo. } contadorSemCrypto += 1; return `tab-${Date.now().toString(36)}-${contadorSemCrypto.toString(36)}`;
  ```
- **generateTabId()** — `src/lib/crossTabSendDedupe.ts`
  ```
  try { if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') { return crypto.randomUUID(); } if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') { const sorte = crypto.getRandomValues(new Uint32Array(1))[0]; return `tab-${sorte.toString(36)}`; } } catch { // `crypto` bloqueado: cai no último recurso abaixo. } contadorSemCrypto += 1; return `tab-${Date.now().toString(36)}-${contadorSemCrypto.toString(36)}`;
  ```
- **canPreviewEmailAttachment(mimeType: string | null | undefined)** — `src/lib/emailAttachmentPreview.ts`
  ```
  const normalized = (mimeType || '').toLowerCase(); return isSafeEmailAttachmentImage(normalized) || normalized === 'text/plain' || normalized === 'application/pdf';
  ```
- **validateEmailAttachments(files: File[], additional: EmailAttachmentDescriptor[] = [])** — `src/lib/emailAttachments.ts`
  ```
  if (files.length + additional.length > MAX_EMAIL_ATTACHMENT_COUNT) return `Selecione no máximo ${MAX_EMAIL_ATTACHMENT_COUNT} anexos.`; const total = files.reduce((sum, file) => sum + file.size, 0) + additional.reduce((sum, file) => sum + file.size, 0); if (total > MAX_EMAIL_ATTACHMENT_BYTES) return 'Tamanho total dos anexos excede 25MB'; if ([...files.map(file => file.name), ...additional.map(file => file.name)].some(name => /\r|\n|[\\/"
  ```
- **invalidEmailTokens(value: string)** — `src/lib/emailRecipients.ts`
  ```
  return splitOutsideQuotes(value).filter(token => !extractEmailAddress(token));
  ```
- **engagementScore(stats: ContactStats | null | undefined)** — `src/lib/engagementScore.ts`
  ```
  if (!stats) return null; const totalMessages = stats.totalMessages ?? 0; const totalConversations = stats.totalConversations ?? 0; // Sem histórico de conversa não há o que medir — não inventa pontuação. if (totalMessages <= 0 && totalConversations <= 0) return null; const volumePoints = (Math.min(totalMessages, 200) / 200) * 40; const conversationPoints = Math.min(totalConversations, 10) * 2.5; const responsePoints = responseSpeedPoints(stats.avgResponseTimeMinutes ?? 0); const hasCsat = (stats …
  ```
- **toValidDate(value: Date | string | number | null | undefined)** — `src/lib/formatters.ts`
  ```
  if (value === null || value === undefined) return null; if (typeof value === 'string' && value.trim() === '') return null; const d = value instanceof Date ? value : new Date(value); return Number.isNaN(d.getTime()) ? null : d;
  ```
- **generateCorrelationId(prefix = 'req')** — `src/lib/logger.ts`
  ```
  return `${prefix}_${++requestCounter}_${Date.now().toString(36)}`;
  ```
- **shouldLog(level: LogLevel)** — `src/lib/logger.ts`
  ```
  if (!isDev && (level === 'debug' || level === 'info')) { return false; } return true;
  ```
- **applyMediaVolumeGain(element: HTMLMediaElement, gain: number)** — `src/lib/mediaVolumeElement.ts`
  ```
  if (detectNativeVolumeSupport()) { element.volume = gain; return; } const gainNode = getElementGainNode(element); if (gainNode) { gainNode.gain.value = gain; return; } // Sem `AudioContext` disponível (ou antes do primeiro play, no caminho do iOS) não há // como reduzir o volume neste agente: fica no volume do sistema em vez de fingir que // aplicou — o `play` reaplica e a partir daí o ganho entra. element.volume = gain;
  ```
- **applyMediaVolume(element: HTMLMediaElement, gain: number, muted: boolean)** — `src/lib/mediaVolumeElement.ts`
  ```
  applyMediaVolumeGain(element, gain); element.muted = muted;
  ```
- **applyExternalState(payload: unknown)** — `src/lib/mediaVolumeStore.ts`
  ```
  if (!payload || typeof payload !== 'object') return; // A identidade pode ter mudado desde o último evento (login/logout em outra aba). syncIdentity(false); const { userId, volume, muted } = payload as { userId?: unknown; volume?: unknown; muted?: unknown }; // Outra conta no mesmo navegador não manda no meu volume (é o B7 de novo, agora entre abas). if (userId !== currentUserId) return; const patch: Partial<MediaVolumeState> = {}; if (isValidVolume(volume)) patch.volume = volume; if (typeof mut …
  ```
- **shouldRetryQuery(failureCount: number, error: unknown)** — `src/lib/queryRetry.ts`
  ```
  if (isPermanentQueryError(error)) return false; return failureCount < 2;
  ```
- **validateScheduledReportForm(form: ScheduledReportFormValues)** — `src/lib/scheduledReportValidation.ts`
  ```
  const errors: ScheduledReportFormErrors = {}; if (!form.name.trim()) errors.name = 'Informe um nome para o relatório'; if (!(REPORT_TYPES as readonly string[]).includes(form.report_type)) errors.report_type = 'Tipo de relatório inválido'; if (!(REPORT_FREQUENCIES as readonly string[]).includes(form.frequency)) errors.frequency = 'Frequência inválida'; const recipients = parseRecipientList(form.recipients); if (recipients.length === 0) { errors.recipients = 'Informe ao menos um destinatário'; } e …
  ```
- **precisaConverterParaWebp(file: File)** — `src/lib/stickerImage.ts`
  ```
  return ( file.type.startsWith('image/') && file.type !== STICKER_WEBP_TYPE && file.type !== 'image/gif' );
  ```
- **converterFigurinhaParaWebp(file: File)** — `src/lib/stickerImage.ts`
  ```
  if (!precisaConverterParaWebp(file)) return file; // Sem `createImageBitmap` não há decodificação confiável: segue o original. if (typeof createImageBitmap !== 'function') return file; let bitmap: ImageBitmap | null = null; try { bitmap = await createImageBitmap(file); if (!bitmap.width || !bitmap.height) return file; const { width, height } = dimensoesDaFigurinha(bitmap.width, bitmap.height); const blob = await codificarWebp(bitmap, width, height); if (!blob) return file; return new File([blob] …
  ```
- **canCreateTeamConversation({ type, selectedMemberCount, selectedDepartmentId, }: { type: ConversationType; selectedMemberCount: number; selectedDep)** — `src/lib/teamChatRules.ts`
  ```
  if (type === 'department') return selectedDepartmentId !== null; if (type === 'group') return selectedMemberCount >= 2; return selectedMemberCount >= 1;
  ```
- **shouldNotifyTeamMessage({ senderId, profileId, documentHidden, activeConversationId, conversationId, membership, }: { senderId: string; profileI)** — `src/lib/teamChatRules.ts`
  ```
  if (senderId === profileId) return false; if (!documentHidden && activeConversationId === conversationId) return false; return membership !== null && !membership.is_muted;
  ```
- **canTransitionAiJob(from: AiJobStatus, to: AiJobStatus)** — `src/lib/aiJobs/status.ts`
  ```
  const allowed = AI_JOB_TRANSITIONS[from]; if (!Array.isArray(allowed)) return false; return (allowed as readonly AiJobStatus[]).includes(to);
  ```
- **validatePttBlob(blob: Blob, limits: PttLimits = {})** — `src/lib/audio/pttLimits.ts`
  ```
  const maxBytes = limits.maxBytes ?? MAX_PTT_SIZE_BYTES; const maxDuration = limits.maxDurationSec ?? MAX_PTT_DURATION_SEC; const minDuration = limits.minDurationSec ?? MIN_PTT_DURATION_SEC; if (!blob || blob.size === 0) { return { ok: false, message: 'Áudio vazio. Tente gravar novamente.' }; } if (blob.size > maxBytes) { return { ok: false, message: `Áudio muito grande (${formatBytes(blob.size)}). Limite: ${formatBytes(maxBytes)}.`, }; } const durationSec = await probeAudioDuration(blob); if (du …
  ```
- **invalid(state: CallSessionState, event: CallSessionEvent)** — `src/lib/calls/session.ts`
  ```
  console.warn( `${INVALID_TRANSITION_PREFIX}: ${state.status} + ${event.type} (sessionId=${state.sessionId ?? 'null'})`, ); return state;
  ```
- **generateTabId()** — `src/lib/calls/tabLeaderStore.ts`
  ```
  try { if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') { return crypto.randomUUID(); } if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') { return `tab-${secureRandomChars(10, BASE36_MAIUSCULO).toLowerCase()}`; } } catch { // `crypto` bloqueado pelo navegador: cai no ultimo recurso abaixo. } // Ultimo recurso, sem fonte aleatoria nenhuma. Duas abas abertas no mesmo // milissegundo colidiriam — cenario que nao existe em navegador suport …
  ```
- **invalidateDashboardIndicators(queryClient: Pick<QueryClient, 'invalidateQueries'>)** — `src/lib/dashboard/refreshIndicators.ts`
  ```
  return Promise.all( DASHBOARD_INDICATOR_QUERY_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey: [...queryKey] }) ) );
  ```
- **diaValido(key: string | null | undefined)** — `src/lib/journey/periodRange.ts`
  ```
  const parsed = parseDayKey(key); // `parseDayKey` monta `new Date(ano, mês - 1, dia)` e o JS ROLA 31/02 para 03/03: o dia só vale // se voltar igual ao que foi pedido. if (!parsed || localDayKey(parsed) !== key) return null; return parsed;
  ```
- **round1(value: number)** — `src/lib/journey/stats.ts`
  ```
  return Math.round(value * 10) / 10;
  ```
- **totalsOf(buckets: Buckets)** — `src/lib/journey/stats.ts`
  ```
  let messagesSent = 0; let messagesReceived = 0; for (const item of buckets.messages) { if (item.row.sender === 'agent') messagesSent += 1; else messagesReceived += 1; } let emailsSent = 0; let emailsReceived = 0; for (const item of buckets.emails) { if (item.row.direction === 'outbound') emailsSent += 1; else emailsReceived += 1; } const totals: JourneyTotals = { messages: buckets.messages.length, messagesSent, messagesReceived, emails: buckets.emails.length, emailsSent, emailsReceived, calls: b …
  ```
- **validarDominio(bruto: string, existentes: string[])** — `src/pages/admin/trustedDomains.ts`
  ```
  const dominio = normalizarDominio(bruto); if (!dominio) return 'Informe um domínio, por exemplo empresa.com.br'; if (dominio.includes('@')) return 'Informe apenas o domínio, sem o e-mail (ex.: empresa.com.br)'; if (!DOMINIO_VALIDO.test(dominio)) { return 'Domínio inválido: use letras, números, hífen e ponto (ex.: empresa.com.br)'; } if (existentes.includes(dominio)) return `${dominio} já está na lista`; return null;
  ```
- **totaisPorInstancia(serie: BaldeAutenticacao[])** — `src/pages/admin-telemetria/OperationsMetricsPanel.tsx`
  ```
  const mapa = new Map<string, { instancia: string; falhasAutenticacao: number; desconectadas: number; erros: number; total: number }>(); for (const b of serie) { const atual = mapa.get(b.instancia) ?? { instancia: b.instancia, falhasAutenticacao: 0, desconectadas: 0, erros: 0, total: 0 }; atual.falhasAutenticacao += b.falhasAutenticacao; atual.desconectadas += b.desconectadas; atual.erros += b.erros; atual.total += b.total; mapa.set(b.instancia, atual); } return [...mapa.values()].sort((a, b) => …
  ```
- **computeTopOffenders(rows: { rpc_name: string | null; table_name: string | null; duration_ms: number }[])** — `src/pages/admin-telemetria/telemetryUtils.tsx`
  ```
  const tableStats = new Map<string, { count: number; totalMs: number; maxMs: number }>(); for (const r of rows) { const key = r.rpc_name || r.table_name || "unknown"; const prev = tableStats.get(key) || { count: 0, totalMs: 0, maxMs: 0 }; tableStats.set(key, { count: prev.count + 1, totalMs: prev.totalMs + r.duration_ms, maxMs: Math.max(prev.maxMs, r.duration_ms), }); } return [...tableStats.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 8);
  ```
- **computeQueueMetrics(counts: QueueMetricCounts, slaSamples: SlaSample[])** — `src/pages/queue-details/queueMetrics.ts`
  ```
  const durations = slaSamples .filter((r) => r.first_message_at && r.first_response_at) .map((r) => new Date(r.first_response_at as string).getTime() - new Date(r.first_message_at as string).getTime()) .filter((ms) => Number.isFinite(ms) && ms >= 0); const avgResponseTime = durations.length ? formatDuration(durations.reduce((sum, ms) => sum + ms, 0) / durations.length) : 'Sem dados'; return { totalContacts: counts.totalContacts, assignedContacts: counts.assignedContacts, waitingContacts: Math.max …
  ```
- **applyContactFieldUpdate(ids: string[], payload: ContactUpdate,)** — `src/services/contact-bulk.service.ts`
  ```
  const wanted = [...new Set(ids)]; if (wanted.length === 0) return emptyOutcome(); const { data, error } = await supabase .from('contacts') .update(payload) .in('id', wanted) .select('id'); if (error) { return { succeeded: [], refused: [], failed: wanted.map((id) => ({ id, error })) }; } const changed = new Set((data ?? []).map((row) => row.id)); return { succeeded: wanted.filter((id) => changed.has(id)), refused: wanted.filter((id) => !changed.has(id)), failed: [], };
  ```
- **applyContactTagChange(ids: string[], change: { add?: string[]; remove?: string[] },)** — `src/services/contact-bulk.service.ts`
  ```
  const wanted = [...new Set(ids)]; if (wanted.length === 0) return emptyOutcome(); const { data, error } = await supabase .from('contacts') .select('id, tags') .in('id', wanted); if (error) { return { succeeded: [], refused: [], failed: wanted.map((id) => ({ id, error })) }; } const rows = (data ?? []) as { id: string; tags: string[] | null }[]; const readIds = new Set(rows.map((row) => row.id)); // Invisível no SELECT = recusado pelo RLS (nunca inventamos estado para ele). const refused = wanted …
  ```
- **scanFileForSecurity(file: Blob, contactId?: string)** — `src/services/fileSecurityScanner.service.ts`
  ```
  // Um Blob no corpo sai como application/octet-stream. // A conversa vai so para o registro de um eventual bloqueio. O nome da funcao fica // escrito por extenso: a guarda do ESTADO.md procura o chamador por ele. const { data, error } = contactId ? await supabase.functions.invoke(`file-security-scanner?contact_id=${encodeURIComponent(contactId)}`, { body: file }) : await supabase.functions.invoke('file-security-scanner', { body: file }); if (error) { // 422 vem com veredito no corpo; o SDK embru …
  ```
- **validateInvestigationNotes(notes: string)** — `src/services/instance-pauses.service.ts`
  ```
  const trimmed = notes.trim(); if (trimmed.length > PAUSE_NOTES_MAX_LENGTH) { return `As notas passam de ${PAUSE_NOTES_MAX_LENGTH} caracteres.`; } if (/[<>]/.test(trimmed)) { return 'As notas não podem conter os caracteres < ou >.'; } return null;
  ```
- **canAccess(viewId: string, userRoles: AppRole[], userPermissions: string[] = [])** — `src/services/navigation.service.ts`
  ```
  const all = [ ...this.getPrimaryNav(), ...this.getGroups().flatMap(g => g.items), ...this.getAdvancedNav(), ]; const item = all.find(i => i.id === viewId); if (!item) return false; if (item.permission) return userPermissions.includes(item.permission); if (!item.roles) return true; return item.roles.some(role => userRoles.includes(role));
  ```
- **convertAudioToMp3(file: File | Blob, originalName: string)** — `src/utils/audioToMp3.ts`
  ```
  let lamejs: LamejsModule; try { lamejs = await loadLamejs(); } catch (err) { return { ok: false, reason: 'encoder-unavailable', detail: String(err) }; } let arrayBuffer: ArrayBuffer; try { arrayBuffer = await file.arrayBuffer(); } catch (err) { return { ok: false, reason: 'decode-failed', detail: String(err) }; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return { ok: false, reason: 'encoder-unavailable', detail: 'AudioContext indisponível' }; const audioCtx = new AC() …
  ```
- **calculateDimensions(width: number, height: number, maxWidth: number, maxHeight: number)** — `src/utils/imageCompression.ts`
  ```
  width: number; height: number
  ```
- **validateFile(file: File)** — `src/utils/whatsappFileTypes.ts`
  ```
  const mimeType = file.type.toLowerCase(); const extension = '.' + getFileExtensionWithDefault(file.name, ''); const fileSizeMB = file.size / (1024 * 1024); // Find matching file type config for (const [key, config] of Object.entries(WHATSAPP_FILE_TYPES)) { const matchesMime = config.mimeTypes.includes(mimeType); const matchesExt = config.extensions.includes(extension); if (matchesMime || matchesExt) { if (fileSizeMB > config.maxSizeMB) { return { valid: false, error: `Arquivo muito grande. O lim …
  ```
- **validateFileContent(file: File)** — `src/utils/whatsappFileTypes.ts`
  ```
  const head = await readFileHead(file, 16); const signature = detectFileSignature(head); if (!signature) return { valid: true }; const declared = getFileCategory(file.type) ?? categoryFromFileName(file.name); if (!declared || signature.categories.includes(declared)) { return { valid: true, category: declared ?? undefined }; } const declaredLabel = file.type || ('.' + getFileExtensionWithDefault(file.name, '')); return { valid: false, category: declared, error: `Arquivo recusado: o conteúdo não co …
  ```
- **validateCitation(raw: unknown, injected: Map<string, InjectedArticle>)** — `supabase/functions/_shared/ai-citations.ts`
  ```
  if (typeof raw !== "string") return null; const key = citationKey(raw); if (!key) return null; const article = injected.get(key); if (!article) return null; return { id: article.id, title: article.title, version: article.version };
  ```
- **podeEnviar(finalidade: string, fonte: FonteDeContextoContato)** — `supabase/functions/_shared/ai-contexto-contato.ts`
  ```
  return fontesPermitidas(finalidade).includes(fonte);
  ```
- **arredondar(minutos: number)** — `supabase/functions/_shared/ai-conversation-pipeline.ts`
  ```
  Math.round(minutos * 10) / 10;
  ```
- **computeConversationTiming(turns: ConversationTurn[])** — `supabase/functions/_shared/ai-conversation-pipeline.ts`
  ```
  const datadas = turns.filter((t) => { if (!t.created_at) return false; return !Number.isNaN(Date.parse(t.created_at)); }); const turnsWithoutTimestamp = turns.length - datadas.length; if (datadas.length < 2) return null; const ordenadas = [...datadas].sort((a, b) => Date.parse(a.created_at!) - Date.parse(b.created_at!)); const primeira = ordenadas[0].created_at!; const ultima = ordenadas[ordenadas.length - 1].created_at!; const duracao = minutosEntre(primeira, ultima) ?? 0; const esperasCliente: …
  ```
- **applyVocabularyConversion(target: Record<string, unknown>, field: string, match: { value: string | null }, conversions: Array<{ field: string; fro)** — `supabase/functions/_shared/ai-conversation-pipeline.ts`
  ```
  if (!match.value || match.value === target[field]) return; conversions.push({ field, from: target[field], to: match.value }); target[field] = match.value;
  ```
- **generateWithRouting(params: GenerateParams)** — `supabase/functions/_shared/ai-generate.ts`
  ```
  const startedAt = Date.now(); // --- (10) validação: só isto lança ------------------------------------------ const functionName = requireText(params?.functionName, "functionName"); // Não-string é erro de programação; string desconhecida segue para `resolveProvider`, // que devolve BAD_PURPOSE como `ok:false` (400) — nunca um lançamento para o chamador. const purpose = requireText(params?.purpose, "purpose") as AiPurpose; const messages = params?.messages; if (!Array.isArray(messages)) { throw …
  ```
- **canTransitionAiJob(from: AiJobStatus, to: AiJobStatus)** — `supabase/functions/_shared/ai-jobs.ts`
  ```
  const allowed = AI_JOB_TRANSITIONS[from]; if (!Array.isArray(allowed)) return false; return (allowed as readonly AiJobStatus[]).includes(to);
  ```
- **validateAiProviderEndpoint(raw: string)** — `supabase/functions/_shared/ai-provider-egress.ts`
  ```
  if (typeof raw !== "string") { return { ok: false, reason: "endpoint não é texto" }; } const trimmed = raw.trim(); if (trimmed.length === 0) { return { ok: false, reason: "endpoint vazio" }; } if (trimmed.length > MAX_ENDPOINT_CHARS) { return { ok: false, reason: "endpoint excede o tamanho máximo" }; } let url: URL; try { url = new URL(trimmed); } catch { return { ok: false, reason: "endpoint não é uma URL válida" }; } if (url.protocol !== "https:") { return { ok: false, reason: "endpoint precis …
  ```
- **validateAiProviderSecretName(raw: string | null | undefined,)** — `supabase/functions/_shared/ai-provider-egress.ts`
  ```
  if (typeof raw !== "string" || raw.trim() === "") { return { ok: false, reason: "nome de secret ausente" }; } const value = raw.trim(); if (!AI_PROVIDER_SECRET_ALLOWLIST.includes(value)) { return { ok: false, reason: "nome de secret fora da allowlist de credenciais de provedor", }; } return { ok: true, value };
  ```
- **validateAiProviderSecretBinding(secretName: string | null | undefined, endpoint: string,)** — `supabase/functions/_shared/ai-provider-egress.ts`
  ```
  const name = validateAiProviderSecretName(secretName); if (!name.ok) return name; const hosts = Object.prototype.hasOwnProperty.call(AI_PROVIDER_SECRET_HOSTS, name.value) ? AI_PROVIDER_SECRET_HOSTS[name.value] : undefined; if (!hosts || hosts.length === 0) { return { ok: false, reason: "secret sem destino permitido cadastrado" }; } let url: URL; try { url = new URL(typeof endpoint === "string" ? endpoint.trim() : ""); } catch { return { ok: false, reason: "endpoint não é uma URL válida" }; } if …
  ```
- **validateAiProviderEndpointResolved(raw: string, resolver: AiHostResolver = denoAiHostResolver,)** — `supabase/functions/_shared/ai-provider-egress.ts`
  ```
  const text = validateAiProviderEndpoint(raw); if (!text.ok) { return { ok: false, reason: text.reason }; } const hostname = text.url.hostname.toLowerCase(); let addresses: readonly string[]; try { addresses = await resolver(hostname); } catch { return { ok: false, reason: "não foi possível resolver o DNS do endpoint" }; } if (!Array.isArray(addresses) || addresses.length === 0) { return { ok: false, reason: "endpoint não resolve para nenhum endereço" }; } for (const address of addresses) { if ( …
  ```
- **validatedAiFetch(rawEndpoint: string, init: RequestInit, options: ValidatedAiFetchOptions = {},)** — `supabase/functions/_shared/ai-provider-egress.ts`
  ```
  const fetcher: AiFetch = options.fetcher ?? ((input, reqInit) => fetch(input, reqInit)); const resolver = options.resolver ?? denoAiHostResolver; const maxRedirects = options.maxRedirects ?? 5; /** Endereços validados por hostname, fixados nesta requisição (anti-rebinding). */ const pinnedByHost = new Map<string, string>(); /** * Resolve + valida o host do alvo e confere a fixação. Na primeira vez, * reconfere a resolução imediatamente antes do envio: duas consultas seguidas * que discordem (ou …
  ```
- **cancel(motivo)** — `supabase/functions/_shared/ai-providers.ts`
  ```
  desarmar(); try { await leitor.cancel(motivo); } catch { /* já encerrado */ }
  ```
- **calcularCustoPorPonta(tarifas: TarifaDeModelo[], consulta: { model: string; em: string | Date; tokensIn: number; tokensOut: number },)** — `supabase/functions/_shared/ai-usage.ts`
  ```
  granularidade: "entrada_saida" | "preco_unico" | null
  ```
- **calcularCusto(tarifas: TarifaDeModelo[], consulta: { model: string; unit: UnidadeCobravel; em: string | Date; quantidade: number },)** — `supabase/functions/_shared/ai-usage.ts`
  ```
  if (!Number.isFinite(consulta.quantidade) || consulta.quantidade < 0) { return { custo: null, moeda: null, tarifa: null, fonte: null, motivo: "quantidade_invalida" }; } const tarifa = tarifaAplicavel(tarifas, consulta); if (tarifa === null) { return { custo: null, moeda: null, tarifa: null, fonte: null, motivo: "sem_tarifa_vigente" }; } if (!Number.isFinite(tarifa.unitPrice) || tarifa.unitPrice < 0) { return { custo: null, moeda: null, tarifa: null, fonte: null, motivo: "tarifa_invalida" }; } // …
  ```
- **cancel(motivo)** — `supabase/functions/_shared/ai-usage.ts`
  ```
  try { await leitor.cancel(motivo); } catch { // Cancelar um stream já encerrado não é falha para quem cancela. } await encerrar({ cancelled: true });
  ```
- **normalizeScore(raw: unknown, opts: NormalizeScoreOptions)** — `supabase/functions/_shared/ai-values.ts`
  ```
  if (isAbsent(raw)) return { value: null, issue: 'absent' }; if (typeof raw !== 'number' || !Number.isFinite(raw)) return { value: null, issue: 'not_a_number' }; const v = raw; if (opts.scale === 'ratio') { if (v > 1 && v <= 100) return { value: null, issue: 'wrong_scale' }; // veio em percentual if (v < 0 || v > 1) return { value: null, issue: 'out_of_range' }; return { value: v, issue: null }; } // percent / integer: fração entre 0 e 1 é escala trocada (0,7 → 70%) if (v > 0 && v < 1) return { v …
  ```
- **aggregateScores(values: Array<number | null | undefined>)** — `supabase/functions/_shared/ai-values.ts`
  ```
  const valid: number[] = []; let discarded = 0; for (const raw of values) { if (typeof raw === 'number' && Number.isFinite(raw)) valid.push(raw); else discarded += 1; } if (valid.length === 0) return { average: null, sampleSize: 0, discarded }; const sum = valid.reduce((acc, n) => acc + n, 0); return { average: Math.round((sum / valid.length) * 100) / 100, sampleSize: valid.length, discarded, };
  ```
- **shouldUseTier2(keyMoments: string[])** — `supabase/functions/_shared/copilot-tick.ts`
  ```
  return keyMoments.some((m) => TIER2_MOMENTS.has(m));
  ```
- **validIdentifier(value: unknown)** — `supabase/functions/_shared/crm-integration-contract.ts`
  ```
  return typeof value === 'string' && /^[a-z_][a-z0-9_]*$/i.test(value);
  ```
- **validateMutation(table: unknown, action: unknown, data: unknown, match: unknown)** — `supabase/functions/_shared/crm-integration-contract.ts`
  ```
  if (action !== 'insert' && action !== 'update') return 'Mutation action is not allowed'; if (typeof table !== 'string' || !MUTABLE_FIELDS[table]) return 'Table is not mutable'; if (!data || typeof data !== 'object' || Array.isArray(data)) return 'Mutation data is invalid'; const fields = Object.keys(data as Record<string, unknown>); if (fields.length === 0 || fields.some((field) => !MUTABLE_FIELDS[table].has(field))) return 'Mutation field is not allowed'; const values = Object.values(data as Re …
  ```
- **validateRpc(rpc: unknown, params: unknown)** — `supabase/functions/_shared/crm-integration-contract.ts`
  ```
  if (typeof rpc !== 'string' || !CRM_RPC_ALLOWLIST.has(rpc)) return 'RPC is not allowed'; if (!params || typeof params !== 'object' || Array.isArray(params)) return 'RPC params are invalid'; const p = params as Record<string, unknown>; const allowedParams: Record<string, ReadonlySet<string>> = { get_companies_by_phones_batch: new Set(['p_phones']), get_contact_360_by_phone: new Set(['p_phone']), get_contact_intelligence_by_phone: new Set(['p_phone']), get_contact_sidebar_by_phone: new Set(['p_pho …
  ```
- **cbIsOpen(key: string)** — `supabase/functions/_shared/evolution-api-proxy.ts`
  ```
  const state = cbState.get(key); if (!state) return false; if (Date.now() < state.openUntil) return true; if (state.openUntil > 0) { state.openUntil = 0; state.failures = 0; } return false;
  ```
- **shouldUpdateStatus(currentStatus: string | null, newStatus: string)** — `supabase/functions/_shared/evolution-helpers.ts`
  ```
  if (!currentStatus) return true; if (newStatus === 'deleted' || newStatus === 'failed') return true; const currentPriority = STATUS_PRIORITY[currentStatus] ?? 0; const newPriority = STATUS_PRIORITY[newStatus] ?? 0; return newPriority > currentPriority;
  ```
- **invalidateConnectionCache(instance?: string)** — `supabase/functions/_shared/evolution-helpers.ts`
  ```
  if (instance) { connectionCache.delete(instance); } else { connectionCache.clear(); }
  ```
- **generatePhoneVariants(phone: string)** — `supabase/functions/_shared/evolution-helpers.ts`
  ```
  const clean = phone.replace(/\D/g, '').replace(/^\+/, ''); const variants = new Set<string>([clean, `+${clean}`, phone]); // Brazilian number handling (country code 55) if (clean.startsWith('55') && clean.length >= 12) { const ddd = clean.substring(2, 4); const rest = clean.substring(4); // If has 9th digit (9 digits after DDD = total 13 with country code) if (clean.length === 13 && rest.startsWith('9')) { // Add variant WITHOUT 9th digit const without9 = `55${ddd}${rest.substring(1)}`; variants …
  ```
- **validContact(s)** — `supabase/functions/_shared/evolution-sync-actions.ts`
  ```
  phone: string; name: string; avatar_url: string | null; whatsapp_connection_id: string
  ```
- **ensureValidToken(supabase: SupabaseClient, account: GmailAccountForToken, log: Logger, onUpdatedAt?: (updatedAt: string)** — `supabase/functions/_shared/gmail-helpers.ts`
  ```
  void,
  ```
- **validateRequest(req: Request)** — `supabase/functions/_shared/hmac-validation.ts`
  ```
  valid: boolean; payload: string | null; error?: string; signatureFound: boolean; signatureValid: boolean;
  ```
- **isSinguEligibility(token: string)** — `supabase/functions/_shared/multiplix-eligibility.ts`
  ```
  return Object.prototype.hasOwnProperty.call(SINGU_TO_ZAPP, token);
  ```
- **shouldNotifyIncomingCall(value: unknown)** — `supabase/functions/_shared/notification-events.ts`
  ```
  if (typeof value !== 'string') return false; const status = value.trim().toLowerCase(); return status === 'offer' || status === 'ringing';
  ```
- **detectarPodeFechar(texto: string | null | undefined,)** — `supabase/functions/_shared/pode-fechar.ts`
  ```
  if (!texto) return null; const normalizado = normalizarTexto(texto); if (!normalizado) return null; for (const negacao of NEGACOES) { if (negacao.test(normalizado)) return null; } for (const condicional of CONDICIONAIS) { if (condicional.test(normalizado)) return null; } for (const contexto of CONTEXTOS_NAO_VENDA) { if (contexto.test(normalizado)) return null; } for (const gatilho of GATILHOS) { const achado = gatilho.padrao.exec(normalizado); if (!achado) continue; const resto = normalizado.sli …
  ```
- **revalidateContextBeforeEffect(input: { expectedContactId: string; declaredVersion?: string | null; versionAtRequestStart?: string | null; reloadVisibl)** — `supabase/functions/_shared/schemas.ts`
  ```
  Promise<string | null>;
  ```
- **validationErrorResponse(source: { issues?: FieldError[]; error?: string } | z.ZodError | FieldError[], req?: Request, contractVersion: 1 | 2 = 1)** — `supabase/functions/_shared/schemas.ts`
  ```
  let fields: FieldError[]; if (Array.isArray(source)) fields = source; else if (source instanceof z.ZodError) fields = toFieldErrors(source); else fields = source.issues ?? (source.error ? [{ path: '(root)', message: source.error, code: 'custom' }] : []); return new Response(JSON.stringify({ error: { code: 'VALIDATION_ERROR', message: 'Payload inválido: um ou mais campos falharam na validação.', fields, }, }), { status: 422, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Ori …
  ```
- **validProxyEndpoint(value: string)** — `supabase/functions/_shared/secure-egress.ts`
  ```
  try { const endpoint = new URL(value); if ( endpoint.protocol !== "https:" || endpoint.username !== "" || endpoint.password !== "" || endpoint.port !== "" ) { return null; } return endpoint.toString(); } catch { return null; }
  ```
- **validateStsUpload(file: File, maxBytes: number = MAX_STS_AUDIO_BYTES,)** — `supabase/functions/_shared/sts-upload.ts`
  ```
  if (file.size === 0) { return { status: 400, error: "Arquivo de áudio vazio" }; } if (file.size > maxBytes) { return { status: 413, error: `Arquivo de áudio grande demais (máximo ${maxBytes} bytes)`, }; } if (!sniffStsAudioFormat(await readHead(file))) { return { status: 415, error: "Conteúdo não é um áudio reconhecido" }; } return null;
  ```
- **computeTag(cipher: Uint8Array, secret: string)** — `supabase/functions/_shared/talkx-tracking-token.ts`
  ```
  const key = await crypto.subtle.importKey( "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"], ); const domain = new TextEncoder().encode(MAC_DOMAIN); const data = new Uint8Array(domain.length + cipher.length); data.set(domain, 0); data.set(cipher, domain.length); const mac = await crypto.subtle.sign("HMAC", key, data); return new Uint8Array(mac).slice(0, 8);
  ```
- **invalidBusinessHours(reason: string)** — `supabase/functions/_shared/talkx-window.ts`
  ```
  return { invalid: true, invalidReason: reason };
  ```
- **invalidDnd(reason: string)** — `supabase/functions/_shared/talkx-window.ts`
  ```
  return { start: "", end: "", sundays: false, holidays: [], invalid: true, invalidReason: reason };
  ```
- **eligibility(recipient: EligibilityRecipient | null | undefined, ctx?: EligibilityContext | null,)** — `supabase/functions/_shared/messaging/eligibility.ts`
  ```
  const context = ctx ?? {}; const destination = typeof recipient?.destination === "string" ? recipient.destination.trim() : ""; // 1) Sem destino (ou marcado inválido): nada mais é avaliável. if (destination === "") { return { class: "no_destination", reason: "missing_destination" }; } if (context.destinationValid === false) { return { class: "no_destination", reason: "invalid_destination" }; } // 2) Opt-out (talkx_blacklist) — bloqueio duro, domina o transitório. if (isBlacklisted(destination, c …
  ```
- **iguaisEmTempoConstante(a: string, b: string)** — `supabase/functions/_shared/promo-tarefas/assinatura.ts`
  ```
  if (a.length !== b.length) return false; let diferenca = 0; for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i); return diferenca === 0;
  ```
- **validarContrato(tipo: string, versao: number, payload: unknown)** — `supabase/functions/_shared/promo-tarefas/contrato.ts`
  ```
  const esquema = ESQUEMAS[chaveDoContrato(tipo, versao)] as Esquema | undefined; if (!esquema) throw new Error(`contrato_nao_registrado: ${tipo} v${versao}`); const erros: string[] = []; conferir(esquema, payload, 'payload', erros); return { ok: erros.length === 0, erros };
  ```
- **total()** — `supabase/functions/ai-transcribe-audio/retomada.ts`
  ```
  Object.values(dias).reduce((t, d) => ({
  ```
- **generateLiveSuggestion(opts: { lastClientMessage?: string; draftText?: string; saleStage?: string; userId: string; profile?: { atividade?: stri)** — `supabase/functions/copilot-live/index.ts`
  ```
  content: string; modelVersion: string
  ```
- **canManageEmailContactLink()** — `supabase/functions/crm-integration/index.ts`
  ```
  return userHasPermission('crm.email_contact_link.manage');
  ```
- **invalidQueryParam(path: string, message: string)** — `supabase/functions/evolution-api/index.ts`
  ```
  
  ```
- **canSleepForQr()** — `supabase/functions/evolution-api/index.ts`
  ```
  qrDeadline - Date.now() > QR_RETRY_SLEEP_MS;
  ```
- **validIdentifier(value: unknown)** — `supabase/functions/external-db-bridge/index.ts`
  ```
  return typeof value === 'string' && /^[a-z_][a-z0-9_]{0,62}$/i.test(value) && !POSTGREST_RESERVED.has(value.toLowerCase());
  ```
- **applyExclusions(set: AudienceIdSet, exclude: AudienceIdSet)** — `supabase/functions/multiplix-dispatch/actions/audience.ts`
  ```
  const excludedCompanies = new Set(exclude.company_ids); const excludedContacts = new Set(exclude.contact_ids); return idSet( set.company_ids.filter((id) => !excludedCompanies.has(id)), set.contact_ids.filter((id) => !excludedContacts.has(id)), );
  ```
- **validateBlock(block: BlockRow, recipient: RecipientRow | null, timezone: string,)** — `supabase/functions/multiplix-dispatch/actions/inspect.ts`
  ```
  const type: BlockType = isBlockType(block.block_type) ? block.block_type : 'text'; const sharedAudio = isSharedAudio(block); const company = sharedAudio ? null : (asString(recipient?.company_name_snapshot) ?? null); const variables = sharedAudio ? {} : variablesOf(recipient); const isVoice = type === 'voice_ai' || type === 'audio_recorded'; const templates: string[] = []; if (isVoice) { const script = type === 'voice_ai' ? voiceScriptOf(block) : null; if (script) templates.push(script); } else { …
  ```
- **handleEligibilitySummary(ctx: ActionContext)** — `supabase/functions/multiplix-dispatch/actions/inspect.ts`
  ```
  const parsed = SummarySchema.safeParse(ctx.payload); if (!parsed.success) return validationErrorResponse(parsed.error, ctx.req); const { dispatch_id, audience } = parsed.data; await loadOwnedDispatch(ctx, dispatch_id); const recipients = await loadRecipientsOrNamedError(ctx, dispatch_id); if (recipients instanceof Response) return recipients; const summary = summarize(recipients, audience); // Invariante do F49: os numeros TEM de somar o total. Se nao somarem, e bug de // classificacao — falha a …
  ```
- **canManageDispatch(createdBy: string | null)** — `supabase/functions/multiplix-send/index.ts`
  ```
  if (!authUserId) return true; if (hasManageAll) return true; const profileId = await authProfile(); return Boolean(profileId && createdBy && profileId === createdBy);
  ```
- **canRecoverAsset(asset: VoiceAssetRow, grants: VoiceGrantRow[], caller: CallerContext,)** — `supabase/functions/multiplix-voices/index.ts`
  ```
  if (asset.invalidated_at) return false; if (caller.isStaff) return true; if (asset.created_by !== null && caller.profileId !== null && asset.created_by === caller.profileId) { return true; } return grants.some((grant) => grant.voice_id === asset.voice_id && grantReachesCaller(grant, caller));
  ```
- **aplicarContagemCanonicaDeNovidades(extClient: SupabaseClient, stats: unknown, nowIso: string,)** — `supabase/functions/promogifts-catalog/index.ts`
  ```
  const { count, error } = await extClient .from("products") .select("id", { count: "exact", head: true }) .eq("is_active", true) .eq("is_new", true) .gt("novelty_expires_at", nowIso); if (error || typeof count !== "number") return stats; return { ...(stats as Record<string, unknown>), new_30d: count };
  ```
- **applyFailureBackoff(supabase: any, configId: string)** — `supabase/functions/send-scheduled-report/index.ts`
  ```
  const { error } = await supabase.rpc("backoff_scheduled_report", { p_config_id: configId }); if (error) { console.error("[send-scheduled-report] falha ao aplicar o backoff", { error: (error as Error).message }); }
  ```
- **validarEntrada(kind: TalkxAiKind, input: unknown)** — `supabase/functions/talkx-ai/index.ts`
  ```
  if (!input || typeof input !== "object" || Array.isArray(input)) { return { ok: false, reason: "invalid_input" }; } const entrada = input as Record<string, unknown>; if (kind === "insight_text") { const regra = entrada.regra; if (!regra || typeof regra !== "object" || Array.isArray(regra)) { return { ok: false, reason: "invalid_input" }; } return { ok: true, kind, regra }; } const campo = kind === "message_variation" ? entrada.texto : entrada.pedido; if (typeof campo !== "string" || campo.trim() …
  ```
- **validarSaida(kind: TalkxAiKind, entrada: EntradaValida & { ok: true }, saida: string)** — `supabase/functions/talkx-ai/index.ts`
  ```
  if (kind === "message_variation" && entrada.kind === "message_variation") { const esperadas = [...new Set([...entrada.texto.matchAll(/\{\{[^{}]+\}\}/g)].map((m) => m[0]))]; const faltando = esperadas.filter((variavel) => !saida.includes(variavel)); if (faltando.length > 0) return { ok: false, reason: "missing_variable", variaveis: faltando }; return { ok: true, output: saida }; } if (kind === "segment_suggestion") { try { const objeto: unknown = JSON.parse(saida); if (!objeto || typeof objeto != …
  ```
- **generateChallenge()** — `supabase/functions/webauthn/index.ts`
  ```
  const array = new Uint8Array(32); crypto.getRandomValues(array); return base64URLEncode(array.buffer);
  ```

### G.4 Percentuais e multiplicadores no código

| Trecho | Arquivo |
|---|---|
| `// REST/RPC do Supabase e a API da Mapbox 100% mockados — NÃO usam` | `playwright.config.ts` |
| `// Skip gzip size reporting to speed up production builds by ~15-25%.` | `vite.config.ts` |
| `// mapboxLoader.ts: era 0% (os testes de UI mockam o módulo inteiro); 100% com` | `vitest.config.ts` |
| `// que não têm teste e entram a 0% na rodada completa.` | `vitest.config.ts` |
| `// Verifica que o CLAUDE.md contém as seções obrigatórias e não encolheu >30%.` | `analise-prs/resgate-261118-lote2/scripts/ci/claude-md-guard.mjs` |
| `/** Stagger do plano: `i * 0.03` com teto de 5 itens (o resto entra junto, sem fila). */` | `analise-prs/resgate-261118-lote2/src/hooks/useMotionSeguro.ts` |
| `atraso: (indice) => (anima ? Math.min(indice, 4) * 0.03 : 0),` | `analise-prs/resgate-261118-lote2/src/hooks/useMotionSeguro.ts` |
| `transition={{ duration: 0.3, delay: index * 0.1 }}` | `src/components/agents/AgentsView.tsx` |
| `{...enter(reduceMotion ? 0 : 0.9 + index * 0.1)}` | `src/components/auth/HeroBenefits.tsx` |
| `transition={{ delay: index * 0.05 }}` | `src/components/auth/PasswordStrengthMeter.tsx` |
| `delay: reduzirMovimento ? 0 : 0.9 + index * 0.1,` | `src/components/auth/SocialProof.tsx` |
| `* O toque soa em `soundVolume/100 * RING_GAIN_CAP` — no MÁXIMO 20 % de ganho, bem` | `src/components/calls/IncomingCallAlert.tsx` |
| `* `0.15` passou a acompanhar `settings.soundVolume` — `soundVolume/100 * 0.2`. Nem o` | `src/components/calls/IncomingCallAlert.tsx` |
| `// fica como segunda camada (idempotente, sem custo real: já bate 100% com` | `src/components/catalog/ExternalProductManagement.tsx` |
| `transition={{ delay: hour.day_of_week * 0.05 }}` | `src/components/connections/BusinessHoursDialog.tsx` |
| `transition={{ delay: index * 0.04 }}` | `src/components/contacts/ContactActivityTimeline.tsx` |
| `transition={{ delay: i * 0.03, duration: 0.4 }}` | `src/components/contacts/ContactAnalyticsDashboard.tsx` |
| `transition={{ delay: i * 0.04 + 0.2, duration: 0.5 }}` | `src/components/contacts/ContactAnalyticsDashboard.tsx` |
| `transition={{ delay: i * 0.04 }}` | `src/components/contacts/ContactAnalyticsDashboard.tsx` |
| `transition={{ duration: 0.15, delay: Math.min(index, 12) * 0.02 }}` | `src/components/contacts/ContactContentArea.tsx` |
| `deslocamento += delta * 0.021;` | `src/components/contacts/ContactExploreRail.tsx` |
| `transition={{ delay: gi * 0.03 }}` | `src/components/contacts/ContactGroupedList.tsx` |
| `transition={{ delay: i * 0.04 + 0.2, duration: 0.5 }}` | `src/components/contacts/ContactMapView.tsx` |
| `transition={{ delay: i * 0.04 }}` | `src/components/contacts/ContactMapView.tsx` |
| `transition={{ delay: i * 0.03 }}` | `src/components/contacts/ContactNotes.tsx` |
| `transition={{ delay: index * 0.015 }}` | `src/components/contacts/ContactsTable.tsx` |
| `// Média ausente é "sem dado" (—), nunca 0% nem 50% (IA-023); 0 continua 0%.` | `src/components/dashboard/AIStatsWidget.tsx` |
| `// Proporcional: 180s de meta com 360s medidos = 50% do caminho andado.` | `src/components/dashboard/DashboardWidgetRenderer.tsx` |
| `transition={{ delay: 0.1 + i * 0.05 }}` | `src/components/dashboard/DashboardWidgetRenderer.tsx` |
| `transition={{ duration: 1, delay: 0.2 + i * 0.1 }}` | `src/components/dashboard/DashboardWidgetRenderer.tsx` |
| `/** Teto das metas percentuais (taxa de resolução): 0% a 100%. */` | `src/components/dashboard/GoalsConfigDialog.tsx` |
| `// Nunca 100% sem amostra: sem 1ª resposta avaliada a taxa não existe (o hook expõe `hasSample`).` | `src/components/dashboard/SLAMetricsDashboard.tsx` |
| `transition={{ delay: index * 0.1 }}` | `src/components/dashboard/SatisfactionAgentRanking.tsx` |
| `// 10% de falha sobre os envios do agente nas últimas 24h.` | `src/components/dashboard/systemHealth.ts` |
| `const score = Math.round((CONNECTIONS_MAX * (healthy + degraded * 0.5)) / total);` | `src/components/dashboard/systemHealth.ts` |
| `/** Pill de status/tipo dos mockups: h-6 rounded-full text-12 font-semibold, fundo 15% + texto na cor. */` | `src/components/dashboard/overview/DashboardCard.tsx` |
| `transition={{ duration: 0.15, delay: Math.min(index, 12) * 0.02 }}` | `src/components/dashboard/overview/DashboardCard.tsx` |
| `/** Classe extra no valor — ex.: cor por faixa (SLA 32% vermelho). */` | `src/components/dashboard/overview/DashboardKpiCard.tsx` |
| `transition={reducedMotion ? { duration: 0 } : { duration: 0.4, delay: Math.min(i, 12) * 0.02 }}` | `src/components/dashboard/overview/DashboardKpiCard.tsx` |
| `transition={{ duration: 0.15, delay: Math.min(index, 12) * 0.02 }}` | `src/components/dashboard/overview/DashboardKpiCard.tsx` |
| `/** `false` quando o período não tem nenhuma 1ª resposta avaliada: a taxa não existe (nunca 0%/100% sem amostra). */` | `src/components/dashboard/sla/SLASummaryCard.tsx` |
| `// Sem amostra não há taxa: o número vira travessão e a barra some — nada de 0% pintado de crítico.` | `src/components/dashboard/sla/SLASummaryCard.tsx` |
| `delay: i * 0.4,` | `src/components/effects/AuroraBorealis.tsx` |
| `delay: 0.3 + i * 0.05,` | `src/components/effects/Confetti.tsx` |
| `0% { filter: hue-rotate(0deg); }` | `src/components/effects/EasterEggs.tsx` |
| `0%, 100% { filter: brightness(1); }` | `src/components/effects/EasterEggs.tsx` |
| `100% { filter: hue-rotate(360deg); }` | `src/components/effects/EasterEggs.tsx` |
| `50% { filter: brightness(1.3) saturate(1.5); }` | `src/components/effects/EasterEggs.tsx` |
| `delay: i * 0.2,` | `src/components/effects/EasterEggs.tsx` |
| `<Particle key={i} delay={i * 0.05} config={config} />` | `src/components/gamification/AchievementToast.tsx` |
| `// Nota ausente/inválida fica `null` — a UI omite em vez de mostrar 50% (IA-023).` | `src/components/inbox/AIConversationAssistant.tsx` |
| `transition={{ delay: index * 0.1 }}` | `src/components/inbox/AISuggestions.tsx` |
| `transition={{ duration: 0.5, repeat: isPlaying && isActive ? Infinity : 0, delay: i * 0.02 }}` | `src/components/inbox/AudioMessagePlayer.tsx` |
| `delay: i * 0.02,` | `src/components/inbox/AudioRecorder.tsx` |
| `* No celular o painel ocupa 100% da largura do sheet (`w-full` na raiz de` | `src/components/inbox/ContactDetailsResponsive.tsx` |
| `transition={{ delay: i * 0.06, duration: 0.3, ease: 'easeOut' }}` | `src/components/inbox/ConversationListSidebar.tsx` |
| `transition={{ delay: index * 0.05 }}` | `src/components/inbox/InteractiveMessage.tsx` |
| `transition={{ delay: rowIndex * 0.03 }}` | `src/components/inbox/InteractiveMessage.tsx` |
| `transition={{ delay: prefersReducedMotion ? 0 : idx * 0.1 }}` | `src/components/inbox/NextBestActionEngine.tsx` |
| `delay: i * 0.12,` | `src/components/inbox/TypingIndicator.tsx` |
| `transition={reduceMotion ? { duration: 0 } : { duration: 0.8, repeat: Infinity, delay: i * 0.2 }}` | `src/components/inbox/TypingIndicator.tsx` |
| `// travada em 0%, o upload roda como indeterminado: fase propria, sem percentual falso.` | `src/components/inbox/useFileUploadLogic.ts` |
| `delay: i * 0.05,` | `src/components/inbox/chat/MessageBubbleUnsupported.tsx` |
| `const isNearLimit = charCount > CHAR_LIMIT * 0.9;` | `src/components/inbox/chat/useChatInputLogic.ts` |
| `/** Fundo tonal suave — 15% do token, para o realce não virar bloco de cor. */` | `src/components/inbox/chat/motion/tone.ts` |
| `// 35% (mesmo tom/saturação) só neste hover, sem tocar o token` | `src/components/inbox/contact-details/ContactActionButtons.tsx` |
| `// (auditoria 2026-09-26: 22% vs 46% dos nomes comuns testados), então um` | `src/components/inbox/contact-details/ContactHeaderSection.tsx` |
| `// --destructive 0 84% 60% → ~3.6:1. Ajuste só no badge, sem tocar tokens globais.` | `src/components/inbox/contact-details/ContactHeaderSection.tsx` |
| `// Os tokens brutos falham: --warning 38 92% 50% → ~2.1:1; --success 160 70% 42% → ~3.8:1;` | `src/components/inbox/contact-details/ContactHeaderSection.tsx` |
| `o vídeo/áudio abria em 100% do sistema e sem listener de `play`/`loadedmetadata`. */}` | `src/components/inbox/media-gallery/MediaPreviewDialog.tsx` |
| `{/* V01: janela do arquivo 40% mais estreita (896 -> 538px) e 20% mais baixa (80vh -> 64vh).` | `src/components/inbox/media-gallery/MediaPreviewDialog.tsx` |
| `transition={{ delay: index * 0.02 }}` | `src/components/inbox/search/GlobalSearchResults.tsx` |
| `transition={{ delay: idx * 0.05, duration: 0.2 }}` | `src/components/inbox/tabs/ContactStatsStrip.tsx` |
| `transition={{ delay: index * 0.1 }}` | `src/components/keyboard/KeyboardShortcutsDialog.tsx` |
| `delay: secureRandomFloat() * 0.5, duration: 1 + secureRandomFloat() * 0.5, size: 4 + secureRandomFloat() * 8,` | `src/components/leaderboard/LeaderboardHelpers.tsx` |
| `transition: { delay: i * 0.02, duration: 0.2, ease: 'easeOut' as const },` | `src/components/mobile/MobileDrawerMenu.tsx` |
| `transition={{ delay: i * 0.05, type: 'spring', stiffness: 400, damping: 25 }}` | `src/components/mobile/MobileFAB.tsx` |
| `// R2-INF-027: sem checks na janela não há uptime a aprovar — "dado insuficiente", nunca 100%.` | `src/components/monitoring/MonitoringIncidents.tsx` |
| `transition={{ delay: i * 0.05 }}` | `src/components/monitoring/MonitoringSLAPanel.tsx` |
| `// R2-INF-027: sem checks na janela não há uptime a exibir — neutro, nunca 100%.` | `src/components/monitoring/MonitoringStatsCards.tsx` |
| `transition={{ delay: i * 0.05, duration: 0.25 }}` | `src/components/monitoring/MonitoringStatsCards.tsx` |
| `/** Uptime de 24 h por conexão, derivado do histórico. Não fabrica 100%. */` | `src/components/monitoring/hooks/useConnectionIncidents.ts` |
| `// Sem checks na janela não há SLA a aprovar: dado insuficiente (null), nunca 100%.` | `src/components/monitoring/hooks/useMonitoringData.ts` |
| `// pulados nunca chega a 100% e "Restantes" fica preso contando quem ja foi` | `src/components/multiplix/MultiplixMonitor.tsx` |
| `transition={{ delay: index * 0.05 }}` | `src/components/omnichannel/OmnichannelManager.tsx` |
| `delay: i * 0.3,` | `src/components/onboarding/WelcomeModal.tsx` |
| `duration: 3 + i * 0.5,` | `src/components/onboarding/WelcomeModal.tsx` |
| `transition={{ delay: 0.5 + index * 0.1 }}` | `src/components/onboarding/WelcomeModal.tsx` |
| `transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }}` | `src/components/performance/LazyRoutes.tsx` |
| `transition={{ delay: colIndex * 0.05 }}` | `src/components/performance/VirtualizedList.tsx` |
| `transition={{ duration: 0.2, delay: index * 0.05 }}` | `src/components/queues/QueueAlertsDisplay.tsx` |
| `/** Sem conversa avaliada não existe taxa: o número vira travessão e a tinta, neutra (nada de 0% vermelho). */` | `src/components/queues/SLAMetricCards.tsx` |
| `const variance = Math.round(avgForDay * 0.15);` | `src/components/reports/DemandForecast.tsx` |
| `// Nunca inventa +100% nem 0 falso.` | `src/components/reports/PeriodComparison.tsx` |
| `transition={{ delay: index * 0.05 }}` | `src/components/schedule/ScheduleCalendarView.tsx` |
| `// A escala visual é do teto medido (maxScore), não de 100: 75/75 é 100%.` | `src/components/security/SecurityOverview.tsx` |
| `transition={{ delay: index * 0.1 }}` | `src/components/security/SecuritySettingsPanel.tsx` |
| `transition={{ delay: index * 0.05, duration: 0.2 }}` | `src/components/settings/SLAConfigurationManager.tsx` |
| `<motion.div key={preset.id} initial={motionInitial} animate="visible" variants={fadeUp} custom={2.5 + i * 0.05}>` | `src/components/settings/ThemeCustomizer.tsx` |
| `transition={{ delay: index * 0.05, duration: 0.3 }}` | `src/components/settings/ai-providers/AIProviderCard.tsx` |
| `* chamadas com 100% de erro — 4.333 `elevenlabs_http_401` e 2.908` | `src/components/settings/ai-providers/AIProviderCredentialAlert.tsx` |
| `transition={{ delay: i * 0.05 }}` | `src/components/settings/ai-providers/AIProviderHealthPanel.tsx` |
| `transition={{ delay: index * 0.05, duration: 0.2 }}` | `src/components/settings/sla/SLARuleRow.tsx` |
| `transition={{ delay: i * 0.03 }}` | `src/components/settings/theme/PresetCard.tsx` |
| `* fórmula do foreground — é imperceptível a 4-7% de opacidade e não` | `src/components/settings/theme/presets.ts` |
| `* Escalonamento de SLA (SLA-ESC): o que já passou de 150/200/300% do prazo.` | `src/components/sla/SLAEscalationPanel.tsx` |
| `Atendimentos que passaram de 150%, 200% ou 300% do prazo. A varredura roda sozinha a cada` | `src/components/sla/SLAEscalationPanel.tsx` |
| `// Sem 1ª resposta avaliada a taxa não existe: nada de 0%/100% no resumo nem nos gráficos.` | `src/components/sla/SLAHistoryDashboard.tsx` |
| `return <Cell key={entry.name} fill={`hsl(var(--primary) / ${0.3 + intensity * 0.7})`} />;` | `src/components/talkx/TalkXAnalytics.tsx` |
| `/** Distribui 100% entre as variantes, dando o resto da divisao as primeiras. */` | `src/components/talkx/TalkXTemplateEditor.tsx` |
| `* ele o ROI fica indefinido, então a tela explica em vez de mostrar 0%.` | `src/components/talkx/analytics/TalkXCampaignRevenueCard.tsx` |
| `return `hsl(var(--primary) / ${(0.12 + intensity * 0.8).toFixed(2)})`;` | `src/components/talkx/report/talkxReportCharts.ts` |
| `* Barra + percentual do público. Verde quando o segmento está 100% processado.` | `src/components/talkx/tracking/TalkXSegmentProgressTable.tsx` |
| `* Percentual inteiro do público. Trunca (não arredonda): 398 de 400 é 99%, não 100%.` | `src/components/talkx/tracking/talkxSegmentProgress.ts` |
| `/** Barra verde: público 100% processado. */` | `src/components/talkx/tracking/talkxSegmentProgress.ts` |
| `transition={{ delay: i * 0.06, duration: 0.3, ease: 'easeOut' }}` | `src/components/team-chat/TeamConversationList.tsx` |
| `// E34 — era um `autoPlay` a 100% do sistema (o pior caso de susto em open space):` | `src/components/transcriptions/TranscriptionContactGroup.tsx` |
| `* `VolumeDial` (dial circular, padrão slider-08) no lugar do slider vertical, ficou ~30%` | `src/components/ui/VolumeSliderPopoverContent.tsx` |
| `// 100% (capacidade excedida no War Room); a barra deve representar "cheio",` | `src/components/ui/progress.tsx` |
| `transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.15 }}` | `src/components/ui/micro-interactions/feedback.tsx` |
| `const envelope = 1 - distFromCenter * 0.6;` | `src/components/voice/AudioFrequencyVisualizer.tsx` |
| `const randomFactor = 0.3 + secureRandomFloat() * 0.7;` | `src/components/voice/AudioFrequencyVisualizer.tsx` |
| `const lineAlpha = (1 - dist / 120) * 0.12;` | `src/components/voice/FloatingParticles.tsx` |
| `0 0 ${size * 0.15}px ${colors.glow1},` | `src/components/voice/VoiceOrb.tsx` |
| `0 0 ${size * 0.3}px ${colors.glow2},` | `src/components/voice/VoiceOrb.tsx` |
| `const coreSize = size * 0.325;` | `src/components/voice/VoiceOrb.tsx` |
| `const highlightSize = size * 0.16;` | `src/components/voice/VoiceOrb.tsx` |
| `inset 0 0 ${size * 0.1}px rgba(255,255,255,0.1)` | `src/components/voice/VoiceOrb.tsx` |
| `transition={{ duration: 3 + i * 0.3, repeat: Infinity, ease: 'easeInOut' }}` | `src/components/voice/VoiceOrb.tsx` |
| `transition={{ delay: prefersReduced ? 0 : i * 0.06 }}` | `src/components/voice/VoiceSuggestions.tsx` |
| `// 0/0 não é 0%: sem atendimento no período não há taxa. Marca a` | `src/hooks/analytics/useGoalNotifications.ts` |
| `// perfil sobre as conversas atendidas no período, com teto de 100%.` | `src/hooks/analytics/useGoalNotifications.ts` |
| `// Encerramentos sem leitura (erro) não viram 0%: a taxa fica sem dado e sai da média.` | `src/hooks/analytics/useGoalsDashboard.ts` |
| `// Inclui o perfil: as contagens só habilitam depois dele, então sem isto a tela mostraria 0% antes dos dados.` | `src/hooks/analytics/useGoalsDashboard.ts` |
| `* (50/75/100 % do limite para "quanto menor melhor"; 25/50/75 % do mínimo para a taxa de` | `src/hooks/analytics/useQueueGoalAlerts.ts` |
| `// Marca TODAS as faixas já cruzadas: um salto de 40 % para 100 % anuncia só a faixa mais` | `src/hooks/analytics/useQueueGoalAlerts.ts` |
| `* 100%".` | `src/hooks/analytics/useSentimentSummary.ts` |
| `/** % do dia sobre o total real do dia (pode somar menos de 100% por causa dos unknowns). */` | `src/hooks/analytics/useSentimentTrend.ts` |
| `* e a faixa era ±20% fixa; agora o observado é o de hoje e a faixa sai dos dados.` | `src/hooks/business/useDemandPrediction.ts` |
| `* SUBIR para 50/75/100 % do limite. `min` = quanto MAIOR melhor (taxa de atribuição): a faixa é` | `src/hooks/business/useQueueGoals.ts` |
| `* cruzada ao CAIR para 25/50/75 % do mínimo — as faixas invertidas do cartão.` | `src/hooks/business/useQueueGoals.ts` |
| `/** Faixas do cartão: quem sobe cruza 50/75/100 % do limite; quem cai cruza 25/50/75 % do mínimo. */` | `src/hooks/business/useQueueGoals.ts` |
| `const isNearLimit = charCount > CHAR_LIMIT * 0.9;` | `src/hooks/chat/useTeamChatDraft.ts` |
| `osc.start(now + i * 0.05); // Slight stagger for richness` | `src/hooks/chat/useTeamChatNotifications.ts` |
| `* o novo a 100%. Rodar a cada commit também reaplica depois de qualquer mudança do` | `src/hooks/communication/useMediaElementVolume.ts` |
| `const score = Math.max(0, 1 - flags.length * 0.2);` | `src/hooks/copilot/useAiJudge.ts` |
| `if (/garantimos\|100%/i.test(suggestionText)) flags.push('Evitar garantias absolutas');` | `src/hooks/copilot/useAiJudge.ts` |
| `const score = Math.min(hits * 0.25, 1);` | `src/hooks/copilot/useAttachmentSuggestion.ts` |
| `const confidence = bestHits === 0 ? 0.5 : Math.min(bestHits * 0.3, 1);` | `src/hooks/copilot/useAudioTone.ts` |
| `return { flags, hasIssues: flags.length > 0, riskScore: Math.min(flags.length * 0.25, 1) };` | `src/hooks/copilot/useBiasChecker.ts` |
| `.map((t) => ({ type: t.type, description: t.description, actionSuggestion: t.action, relevance: Math.min(t.patterns.filter((p) => p.test(lower)).length * 0.4, 1 …` | `src/hooks/copilot/useLearningMoment.ts` |
| `* (IA-SENTIMENT-001), então a soma dos baldes pode ficar abaixo de 100%.` | `src/hooks/dashboard/useSentimentTrend.ts` |
| `* vazio seria um 0% inventado, que o gráfico mostraria como "nada positivo"` | `src/hooks/dashboard/useSentimentTrend.ts` |
| `// Nota ausente ou inválida fica `null` — nunca 0%, que afirmaria um` | `src/hooks/inbox/useRealtimeSentimentAlerts.ts` |
| `* histórico 90%, sem nenhuma mudança no dado. A regra passa a viver aqui, num lugar só:` | `src/hooks/sla/slaFirstResponse.ts` |
| `* prazo". Com dez registros — um respondido fora do prazo e nove pendentes — o painel dizia 0% e o` | `src/hooks/sla/slaFirstResponse.ts` |
| `* Se omitido, o alerta dispara quando restam 30% do prazo, com pelo menos` | `src/hooks/sla/useSLACalculation.ts` |
| `* restam 30% do prazo, com pelo menos 1 minuto de antecedencia.` | `src/hooks/sla/useSLACalculation.ts` |
| `/** Agenda o aviso de risco para o instante em que a linha cruza 70% do prazo. */` | `src/hooks/sla/useSLANotifications.ts` |
| `/** Avisos de risco agendados: id da linha de SLA → timer do limiar (70% do prazo). */` | `src/hooks/sla/useSLANotifications.ts` |
| `setPullDistance(Math.min(delta * 0.5, threshold * 1.5));` | `src/hooks/ui/usePullToRefresh.ts` |
| `setPullDistance(threshold * 0.5);` | `src/hooks/ui/usePullToRefresh.ts` |
| `border-radius: 50%;` | `src/hooks/ui/useSwipeNavigation.ts` |
| `return (lastSpace > maxChars * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd() + '…';` | `src/lib/emailHtml.ts` |
| `* E49 — aviso antecipado: a partir de 80% do teto efetivo, gravar UM evento` | `src/lib/mapboxCostGuard.ts` |
| `/** Limiar em sessões: 80% do teto, em aritmética inteira (evita ruído de ponto flutuante). */` | `src/lib/mapboxCostGuard.ts` |
| `// E49 — aviso antecipado a 80% do teto. Só quando AINDA liberado (`budgetOk`): depois de` | `src/lib/mapboxCostGuard.ts` |
| `// degradar, quem fala é o evento do E47, e o aviso de 80% para de fazer sentido.` | `src/lib/mapboxCostGuard.ts` |
| `// `toBlob` (e não `toDataURL`, que devolveria uma string base64 ~33% maior): qualquer` | `src/lib/pdfThumbnail.ts` |
| `// contatos medidos) guarda 44% em `55`+DDD+**sem** o nono dígito (12 dígitos)` | `src/lib/calls/phone.ts` |
| ``55${withoutNine}`, // 55DDDXXXXXXXX ← 44% da base real` | `src/lib/calls/phone.ts` |
| `* para service_role: 18.541 execuções falhadas (76% da janela de 7 dias) sem` | `src/pages/admin-telemetria/AiJobsPanel.tsx` |
| `* da resposta eram byte a byte iguais. O SonarCloud mediu 4,6% de duplicação em` | `supabase/functions/_shared/ai-conversation-pipeline.ts` |
| `* gravacao pode fechar") -> 6,7% de falso positivo, tratado pela regra CONDICIONAIS.` | `supabase/functions/_shared/pode-fechar.ts` |
| `else if (avgMonthly > 0 && recentMessageCount < avgMonthly * 0.5) riskScore += 20;` | `supabase/functions/ai-churn-analysis/churn-risk.ts` |
| `else if (avgMonthly > 0 && recentMessageCount < avgMonthly * 0.7) riskScore += 10;` | `supabase/functions/ai-churn-analysis/churn-risk.ts` |
| `if (avgMonthly > 0 && recentMessageCount < avgMonthly * 0.3) riskScore += 30;` | `supabase/functions/ai-churn-analysis/churn-risk.ts` |
| `// Producao 14/11 -> 02/12: 5.331 chamadas, 100% HTTP 401 nos DOIS provedores e` | `supabase/functions/ai-transcribe-audio/index.ts` |
| `* recusada — 1.414 chamadas no mês, 100% HTTP 401, zero transcrições desde` | `supabase/functions/ai-transcribe-audio/openrouter-stt.ts` |
| `// e `contacts` ficavam 0% preenchidas e o filtro de localização não achava ninguém.` | `supabase/functions/crm-integration/index.ts` |
| `// só Content-Type) — strictMode=true rejeitaria 100% do tráfego GO.` | `supabase/functions/evolution-webhook/index.ts` |
| `// FTS real (search_vector, 100% preenchido — trigger BEFORE INSERT` | `supabase/functions/promogifts-catalog/index.ts` |
| `// null) derrubava 100% dos destinatários com unknown_placeholder. Busca` | `supabase/functions/talkx-send/index.ts` |

## H. Parâmetros de negócio (constantes, prazos, limites)

### H.1 Constantes

| Constante | Valor | Arquivo |
|---|---|---|
| `DOS` | `'/home/user/Zapp_Web_V2/analise-prs/resgate-261115/dossies'` | `analise-prs/resgate-261115/auditoria/ferramentas/auditar-pr.js` |
| `DOS` | `'/home/user/Zapp_Web_V2/analise-prs/resgate-261115/dossies'` | `analise-prs/resgate-261115/auditoria/ferramentas/auditar-veredito.js` |
| `COMMIT` | `'d7af7a671c'` | `analise-prs/resgate-261118-lote2/scripts/ci/compose-confirm-hash.unit.mjs` |
| `RUNTIME` | `'b'` | `analise-prs/resgate-261118-lote2/scripts/ci/proof-sha.unit.mjs` |
| `CORTE` | `'20261016000000'` | `analise-prs/resgate-regra8-261118/scripts/db-audit/check-ddl-deployments.mjs` |
| `BRANCH` | `'main'` | `analise-prs/variantes-261118/claude__fix-ga-fase78-perimetro-custo-261020-2200/scripts/ci/aplicar-perimetro.mjs` |
| `MAX_RECENT` | `5` | `src/components/CommandPalette.tsx` |
| `LIMITE_CHATS_MIN` | `1` | `src/components/admin/AdminView.tsx` |
| `LIMITE_CHATS_MAX` | `50` | `src/components/admin/AdminView.tsx` |
| `LIMITE_CHATS_PADRAO` | `5` | `src/components/admin/AdminView.tsx` |
| `ENTIDADE` | `'playbooks'` | `src/components/admin/PlaybookHistoryDialog.tsx` |
| `ERRO_CARGA` | `'Não foi possível carregar os playbooks. Tente novamente.'` | `src/components/admin/PlaybooksManager.tsx` |
| `DIAS_PARA_SEMPRE` | `36500` | `src/components/admin/RetencaoLgpdCard.tsx` |
| `CONTEXT_MAX_QUEUES` | `20` | `src/components/admin/SupervisorCopilot.tsx` |
| `CONTEXT_MAX_AGENTS` | `50` | `src/components/admin/SupervisorCopilot.tsx` |
| `SEM_VALOR` | `'__none__'` | `src/components/admin/SupervisorQueueBoard.tsx` |
| `MIN_DETALHE` | `60` | `src/components/admin/TrainingMode.tsx` |
| `RAMAL_MAX_LENGTH` | `64` | `src/components/admin/VoipRamalField.tsx` |
| `MAX_ACOES_DISPUTADAS` | `50` | `src/components/admin/dedupeEntreAbas.ts` |
| `MAX_ROTULOS` | `200` | `src/components/admin/dedupeEntreAbas.ts` |
| `AVATAR_BUCKET` | `'avatars'` | `src/components/admin/useAdminData.ts` |
| `AUDIT_PAGE_SIZE` | `50` | `src/components/admin/useAdminData.ts` |
| `LIMITE_TENTATIVAS` | `50` | `src/components/admin/useBloqueiosDeLogin.ts` |
| `JANELA_EXECUCOES` | `7` | `src/components/admin/useLinkPreviewCacheMetrics.ts` |
| `SELETOR_LINHA` | `'[data-testid="` | `src/components/calls/CallRowMobile.tsx` |
| `ESPERA_BUSCA_MS` | `300` | `src/components/calls/ContactPicker.tsx` |
| `LIMITE` | `6` | `src/components/calls/ContactPicker.tsx` |
| `RING_GAIN_CAP` | `0.2` | `src/components/calls/IncomingCallAlert.tsx` |
| `CHAVE_CANAL` | `'tel:new-call-channel'` | `src/components/calls/NewCallPanel.tsx` |
| `TOQUE_SEGUNDOS` | `5` | `src/components/calls/OfferCallButton.tsx` |
| `POS_CHAMADA_MS` | `3000` | `src/components/calls/PostCallSummary.tsx` |
| `JANELA_PAGINAS` | `7` | `src/components/calls/paginas.ts` |
| `JANELA` | `7` | `src/components/calls/paginas.ts` |
| `FALLBACK_PRICE_CEILING` | `2000` | `src/components/catalog/CatalogAdvancedFilters.tsx` |
| `CATALOG_BULK_SEND_MAX` | `10` | `src/components/catalog/CatalogBulkBar.tsx` |
| `CATALOG_RAIL_SYNC_ALERT_DAYS` | `3` | `src/components/catalog/CatalogRail.tsx` |
| `RECENT_SENDS_LIMIT` | `5` | `src/components/catalog/ContactSelectionStep.tsx` |
| `PAGE_SIZE` | `24` | `src/components/catalog/ExternalProductCatalog.tsx` |
| `LIST_ROW_HEIGHT` | `72` | `src/components/catalog/ExternalProductCatalog.tsx` |
| `LIST_COLUMNS` | `5` | `src/components/catalog/ExternalProductCatalog.tsx` |
| `VIRTUALIZE_MIN_PAGE_SIZE` | `48` | `src/components/catalog/ExternalProductCatalog.tsx` |
| `LIST_OVERSCAN` | `6` | `src/components/catalog/ExternalProductCatalog.tsx` |
| `MAX_MESSAGE_LENGTH` | `2000` | `src/components/catalog/SendProductDialog.tsx` |
| `MAX_IMAGES` | `10` | `src/components/catalog/SendProductDialog.tsx` |
| `DRAFT_DEBOUNCE_MS` | `500` | `src/components/catalog/SendProductDialog.tsx` |
| `UNKNOWN_PRICE_LABEL` | `'Preço a confirmar'` | `src/components/catalog/catalogShared.tsx` |
| `UNKNOWN_STOCK_LABEL` | `'Estoque a confirmar'` | `src/components/catalog/catalogShared.tsx` |
| `PHOTO_MIN_INTERVAL_MS` | `800` | `src/components/catalog/useSendProduct.ts` |
| `PHOTO_INTERVAL_JITTER_MS` | `700` | `src/components/catalog/useSendProduct.ts` |
| `DEFAULT_CONDITION_OPERATOR` | `'equals'` | `src/components/chatbot/chatbotNodeConfig.ts` |
| `MIN_DELAY_SECONDS` | `1` | `src/components/chatbot/chatbotNodeConfig.ts` |
| `DEFAULT_DELAY_SECONDS` | `5` | `src/components/chatbot/chatbotNodeConfig.ts` |
| `MULTI_CONNECTION_LOCKED_MESSAGE` | `'Múltiplas conexões ainda não estão habilitadas neste sistema'` | `src/components/connections/ConnectionsView.tsx` |
| `HISTORY_SHOWN` | `10` | `src/components/connections/InstancePausesPanel.tsx` |
| `ERRO_CONFIG` | `'Não foi possível ler as configurações desta conexão.'` | `src/components/connections/InstanceSettingsDialog.tsx` |
| `ERRO_PERFIL` | `'Não foi possível ler o perfil desta conexão.'` | `src/components/connections/InstanceSettingsDialog.tsx` |
| `NOTA_MAX` | `120` | `src/components/contacts/ContactActivityTimeline.tsx` |
| `ADDRESS_SEARCH_TYPES` | `'address,street,place'` | `src/components/contacts/ContactForm.tsx` |
| `MAX_RECENT` | `5` | `src/components/contacts/ContactSearchWithSuggestions.tsx` |
| `MAX_CONTATOS_COMPARACAO` | `3` | `src/components/contacts/contactSelectionLimits.ts` |
| `MAX_CONTATOS_MESCLAGEM` | `3` | `src/components/contacts/contactSelectionLimits.ts` |
| `CONTACTS_FICHA_DISTANCE` | `12` | `src/components/contacts/contactsMotion.ts` |
| `COUNT_LABEL` | `'mensagens'` | `src/components/dashboard/ActivityHeatmap.tsx` |
| `OVERVIEW_TAB` | `'overview'` | `src/components/dashboard/DashboardView.tsx` |
| `MAX_PERCENT_TARGET` | `100` | `src/components/dashboard/GoalsConfigDialog.tsx` |
| `CONNECTIONS_MAX` | `40` | `src/components/dashboard/systemHealth.ts` |
| `FAILURES_MAX` | `30` | `src/components/dashboard/systemHealth.ts` |
| `STALLED_MAX` | `30` | `src/components/dashboard/systemHealth.ts` |
| `FAILURE_ZERO_RATE` | `0.1` | `src/components/dashboard/systemHealth.ts` |
| `STALLED_STEP` | `10` | `src/components/dashboard/systemHealth.ts` |
| `PAGE` | `1000` | `src/components/dashboard/useSentimentData.ts` |
| `RADIUS` | `42` | `src/components/dashboard/overview/DailyGoalsCard.tsx` |
| `CIRCUMFERENCE` | `2` | `src/components/dashboard/overview/DailyGoalsCard.tsx` |
| `PERIODO_DIAS` | `14` | `src/components/dashboard/overview/SentimentStatsCard.tsx` |
| `PAGE_SIZE` | `8` | `src/components/dashboard/sla/SLAAgentTable.tsx` |
| `MIN_INTERVALO_ENTRE_CHECKS_MS` | `60` | `src/components/diagnostics/ConnectionHealthPanel.tsx` |
| `INITIAL_LIST_SIZE` | `5` | `src/components/email/EmailContactPanel.tsx` |
| `CHAVE_RECORDES` | `'miniGameHighScores'` | `src/components/gamification/TrainingMiniGames.tsx` |
| `NO_SIGNATURE` | `'__none__'` | `src/components/gmail/EmailComposer.tsx` |
| `SEARCH_DEBOUNCE_MS` | `300` | `src/components/gmail/GmailInboxView.tsx` |
| `INACTIVE_MINUTES` | `30` | `src/components/inbox/AgentReassignmentPanel.tsx` |
| `SIDEBAR_MIN_WIDTH` | `280` | `src/components/inbox/ConversationListSidebar.tsx` |
| `SIDEBAR_MAX_WIDTH` | `600` | `src/components/inbox/ConversationListSidebar.tsx` |
| `SIDEBAR_DEFAULT_WIDTH` | `350` | `src/components/inbox/ConversationListSidebar.tsx` |
| `SIDEBAR_WIDTH_STEP` | `16` | `src/components/inbox/ConversationListSidebar.tsx` |
| `SIDEBAR_RESERVED_WIDTH` | `60` | `src/components/inbox/ConversationListSidebar.tsx` |
| `MAX_VISIBLE_CONTACTS` | `100` | `src/components/inbox/ForwardMessageDialog.tsx` |
| `LOW_VOLUME_THRESHOLD` | `30` | `src/components/inbox/MediaVolumeControl.tsx` |
| `HEADER_HEIGHT` | `32` | `src/components/inbox/VirtualizedRealtimeList.tsx` |
| `FALLBACK_FIRST_RESPONSE_MINUTES` | `5` | `src/components/inbox/VirtualizedRealtimeList.tsx` |
| `PLAYBACK_BLOCKED` | `'O navegador bloqueou a reprodução. Toque no botão de novo.'` | `src/components/inbox/VoiceChanger.tsx` |
| `PLAYBACK_BLOCKED` | `'O navegador bloqueou a reprodução. Toque no botão de novo.'` | `src/components/inbox/VoiceChangerPicker.tsx` |
| `MAX_RECORDING_MS` | `60` | `src/components/inbox/VoiceChangerPicker.tsx` |
| `BUCKET` | `'audio-messages'` | `src/components/inbox/WhisperAudioPlayer.tsx` |
| `BUCKET_AUDIO` | `'audio-messages'` | `src/components/inbox/WhisperMode.tsx` |
| `CONEXAO_WHATSAPP_INDISPONIVEL` | `'Conexão WhatsApp não disponível.'` | `src/components/inbox/useChatMediaSending.ts` |
| `MAX_FILES` | `10` | `src/components/inbox/useFileUploadLogic.ts` |
| `MIN_SEARCH_EVENT_TERM_LENGTH` | `3` | `src/components/inbox/useGlobalSearchData.ts` |
| `DAY_MS` | `24` | `src/components/inbox/ai-tools/PeriodFilterSelector.tsx` |
| `SESSION_GAP_MS` | `4` | `src/components/inbox/ai-tools/PeriodFilterSelector.tsx` |
| `ESTIMATED_SATISFACTION_LABEL` | `'Satisfação estimada (IA)'` | `src/components/inbox/ai-tools/analysisConfigs.ts` |
| `CLOCK_SKEW_MS` | `2000` | `src/components/inbox/ai-tools/analysisFreshness.ts` |
| `MAX_CONTEUDO_MENSAGEM` | `5000` | `src/components/inbox/ai-tools/conteudoParaIA.ts` |
| `MAX_TRANSCRICAO` | `1000` | `src/components/inbox/ai-tools/conteudoParaIA.ts` |
| `ORCAMENTO_CONTEXTO` | `110000` | `src/components/inbox/ai-tools/conteudoParaIA.ts` |
| `DAY_MS` | `24` | `src/components/inbox/ai-tools/periodCutoff.ts` |
| `BOTTOM_FOLLOW_THRESHOLD_PX` | `100` | `src/components/inbox/chat/ChatMessagesArea.tsx` |
| `SELO_ENVIADA_MS` | `1000` | `src/components/inbox/chat/ChatMessagesArea.tsx` |
| `DEFAULT_FIRST_RESPONSE_MINUTES` | `5` | `src/components/inbox/chat/ChatPanelHeader.tsx` |
| `MINUTOS_DE_PAUSA_DO_ROBO` | `30` | `src/components/inbox/chat/ChatPanelHeader.tsx` |
| `PREVIEW_LIMIT` | `5` | `src/components/inbox/chat/ChatSearchResultsList.tsx` |
| `STAGGER_MS` | `0.03` | `src/components/inbox/chat/ChatSearchResultsList.tsx` |
| `PRESENCE_ONLINE_WINDOW_MS` | `2` | `src/components/inbox/chat/contactPresence.ts` |
| `PRESENCE_UNKNOWN_LABEL` | `'Presença do contato não informada'` | `src/components/inbox/chat/contactPresence.ts` |
| `JANELA_AGRUPAMENTO_MS` | `5` | `src/components/inbox/chat/groupWindow.ts` |
| `CHAR_LIMIT` | `4096` | `src/components/inbox/chat/useChatInputLogic.ts` |
| `EDIT_WINDOW_MINUTES` | `15` | `src/components/inbox/chat/useChatPanelHandlers.ts` |
| `HANDOFF_BRIEFING_MAX_ITEMS` | `5` | `src/components/inbox/collaboration/handoffBriefing.ts` |
| `MAX_LINES` | `4` | `src/components/inbox/contact-details/AIInsightsWidget.tsx` |
| `LIST_LIMIT` | `5` | `src/components/inbox/contact-details/ConversationMemorySection.tsx` |
| `ROW_H` | `56` | `src/components/inbox/contact-details/SlaTimelineSection.tsx` |
| `DOT_CENTER` | `22` | `src/components/inbox/contact-details/SlaTimelineSection.tsx` |
| `ITEM_STAGGER_S` | `0.04` | `src/components/inbox/contact-details/SlaTimelineSection.tsx` |
| `STAGGER_CAP` | `6` | `src/components/inbox/contact-details/SlaTimelineSection.tsx` |
| `STORY_DURATION_MS` | `5000` | `src/components/inbox/contact-details/storyUtils.ts` |
| `THINKING_TIMEOUT_MS` | `8000` | `src/components/inbox/copilot/RadarPanel.tsx` |
| `MAX_MENSAGENS` | `15` | `src/components/inbox/copilot/SupervisorReviewCard.tsx` |
| `DEBOUNCE_MS` | `300` | `src/components/inbox/location-picker/useAddressAutocomplete.ts` |
| `RATE_LIMIT_BACKOFF_MS` | `60` | `src/components/inbox/location-picker/useAddressAutocomplete.ts` |
| `SKELETON_ROWS` | `6` | `src/components/inbox/tabs/FilesContent.tsx` |
| `SIDE_BY_SIDE_MIN_WIDTH` | `1100` | `src/components/inbox/tabs/FilesTab.tsx` |
| `DETAIL_PANEL_WIDTH` | `260` | `src/components/inbox/tabs/FilesTab.tsx` |
| `DETAIL_PANEL_GAP` | `16` | `src/components/inbox/tabs/FilesTab.tsx` |
| `MAX_PAGES_TO_LOAD_ALL` | `500` | `src/components/inbox/tabs/FilesTab.tsx` |
| `AREA_DE_TOQUE` | `"[@media(pointer:coarse)]:after:content-['` | `src/components/inbox/tabs/fileActionButton.ts` |
| `TEXTO_QUALQUER_DATA` | `'Qualquer data'` | `src/components/inbox/tabs/journey/JourneyFilters.tsx` |
| `MIN_USUARIOS_PARA_BUSCA` | `8` | `src/components/inbox/tabs/journey/JourneyFilters.tsx` |
| `CONSULTA_MOVIMENTO_REDUZIDO` | `'(prefers-reduced-motion: reduce)'` | `src/components/inbox/tabs/journey/JourneyStatsHero.tsx` |
| `DURACAO_CONTAGEM_MS` | `600` | `src/components/inbox/tabs/journey/JourneyStatsHero.tsx` |
| `MAX_ESCALONADOS` | `8` | `src/components/inbox/tabs/journey/JourneyStatsHero.tsx` |
| `PASSO_ESCALONADO_MS` | `60` | `src/components/inbox/tabs/journey/JourneyStatsHero.tsx` |
| `SERIE_LARGURA` | `320` | `src/components/inbox/tabs/journey/JourneyStatsHero.tsx` |
| `SERIE_ALTURA` | `64` | `src/components/inbox/tabs/journey/JourneyStatsHero.tsx` |
| `SERIE_MARGEM` | `6` | `src/components/inbox/tabs/journey/JourneyStatsHero.tsx` |
| `DISTANCIA_PX` | `8` | `src/components/inbox/tabs/journey/motion/FadeSlideIn.tsx` |
| `HIGHLIGHT_DURATION_MS` | `1500` | `src/components/inbox/tabs/journey/motion/HighlightPulse.tsx` |
| `STAGGER_PER_ITEM_MS` | `60` | `src/components/inbox/tabs/journey/motion/presets.ts` |
| `STAGGER_MAX_ITEMS` | `8` | `src/components/inbox/tabs/journey/motion/presets.ts` |
| `COUNT_UP_DURATION_MS` | `600` | `src/components/inbox/tabs/journey/motion/useCountUp.ts` |
| `MAX_RECENTS` | `5` | `src/components/mobile/MobileDrawerMenu.tsx` |
| `SWIPE_THRESHOLD` | `60` | `src/components/mobile/SwipeableMessage.tsx` |
| `DAYS` | `7` | `src/components/monitoring/MonitoringAvailabilityHeatmap.tsx` |
| `INBOX_SILENCE_MIN_MINUTES` | `1` | `src/components/monitoring/MonitoringInboxSilence.tsx` |
| `INBOX_SILENCE_MAX_MINUTES` | `1440` | `src/components/monitoring/MonitoringInboxSilence.tsx` |
| `INBOX_SILENCE_DEFAULT_MINUTES` | `10` | `src/components/monitoring/MonitoringInboxSilence.tsx` |
| `UPTIME_TARGET` | `99.5` | `src/components/monitoring/MonitoringIncidents.tsx` |
| `SLA_TARGET` | `99.5` | `src/components/monitoring/MonitoringSLAPanel.tsx` |
| `SLA_WINDOW_MS` | `24` | `src/components/monitoring/hooks/types.ts` |
| `AVAILABILITY_WINDOW_MS` | `7` | `src/components/monitoring/hooks/types.ts` |
| `HEALTH_LOGS_LIMIT` | `2000` | `src/components/monitoring/hooks/types.ts` |
| `REALTIME_DEBOUNCE_MS` | `500` | `src/components/monitoring/hooks/useEvolutionMonitoring.ts` |
| `INBOX_SILENCE_POLL_MS` | `60` | `src/components/monitoring/hooks/useInboxSilence.ts` |
| `RPC_TIMEOUT_MS` | `15` | `src/components/monitoring/hooks/useInboxSilence.ts` |
| `HOUR_MS` | `60` | `src/components/monitoring/hooks/useMonitoringData.ts` |
| `DAY_MS` | `24` | `src/components/monitoring/hooks/useMonitoringData.ts` |
| `AUTOMATICA` | `'auto'` | `src/components/multiplix/MultiplixConnectionPicker.tsx` |
| `LEGACY_UNQUEUED_PAUSE_REASON` | `'legacy_queue_unmaterialized'` | `src/components/multiplix/MultiplixMonitor.tsx` |
| `MAX_ISSUES` | `5` | `src/components/multiplix/MultiplixReviewPanel.tsx` |
| `RAMO_NAO_INFORMADO` | `'Não informado'` | `src/components/multiplix/MultiplixView.tsx` |
| `MULTIPLIX_MESSAGE_MAX_CHARS` | `65` | `src/components/multiplix/MultiplixView.tsx` |
| `PAGE_SIZE` | `50` | `src/components/multiplix/MultiplixView.tsx` |
| `SERVER_PAGE_MAX` | `200` | `src/components/multiplix/MultiplixView.tsx` |
| `POLICY_MAX_IDS` | `10` | `src/components/multiplix/MultiplixView.tsx` |
| `PREVIEW_OPTIONS_MAX` | `200` | `src/components/multiplix/MultiplixView.tsx` |
| `AUDIENCE_ROW_ESTIMATE` | `56` | `src/components/multiplix/MultiplixView.tsx` |
| `SOUND_VOLUME_STEP` | `5` | `src/components/notifications/SoundVolumeControl.tsx` |
| `SOUND_VOLUME_MIN` | `10` | `src/components/notifications/SoundVolumeControl.tsx` |
| `SOUND_VOLUME_MAX` | `100` | `src/components/notifications/SoundVolumeControl.tsx` |
| `LOW_VOLUME_THRESHOLD` | `30` | `src/components/notifications/SoundVolumeControl.tsx` |
| `SAVE_DEBOUNCE_MS` | `400` | `src/components/notifications/SoundVolumeControl.tsx` |
| `SEARCH_MIN_LENGTH` | `2` | `src/components/omnichannel/OmnichannelInbox.tsx` |
| `SEARCH_DEBOUNCE_MS` | `300` | `src/components/omnichannel/OmnichannelInbox.tsx` |
| `SEARCH_RESULT_LIMIT` | `50` | `src/components/omnichannel/OmnichannelInbox.tsx` |
| `SEARCH_MESSAGES_LIMIT` | `500` | `src/components/omnichannel/OmnichannelInbox.tsx` |
| `HISTORY_NOT_LOADED_LABEL` | `'Histórico não carregado'` | `src/components/omnichannel/OmnichannelInbox.tsx` |
| `PAUSA_ENTRE_CHUNKS_MS` | `150` | `src/components/performance/hotRoutePrefetch.ts` |
| `NO_OVERFLOW` | `'none'` | `src/components/queues/EditQueueDialog.tsx` |
| `SEM_AMOSTRA_LABEL` | `'Sem dados avaliados no período'` | `src/components/queues/SLAMetricCards.tsx` |
| `EMPTY` | `'—'` | `src/components/reports/PeriodComparison.tsx` |
| `ACL_ALERTS_TABLE` | `'security_acl_alerts'` | `src/components/security/AclAlertsPanel.tsx` |
| `ACL_ALERTS_LIMIT` | `200` | `src/components/security/AclAlertsPanel.tsx` |
| `ACL_ALERTS_REFRESH_MS` | `30` | `src/components/security/AclAlertsPanel.tsx` |
| `ROLE_FILTER_VALUE` | `'role_events'` | `src/components/security/AuditLogDashboard.tsx` |
| `LOGS_PAGE_LIMIT` | `200` | `src/components/security/AuditLogDashboard.tsx` |
| `INBOX_SCOPE_ACTION` | `'unauthorized_inbox_scope_access'` | `src/components/security/AuditLogDashboard.tsx` |
| `DISMISS_TTL_MS` | `24` | `src/components/security/MfaAdminNudge.tsx` |
| `MAX_TIMEOUT_MS` | `2` | `src/components/security/MfaAdminNudge.tsx` |
| `VISIBLE_LIMIT` | `3` | `src/components/security/RateLimitRealtimeAlerts.tsx` |
| `CHAVE_TRANSCRICAO` | `'auto_transcription_enabled'` | `src/components/settings/AutomationSettings.tsx` |
| `DEFAULT_OPEN_TIME` | `'09:00'` | `src/components/settings/ScheduleSettings.tsx` |
| `DEFAULT_CLOSE_TIME` | `'18:00'` | `src/components/settings/ScheduleSettings.tsx` |
| `HORAS_DA_JANELA` | `24` | `src/components/settings/ai-providers/AIProviderHealthPanel.tsx` |
| `DIAS_DA_JANELA` | `30` | `src/components/settings/ai-providers/ai-provider-credential-alert.ts` |
| `MAX_UPLOAD_SIZE_MB` | `10` | `src/components/settings/media-library/useMediaLibrary.ts` |
| `FIRST_RESPONSE_MINUTES` | `5` | `src/components/settings/sla/SLARuleFormDialog.tsx` |
| `RESOLUTION_MINUTES_PADRAO` | `60` | `src/components/settings/sla/SLARuleFormDialog.tsx` |
| `PRIDE_RED` | `'0 85% 55%'` | `src/components/settings/theme/presets.ts` |
| `PRIDE_ORANGE` | `'30 90% 55%'` | `src/components/settings/theme/presets.ts` |
| `PRIDE_YELLOW` | `'55 90% 50%'` | `src/components/settings/theme/presets.ts` |
| `PRIDE_GREEN` | `'130 70% 45%'` | `src/components/settings/theme/presets.ts` |
| `PRIDE_BLUE` | `'210 80% 55%'` | `src/components/settings/theme/presets.ts` |
| `PRIDE_PURPLE` | `'280 80% 58%'` | `src/components/settings/theme/presets.ts` |
| `PRIDE_PINK` | `'330 85% 52%'` | `src/components/settings/theme/presets.ts` |
| `NO_DATA_LABEL` | `'sem dados ainda'` | `src/components/talkx/TalkXAudienceFilters.tsx` |
| `ANY_VALUE` | `'all'` | `src/components/talkx/TalkXAudienceFilters.tsx` |
| `INSIGHT_REPLY_GROWTH_MIN` | `30` | `src/components/talkx/TalkXCampaignRunning.tsx` |
| `NO_VALUE` | `'—'` | `src/components/talkx/TalkXCampaignWizard.tsx` |
| `CONTACT_ROW_ESTIMATE` | `56` | `src/components/talkx/TalkXContactSelector.tsx` |
| `CONTACT_OVERSCAN` | `6` | `src/components/talkx/TalkXContactSelector.tsx` |
| `FIELD` | `'h-9 text-xs bg-input/40 border-border/70'` | `src/components/talkx/TalkXInteractiveEditor.tsx` |
| `REFETCH` | `4000` | `src/components/talkx/TalkXLiveMonitor.tsx` |
| `ANY` | `'all'` | `src/components/talkx/TalkXOverview.tsx` |
| `OTHER_REASON` | `'__outro'` | `src/components/talkx/TalkXSuppression.tsx` |
| `ADD_CONTACT_LIST_LIMIT` | `50` | `src/components/talkx/TalkXSuppression.tsx` |
| `CONTACT_SEARCH_DEBOUNCE_MS` | `300` | `src/components/talkx/TalkXSuppression.tsx` |
| `PHONE_MIN_DIGITS` | `10` | `src/components/talkx/TalkXSuppression.tsx` |
| `PHONE_MAX_DIGITS` | `15` | `src/components/talkx/TalkXSuppression.tsx` |
| `ACTIVITY_RAIL_LIMIT` | `5` | `src/components/talkx/TalkXSuppression.tsx` |
| `ACTIVITY_HISTORY_PAGE_SIZE` | `20` | `src/components/talkx/TalkXSuppression.tsx` |
| `LOTE` | `100` | `src/components/talkx/TalkXSuppression.tsx` |
| `CONSULTA_PAINEL_LARGO` | `'(min-width: 1280px)'` | `src/components/talkx/TalkXTemplateEditor.tsx` |
| `REVIEW_STALE_DAYS` | `3` | `src/components/talkx/TalkXTemplates.tsx` |
| `FORECAST_MIN_CAMPAIGNS` | `5` | `src/components/talkx/TalkXWizardDelivery.tsx` |
| `FORECAST_MIN_SENT` | `100` | `src/components/talkx/TalkXWizardDelivery.tsx` |
| `FORECAST_WINDOW_DAYS` | `90` | `src/components/talkx/TalkXWizardDelivery.tsx` |
| `MAX_INTERACTIVE_BUTTONS` | `3` | `src/components/talkx/talkxInteractive.ts` |
| `MAX_BUTTON_LABEL` | `20` | `src/components/talkx/talkxInteractive.ts` |
| `MAX_POLL_QUESTION` | `255` | `src/components/talkx/talkxInteractive.ts` |
| `MIN_POLL_OPTIONS` | `2` | `src/components/talkx/talkxInteractive.ts` |
| `MAX_POLL_OPTIONS` | `12` | `src/components/talkx/talkxInteractive.ts` |
| `LIMITS_MIN_S` | `3` | `src/components/talkx/talkxLimits.ts` |
| `LIMITS_MAX_S` | `600` | `src/components/talkx/talkxLimits.ts` |
| `TEMPLATE_FILE_MAX_BYTES` | `2` | `src/components/talkx/talkxTemplateFile.ts` |
| `TEMPLATE_CONTENT_MAX` | `65536` | `src/components/talkx/talkxTemplateFile.ts` |
| `TEMPLATE_DESCRIPTION_MAX` | `4000` | `src/components/talkx/talkxTemplateFile.ts` |
| `TEMPLATE_TAGS_MAX` | `50` | `src/components/talkx/talkxTemplateFile.ts` |
| `TEMPLATE_TAG_MAX` | `64` | `src/components/talkx/talkxTemplateFile.ts` |
| `SUFIXO_COPIA` | `' (cópia)'` | `src/components/talkx/talkxTemplateFile.ts` |
| `TEMPLATE_FILE_MAX_ROWS` | `500` | `src/components/talkx/talkxTemplateFile.ts` |
| `SEP` | `';'` | `src/components/talkx/talkxTemplateFile.ts` |
| `UTF8_BOM` | `'﻿'` | `src/components/talkx/talkxTemplateFile.ts` |
| `TEMPLATE_TAB` | `'templates'` | `src/components/talkx/talkxTemplateRoute.ts` |
| `MESSAGE_LIMIT` | `4096` | `src/components/talkx/useCampaignEditor.ts` |
| `DEFAULT_SCHEDULE_TIMEZONE` | `'America/Sao_Paulo'` | `src/components/talkx/useCampaignEditor.ts` |
| `AUDIENCE_FILTER_DEBOUNCE_MS` | `350` | `src/components/talkx/useCampaignEditor.ts` |
| `AUDIENCE_PREVIEW_LIMIT` | `5000` | `src/components/talkx/useCampaignEditor.ts` |
| `TAG_FIELD` | `'tags'` | `src/components/talkx/useCampaignEditor.ts` |
| `ENVIO_NAO_ACEITO` | `'O envio não foi aceito. Tente novamente.'` | `src/components/talkx/useTalkXLifecycle.tsx` |
| `TALKX_MEDIA_BUCKET` | `'talkx-media'` | `src/components/talkx/useTalkXMediaUpload.ts` |
| `TALKX_MEDIA_MAX_BYTES` | `16` | `src/components/talkx/useTalkXMediaUpload.ts` |
| `VIEW_W` | `320` | `src/components/talkx/analytics/AnalyticsFunnel.tsx` |
| `STEP_H` | `34` | `src/components/talkx/analytics/AnalyticsFunnel.tsx` |
| `GAP` | `8` | `src/components/talkx/analytics/AnalyticsFunnel.tsx` |
| `FUNNEL_TITLE` | `'Entrega → Leitura → Resposta → Conversão'` | `src/components/talkx/analytics/AnalyticsFunnel.tsx` |
| `HELP_GUIDES_SLUG` | `'guias'` | `src/components/talkx/help/talkxHelpIndex.ts` |
| `HELP_ALL_TOPICS` | `'all'` | `src/components/talkx/help/talkxHelpIndex.ts` |
| `HELP_WORDS_PER_MINUTE` | `200` | `src/components/talkx/help/talkxHelpIndex.ts` |
| `HELP_SCREEN` | `'help'` | `src/components/talkx/help/talkxHelpRoute.ts` |
| `TALKX_TOP_TOPICS_DAYS` | `90` | `src/components/talkx/help/talkxTopTopics.ts` |
| `TALKX_TOP_TOPICS_MIN_VIEWS` | `30` | `src/components/talkx/help/talkxTopTopics.ts` |
| `LIMIT` | `5` | `src/components/talkx/kit/ActiveCampaignIndicator.tsx` |
| `PREVIEW_DEFAULT_TIMEZONE` | `"America/Sao_Paulo"` | `src/components/talkx/kit/personalize.ts` |
| `CODIGO_SEM_PERMISSAO` | `'42501'` | `src/components/talkx/kit/states.tsx` |
| `DEFAULT_TIMEZONE` | `'America/Sao_Paulo'` | `src/components/talkx/report/TalkXCampaignReport.tsx` |
| `KPI_SERIES_BARS` | `12` | `src/components/talkx/report/TalkXCampaignReport.tsx` |
| `REPORT_SAMPLE_LIMIT` | `20` | `src/components/talkx/report/talkxReportData.ts` |
| `OVERLAP_PICK_MAX` | `3` | `src/components/talkx/segments/SegmentAudienceTabs.tsx` |
| `BAR_HEIGHT_PX` | `28` | `src/components/talkx/segments/SegmentCountTrendBlock.tsx` |
| `HISTORY_LIMIT` | `50` | `src/components/talkx/segments/segmentBuilderReducer.ts` |
| `COALESCE_MS` | `800` | `src/components/talkx/segments/segmentBuilderReducer.ts` |
| `SEGMENT_DESCRIPTION_MAX` | `160` | `src/components/talkx/segments/segmentValidation.ts` |
| `GAUGE_RADIUS` | `34` | `src/components/talkx/suppression/ProtectionGauge.tsx` |
| `GAUGE_CIRCUMFERENCE` | `2` | `src/components/talkx/suppression/ProtectionGauge.tsx` |
| `PROBLEMAS_VISIVEIS` | `5` | `src/components/talkx/suppression/SuppressionImportDialog.tsx` |
| `SUPPRESSION_FILE_MAX_BYTES` | `2` | `src/components/talkx/suppression/talkxSuppressionFile.ts` |
| `SUPPRESSION_FILE_MAX_ROWS` | `500` | `src/components/talkx/suppression/talkxSuppressionFile.ts` |
| `SUPPRESSION_PHONE_MIN_DIGITS` | `10` | `src/components/talkx/suppression/talkxSuppressionFile.ts` |
| `SUPPRESSION_PHONE_MAX_DIGITS` | `15` | `src/components/talkx/suppression/talkxSuppressionFile.ts` |
| `NOTA` | `'text-2xs text-foreground-secondary'` | `src/components/talkx/tracking/TalkXAbTestResults.tsx` |
| `TODOS` | `'all'` | `src/components/talkx/tracking/TalkXCampaignPausedOverview.tsx` |
| `BATCH_LIMIT` | `100` | `src/components/talkx/tracking/TalkXCrmLinkBatchCard.tsx` |
| `SPARK_POINTS` | `7` | `src/components/talkx/tracking/TalkXLiveKpiRow.tsx` |
| `MAX_DAY_OPTIONS` | `31` | `src/components/talkx/tracking/TalkXMonitorHeader.tsx` |
| `TALKX_CRON_INTERVALO_SEGUNDOS` | `60` | `src/components/talkx/tracking/talkxCronRuns.ts` |
| `DATA_JOB_GRACE_CYCLES` | `2` | `src/components/talkx/tracking/talkxDataJobs.ts` |
| `TALKX_STALL_MIN_MS` | `180` | `src/components/talkx/tracking/talkxHealth.ts` |
| `TALKX_RATE_WINDOW_MIN` | `5` | `src/components/talkx/tracking/talkxHealth.ts` |
| `RAIO` | `46` | `src/components/talkx/tracking/talkxProgressRing.ts` |
| `CIRCUNFERENCIA` | `2` | `src/components/talkx/tracking/talkxProgressRing.ts` |
| `TALKX_SCHEDULE_DEFAULT_TZ` | `'America/Sao_Paulo'` | `src/components/talkx/tracking/talkxScheduleTab.ts` |
| … +945 linhas — lista completa em `context.json` | | |

### H.2 Prazos, expirações e janelas de tempo

| Trecho | Arquivo |
|---|---|
| `SET available_at = now() + interval '4 seconds',` | `analise-prs/resgate-261118-lote2/supabase/migrations/20261016193300_copilot_tick_trigger.sql` |
| `now() + interval '4 seconds',` | `analise-prs/resgate-261118-lote2/supabase/migrations/20261016193300_copilot_tick_trigger.sql` |
| `AND expires_at <= now() + interval '5 minutes'` | `analise-prs/resgate-261118-lote2/supabase/migrations/20261016193400_copilot_presence.sql` |
| `ON CONFLICT (session_id, profile_id) DO UPDATE SET expires_at = now() + interval '90 seconds';` | `analise-prs/resgate-261118-lote2/supabase/migrations/20261016193400_copilot_presence.sql` |
| `VALUES (p_session_id, v_profile_id, now() + interval '90 seconds')` | `analise-prs/resgate-261118-lote2/supabase/migrations/20261016193400_copilot_presence.sql` |
| `expires_at timestamptz NOT NULL DEFAULT now() + interval '90 seconds',` | `analise-prs/resgate-261118-lote2/supabase/migrations/20261016193400_copilot_presence.sql` |
| `now() + interval '4 seconds',` | `analise-prs/resgate-261118-lote2/supabase/migrations/20261030200000_copilot_live_motor.sql` |
| `WHERE created_at < now() - interval '30 days'` | `analise-prs/resgate-regra8-261118/supabase/migrations/20261016193500_copilot_retention.sql` |
| `WHERE created_at < now() - interval '90 days';` | `analise-prs/resgate-regra8-261118/supabase/migrations/20261016193500_copilot_retention.sql` |
| `WHERE f.created_at < now() - interval '30 days'` | `analise-prs/resgate-regra8-261118/supabase/migrations/20261016193500_copilot_retention.sql` |
| `WHERE i.created_at < now() - interval '90 days'` | `analise-prs/resgate-regra8-261118/supabase/migrations/20261016193500_copilot_retention.sql` |
| `staleTime: 10 * 60 * 1000,` | `src/components/admin/AdminCRMDashboard.tsx` |
| `staleTime: 15 * 60 * 1000,` | `src/components/admin/AdminCRMDashboard.tsx` |
| `staleTime: 5 * 60 * 1000,` | `src/components/admin/AdminCRMDashboard.tsx` |
| `: 6 * 60 * 60_000;` | `src/components/admin/telemetry/TelemetryCharts.tsx` |
| `const permTimeout = setTimeout(() => { if (hasPermission === null) { log.warn('[ProtectedRoute] Permission check timed out'); setHasPermission(false); } }, 5000 …` | `src/components/auth/ProtectedRoute.tsx` |
| `const timer = setTimeout(() => setSaidaLiberada(true), 5000);` | `src/components/auth/ProtectedRoute.tsx` |
| `return Date.now() - new Date(lastSyncAt).getTime() < 24 * 60 * 60 * 1000;` | `src/components/catalog/ExternalProductManagement.tsx` |
| `const accountAgeDays = Math.max(1, (now - created) / (1000 * 60 * 60 * 24));` | `src/components/contacts/ContactEngagementScore.tsx` |
| `const daysSinceLastMsg = lastMsg ? (now - lastMsg) / (1000 * 60 * 60 * 24) : 999;` | `src/components/contacts/ContactEngagementScore.tsx` |
| `setTimeout(() => setCopied(false), 2000);` | `src/components/copilot/QuoteDraftCard.tsx` |
| `staleTime: 10 * 60 * 1000,` | `src/components/crm360/CRM360StatsCards.tsx` |
| `staleTime: 5 * 60 * 1000,` | `src/components/dashboard/ActivityHeatmap.tsx` |
| `const p_from = new Date(p_to.getTime() - 30 * 24 * 60 * 60 * 1000);` | `src/components/dashboard/ConversationHeatmap.tsx` |
| `staleTime: 5 * 60 * 1000,` | `src/components/dashboard/ConversationHeatmap.tsx` |
| `const timer = setTimeout(() => { setShow(false); onComplete?.(); }, 3500);` | `src/components/effects/Confetti.tsx` |
| `setTimeout(() => setMatrixMode(false), 8000);` | `src/components/effects/EasterEggs.tsx` |
| `setTimeout(() => setPartyMode(false), 10000);` | `src/components/effects/EasterEggs.tsx` |
| `setTimeout(() => { document.body.classList.remove('disco-mode'); }, 8000);` | `src/components/effects/EasterEggs.tsx` |
| `setTimeout(() => { document.body.classList.remove('rainbow-mode'); }, 5000);` | `src/components/effects/EasterEggs.tsx` |
| `return new Date(earnedAt) > new Date(Date.now() - 60 * 60 * 1000);` | `src/components/gamification/AchievementsStats.tsx` |
| `setTimeout(() => { if (currentQuestion < QUIZ_QUESTIONS.length - 1) { setCurrentQuestion(c => c + 1); setAnswered(null); } else { setShowResult(true); onComplet …` | `src/components/gamification/MiniGameDialogs.tsx` |
| `destaqueTimerRef.current = setTimeout(() => { destaqueTimerRef.current = null; setDeliveryFocusId(null); }, 1200);` | `src/components/inbox/ChatPanel.tsx` |
| `const [date, setDate] = useState(format(addDays(new Date(), 1), 'yyyy-MM-dd'));` | `src/components/inbox/ScheduleMessageDialog.tsx` |
| `{ label: 'Amanhã 14h', getDate: () => setMinutes(setHours(addDays(new Date(), 1), 14), 0) },` | `src/components/inbox/ScheduleMessageDialog.tsx` |
| `{ label: 'Amanhã 9h', getDate: () => setMinutes(setHours(addDays(new Date(), 1), 9), 0) },` | `src/components/inbox/ScheduleMessageDialog.tsx` |
| `{ label: 'Em 1 semana', getDate: () => setMinutes(setHours(addDays(new Date(), 7), 9), 0) },` | `src/components/inbox/ScheduleMessageDialog.tsx` |
| `{ label: 'Em 2 dias', getDate: () => setMinutes(setHours(addDays(new Date(), 2), 9), 0) },` | `src/components/inbox/ScheduleMessageDialog.tsx` |
| `enviadoTimerRef.current = window.setTimeout(() => { if (isMountedRef.current) setEnviadoOk(false); }, 1500);` | `src/components/inbox/WhisperMode.tsx` |
| `// Fecha SÓ quando tudo passou (antes o setTimeout(handleClose, 1000) descartava` | `src/components/inbox/useFileUploadLogic.ts` |
| `case '30days': return subMonths(now, 1);` | `src/components/inbox/useGlobalSearchData.ts` |
| `case '7days': return subDays(now, 7);` | `src/components/inbox/useGlobalSearchData.ts` |
| `case '90days': return subMonths(now, 3);` | `src/components/inbox/useGlobalSearchData.ts` |
| `setTimeout(() => setCopied(false), 2000);` | `src/components/inbox/ai-tools/AIResponseCard.tsx` |
| `const DAY_MS = 24 * 60 * 60 * 1000;` | `src/components/inbox/ai-tools/PeriodFilterSelector.tsx` |
| `const SESSION_GAP_MS = 4 * 60 * 60 * 1000;` | `src/components/inbox/ai-tools/PeriodFilterSelector.tsx` |
| `const DAY_MS = 24 * 60 * 60 * 1000;` | `src/components/inbox/ai-tools/periodCutoff.ts` |
| `{ label: 'Em 1 hora', at: () => new Date(Date.now() + 60 * 60 * 1000) },` | `src/components/inbox/chat/MessageActionMenuItems.tsx` |
| `export const PRESENCE_ONLINE_WINDOW_MS = 2 * 60 * 1000;` | `src/components/inbox/chat/contactPresence.ts` |
| `{ enableHighAccuracy: true, timeout: 10000 }` | `src/components/inbox/location-picker/useLocationPicker.ts` |
| `const timer = setTimeout(() => setShowCelebration(false), 2000);` | `src/components/leaderboard/LeaderboardHelpers.tsx` |
| `setTimeout(() => setCopied(false), 2000);` | `src/components/mfa/MFABackupCodes.tsx` |
| `'12h': 12 * 60 * 60 * 1000,` | `src/components/monitoring/hooks/types.ts` |
| `'1h': 60 * 60 * 1000,` | `src/components/monitoring/hooks/types.ts` |
| `'24h': 24 * 60 * 60 * 1000,` | `src/components/monitoring/hooks/types.ts` |
| `'6h': 6 * 60 * 60 * 1000,` | `src/components/monitoring/hooks/types.ts` |
| `'7d': 7 * 24 * 60 * 60 * 1000,` | `src/components/monitoring/hooks/types.ts` |
| `export const AVAILABILITY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;` | `src/components/monitoring/hooks/types.ts` |
| `export const SLA_WINDOW_MS = 24 * 60 * 60 * 1000;` | `src/components/monitoring/hooks/types.ts` |
| `await new Promise(r => setTimeout(r, 1000));` | `src/components/monitoring/hooks/useMonitoringActions.ts` |
| `const HOUR_MS = 60 * 60 * 1000;` | `src/components/monitoring/hooks/useMonitoringData.ts` |
| `setTimeout(() => setIsTestingSound(false), 1000);` | `src/components/notifications/NotificationSettingsPanel.tsx` |
| `setTimeout(() => setIsTesting(false), 1000);` | `src/components/notifications/NotificationTypeCards.tsx` |
| `const timer = setTimeout(() => setIsExpanded(false), 8000);` | `src/components/onboarding/OnboardingChecklist.tsx` |
| `const [dateRange, setDateRange] = useState(() => ({ from: subDays(new Date(), 6), to: new Date() }));` | `src/components/queues/QueueCharts.tsx` |
| `const from = subDays(now, 6);` | `src/components/queues/QueuesComparisonDashboard.tsx` |
| `const p_from = new Date(p_to.getTime() - Number.parseInt(period, 10) * 24 * 60 * 60 * 1000);` | `src/components/reports/ConversationHeatmap.tsx` |
| `staleTime: 5 * 60 * 1000,` | `src/components/reports/ConversationHeatmap.tsx` |
| `const since = subDays(new Date(), 28);` | `src/components/reports/DemandForecast.tsx` |
| `currentStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);` | `src/components/reports/PeriodComparison.tsx` |
| `currentStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);` | `src/components/reports/PeriodComparison.tsx` |
| `previousStart = new Date(previousEnd.getTime() - 30 * 24 * 60 * 60 * 1000);` | `src/components/reports/PeriodComparison.tsx` |
| `previousStart = new Date(previousEnd.getTime() - 7 * 24 * 60 * 60 * 1000);` | `src/components/reports/PeriodComparison.tsx` |
| `onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}` | `src/components/schedule/ScheduleCalendarView.tsx` |
| `onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}` | `src/components/schedule/ScheduleCalendarView.tsx` |
| `const DISMISS_TTL_MS = 24 * 60 * 60 * 1000;` | `src/components/security/MfaAdminNudge.tsx` |
| `setTimeout(() => setSaved(null), 2000);` | `src/components/talkx/TalkXSettings.tsx` |
| `return new Date(now + Number(choice) * 24 * 60 * 60 * 1000).toISOString();` | `src/components/talkx/TalkXSuppression.tsx` |
| `setTimeout(() => el.classList.remove('animate-pulse-subtle'), 2000);` | `src/components/team-chat/TeamMessageItem.tsx` |
| `setTimeout(() => setCopiedId(null), 2000);` | `src/components/team-chat/department-management/DepartmentInvitesView.tsx` |
| `wasOfflineTimerRef.current = setTimeout(() => { wasOfflineTimerRef.current = null; setWasOffline(false); }, 3000);` | `src/components/ui/offline-indicator.tsx` |
| `const t4 = setTimeout(() => setProgress(90), 1500);` | `src/components/ui/route-loading-bar.tsx` |
| `indicatorTimerRef.current = window.setTimeout(() => { indicatorTimerRef.current = null; setShowIndicator(false); }, 3000);` | `src/components/ui/skip-link.tsx` |
| `const timer = setTimeout(() => setRestored(false), 4000);` | `src/components/ui/supabase-connectivity-banner.tsx` |
| `const DAY_MS = 24 * 60 * 60 * 1000;` | `src/hooks/agents/useAgentRecentSends.ts` |
| `const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();` | `src/hooks/analytics/useAIStats.ts` |
| `case '1h': return subHours(agora, 1);` | `src/hooks/analytics/useAIUsageDashboard.ts` |
| `case '24h': return subDays(agora, 1);` | `src/hooks/analytics/useAIUsageDashboard.ts` |
| `case '30d': return subDays(agora, 30);` | `src/hooks/analytics/useAIUsageDashboard.ts` |
| `case '6h': return subHours(agora, 6);` | `src/hooks/analytics/useAIUsageDashboard.ts` |
| `case '7d': return subDays(agora, 7);` | `src/hooks/analytics/useAIUsageDashboard.ts` |
| `export function useIdleCallback(callback: () => void, timeout = 1000) {` | `src/hooks/analytics/usePerformanceOptimizations.ts` |
| `const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();` | `src/hooks/analytics/usePerformanceSnapshots.ts` |
| `const since = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();` | `src/hooks/analytics/usePerformanceSnapshots.ts` |
| `export const QUEUE_GOAL_ALERTS_INTERVAL_MS = 5 * 60 * 1000;` | `src/hooks/analytics/useQueueGoalAlerts.ts` |
| `const JANELA_HORA_MS = 60 * 60 * 1000;` | `src/hooks/analytics/useRealtimeDashboard.ts` |
| `const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);` | `src/hooks/analytics/useRealtimeDashboard.ts` |
| `const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);` | `src/hooks/analytics/useRealtimeDashboard.ts` |
| `useVisiblePolling(fetchInitialData, 5 * 60 * 1000);` | `src/hooks/analytics/useRealtimeDashboard.ts` |
| `'24h': () => subHours(new Date(), 24),` | `src/hooks/analytics/useRecentAnalyses.ts` |
| `'30d': () => subDays(new Date(), 30),` | `src/hooks/analytics/useRecentAnalyses.ts` |
| `'7d': () => subDays(new Date(), 7),` | `src/hooks/analytics/useRecentAnalyses.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/analytics/useSentimentTrend.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/auth/useMFA.ts` |
| `const since = new Date(windowEnd.getTime() - days * 24 * 60 * 60 * 1000);` | `src/hooks/business/useAbandonmentRate.ts` |
| `export const SESSION_SILENCE_MS = 4 * 60 * 60 * 1000;` | `src/hooks/business/useAbandonmentRate.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/business/useDemandPrediction.ts` |
| `const dayEnd = nextBucket ? startOfDay(nextBucket) : addDays(startOfDay(range.to), 1);` | `src/hooks/business/useQueueAnalytics.ts` |
| `* Antes, `nextweek` era `addDays(now, 7 - now.getDay() + 1)` + `setHours(9)`,` | `src/hooks/chat/snoozeDurations.ts` |
| `return addHours(now, 1);` | `src/hooks/chat/snoozeDurations.ts` |
| `return addHours(now, 3);` | `src/hooks/chat/snoozeDurations.ts` |
| `const GAP_MS = 4 * 60 * 60 * 1000; // 4 hours` | `src/hooks/chat/useChatSearch.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/chat/useContactMedia.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/chat/useMediaSenderProfiles.ts` |
| `gcTime: 10 * 60 * 1000,` | `src/hooks/chat/useMessageReactions.ts` |
| `gcTime: 5 * 60 * 1000,` | `src/hooks/chat/useMessageReactions.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/chat/useMessageReactions.ts` |
| `const hoursSinceLastMsg = (now - new Date(lastMsg.created_at).getTime()) / (1000 * 60 * 60);` | `src/hooks/chat/useNextBestAction.ts` |
| `contactTypingTimeoutRef.current = setTimeout(() => { setIsContactTyping(false); }, 5000);` | `src/hooks/chat/useTypingPresence.ts` |
| `typingTimeoutRef.current = setTimeout(() => { setTyping(false); }, 3000);` | `src/hooks/chat/useTypingPresence.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/chat/journey/useJourneyActors.ts` |
| `setTimeout(resolve, 3000);` | `src/hooks/communication/useAudioMemes.ts` |
| `const SIGNED_URL_REFRESH_AFTER_MS = 50 * 60 * 1000;` | `src/hooks/communication/useAudioPlayer.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/contacts/useContactsStatsSeries.ts` |
| `avgTimeInStageMs: 1000 * 60 * 60 * 26,` | `src/hooks/copilot/radarMockData.ts` |
| `avgTimeInStageMs: 1000 * 60 * 60 * 40,` | `src/hooks/copilot/radarMockData.ts` |
| `detectedAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),` | `src/hooks/copilot/radarMockData.ts` |
| `detectedAt: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),` | `src/hooks/copilot/radarMockData.ts` |
| `detectedAt: new Date(Date.now() - 1000 * 60 * 60 * 52).toISOString(),` | `src/hooks/copilot/radarMockData.ts` |
| `detectedAt: new Date(Date.now() - 1000 * 60 * 60 * 74).toISOString(),` | `src/hooks/copilot/radarMockData.ts` |
| `update({ dndConversationId: null, dndUntil: now + 30 * 60 * 1000 });` | `src/hooks/copilot/useRadarPanel.ts` |
| `const cutoff = Date.now() - 5 * 60 * 1000;` | `src/hooks/copilot/useWhisperChannel.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/crm/useAgentsLite.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/crm/useCRMAdminAccess.ts` |
| `gcTime: 15 * 60 * 1000,` | `src/hooks/crm/useEmailContactContext.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/crm/useEmailContactContext.ts` |
| `gcTime: 1000 * 60 * 60,` | `src/hooks/crm/useExternalCargos.ts` |
| `gcTime: 1000 * 60 * 60,` | `src/hooks/crm/useExternalEmpresas.ts` |
| `const since = subHours(new Date(), 24).toISOString();` | `src/hooks/dashboard/useRecentConversationEvents.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/dashboard/useSentimentTrend.ts` |
| `const AMBIGUOUS_THRESHOLD_MS = 2 * 60 * 1000;` | `src/hooks/delivery/useUnconfirmedMessages.ts` |
| `export const BROADCAST_ACTION_TTL_MS = 2 * 60 * 1000;` | `src/hooks/groups/actions.ts` |
| `setTimeout(() => setCopiedIdx(null), 2000);` | `src/hooks/inbox/useObjectionDetector.ts` |
| `const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();` | `src/hooks/integrations/useCatalogRecentSends.ts` |
| `const dayMs = 24 * 60 * 60 * 1000;` | `src/hooks/integrations/useCatalogSendCounts.ts` |
| `refetchInterval: 5 * 60 * 1000,` | `src/hooks/integrations/useCatalogSendCounts.ts` |
| `gcTime: 10 * 60 * 1000,` | `src/hooks/integrations/useExternalCatalog.ts` |
| `gcTime: 30 * 60 * 1000,` | `src/hooks/integrations/useExternalCatalog.ts` |
| `staleTime: 10 * 60 * 1000,` | `src/hooks/integrations/useExternalCatalog.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/integrations/useExternalCatalog.ts` |
| `const { table, select, filters, order, limit = 50, offset = 0, countMode, enabled = true, staleTime = 5 * 60 * 1000 } = options;` | `src/hooks/integrations/useExternalDB.ts` |
| `staleTime: 2 * 60 * 1000,` | `src/hooks/integrations/useExternalDB.ts` |
| `staleTime: options.staleTime ?? 10 * 60 * 1000,` | `src/hooks/integrations/useExternalDB.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/integrations/useMultiplixAudience.ts` |
| `gcTime: 60 * 60 * 1000,` | `src/hooks/integrations/useTalkXInsights.ts` |
| `staleTime: 60 * 60 * 1000,` | `src/hooks/integrations/useTalkXInsights.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/integrations/useTalkXServerInsights.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/integrations/useTalkXSettings.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/integrations/useTalkXSuppressionReasons.ts` |
| `const HORA = 60 * 60 * 1000;` | `src/hooks/security/useAuditLogDashboard.ts` |
| `return new Date(agora - period * 24 * 60 * 60 * 1000).toISOString();` | `src/hooks/security/useContactAuditTrail.ts` |
| `const desde = new Date(Date.now() - DIAS_DA_JANELA * 24 * 60 * 60 * 1000).toISOString();` | `src/hooks/settings/useAIProviderCredentialAlert.ts` |
| `refetchInterval: 5 * 60 * 1000,` | `src/hooks/settings/useAIProviderCredentialAlert.ts` |
| `export const SLA_ALERT_DEDUPE_TTL_MS = 24 * 60 * 60 * 1000;` | `src/hooks/sla/useSLANotifications.ts` |
| `const HEARTBEAT_DEGRADADO_MS = 60 * 60 * 1000;` | `src/hooks/system/useDiagnosticsData.ts` |
| `const HEARTBEAT_SAUDAVEL_MS = 15 * 60 * 1000;` | `src/hooks/system/useDiagnosticsData.ts` |
| `const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();` | `src/hooks/system/useDiagnosticsData.ts` |
| `const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();` | `src/hooks/system/useDiagnosticsData.ts` |
| `refetchInterval: 5 * 60 * 1000,` | `src/hooks/system/useFeatureFlag.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/hooks/system/useFeatureFlag.ts` |
| `gcTime: 10 * 60 * 1000,` | `src/hooks/system/useGlobalSettings.ts` |
| `staleTime: 5 * 60 * 1000, // 5 min — deduplica entre todos os consumidores` | `src/hooks/system/useGlobalSettings.ts` |
| `const scheduleIdle = useCallback((work: () => void, timeout = 5000) => {` | `src/hooks/system/useIdleCallback.ts` |
| `const { timeout = 2000, enabled = true } = options;` | `src/hooks/system/useIdleCallback.ts` |
| `gcTime: 10 * 60 * 1000,` | `src/hooks/system/useNotificationSettings.ts` |
| `staleTime: 5 * 60 * 1000, // 5 min — deduplicate across all consumers` | `src/hooks/system/useNotificationSettings.ts` |
| `cacheDuration = 5 * 60 * 1000, // 5 minutes` | `src/hooks/system/useResourcePrefetch.ts` |
| `timeoutId = setTimeout(prefetchAll, 1000);` | `src/hooks/system/useResourcePrefetch.ts` |
| `const brt = new Date(agora.getTime() - 3 * 60 * 60 * 1000);` | `src/hooks/system/useSearchboxUsage.ts` |
| `const desde = new Date(agora.getTime() - 3 * 60 * 60 * 1000 - 30 * 24 * 60 * 60 * 1000);` | `src/hooks/system/useSearchboxUsage.ts` |
| `const MARGEM_JANELA_MS = 10 * 60 * 1000;` | `src/hooks/system/useSendMetrics.ts` |
| `return new Date(agora - horas * 60 * 60 * 1000 + MARGEM_JANELA_MS).toISOString();` | `src/hooks/system/useSendMetrics.ts` |
| `const FAILURE_WINDOW_MS = 24 * 60 * 60 * 1000;` | `src/hooks/system/useSystemHealthSignals.ts` |
| `const STALL_WINDOW_MS = 5 * 60 * 1000;` | `src/hooks/system/useSystemHealthSignals.ts` |
| `inactivity_timeout: 30,` | `src/hooks/system/useUserSettings.ts` |
| `const since = new Date(Date.now() - 30 * 60 * 1000).toISOString();` | `src/hooks/team-chat/useTeamPerformance.ts` |
| `const timeout = setTimeout(() => controller.abort(), 15000);` | `src/hooks/voice/processTranscript.ts` |
| `export const AUDIO_STATE_TTL_MS = 30 * 60 * 1000;` | `src/lib/audioPlayerState.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/lib/configuracoesDoUsuario.ts` |
| `const CHECK_INTERVAL_MS = 10 * 60 * 1000;` | `src/lib/deployment-update.ts` |
| `const DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;` | `src/lib/emailDraftSession.ts` |
| `setTimeout(() => resolve(load()), 1000 * attempt)` | `src/lib/lazyWithRetry.ts` |
| `const POLL_INTERVAL_MS = 5 * 60 * 1000;` | `src/lib/mapboxCostGuard.ts` |
| `const VALIDADE_MS = 10 * 60 * 1000;` | `src/lib/rascunhoExterno.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/lib/sessaoDoUsuario.ts` |
| `const STALLED_AFTER_MS = 2 * 60 * 60 * 1000;` | `src/lib/assistant/dailyBrief.ts` |
| `export const MESSAGE_GROUP_WINDOW_MS = 10 * 60 * 1000;` | `src/lib/journey/mappers.ts` |
| `const DIA_MS = 24 * 60 * 60 * 1000;` | `src/lib/journey/periodRange.ts` |
| `const threshold = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();` | `src/pages/AdminTelemetriaPage.tsx` |
| `const t = setTimeout(() => setNotifReady(true), 2000);` | `src/pages/Index.tsx` |
| `const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);` | `src/pages/ResetPassword.tsx` |
| `const timer = setTimeout(() => { if (statusRef.current === 'loading') { statusRef.current = 'error'; setStatus('error'); setErrorMessage('Tempo esgotado. Tente …` | `src/pages/SSOCallback.tsx` |
| `setTimeout(() => navigate(destinoPosLogin), 1500);` | `src/pages/SSOCallback.tsx` |
| `return { start: start.toISOString(), end: addDays(start, 1).toISOString() };` | `src/pages/queue-details/queueMetrics.ts` |
| `setTimeout(() => setErrorKey(prev => prev + 1), 2000 * retryCountRef.current);` | `src/providers/AppProviders.tsx` |
| `const DAY_MS = 24 * 60 * 60 * 1000;` | `src/services/contact.service.ts` |
| `export const PENDING_ACTION_TTL_MS = 2 * 60 * 1000;` | `src/services/outbound-message.service.ts` |
| `if (!options?.requireInteraction) { setTimeout(() => notification.close(), 5000); }` | `src/utils/notificationSounds.ts` |
| `const DAY_MS = 24 * 60 * 60 * 1000;` | `supabase/functions/_shared/ai-conversation-pipeline.ts` |
| `const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();` | `supabase/functions/_shared/ai-guards.ts` |
| `const TOKEN_CACHE_TTL_MS = 5 * 60 * 1000;` | `supabase/functions/_shared/evolution-instance-token.ts` |
| `const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();` | `supabase/functions/_shared/evolution-webhook-messages.ts` |
| `if (Date.now() < new Date(account.token_expires_at).getTime() - 5 * 60 * 1000) return storedTokens.access_token;` | `supabase/functions/_shared/gmail-helpers.ts` |
| `const JWKS_CACHE_TTL_MS = 15 * 60 * 1000;` | `supabase/functions/_shared/hmac-validation.ts` |
| `const day = new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);` | `supabase/functions/_shared/media-not-stored.ts` |
| `const DAY_MS = 24 * 60 * 60 * 1000;` | `supabase/functions/ai-churn-analysis/churn-risk.ts` |
| `const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();` | `supabase/functions/batch-fetch-avatars/index.ts` |
| `if (i + 5 < contacts.length) await new Promise(r => setTimeout(r, 1000));` | `supabase/functions/batch-fetch-avatars/index.ts` |
| `const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();` | `supabase/functions/cleanup-rate-limit-logs/index.ts` |
| `const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();` | `supabase/functions/cleanup-rate-limit-logs/index.ts` |
| `const STALE_SESSION_MS = 6 * 60 * 60 * 1000;` | `supabase/functions/connection-health-check/index.ts` |
| `const WEBHOOK_SILENT_MS = 30 * 60 * 1000;` | `supabase/functions/connection-health-check/index.ts` |
| `export const LEVEL1_DEGRADED_MS = 30 * 60 * 1000;` | `supabase/functions/connection-health-check/index.ts` |
| `export const LEVEL1_DISCONNECTED_MS = 15 * 60 * 1000;` | `supabase/functions/connection-health-check/index.ts` |
| `export const LEVEL2_MS = 60 * 60 * 1000;` | `supabase/functions/connection-health-check/index.ts` |
| `expires_at: new Date(args.now.getTime() + 24 * 60 * 60 * 1000).toISOString(),` | `supabase/functions/detect-new-device/index.ts` |
| `await new Promise((r) => setTimeout(r, 2000));` | `supabase/functions/evolution-api/index.ts` |
| `const RETRY_SENDING_AFTER_MS = 5 * 60 * 1000;` | `supabase/functions/external-send-message/index.ts` |
| `const CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6h for hits` | `supabase/functions/fetch-link-preview/index.ts` |
| `const WINDOW_MS = 24 * 60 * 60 * 1000;` | `supabase/functions/metrics/index.ts` |
| `export const RECOVERY_COOLDOWN_MS = 10 * 60 * 1000;` | `supabase/functions/recover-message-media/index.ts` |
| `const CACHE_TTL_MS = 24 * 60 * 60 * 1000;` | `supabase/functions/talkx-ai/index.ts` |
| `const CONVERT_WINDOW_MS = 5 * 60 * 1000; // x-talkx-timestamp tolera ±5 min` | `supabase/functions/talkx-link/index.ts` |
| `const windowStart = new Date(Date.now() - 10 * 60 * 1000).toISOString();` | `supabase/functions/talkx-send/index.ts` |
| `options: { challenge, rpId, timeout: 60000, userVerification: 'required' },` | `supabase/functions/webauthn/index.ts` |
| `timeout: 60000, attestation: 'none', excludeCredentials,` | `supabase/functions/webauthn/index.ts` |
| `const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();` | `supabase/functions/webhook-diagnostic/index.ts` |
| `expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '5 minutes')` | `supabase/migrations/20251231115910_4da9c2d9-f6a8-4dc8-90ad-6efa0e1c9de0.sql` |
| `expires_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (now() + interval '24 hours'),` | `supabase/migrations/20251231123128_44dfe57a-e66d-4ffe-ad25-544966e4b9a3.sql` |
| `expires_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (now() + interval '5 minutes')` | `supabase/migrations/20251231124607_b7b9f19a-a6cf-43d2-9ddf-5f87f4a84244.sql` |
| `AND created_at > now() - interval '1 hour';` | `supabase/migrations/20260410105209_872755b9-b0b5-4338-a541-688258a70ae9.sql` |
| `AND attempt_time < now() - interval '15 minutes';` | `supabase/migrations/20260829080000_fix_guard_session_user.sql` |
| `AND m.created_at > now() - interval '30 days'` | `supabase/migrations/20260902100005_e24_backfill_assigned_to_active_contacts.sql` |
| `first_response_breached = v_now > first_message_at + interval '5 minutes'` | `supabase/migrations/20260903120000_register_first_response.sql` |
| `v_now > v_first_message_at + interval '5 minutes'` | `supabase/migrations/20260903120000_register_first_response.sql` |
| `first_response_breached = v_now > first_message_at + interval '5 minutes'` | `supabase/migrations/20260903160000_harden_mark_first_response.sql` |
| `v_now > v_first_message_at + interval '5 minutes'` | `supabase/migrations/20260903160000_harden_mark_first_response.sql` |
| `p_responded_at > v_first_message_at + interval '5 minutes'` | `supabase/migrations/20260903225000_sla_first_response_v2.sql` |
| `p_responded_at > v_first_message_at + interval '5 minutes'` | `supabase/migrations/20260903233000_sla_base_only_valid_messages.sql` |
| `SELECT cron.schedule('cleanup-edge-rate-limits', '15 4 * * *', $cron$DELETE FROM public.edge_rate_limits WHERE updated_at < now() - interval '1 day'$cron$);` | `supabase/migrations/20260905020000_edge_rate_limits.sql` |
| `SELECT cron.schedule('cleanup-edge-rate-limits', '*/15 * * * *', $cron$DELETE FROM public.edge_rate_limits WHERE updated_at < now() - interval '1 hour'$cron$);` | `supabase/migrations/20260905070000_ingest_lock_feature_flags_audit_rate_limit_cleanup.sql` |
| `OR (q.status = 'processing' AND q.locked_at < now() - interval '5 minutes')` | `supabase/migrations/20260908180000_crm_contact_links_and_sync_outbox.sql` |
| `OR (status = 'processing' AND locked_at < now() - interval '5 minutes')` | `supabase/migrations/20260908180000_crm_contact_links_and_sync_outbox.sql` |
| `WHERE status = 'succeeded' AND completed_at >= now() - interval '24 hours'` | `supabase/migrations/20260908180000_crm_contact_links_and_sync_outbox.sql` |
| `AND locked_at < now() - interval '5 minutes'` | `supabase/migrations/20260908220000_harden_crm_sync_outbox_leases.sql` |
| `OR (q.status = 'processing' AND q.locked_at < now() - interval '5 minutes')` | `supabase/migrations/20260908220000_harden_crm_sync_outbox_leases.sql` |
| `OR (status = 'processing' AND locked_at < now() - interval '5 minutes')` | `supabase/migrations/20260908220000_harden_crm_sync_outbox_leases.sql` |
| `WHERE status = 'succeeded' AND completed_at >= now() - interval '24 hours'` | `supabase/migrations/20260908220000_harden_crm_sync_outbox_leases.sql` |
| `AND locked_at < now() - interval '5 minutes'` | `supabase/migrations/20260909120000_validate_crm_outbox_acl_and_atomic_merge.sql` |
| `WHERE status = 'processing' AND locked_at < now() - interval '5 minutes'` | `supabase/migrations/20260909120000_validate_crm_outbox_acl_and_atomic_merge.sql` |
| `v_cutoff timestamptz := now() - interval '90 days';` | `supabase/migrations/20260916150000_talkx_e89_benchmarks.sql` |
| `v_cutoff timestamptz := now() - interval '90 days';` | `supabase/migrations/20260916220000_fix_talkx_benchmarks_anon_grant_and_e90_execute.sql` |
| `AND updated_at < now() - interval '90 seconds';` | `supabase/migrations/20260925100542_agent_presence_server_ttl.sql` |
| `ELSE (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') - interval '6 days') AT TIME ZONE 'America/Sao_Paulo'` | `supabase/migrations/20260926112500_dashboard_leaderboard_rpc.sql` |
| `WHEN 'month' THEN (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') - interval '29 days') AT TIME ZONE 'America/Sao_Paulo'` | `supabase/migrations/20260926112500_dashboard_leaderboard_rpc.sql` |
| `p_since timestamptz DEFAULT now() - interval '1 day',` | `supabase/migrations/20260927120000_dashboard_kpi_p_since_default_null_guard.sql` |
| `IF v_dispatch.status = 'sending' AND v_dispatch.updated_at > now() - interval '3 minutes' THEN` | `supabase/migrations/20260927600000_fix_multiplix_dispatch_start_sending.sql` |
| `CREATE OR REPLACE FUNCTION public.team_messages_edit_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$ BEGIN IF OLD.send …` | `supabase/migrations/20260929180000_team_chat_e28_edit_guard_trigger.sql` |
| `ALTER TABLE public.team_conversation_members ADD CONSTRAINT team_conv_members_last_read_at_check CHECK (last_read_at IS NULL OR last_read_at <= now() + interval …` | `supabase/migrations/20260929210000_team_chat_e31_conversation_members_constraints.sql` |
| `IF v_dispatch.status = 'sending' AND v_dispatch.updated_at > now() - interval '3 minutes' THEN` | `supabase/migrations/20260929600000_multiplix_send_engine_fixes.sql` |
| `date_trunc('day', p_to) - interval '1 day',` | `supabase/migrations/20260930670000_talkx_v16_time_series_sent_delivered.sql` |
| `interval '1 day'` | `supabase/migrations/20260930670000_talkx_v16_time_series_sent_delivered.sql` |
| `where created_at >= (now() - interval '30 days')` | `supabase/migrations/20260930740000_catalogo_send_stats.sql` |
| `IF v_dispatch.status = 'sending' AND v_dispatch.updated_at > now() - interval '3 minutes' THEN` | `supabase/migrations/20261002521230_f59_transition_dispatch_enum_cast.sql` |
| `v_minute_start := statement_timestamp() - interval '1 minute';` | `supabase/migrations/20261002551230_talkx_limits_ritmo.sql` |
| `v_next_day_at := v_day_start + interval '1 day';` | `supabase/migrations/20261002551230_talkx_limits_ritmo.sql` |
| `((p_to - interval '1 microsecond') AT TIME ZONE p_timezone)::date,` | `supabase/migrations/20261002631230_talkx_v4_x072_overview_stats.sql` |
| `interval '1 day'` | `supabase/migrations/20261002631230_talkx_v4_x072_overview_stats.sql` |
| `AND d.paused_at >= statement_timestamp() - interval '5 seconds';` | `supabase/migrations/20261002671230_f60_conexao_capacidades_e_risco.sql` |
| `IF p_occurred_at > now() + interval '1 hour' THEN` | `supabase/migrations/20261002691230_talkx_v4_x021_links_conversoes_investimento.sql` |
| `now() - interval '1 minute'` | `supabase/migrations/20261003192707_fixture_e2e_aba_arquivos_segunda_midia.sql` |
| `AND r.updated_at >= now() - interval '24 hours'` | `supabase/migrations/20261003242707_talkx_log_saude_alertas.sql` |
| `WHERE a.last_activity_at < now() - interval '15 minutes'` | `supabase/migrations/20261003242707_talkx_log_saude_alertas.sql` |
| `WHERE log.created_at < v_now - interval '30 days'` | `supabase/migrations/20261003242707_talkx_log_saude_alertas.sql` |
| `WHERE r.updated_at >= now() - interval '15 minutes'` | `supabase/migrations/20261003242707_talkx_log_saude_alertas.sql` |
| `ELSE (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') - interval '6 days') AT TIME ZONE 'America/Sao_Paulo'` | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `IF OLD.created_at < now() - interval '48 hours' THEN` | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `WHEN 'month' THEN (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') - interval '29 days') AT TIME ZONE 'America/Sao_Paulo'` | `supabase/migrations/20261003272707_reconcile_local_replay_with_canonical.sql` |
| `IF v_purge_attempt_at IS NULL OR v_purge_attempt_at <= now() - interval '1 hour' THEN` | `supabase/migrations/20261004173439_talkx_tick_nao_aborta_no_expurgo.sql` |
| `WHERE log.created_at < v_now - interval '30 days'` | `supabase/migrations/20261004173439_talkx_tick_nao_aborta_no_expurgo.sql` |
| `expires_at timestamptz not null default (now() + interval '10 minutes'),` | `supabase/migrations/20261004195051_gmail_oauth_state_attempts.sql` |
| `IF v_purge_attempt_at IS NULL OR v_purge_attempt_at <= now() - interval '1 hour' THEN` | `supabase/migrations/20261005111026_talkx_storage_purge_drain.sql` |
| `-- CREATE OR REPLACE FUNCTION public.register_first_response_internal(p_contact_id uuid, p_responded_at timestamptz, p_before_created_at timestamptz DEFAULT NUL …` | `supabase/migrations/20261005151753_sla_first_response_granular.sql` |
| `ai_projection_updated_at = greatest(p_analyzed_at, v_current_projection + interval '1 microsecond'),` | `supabase/migrations/20261006160117_ai_context_version_atomic_persist.sql` |
| `-- and r.updated_at >= now() - interval '24 hours'` | `supabase/migrations/20261006193547_talkx_purge_nao_falsa_falha_recente.sql` |
| `-- where a.last_activity_at < now() - interval '15 minutes'` | `supabase/migrations/20261006193547_talkx_purge_nao_falsa_falha_recente.sql` |
| `-- where r.updated_at >= now() - interval '15 minutes'` | `supabase/migrations/20261006193547_talkx_purge_nao_falsa_falha_recente.sql` |
| `AND r.status_changed_at >= now() - interval '24 hours'` | `supabase/migrations/20261006193547_talkx_purge_nao_falsa_falha_recente.sql` |
| `WHERE a.last_activity_at < now() - interval '15 minutes'` | `supabase/migrations/20261006193547_talkx_purge_nao_falsa_falha_recente.sql` |
| `WHERE r.status_changed_at >= now() - interval '15 minutes'` | `supabase/migrations/20261006193547_talkx_purge_nao_falsa_falha_recente.sql` |
| … +176 linhas — lista completa em `context.json` | |

### H.3 Limites de paginação

| Limite | Arquivo |
|---|---|
| 20 | `src/components/admin/SupervisorCopilot.tsx` |
| 50 | `src/components/admin/SupervisorCopilot.tsx` |
| 10 | `src/components/admin/TrainingMode.tsx` |
| 500 | `src/components/ai/ChurnPredictionDashboard.tsx` |
| 200 | `src/components/chatbot/ChatbotExecutionsDashboard.tsx` |
| 1 | `src/components/connections/BusinessHoursIndicator.tsx` |
| 10 | `src/components/contacts/ContactActivityTimeline.tsx` |
| 20 | `src/components/contacts/ContactActivityTimeline.tsx` |
| 1 | `src/components/contacts/ContactCRMDialog.tsx` |
| 1 | `src/components/contacts/useContactFormValidation.ts` |
| 50 | `src/components/diagnostics/ConnectionHealthPanel.tsx` |
| 20 | `src/components/inbox/WhisperMode.tsx` |
| 10 | `src/components/inbox/useChatMediaSending.ts` |
| 1 | `src/components/inbox/useFileUploadLogic.ts` |
| 10 | `src/components/inbox/useGlobalSearchData.ts` |
| 15 | `src/components/inbox/useGlobalSearchData.ts` |
| 20 | `src/components/inbox/useGlobalSearchData.ts` |
| 50 | `src/components/inbox/chat/MentionAutocomplete.tsx` |
| 50 | `src/components/inbox/collaboration/InternalNotesPanel.tsx` |
| 15 | `src/components/monitoring/MonitoringEventTimeline.tsx` |
| 20 | `src/components/monitoring/MonitoringEventTimeline.tsx` |
| 1 | `src/components/onboarding/checklistSteps.ts` |
| 10 | `src/components/security/RateLimitRealtimeAlerts.tsx` |
| 5 | `src/components/security/SecurityOverview.tsx` |
| 1 | `src/components/settings/CSATAutoConfig.tsx` |
| 1 | `src/components/settings/ChatbotL1Config.tsx` |
| 100 | `src/components/settings/FollowUpExecutionsHistory.tsx` |
| 1 | `src/components/settings/SkillBasedRoutingSettings.tsx` |
| 50 | `src/components/settings/ai-providers/AIProviderHealthPanel.tsx` |
| 1000 | `src/components/settings/media-library/useMediaLibrary.ts` |
| 20 | `src/components/settings/sla/SLARuleFormDialog.tsx` |
| 200 | `src/components/talkx/TalkXAnalytics.tsx` |
| 2000 | `src/components/talkx/TalkXCampaignPaused.tsx` |
| 50 | `src/components/talkx/TalkXCampaignRunning.tsx` |
| 60 | `src/components/team-chat/useTeamChatPanel.ts` |
| 200 | `src/hooks/admin/useAiAlertThresholds.ts` |
| 1000 | `src/hooks/admin/useSupervisorQueue.ts` |
| 500 | `src/hooks/admin/useSupervisorQueue.ts` |
| 100 | `src/hooks/analytics/useAIAnomalias.ts` |
| 1 | `src/hooks/analytics/useActiveAIProvider.ts` |
| 500 | `src/hooks/analytics/usePerformanceSnapshots.ts` |
| 5000 | `src/hooks/analytics/useRealtimeDashboard.ts` |
| 400 | `src/hooks/analytics/useRecentSentimentAlerts.ts` |
| 400 | `src/hooks/analytics/useSentimentTrend.ts` |
| 10 | `src/hooks/assistant/useContactAgenda.ts` |
| 1000 | `src/hooks/business/useAbandonmentRate.ts` |
| 1 | `src/hooks/business/useWarRoomAlerts.ts` |
| 50 | `src/hooks/business/useWarRoomAlerts.ts` |
| 1 | `src/hooks/calls/useCallChannels.ts` |
| 20 | `src/hooks/chat/useConversationAnalyses.ts` |
| 1 | `src/hooks/chat/useForwardMedia.ts` |
| 1 | `src/hooks/chat/useLatestAnalysis.ts` |
| 10 | `src/hooks/chat/useNewConversation.ts` |
| 1 | `src/hooks/chat/useNextBestAction.ts` |
| 20 | `src/hooks/chat/useRecommendedProducts.ts` |
| 1 | `src/hooks/chat/useTeamChatNotifications.ts` |
| 5 | `src/hooks/communication/useSipClient.ts` |
| 1 | `src/hooks/copilot/useCopilotHelpRequests.ts` |
| 100 | `src/hooks/copilot/useCopilotHelpRequests.ts` |
| 10 | `src/hooks/copilot/useCopilotOutcome.ts` |
| 1 | `src/hooks/copilot/useCopilotSession.ts` |
| 200 | `src/hooks/copilot/useObjectionCatalog.ts` |
| 100 | `src/hooks/crm/useContactConsentHistory.ts` |
| 20 | `src/hooks/crm/useContactCrm360.ts` |
| 5000 | `src/hooks/dashboard/useQueueHealth.ts` |
| 20 | `src/hooks/gamification/useAgentGamification.ts` |
| 1 | `src/hooks/inbox/useAutoCloseConversations.ts` |
| 20 | `src/hooks/inbox/useMentionableProfiles.ts` |
| 15 | `src/hooks/integrations/useCatalogContactSearch.ts` |
| 500 | `src/hooks/integrations/useCatalogSendHistory.ts` |
| 1 | `src/hooks/integrations/useCatalogSendReadiness.ts` |
| 0 | `src/hooks/integrations/useCustomEmojis.ts` |
| 1 | `src/hooks/integrations/useEmailThreadForContact.ts` |
| 200 | `src/hooks/integrations/useGmail.ts` |
| 100 | `src/hooks/integrations/useMetaCAPIData.ts` |
| 50 | `src/hooks/integrations/useTalkXCommandItems.ts` |
| 50 | `src/hooks/integrations/useTalkXEvents.ts` |
| 500 | `src/hooks/integrations/useTalkXInsights.ts` |
| 1 | `src/hooks/integrations/useTalkXResumeChecklist.ts` |
| 1 | `src/hooks/integrations/useTalkXServiceStatus.ts` |
| 10 | `src/hooks/integrations/useTalkXTemplates.ts` |
| 10 | `src/hooks/integrations/useWhatsAppStatus.ts` |
| 50 | `src/hooks/queues/useQueueDetails.ts` |
| 200 | `src/hooks/security/useAuditLogDashboard.ts` |
| 1 | `src/hooks/security/useCityWhitelist.ts` |
| 20 | `src/hooks/security/useContactProtectionPolicy.ts` |
| 1000 | `src/hooks/settings/useAIProviderCredentialAlert.ts` |
| 1 | `src/hooks/sla/useApplicableSLA.ts` |
| 1000 | `src/hooks/sticker-picker/useStickerPicker.ts` |
| 1 | `src/hooks/system/useDiagnosticsData.ts` |
| 10 | `src/hooks/system/useDiagnosticsData.ts` |
| 20 | `src/hooks/system/useDiagnosticsData.ts` |
| 1 | `src/hooks/system/useGeoBlocking.ts` |
| 1 | `src/hooks/system/useLoginBlockedLog.ts` |
| 100 | `src/hooks/system/useNotifications.ts` |
| 1 | `src/hooks/system/useSecurityPushNotifications.ts` |
| 100 | `src/hooks/team-chat/useDepartmentManagement.ts` |
| 500 | `src/hooks/team-chat/useParticipantStats.ts` |
| 200 | `src/hooks/team-chat/useTeamMessages.ts` |
| 1 | `src/hooks/ui/useOnboardingChecklist.ts` |
| 1 | `src/lib/fichaDaConversa.ts` |
| 20 | `src/lib/fichaDaConversa.ts` |
| 500 | `src/pages/AdminTelemetriaPage.tsx` |
| 1 | `src/services/contact.service.ts` |
| 200 | `src/services/contact.service.ts` |
| 25 | `src/services/contact.service.ts` |
| 1 | `src/services/message-unread.service.ts` |
| 3 | `supabase/functions/_shared/ai-conversation-pipeline.ts` |
| 1 | `supabase/functions/_shared/ai-usage.ts` |
| 1 | `supabase/functions/_shared/evolution-helpers.ts` |
| 500 | `supabase/functions/_shared/evolution-sync-actions.ts` |
| 1 | `supabase/functions/_shared/evolution-webhook-handlers.ts` |
| 1 | `supabase/functions/_shared/evolution-webhook-messages.ts` |
| 1 | `supabase/functions/_shared/evolution-webhook-msg-handlers.ts` |
| 1 | `supabase/functions/_shared/lid-held-messages.ts` |
| 50 | `supabase/functions/_shared/lid-held-messages.ts` |
| 20 | `supabase/functions/ai-auto-tag/index.ts` |
| 5 | `supabase/functions/ai-auto-tag/index.ts` |
| 1 | `supabase/functions/ai-churn-analysis/churn-risk.ts` |
| 20 | `supabase/functions/ai-suggest-reply/index.ts` |
| 1 | `supabase/functions/assistant-gateway/index.ts` |
| 5 | `supabase/functions/assistant-gateway/index.ts` |
| 200 | `supabase/functions/auto-close-conversations/index.ts` |
| 500 | `supabase/functions/batch-fetch-avatars/index.ts` |
| 1 | `supabase/functions/chatbot-l1/index.ts` |
| 15 | `supabase/functions/chatbot-l1/index.ts` |
| 1 | `supabase/functions/connection-health-check/index.ts` |
| 5 | `supabase/functions/copilot-live/index.ts` |
| 1 | `supabase/functions/create-user/index.ts` |
| 1 | `supabase/functions/crm-integration/index.ts` |
| 100 | `supabase/functions/crm-integration/index.ts` |
| 20 | `supabase/functions/crm-integration/index.ts` |
| 3 | `supabase/functions/crm-integration/index.ts` |
| 1 | `supabase/functions/csat-dispatch/index.ts` |
| 5000 | `supabase/functions/evolution-api/index.ts` |
| 1 | `supabase/functions/external-send-message/index.ts` |
| 1 | `supabase/functions/integration-messages/index.ts` |
| 10 | `supabase/functions/migrate-media-storage/index.ts` |
| 1 | `supabase/functions/multiplix-dispatch/actions/blocks-ensure.ts` |
| 1 | `supabase/functions/multiplix-dispatch/actions/blocks.ts` |
| 1 | `supabase/functions/multiplix-send/index.ts` |
| 1 | `supabase/functions/send-scheduled-report/index.ts` |
| 1 | `supabase/functions/talkx-ai/index.ts` |
| 1 | `supabase/functions/voice-copilot-action/index.ts` |
| 10 | `supabase/functions/voice-copilot-action/index.ts` |
| 20 | `supabase/functions/voice-copilot-action/index.ts` |
| 5 | `supabase/functions/voice-copilot-action/index.ts` |
| 1 | `supabase/functions/webauthn/index.ts` |
| 1 | `supabase/functions/whatsapp-webhook/index.ts` |
| 1000 | `supabase/migrations/20261003072707_ia056_agregacao_no_servidor.sql` |
| 1 | `supabase/migrations/20261005151753_sla_first_response_granular.sql` |
| 500 | `supabase/migrations/20261129140000_dash034_nps_agregado_no_banco.sql` |
| 5000 | `supabase/migrations/20261204100000_dash036_contagem_ativas.sql` |

## I. Regras implícitas em mensagens de erro/validação

| Mensagem | Arquivo |
|---|---|
| componente sha256 fora de forma no lote | `analise-prs/resgate-261118-lote2/scripts/db-audit/compose-confirm-hash.mjs` |
| lote fora de ordem estrita: ${versions[i - 1]} antes de ${versions[i]} | `analise-prs/resgate-261118-lote2/scripts/db-audit/compose-confirm-hash.mjs` |
| lote vazio: sem versions nao ha o que confirmar | `analise-prs/resgate-261118-lote2/scripts/db-audit/compose-confirm-hash.mjs` |
| versao fora de forma: ${v} | `analise-prs/resgate-261118-lote2/scripts/db-audit/compose-confirm-hash.mjs` |
| versions, runtimeShas e arquivoShas precisam ter o mesmo tamanho | `analise-prs/resgate-261118-lote2/scripts/db-audit/compose-confirm-hash.mjs` |
| sem runtime_sha256 | `analise-prs/resgate-261118-lote2/scripts/db-audit/proof-sha.mjs` |
| GitHub Deployments API → ${res.status}: ${text.slice(0, 300)} | `analise-prs/resgate-regra8-261118/scripts/db-audit/check-ddl-deployments.mjs` |
| AI gateway error [${response.status}] | `analise-prs/resgate-regra8-261118/supabase/functions/ai-multimodal-analysis/index.ts` |
| GitHub API ${metodo} ${path} → ${res.status}: ${(await res.text()).slice(0, 200)} | `analise-prs/variantes-261118/claude__fix-ga-fase78-perimetro-custo-261020-2200/scripts/ci/aplicar-perimetro.mjs` |
| GitHub API ${method} ${path} → ${res.status}: ${text.slice(0, 300)} | `analise-prs/variantes-261118/claude_pink__cool-dijkstra-xk9ek2/scripts/ci/aplicar-perimetro.mjs` |
| ,        | `docs/contexto/supabase/functions/public/admin_cron_jobs_permitidos__12ae32cb1ec02d01.sql` |
|        AND metadata->> | `docs/contexto/supabase/functions/public/notify_searchbox_budget__12ae32cb1ec02d01.sql` |
| ,       jsonb_build_object( | `docs/contexto/supabase/functions/public/notify_searchbox_budget__12ae32cb1ec02d01.sql` |
|          OR v_existing_notification.metadata->> | `docs/contexto/supabase/functions/public/persist_sentiment_alert__edf924afdb1f4626.sql` |
|        OR v_existing_audit.entity_type IS DISTINCT FROM  | `docs/contexto/supabase/functions/public/persist_sentiment_alert__edf924afdb1f4626.sql` |
| , ADD COLUMN IF NOT EXISTS goal_sound_type text DEFAULT  | `docs/contexto/supabase/migrations/20251228182332_ee86c1e9-8728-4e9b-a719-7bbdc7986176.sql` |
|          OR v_existing_notification.metadata->> | `docs/contexto/supabase/migrations/20260922220000_atomic_call_and_sentiment_notifications.sql` |
|        OR v_existing_audit.entity_type IS DISTINCT FROM  | `docs/contexto/supabase/migrations/20260922220000_atomic_call_and_sentiment_notifications.sql` |
|        AND metadata->> | `docs/contexto/supabase/migrations/20261002601230_searchbox_budget_alert_cron.sql` |
| ,       jsonb_build_object( | `docs/contexto/supabase/migrations/20261002601230_searchbox_budget_alert_cron.sql` |
| ,     body :=  | `docs/contexto/supabase/migrations/20261002601230_searchbox_budget_alert_cron.sql` |
| ,persisted_action_present: | `docs/reconciliation/reaudit/2026-10-03/probes/auth/second-pass-probes.cjs` |
| Unexpected import  | `docs/reconciliation/reaudit/2026-10-03/probes/auth/second-pass-probes.cjs` |
| }];  const saveRules=expression(file, | `docs/reconciliation/reaudit/2026-10-03/probes/auth/second-pass-probes.cjs` |
| Unexpected import  | `docs/reconciliation/reaudit/2026-10-03/probes/auth/source-probes.cjs` |
| ,metadata:{contact_id: | `docs/reconciliation/reaudit/2026-10-03/reports/inbox/probes/pass5/run.mjs` |
| NETWORK_DISABLED_BY_PROBE | `docs/reconciliation/reaudit/2026-10-03/reports/infra/probe-ai-review.mjs` |
| Import denied: ${name} | `docs/reconciliation/reaudit/2026-10-03/reports/infra/probe-observability.mjs` |
| synthetic rejected promise | `docs/reconciliation/reaudit/2026-10-03/reports/infra/probe-observability.mjs` |
| Network forbidden by offline probe | `docs/reconciliation/reaudit/2026-10-03/reports/infra/probe-second-pass.mjs` |
| );   assert.match(nullOutput.props.className,/min-h-screen/u);   assert.match(words(nullOutput),/Ops! Algo deu errado/u);   const explicit = { type: | `docs/reconciliation/reaudit/2026-10-03/reports/infra/probe-telemetry-error.mjs` |
| Network prohibited in infra re-audit probe | `docs/reconciliation/reaudit/2026-10-03/reports/infra/probe.mjs` |
| Committed server-side, response lost (synthetic) | `docs/reconciliation/reaudit/2026-10-03/reports/modules/offline_probes.cjs` |
| Controlled failure | `docs/reconciliation/reaudit/2026-10-03/reports/modules/offline_probes.cjs` |
| Unexpected preview/create path | `docs/reconciliation/reaudit/2026-10-03/reports/modules/offline_probes.cjs` |
| Unexpected schema response | `docs/reconciliation/reaudit/2026-10-03/reports/modules/offline_probes.cjs` |
| Unmocked import: ${p} | `docs/reconciliation/reaudit/2026-10-03/reports/modules/offline_probes.cjs` |
| Unused query | `docs/reconciliation/reaudit/2026-10-03/reports/modules/offline_probes.cjs` |
| Formatted parser diagnostics | `docs/reconciliation/reaudit/2026-10-03/reports/modules/vendor_prepare.cjs` |
| Function traversal mismatch | `docs/reconciliation/reaudit/2026-10-03/reports/modules/vendor_prepare.cjs` |
| Original parser diagnostics | `docs/reconciliation/reaudit/2026-10-03/reports/modules/vendor_prepare.cjs` |
| Fixture has one final target | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-channel-consumers.mjs` |
| Group mounting disabled | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-channel-consumers.mjs` |
| No DB expected in group fixture | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-channel-consumers.mjs` |
| No provider call expected during maintenance | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-channel-consumers.mjs` |
| Not part of fixture | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-channel-consumers.mjs` |
| Real network forbidden | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-channel-consumers.mjs` |
| Unspecified Omni query ${table} | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-channel-consumers.mjs` |
| fixture transient server error | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-channel-consumers.mjs` |
| Fallback not expected | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-final-endpoints.mjs` |
| Network forbidden in audit probe | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-final-endpoints.mjs` |
| Unexpected network boundary in audit probe | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-final-endpoints.mjs` |
| Unexpected table ${table} | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-final-endpoints.mjs` |
| Use explicit DI boundary | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-final-endpoints.mjs` |
| Network forbidden in audit | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-frontend-persistence.mjs` |
| No toast should run in this path | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-frontend-persistence.mjs` |
| Unexpected table ${table} | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-frontend-persistence.mjs` |
| Effects/timers must not run in this fixture | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-frontend-providers.mjs` |
| Lifecycle DB effect intentionally not executed | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-frontend-providers.mjs` |
| Network forbidden in audit probe | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-frontend-providers.mjs` |
| No write expected for failed sync | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-frontend-providers.mjs` |
| Not exercised | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-frontend-providers.mjs` |
| One recipient should not invoke delay | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-frontend-providers.mjs` |
| Network forbidden in audit probe | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-media-ai-control.mjs` |
| No permission RPC expected in this source path | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-media-ai-control.mjs` |
| No stream in fixture | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-media-ai-control.mjs` |
| Valid fixture only | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-media-ai-control.mjs` |
| fixture quota denied | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-media-ai-control.mjs` |
| Network forbidden in audit probe | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-multiplix-review.mjs` |
| Real fetch forbidden in audit probe | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-privileged-effects.mjs` |
| Unexpected authorization denial | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-privileged-effects.mjs` |
| , metadata: { mes:  | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-security-maintenance.mjs` |
| Invalid-input fixture was not part of these probes | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-security-maintenance.mjs` |
| Missing fixture ${name} | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-security-maintenance.mjs` |
| Real network forbidden | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-security-maintenance.mjs` |
| Unspecified network boundary | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-security-maintenance.mjs` |
| unauthorized | `docs/reconciliation/reaudit/2026-10-03/reports/providers/reproduce-security-maintenance.mjs` |
| Invalid manifest path | `docs/reconciliation/reaudit/2026-10-03/reports/providers/verify-source.mjs` |
| Refusing audit: checkout HEAD differs from the pinned commit | `docs/reconciliation/reaudit/2026-10-03/reports/providers/verify-source.mjs` |
| Refusing audit: root source integrity manifest is incompatible | `docs/reconciliation/reaudit/2026-10-03/reports/providers/verify-source.mjs` |
| Refusing audit: source integrity mismatch at ${entry.path} | `docs/reconciliation/reaudit/2026-10-03/reports/providers/verify-source.mjs` |
| Refusing audit: unexpectedly incomplete backend manifest | `docs/reconciliation/reaudit/2026-10-03/reports/providers/verify-source.mjs` |
| Unexpected runtime dependency | `docs/reconciliation/reaudit/2026-10-03/tools/call_engine_probes.cjs` |
| Usage: node call_engine_probes.cjs SOURCE INTEGRITY TYPESCRIPT OUTPUT | `docs/reconciliation/reaudit/2026-10-03/tools/call_engine_probes.cjs` |
| Unexpected retry | `docs/reconciliation/reaudit/2026-10-03/tools/call_lifecycle_probes.cjs` |
| Usage: node call_lifecycle_probes.cjs SOURCE INTEGRITY TYPESCRIPT OUTPUT | `docs/reconciliation/reaudit/2026-10-03/tools/call_lifecycle_probes.cjs` |
| Usage: node call_overlay_probes.cjs SOURCE INTEGRITY TYPESCRIPT OUTPUT | `docs/reconciliation/reaudit/2026-10-03/tools/call_overlay_probes.cjs` |
| Invalid source path | `docs/reconciliation/reaudit/2026-10-03/tools/catalog_microfunctions.mjs` |
| Snapshot drift:  | `docs/reconciliation/reaudit/2026-10-03/tools/catalog_microfunctions.mjs` |
| Usage: node catalog_microfunctions.mjs SOURCE INTEGRITY_JSON TYPESCRIPT_JS OUT_DIR | `docs/reconciliation/reaudit/2026-10-03/tools/catalog_microfunctions.mjs` |
| Network is forbidden in these offline probes | `docs/reconciliation/reaudit/2026-10-03/tools/communication_probes.cjs` |
| SOURCE, INTEGRITY_JSON, TYPESCRIPT_JS and OUTPUT required | `docs/reconciliation/reaudit/2026-10-03/tools/communication_probes.cjs` |
| Unexpected new send | `docs/reconciliation/reaudit/2026-10-03/tools/communication_probes.cjs` |
| synthetic denial | `docs/reconciliation/reaudit/2026-10-03/tools/communication_probes.cjs` |
| Unexpected invalid fixture | `docs/reconciliation/reaudit/2026-10-03/tools/gmail_oauth_probes.cjs` |
| Unexpected mocked URL | `docs/reconciliation/reaudit/2026-10-03/tools/gmail_oauth_probes.cjs` |
| Usage: node gmail_oauth_probes.cjs SOURCE INTEGRITY TYPESCRIPT OUTPUT | `docs/reconciliation/reaudit/2026-10-03/tools/gmail_oauth_probes.cjs` |
| Source changed: ${file} | `docs/reconciliation/reaudit/2026-10-03/tools/import_graph.mjs` |
| Usage: node mobile_shell_probes.cjs SOURCE INTEGRITY TYPESCRIPT OUTPUT | `docs/reconciliation/reaudit/2026-10-03/tools/mobile_shell_probes.cjs` |
| Usage: node platform_probes.cjs SOURCE INTEGRITY TYPESCRIPT OUTPUT | `docs/reconciliation/reaudit/2026-10-03/tools/platform_probes.cjs` |
| Usage: node queue_tail_probes.cjs SOURCE INTEGRITY TYPESCRIPT OUTPUT | `docs/reconciliation/reaudit/2026-10-03/tools/queue_tail_probes.cjs` |
| Four arguments required | `docs/reconciliation/reaudit/2026-10-03/tools/root_source_probes.cjs` |
| Usage: node sla_navigation_probe.cjs SOURCE INTEGRITY TYPESCRIPT OUTPUT | `docs/reconciliation/reaudit/2026-10-03/tools/sla_navigation_probe.cjs` |
| Node is required; --repo also requires Git with the pinned revisions locally available | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/run_probes.py` |
| Original-validator reproduction failed:  | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/run_probes.py` |
| Pinned Git object unavailable:  | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/run_probes.py` |
| Source hash mismatch; refusing execution:  | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/run_probes.py` |
| Source path escapes its declared directory | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/run_probes.py` |
| Audit root cannot be a symlink | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Bundle file set mismatch; extra= | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Bundle root cannot be a symlink | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Byte count mismatch:  | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Composed R2 + extension file set mismatch | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Duplicate, invalid or self-referential manifest path | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Extension must be at its declared path under audit_root | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Git blob mismatch:  | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Historical manifest differs from pinned R2; reconciliation required | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Invalid SHA256:  | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Invalid relative path | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Manifest bytes_of_hashed_files mismatch | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Manifest file_count mismatch | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Manifest requires a nonempty files list | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Missing file:  | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Noncanonical or escaping path:  | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| SHA256 mismatch:  | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Symlink rejected:  | `docs/reconciliation/reaudit/2026-10-04-delta-65679f3/verify_bundle.py` |
| Git source ref: expected a pinned 7-to-40-character hexadecimal ID | `docs/reconciliation/reproduce/validate_package.py` |
| Source checkout: expected a directory | `docs/reconciliation/reproduce/validate_package.py` |
| Source validation requires system Git at /usr/bin/git or /bin/git | `docs/reconciliation/reproduce/validate_package.py` |
| Validation report: evidence must be a real directory and target must not be a symlink | `docs/reconciliation/reproduce/validate_package.py` |
| Network is forbidden in these audit probes | `docs/reconciliation/reproduce/cross-module/reproduce_cross_module.mjs` |
| attested source must be a regular file: ${relativePath} | `docs/reconciliation/reproduce/lib/source-provenance.mjs` |
| cannot verify checkout HEAD at ${checkout} (${error.message}) | `docs/reconciliation/reproduce/lib/source-provenance.mjs` |
| cannot verify checkout HEAD at ${root} (${error.message}) | `docs/reconciliation/reproduce/lib/source-provenance.mjs` |
| checkout HEAD ${observedHead} is not the audited baseline ${expected.baseline_sha} | `docs/reconciliation/reproduce/lib/source-provenance.mjs` |
| invalid expected hash for ${relativePath} | `docs/reconciliation/reproduce/lib/source-provenance.mjs` |
| missing attested source ${relativePath} (${error.message}) | `docs/reconciliation/reproduce/lib/source-provenance.mjs` |
| network request observed while the offline probe runs: ${url} | `docs/reconciliation/reproduce/lib/source-provenance.mjs` |
| only fixed relative source paths are accepted: ${relativePath} | `docs/reconciliation/reproduce/lib/source-provenance.mjs` |
| pins must declare baseline_sha and source_sha256 | `docs/reconciliation/reproduce/lib/source-provenance.mjs` |
| pins must list at least one attested source | `docs/reconciliation/reproduce/lib/source-provenance.mjs` |
| source escapes the checkout: ${relativePath} | `docs/reconciliation/reproduce/lib/source-provenance.mjs` |
| unattested source bytes for ${relativePath} (expected ${expectedHash}, observed ${observed}) | `docs/reconciliation/reproduce/lib/source-provenance.mjs` |
| Expected a regular ${kind} | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Expected at most one repository root argument | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Invalid pinned source boundaries | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Invalid repository root | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Media forbidden in text probe | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Network forbidden in audit probe | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Path must be canonical | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Pinned source marker must occur exactly once | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Real DB client forbidden | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Repository HEAD must equal audited baseline ${BASELINE} | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Repository root must equal the canonical Git toplevel | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Source SHA-256 mismatch: ${source.path} | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Source byte length mismatch: ${source.path} | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Source changed while opening: ${source.path} | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Source changed while reading: ${source.path} | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Source escapes the attested repository root | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Storage forbidden in this text probe | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Symlink paths are forbidden in this probe | `docs/reconciliation/reproduce/multiplix/reproduce_multiplix.mjs` |
| Baseline SHA256 mismatch: ${relativePath} | `docs/reconciliation/reproduce/skins/skins_probe.mjs` |
| Missing CSS block: ${header} | `docs/reconciliation/reproduce/skins/skins_probe.mjs` |
| Missing inline boot script in pinned source | `docs/reconciliation/reproduce/skins/skins_probe.mjs` |
| Network is disabled in the offline Skins probe | `docs/reconciliation/reproduce/skins/skins_probe.mjs` |
| Source escapes checkout: ${relativePath} | `docs/reconciliation/reproduce/skins/skins_probe.mjs` |
| Unterminated CSS block: ${header} | `docs/reconciliation/reproduce/skins/skins_probe.mjs` |
| Unterminated CSS comment in pinned source | `docs/reconciliation/reproduce/skins/skins_probe.mjs` |
| Unterminated static import in pinned source | `docs/reconciliation/reproduce/skins/skins_probe.mjs` |
| simulated quota exhausted | `docs/reconciliation/reproduce/skins/skins_probe.mjs` |
| Unattested module: ${p} | `docs/reconciliation/reproduce/volume/volume_offline_probe.mjs` |
| storage denied | `docs/reconciliation/reproduce/volume/volume_offline_probe.mjs` |
| REMOTE_FULL_SUITE_BLOCKED | `e2e/auth-diagnostics.ts` |
| TARGET_CREDENTIALS | `e2e/auth-diagnostics.ts` |
| TARGET_DOMAIN_UNVERIFIED | `e2e/auth-diagnostics.ts` |
| TARGET_HTTPS_REQUIRED | `e2e/auth-diagnostics.ts` |
| TARGET_INVALID | `e2e/auth-diagnostics.ts` |
| TARGET_NOT_ORIGIN | `e2e/auth-diagnostics.ts` |
| TARGET_ORIGIN_REJECTED | `e2e/auth-diagnostics.ts` |
| ) generico: o app dispara toasts alheios ao login   // (ex.:  | `e2e/auth.setup.ts` |
| E2E_TEST_EMAIL e/ou E2E_TEST_PASSWORD nao estao definidas. Os testes que dependem de  | `e2e/auth.setup.ts` |
| [E2E setup/${diagnostic.code}] ${diagnostic.message} | `e2e/auth.setup.ts` |
| [E2E setup/${diagnostic.code}] ${diagnostic.message} Tentativas realizadas: ${tentativa}. | `e2e/auth.setup.ts` |
| [E2E setup/${diagnostic.code}] ${diagnostic.message} Veja o trace do Playwright. | `e2e/auth.setup.ts` |
| [E2E setup] O app nao respondeu em 15 s ao navegar para /auth.  | `e2e/auth.setup.ts` |
| Sessão Supabase não encontrada no localStorage | `e2e/fixtures/contacts-page.ts` |
| consulta de contacts falhou: HTTP ${res.status()} | `e2e/fixtures/contacts-page.ts` |
| limpeza E97: consulta de contacts falhou HTTP ${res.status()} | `e2e/fixtures/contacts-page.ts` |
| limpeza E97: delete_contact falhou HTTP ${del.status()} | `e2e/fixtures/contacts-page.ts` |
| storageState sem access_token: rode o projeto  | `e2e/fixtures/contacts-page.ts` |
| Falha ao inserir mensagem de fixture: HTTP ${msgResponse.status()}  | `e2e/fixtures/e2e-contact.ts` |
| Sessão do Supabase não encontrada no storageState — e2e/auth.setup.ts deveria  | `e2e/fixtures/e2e-contact.ts` |
| set_conversation_status falhou: HTTP ${rpcResponse.status()} ${body} | `e2e/fixtures/e2e-contact.ts` |
| Recusado: UUID do usuário inválido para cleanup de draft E2E. | `e2e/fixtures/e2e-talkx.ts` |
| Recusado: nome de draft não corresponde a esta execução E2E. | `e2e/fixtures/e2e-talkx.ts` |
| Recusado: projeto e ID do teste são obrigatórios para nomear um draft E2E. | `e2e/fixtures/e2e-talkx.ts` |
| Sessão autenticada válida (token e UUID do usuário) não encontrada no localStorage —  | `e2e/fixtures/e2e-talkx.ts` |
| [e2e-talkx] cleanup exato do draft falhou: HTTP ${response.status()} | `e2e/fixtures/e2e-talkx.ts` |
| ambiguous | `e2e/fixtures/fixture-conversation.ts` |
| not-visible | `e2e/fixtures/fixture-conversation.ts` |
| [e2e-http/ | `e2e/fixtures/function-completion.ts` |
| [e2e-isolated/qr-admin-login] | `e2e/fixtures/isolated-qr.ts` |
| [e2e-isolated/qr-admin-session] | `e2e/fixtures/isolated-qr.ts` |
| [e2e-isolated/qr-base-url] | `e2e/fixtures/isolated-qr.ts` |
| [E2E tour/${code}] | `e2e/fixtures/onboarding-isolated.ts` |
| [e2e/isolated-fixture] configuração local incompleta ou divergente | `e2e/fixtures/supabase-env.ts` |
| [e2e] ${name} nao encontrada em .env.production. Esse arquivo e a fonte PRIMARIA  | `e2e/fixtures/supabase-env.ts` |
| seed arquivos-local: ${rotulo} aponta para host não-local (${host}). Proibido. | `e2e/fixtures/arquivos-local/seed.ts` |
| seed arquivos-local: variável ${nome} ausente (rode via env de zapp-db-local) | `e2e/fixtures/arquivos-local/seed.ts` |
| seed: assinatura como usuário falhou (${signRes.status}): ${signJson.error ?? signRes.statusText} | `e2e/fixtures/arquivos-local/seed.ts` |
| seed: contagem como usuário falhou (${res.status}): ${await res.text()} | `e2e/fixtures/arquivos-local/seed.ts` |
| seed: corpo de referência vazio | `e2e/fixtures/arquivos-local/seed.ts` |
| seed: download assinado falhou (${getRes.status}) | `e2e/fixtures/arquivos-local/seed.ts` |
| seed: esperadas ${E2E_ARQUIVOS.contagens.todos} mídias visíveis, RLS devolveu ${totalMidia} | `e2e/fixtures/arquivos-local/seed.ts` |
| seed: esperadas ${TOTAL_PAGINACAO} mídias de paginação, RLS devolveu ${totalPaginacao} | `e2e/fixtures/arquivos-local/seed.ts` |
| seed: login do usuário sintético falhou (${res.status}): ${json.error_description ?? res.statusText} | `e2e/fixtures/arquivos-local/seed.ts` |
| seed: objeto privado acessível via rota pública — fixture inseguro | `e2e/fixtures/arquivos-local/seed.ts` |
| seed: objeto privado baixado difere do esperado (${baixado.length} bytes vs ${esperado.length}) | `e2e/fixtures/arquivos-local/seed.ts` |
| seed: upload ${caminho} falhou (${res.status}): ${await res.text()} | `e2e/fixtures/arquivos-local/seed.ts` |
| falha fixture | `scripts/automation.unit.mjs` |
| ${msg}: esperado ${JSON.stringify(b)} obtido ${JSON.stringify(a)} | `scripts/ai-context/cenarios.mjs` |
| --out  | `scripts/ai-context/gerar.mjs` |
| Argumento desconhecido: ${arg} | `scripts/ci/a11y-button-name-ratchet.mjs` |
| Valor ausente para ${arg}. | `scripts/ci/a11y-button-name-ratchet.mjs` |
| Argumento desconhecido: ${arg} | `scripts/ci/a11y-focus-outline-ratchet.mjs` |
| Valor ausente para ${arg}. | `scripts/ci/a11y-focus-outline-ratchet.mjs` |
| ${metodo} ${caminho} -> ${r.status} | `scripts/ci/actions-kpi.mjs` |
| GitHub API ${metodo} ${path} → ${res.status}: ${(await res.text()).slice(0, 200)} | `scripts/ci/aplicar-perimetro.mjs` |
| --level invalido: ${args.level} | `scripts/ci/audit-prod.mjs` |
| Argumento desconhecido: ${argv[index]} | `scripts/ci/audit-prod.mjs` |
| network disabled in fixture | `scripts/ci/branch-hygiene-runtime.unit.mjs` |
| PR sem headRefName | `scripts/ci/branch-podaveis.mjs` |
| a lista de PRs abertas não é um array | `scripts/ci/branch-podaveis.mjs` |
| a lista de PRs abertas veio cheia (${dados.length} >= limite ${limite}); pode haver PR que não veio | `scripts/ci/branch-podaveis.mjs` |
| argumento inválido: ${chave} | `scripts/ci/branch-podaveis.mjs` |
| falta --${obrigatorio} | `scripts/ci/branch-podaveis.mjs` |
| Argumento desconhecido: ${argv[index]} | `scripts/ci/bundle-budget.mjs` |
| asset referenciado no index.html nao existe: ${href} | `scripts/ci/bundle-budget.mjs` |
| vite.config.ts: bloco codeSplitting.groups nao encontrado | `scripts/ci/bundle-budget.unit.mjs` |
| vite.config.ts: fecho do bloco groups nao encontrado | `scripts/ci/bundle-budget.unit.mjs` |
| vite.config.ts: nenhum grupo com name/priority/test foi lido | `scripts/ci/bundle-budget.unit.mjs` |
| audit_report.pdf is timezone-dependent: ${zones.join( | `scripts/ci/check-audit-pdf-determinism.mjs` |
| Argumento desconhecido: ${argv[i]} | `scripts/ci/check-bundle-secrets.mjs` |
| ), { recursive: true });   mkdirSync(path.join(raiz,  | `scripts/ci/check-edge-error-exposure.unit.mjs` |
| ${caminho} deve exportar quarentena como lista | `scripts/ci/check-quarantine.mjs` |
| argumento desconhecido: ${argumento} | `scripts/ci/check-quarantine.mjs` |
| argumento incompleto: use --hoje=AAAA-MM-DD | `scripts/ci/check-quarantine.mjs` |
| argumento repetido: --${nome} | `scripts/ci/check-quarantine.mjs` |
| fonte única de versões ausente ou ilegível em ${TOOLCHAIN_PATH}: ${error.message} | `scripts/ci/check-workflow-pins.mjs` |
| fonte única de versões incompleta em ${TOOLCHAIN_PATH}: falta a versão de  | `scripts/ci/check-workflow-pins.mjs` |
| fonte única de versões inválida em ${TOOLCHAIN_PATH}: o arquivo precisa ser um objeto JSON | `scripts/ci/check-workflow-pins.mjs` |
| contexto sem  | `scripts/ci/ci-artifacts.unit.mjs` |
| expressao incompleta em  | `scripts/ci/ci-artifacts.unit.mjs` |
| falta  | `scripts/ci/ci-artifacts.unit.mjs` |
| funcao desconhecida em  | `scripts/ci/ci-artifacts.unit.mjs` |
| operando nao booleano em  | `scripts/ci/ci-artifacts.unit.mjs` |
| sobrou token em  | `scripts/ci/ci-artifacts.unit.mjs` |
| ciclo em needs envolvendo ${id} | `scripts/ci/ci-local-lib.mjs` |
| delimitador  | `scripts/ci/ci-local-lib.mjs` |
| git add --intent-to-add falhou: ${(ita.stderr ??  | `scripts/ci/ci-local-lib.mjs` |
| git diff ${alvo} falhou: ${(d.stderr ??  | `scripts/ci/ci-local-lib.mjs` |
| git diff --raw: linha inesperada  | `scripts/ci/ci-local-lib.mjs` |
| git merge-base falhou: ${(mb.stderr ??  | `scripts/ci/ci-local-lib.mjs` |
| ${cmd} ${args.slice(0, 3).join( | `scripts/ci/ci-local.mjs` |
| docker run do serviço ${svc} falhou: ${msg.slice(-3).join( | `scripts/ci/ci-local.mjs` |
| env ${k} do serviço ${svc}: ${r.erros.join( | `scripts/ci/ci-local.mjs` |
| git diff do working tree falhou | `scripts/ci/ci-local.mjs` |
| serviço ${svc} não ficou de pé (estado: ${estado \|\|  | `scripts/ci/ci-local.mjs` |
| serviço ${svc} não ficou pronto em 120 s (estado: ${estado}) | `scripts/ci/ci-local.mjs` |
| PRIVATE-SOURCE | `scripts/ci/command-palette-contacts.unit.mjs` |
| não deve carregar lista nem gravar dados | `scripts/ci/command-palette-contacts.unit.mjs` |
| Artifact-id sem arquivo correspondente | `scripts/ci/contexto-publicacao.unit.mjs` |
| Download simulado falhou: ${failDownload} | `scripts/ci/contexto-publicacao.unit.mjs` |
| I/O não permitido | `scripts/ci/e2e-auth-diagnostics.unit.mjs` |
| credential-canary password-canary | `scripts/ci/e2e-auth-isolation.unit.mjs` |
| leitura proibida: ${key} | `scripts/ci/e2e-auth-isolation.unit.mjs` |
| password-canary | `scripts/ci/e2e-auth-isolation.unit.mjs` |
| I/O externo proibido nesta simulação | `scripts/ci/e2e-auth-setup.unit.mjs` |
| Leitura de dados sensiveis proibida | `scripts/ci/e2e-auth-setup.unit.mjs` |
| [E2E setup/ISOLATION_PROOF] prova recusada | `scripts/ci/e2e-auth-setup.unit.mjs` |
| prazo simulado | `scripts/ci/e2e-auth-setup.unit.mjs` |
| forbidden- | `scripts/ci/e2e-email-navigation-diagnostics.unit.mjs` |
| SENSITIVE-RAW-NATIVE | `scripts/ci/e2e-http-regressions.unit.mjs` |
| rede proibida neste teste | `scripts/ci/e2e-isolated-alert.unit.mjs` |
| fixture-refusal | `scripts/ci/e2e-isolated-fixture-access.unit.mjs` |
| controlled missing file | `scripts/ci/e2e-isolated-fixtures.unit.mjs` |
| unexpected file read | `scripts/ci/e2e-isolated-fixtures.unit.mjs` |
| unexpected mutation:  | `scripts/ci/e2e-isolated-images.unit.mjs` |
| bad JWT | `scripts/ci/e2e-isolated-loader.unit.mjs` |
| bad signature | `scripts/ci/e2e-isolated-loader.unit.mjs` |
| bundle denied | `scripts/ci/e2e-isolated-loader.unit.mjs` |
| stat denied | `scripts/ci/e2e-isolated-loader.unit.mjs` |
| worker error | `scripts/ci/e2e-isolated-loader.unit.mjs` |
| credentials read before gateway verification | `scripts/ci/e2e-isolated-login-seed.unit.mjs` |
| credentials read before isolation | `scripts/ci/e2e-isolated-login-seed.unit.mjs` |
| network blocked | `scripts/ci/e2e-isolated-network-contexts.unit.mjs` |
| Unexpected controlled boundary:  | `scripts/ci/e2e-isolated-provider-readiness.unit.mjs` |
| diagnostic-write-failed | `scripts/ci/e2e-isolated-provider-readiness.unit.mjs` |
| disk-full | `scripts/ci/e2e-isolated-provider-readiness.unit.mjs` |
| must-not-read-service-role | `scripts/ci/e2e-isolated-provider-readiness.unit.mjs` |
| … +2095 linhas — lista completa em `context.json` | |

## J. Controle de acesso no código (checagens de perfil/permissão)

| Valor comparado | Arquivo |
|---|---|
| `bwp` | `analise-prs/variantes-261118/claude_pink__cool-dijkstra-xk9ek2/scripts/ci/aplicar-perimetro.mjs` |
| `undefined` | `analise-prs/variantes-261118/claude_pink__cool-dijkstra-xk9ek2/scripts/ci/aplicar-perimetro.mjs` |
| `agent` | `src/components/admin/TrainingMode.tsx` |
| `customer` | `src/components/admin/TrainingMode.tsx` |
| `admin` | `src/components/admin/useAdminData.ts` |
| `admin` | `src/components/agents/AgentsView.tsx` |
| `supervisor` | `src/components/agents/AgentsView.tsx` |
| `null` | `src/components/auth/ProtectedRoute.tsx` |
| `admin` | `src/components/calls/TelefoniaView.tsx` |
| `supervisor` | `src/components/calls/TelefoniaView.tsx` |
| `undefined` | `src/components/contacts/BulkActionsBar.tsx` |
| `vendor` | `src/components/copilot/RadarLearningPanel.tsx` |
| `true` | `src/components/inbox/ConversationListSidebar.tsx` |
| `admin` | `src/components/inbox/WhisperMode.tsx` |
| `supervisor` | `src/components/inbox/WhisperMode.tsx` |
| `intermediary` | `src/components/inbox/copilot/DecisionMakerBadge.tsx` |
| `unknown` | `src/components/inbox/copilot/DecisionMakerBadge.tsx` |
| `granted` | `src/components/monitoring/hooks/useMonitoringNotifications.ts` |
| `value` | `src/components/multiplix/MultiplixView.tsx` |
| `denied` | `src/components/notifications/PushNotificationCard.tsx` |
| `admin` | `src/components/permissions/PermissionMatrix.tsx` |
| `permissionId` | `src/components/permissions/PermissionMatrix.tsx` |
| `role` | `src/components/permissions/PermissionMatrix.tsx` |
| `denied` | `src/components/security/SecurityNotificationsPanel.tsx` |
| `granted` | `src/components/security/SecurityNotificationsPanel.tsx` |
| `admin` | `src/components/security/SecurityOverview.tsx` |
| `admin` | `src/components/security/SecurityView.tsx` |
| `false` | `src/components/talkx/analytics/TalkXCampaignLogsCard.tsx` |
| `owner` | `src/components/team-chat/GroupManagementDialog.tsx` |
| `owner` | `src/components/team-chat/useTeamChatPanel.ts` |
| `vendor` | `src/hooks/copilot/radarMockData.ts` |
| `string` | `src/hooks/copilot/useCopilotSession.ts` |
| `profileId` | `src/hooks/gamification/useAgentCelebrations.ts` |
| `rp` | `src/hooks/system/useAppBootstrap.ts` |
| `denied` | `src/hooks/system/usePushNotifications.ts` |
| `granted` | `src/hooks/system/usePushNotifications.ts` |
| `granted` | `src/hooks/system/useSecurityPushNotifications.ts` |
| `admin` | `src/hooks/system/useUserRole.ts` |
| `role` | `src/hooks/system/useUserRole.ts` |
| `rolePermission` | `src/hooks/system/useUserRole.ts` |
| `supervisor` | `src/hooks/system/useUserRole.ts` |
| `leader` | `src/lib/calls/tabLeaderStore.ts` |
| `next` | `src/lib/calls/tabLeaderStore.ts` |
| `admin` | `src/pages/admin/useRolesPageState.ts` |
| `agent` | `src/pages/admin/useRolesPageState.ts` |
| `supervisor` | `src/pages/admin/useRolesPageState.ts` |
| `admin` | `src/providers/QuarantineMonitorProvider.tsx` |
| `supervisor` | `src/providers/QuarantineMonitorProvider.tsx` |
| `boolean` | `src/types/emailContactContext.ts` |
| `undefined` | `src/types/emailContactContext.ts` |
| `denied` | `src/utils/notificationSounds.ts` |
| `granted` | `src/utils/notificationSounds.ts` |
| `anon` | `supabase/functions/_shared/crm-integration-contract.ts` |
| `service_role` | `supabase/functions/_shared/crm-integration-contract.ts` |
| `true` | `supabase/functions/ai-kb-ingest/index.ts` |
| `true` | `supabase/functions/approve-password-reset/index.ts` |
| `true` | `supabase/functions/elevenlabs-voice-design/index.ts` |
| `true` | `supabase/functions/external-db-bridge/index.ts` |
| `admin` | `supabase/functions/invite-user/index.ts` |
| `agent` | `supabase/functions/invite-user/index.ts` |
| `supervisor` | `supabase/functions/invite-user/index.ts` |
| `true` | `supabase/functions/migrate-media-storage/index.ts` |
| `true` | `supabase/functions/multiplix-dispatch/index.ts` |
| `customers_own` | `supabase/functions/multiplix-dispatch/actions/audience.ts` |
| `string` | `supabase/functions/multiplix-dispatch/actions/audience.ts` |
| `true` | `supabase/functions/multiplix-dispatch/actions/lifecycle.ts` |
| `true` | `supabase/functions/multiplix-dispatch/actions/listing.ts` |
| `true` | `supabase/functions/multiplix-send/index.ts` |
| `true` | `supabase/functions/recover-corrupted-audios/index.ts` |
| `admin` | `supabase/migrations/20260830080000_fn_is_admin_and_fix_permissions_rls.sql` |
| `admin` | `supabase/migrations/20260902023200_consolidate_rls_select_messages_contacts.sql` |
| `postgres` | `supabase/migrations/20260925120000_fix_messages_insert_rls_contact_visibility.sql` |
| `owner` | `supabase/migrations/20260927270018_team_chat_e28_fix_find_or_create_race.sql` |
| `anon` | `supabase/migrations/20260927340000_fix_add_agent_xp_negative_and_guard.sql` |

## K. Testes como especificação (26207 testes em 2805 arquivos — nomes completos em `context.json`)

| Arquivo | Testes | Exemplos do que o sistema DEVE fazer |
|---|---|---|
| `scripts/db-audit/check-migration-drift.test.mjs` | 80 | aceita migration com nome e SQL equivalentes no ledger · aceita registro legado sem name/statements, sem inventar evidencia · fixa arquivo legado por hash sem chamar seus bytes de conteudo historico · name-and-file-pinned falha para arquivo/nome alterado ou SQL recuperado no ledger … |
| `src/components/catalog/__tests__/catalogShared.test.tsx` | 80 | catalogShared · formatPrice formata em BRL pt-BR · formatPrice arredonda para 2 casas · formatStock adiciona sufixo  … |
| `src/components/settings/__tests__/MediaLibraryAdmin.test.tsx` | 80 | MediaLibraryAdmin · Main Component Rendering · renders the main title · renders the description … |
| `src/components/talkx/__tests__/useCampaignEditor.test.tsx` | 80 | useCampaignEditor — draft integrity · rejects a nonexistent local DST time instead of silently moving the scheduled instant · converts a valid time after the DST transition using the offset in effect at that time · rejects an ambiguous local DST time instead of arbitrarily choosing one occurrence … |
| `src/components/team-chat/__tests__/team-chat-exhaustive-audit.test.ts` | 80 | Team Chat — Exhaustive Audit · Input Area Edge Cases · should not send empty/whitespace-only messages · should have character limit enforcement … |
| `src/hooks/__tests__/useExternalCatalog.test.ts` | 80 | useExternalCatalog · Initialization · initializes with empty state · exposes all expected methods … |
| `supabase/functions/multiplix-send/index.test.ts` | 80 | personalize resolve {{empresa}} com o nome da empresa · personalize resolve {{saudacao}} para um período válido do dia · personalize mantém o texto byte a byte E reporta {{empresa}} sem valor em missing (MX06) · personalize usa fallback [variavel] para placeholder fora do conjunto fixo (nunca lança) … |
| `supabase/functions/evolution-api/index.test.ts` | 77 | R2-API-001: ${action} sem papel devolve 403 e não produz I/O no provedor · R2-API-001: admin conserva a operação (set-webhook chega ao provedor) · R2-API-001: ${action} sem papel devolve 403 e não produz I/O no provedor · R2-API-001: ação desconhecida com admin passa o gate e cai no 404 do handler … |
| `supabase/functions/_shared/promo-tarefas/contrato.test.ts` | 75 | o registro tem os 63 contratos da espinha e dos acrescimos · cada contrato diz quem e o dono e para quem vai · tipo ou versao sem contrato registrado levanta erro (nunca passa calado) · pedido.criado com todos os ids e aprovado … |
| `src/components/talkx/__tests__/talkxTemplateFile.test.ts` | 72 | X093 · talkxTemplateFile — parseTemplateFile · CSV básico com cabeçalho name;content · CSV com BOM é limpo · CSV com aspas duplas em campo … |
| `supabase/functions/send-scheduled-report/index.test.ts` | 71 | auth: sem identidade → 401 e zero lookup/Resend/service-role · auth: x-cron-secret errado → 401 sem efeito · auth: CRON_SECRET vazio → x-cron-secret não autoriza (fail closed) · auth: Bearer inválido → 401 sem efeito … |
| `src/lib/__tests__/emailHtml.test.ts` | 70 | sanitizeEmailHtml — XSS básico · remove <script> · remove event handlers (onclick, onerror, onload) · remove javascript: em href … |
| `src/hooks/__tests__/useEvolutionApi.test.ts` | 69 | useEvolutionApi - Exhaustive Test Suite · Initialization · starts with isLoading = false · exposes all supported functions … |
| `src/hooks/__tests__/useSipClient.test.ts` | 69 | useSipClient · should start with disconnected status · should set connecting status when connect is called · should become registered when registerer fires Registered … |
| `supabase/functions/talkx-send/index.test.ts` | 69 | personalize resolves the built-in placeholders (nome/apelido/empresa/saudacao) · personalize falls back to a bracket placeholder for an unresolved variable instead of throwing · personalize substitutes the real value when the contact has that custom field · personalize resolves multiple custom values in the same message … |
| `src/lib/journey/__tests__/mappers.test.ts` | 68 | mapMessages · agrupa mensagens seguidas do MESMO autor em até 10 min · na virada de 10 min: exatamente 10 min agrupa, 10 min + 1 ms não agrupa · autores diferentes não entram na mesma rajada … |
| `src/lib/journey/__tests__/periodRange.test.ts` | 64 | resolveRange — atalhos (D04) · any devolve intervalo aberto e não marca inválido · today cobre o dia inteiro do relógio do aparelho · ${preset} começa em (hoje − ${dias - 1}) 00:00 e vai até o fim de hoje … |
| `supabase/functions/_shared/ai-usage.test.ts` | 63 | logAiUsageDetached: com EdgeRuntime.waitUntil, entrega a promessa ao runtime sem bloquear · registrarConsumoDeDiagnostico: export do ai-proxy preserva o consumo provider_test · logAiUsageDetached: sem EdgeRuntime.waitUntil, AGUARDA a promessa até o insert concluir · ai-proxy: os logs de consumo usam  … |
| `src/components/inbox/location-picker/__tests__/useAddressAutocomplete.test.tsx` | 62 | useAddressAutocomplete · proximidade depende das coordenadas, não da identidade do objeto · %s: centro equivalente conserva destaque e seleção sem repetir a busca · novo objeto com coordenadas zero não aborta nem substitui a consulta em voo … |
| `supabase/functions/message-delivery/index.test.ts` | 58 | message delivery rejects methods other than POST before reading secrets · message delivery rejects unauthenticated callers before reading the body · message delivery builds an Evolution poll only from a valid persisted payload · message delivery rejects a malformed persisted contact payload … |
| `src/lib/calls/adapters/__tests__/CallEngine.test.ts` | 55 | SipCallAdapter.setMuted (T18) · muteia a track de áudio e devolve o estado LIDO (não o pedido) · desmuta a track e devolve o estado lido · sem mídia devolve null, para o chamador decidir pela intenção … |
| `src/components/settings/theme/__tests__/presets.test.ts` | 54 | §1 catálogo · tem 19 presets com ids únicos · corporate é o primeiro · ordem é clássicas (10) seguidas de GX (9) … |
| `supabase/functions/crm-integration/index.test.ts` | 53 | sidebar lookup resolves the expected RPC and logs only bounded telemetry · sidebar lookup returns 409 when the stable identity differs · intelligence lookup returns 409 when the stable identity differs · intelligence lookup resolves when the external identity matches the stable link … |
| `src/components/talkx/__tests__/TalkXView.route.test.tsx` | 51 | TalkXView wizard route integration · restores the routed draft and its requested step on first render · autosave do rascunho novo não remonta o wizard quando a lista de campanhas recarrega · voltar entre passos do rascunho novo não expulsa o usuário enquanto a lista não traz o rascunho … |
| `src/lib/journey/__tests__/stats.test.ts` | 50 | computeJourneyStats — totais por categoria (S074) · conta cada categoria separada e a soma em  · linha com data inválida não entra na conta nem produz NaN · entrada vazia devolve zeros sem estourar … |
| `src/components/ai/__tests__/AutoTicketClassifier.test.tsx` | 49 | AutoTicketClassifier · Rendering · renders title · renders auto-classify switch … |
| `src/components/ai/__tests__/ChurnPredictionDashboard.test.tsx` | 49 | ChurnPredictionDashboard · Rendering · renders title · renders subtitle … |
| `src/components/inbox/contact-details/__tests__/ContactHeaderSection.test.tsx` | 49 | ContactHeaderSection · renders contact first name · renders company name · does not render phone number or WhatsApp link … |
| `src/components/omnichannel/__tests__/OmnichannelInbox.test.tsx` | 49 | OmnichannelInbox · Projeção canônica de conversas · mostra a última mensagem de cada conversa em vez de só o cadastro · marca não lidas com a contagem vinda da projeção … |
| `src/hooks/inbox/__tests__/useInboxBulkActions.test.ts` | 49 | useInboxBulkActions — seleção · estado inicial: fora do modo de seleção, sem ids e sem loading · toggleSelectionMode liga e, ao desligar, limpa a seleção · toggleSelection alterna o id e devolve um Set NOVO (não muta o anterior) … |
| `src/hooks/integrations/__tests__/useTalkXTemplates.test.ts` | 48 | useTalkXTemplates — listagem · carrega a lista com o select do criador e a ordem por uso/atualizacao · expoe lista vazia quando o banco responde null · propaga o erro de RLS/rede da listagem (nao engole) … |
| `src/hooks/system/__tests__/useDiagnosticsData.test.ts` | 48 | useDiagnosticsData — mensagens da janela de 24 h · conta só as mensagens do agente dentro da janela e calcula as taxas · as falhas recentes trazem só id, horário e motivo — sem nome nem conteúdo · base vazia: taxas 0 (sem divisão por zero) e nenhuma busca de contato … |
| `tests/contracts/ai-routing.contract.test.ts` | 47 | IA-031/034 — resolveProvider: um padrão por finalidade, nunca arbitrário · exatamente 1 padrão ativo para a finalidade → resolve para ele · 0 padrões → NO_PROVIDER (a ausência vira indisponibilidade explícita) · 2+ padrões para a mesma finalidade → AMBIGUOUS_PROVIDER (jamais escolher uma) … |
| `src/components/performance/__tests__/PerformanceMonitor.test.tsx` | 46 | PerformanceMonitor · Rendering · renders title · renders subtitle … |
| `src/hooks/integrations/__tests__/useTalkXInsights.test.ts` | 45 | pickBestHour (IA-167) · usa a hora em America/Sao_Paulo e expõe a amostra · abstém-se quando nenhuma hora alcança a amostra mínima · pickBestTemplate (IA-168) … |
| `src/components/security/__tests__/AuditLogDashboard.test.tsx` | 44 | AuditLogDashboard · Query columns · selects explicit columns instead of * for audit_logs · a lista de 200 pede ordem determinística, com desempate por id … |
| `src/hooks/integrations/__tests__/useTalkXSegments.test.ts` | 44 | rulesToPostgrest · fails closed instead of dropping an unknown rule · keeps a valid rule as a PostgREST filter · escapes a trailing backslash before quoting, so the filter string cannot stay open … |
| `src/components/catalog/__tests__/ExternalProductManagement.test.tsx` | 43 | ExternalProductManagement · mostra o título e a contagem total de produtos · E32: chip de sync recente mostra  · E32: chip de sync com mais de 24h mostra data/hora (tom neutro) … |
| `tests/contracts/ai-image-input.contract.test.ts` | 43 | toInlineImage — caminho autenticado do Storage · baixa o objeto %s com service role e monta a data URL byte a byte · normaliza o mime com parâmetros do content-type · codifica cada segmento do caminho sem quebrar a URL do objeto … |
| `src/components/catalog/__tests__/CatalogRail.test.tsx` | 42 | CatalogRail — E51 banner · renderiza a copy do banner e nao inclui o placeholder do mock · usa o 1o produto em destaque COM imagem (ignora destaque sem foto) · le a foto de primary_image_url (campo canonico do ExternalProduct) … |
| `src/components/catalog/__tests__/SendProductDialog.test.tsx` | 42 | SendProductDialog — Fase 7 (E72-E75 parcial) · mostra o contador de caracteres da mensagem (E73) · acima de 2000 caracteres, desabilita  · dentro do limite,  … |
| `src/hooks/__tests__/useNotificationSettings.test.tsx` | 42 | useNotificationSettings · loads settings on mount · has default settings when no user · exposes updateSettings function … |
| `src/providers/__tests__/CallSessionProvider.test.tsx` | 42 | CallSessionProvider (T10) · aceite:  · openDialer emite zapp:navigate e sincroniza useNavigationHistory para voip · mantém os campos que a UI antiga consome (TelefoniaView/DialPad/ActiveCallBar) … |
| `src/hooks/chat/__tests__/useForwardMessage.test.ts` | 41 | useForwardMessage — carga dos destinos ao abrir · só consulta o banco quando  · com allowGroups=false não busca a tabela de grupos · erro de rede/RLS ao buscar contatos: lista vazia, erro registrado e isLoading de volta a false … |
| `supabase/functions/connection-health-check/index.test.ts` | 41 | E24: cada conexão consulta o provedor com o token DELA, nunca com a chave global · E24: sem token próprio no Vault a instância não é consultada com a credencial de outra · E24: falha ao LER a credencial do Vault não usa a rede e registra o motivo · E25: GO logada SEM socket (Connected:false, LoggedIn:true) → degraded, nunca healthy … |
| `tests/contracts/ai-vision-classifiers-mock.contract.test.ts` | 41 | (1) visão: imagem embutida em DATA URL, download autenticado e modelo do servidor · classify-emoji baixa no servidor e envia  · classify-sticker segue a MESMA rota: data URL embutida e endpoint de visão · o endpoint do provedor de TEXTO padrão NUNCA é chamado quando a modalidade é visão … |
| `src/hooks/analytics/__tests__/useGoalsDashboard.test.tsx` | 40 | useGoalsDashboard — funções de cor (limites) · progresso %i%% usa %s · fundo do progresso %i%% usa %s · oferece exatamente os três períodos do produto … |
| `src/lib/calls/adapters/__tests__/SipCallAdapter.test.ts` | 40 | SipCallAdapter — host, destino e validação do número (T09) · o host da URI vem do UA, não da sessão · é discável quando a URI resolve, e a URI leva o número com o host do UA · número malformado (a URI não resolve) não é discável … |
| `tests/contracts/ai-rate-limit-e-orcamento.contract.test.ts` | 40 | (1) sharedRateLimit: contador atômico com decisão inclusiva (IA-043) · dentro do limite → allowed · no limite EXATO → allowed (limite é inclusivo) · acima do limite → bloqueado … |
| `src/components/catalog/__tests__/ProductDetailDialog.test.tsx` | 39 | ProductDetailDialog — Fase 6 (galeria, SKU, rodapé) · mostra o contador  · com 1 imagem so nao mostra contador · seta → avanca a galeria e atualiza o contador … |
| `tests/contracts/ai-generate.contract.test.ts` | 39 | (1) interface congelada: o despacho existe com a forma do desenho · o módulo existe no caminho congelado e exporta generateWithRouting · GenerateParams carrega os 11 campos do desenho (lista pinada) · GenerateResult carrega os 10 campos do desenho (lista pinada) … |
| `tests/contracts/ai-jobs-estados-e-durabilidade.contract.test.ts` | 39 | (1) vocabulário congelado: os 7 estados nos três artefatos (IA-046) · worker  · interface  · banco: o check de ai_jobs.status contém exatamente os 7 congelados (e nada mais) … |
| `src/components/calls/__tests__/DialPad.test.tsx` | 38 | DialPad · renders all 12 dial buttons · renders sub-labels for digits 2-9 and 0 · renders number input when not in call … |
| `src/components/inbox/__tests__/template-utils.test.ts` | 38 | AVAILABLE_VARIABLES · lista as 7 variáveis oferecidas ao usuário, sem chave repetida · não oferece {{protocolo}}: não existe protocolo real e inventado é pior que nenhum · toda variável tem rótulo, exemplo e ícone … |
| `src/hooks/chat/__tests__/useScheduledReports.test.tsx` | 38 | useScheduledReports — leitura · carrega os relatórios do mais recente para o mais antigo · erro de leitura (RLS/rede) avisa o usuário e encerra o carregamento · useScheduledReports — destinatários … |
| `supabase/functions/_shared/__tests__/evolution-go-routes.test.ts` | 38 | sendText mapeia para /send/text com auth de instância · sendText traduz mentionsEveryOne e mentioned apenas quando presentes · sendMedia mapeia media→url e mediatype→type · sendWhatsAppAudio força type ptt e aceita audio ou media … |
| `supabase/functions/ai-transcribe-audio/index.test.ts` | 38 | SL-195a: magic bytes vencem metadado divergente — OGG servido como audio/mpeg vai como audio/ogg · SL-195a: magic bytes vencem metadado divergente — MPEG servido como audio/ogg vai como audio/mpeg · SL-195a: assinatura não reconhecida mantém o fallback do metadado declarado (não regride) · SL-195a: resolveTranscriptionAudioFormat marca a fonte da decisão … |
| `supabase/functions/talkx-link/index.test.ts` | 38 | mergeUtm adiciona os UTM ao destino sem query · mergeUtm não sobrescreve parâmetro existente do destino · mergeUtm preserva URL sem link e URL inválida · GET registra clique e redireciona com UTM do link … |
| `src/components/talkx/__tests__/TalkX.test.tsx` | 37 | useTalkX · initializes with empty campaigns · has null selectedCampaignId by default · setSelectedCampaignId updates state … |
| `src/components/talkx/report/__tests__/TalkXCampaignReport.test.tsx` | 37 | talkxReportData · talkxReportSeriesFromRows · retorna array vazio para entrada vazia · agrupa 2 envios do mesmo dia em um único balde … |
| `src/lib/__tests__/mediaVolumeStore.test.ts` | 37 | mediaVolumeStore · default e leitura · nasce com 80 e sem mute (E01) · mantém a identidade do snapshot quando nada muda (exigência do useSyncExternalStore) … |
| `src/services/__tests__/evolution.service.test.ts` | 37 | getEvolutionInstances · traduz a view segura: instance_name vem de  · devolve lista vazia quando a view volta vazia ou null (nunca undefined) · propaga o erro de leitura (RLS 42501) em vez de devolver lista vazia … |
| `supabase/functions/auth-login/index.test.ts` | 37 | negação por IP (403) responde ANTES de body/credenciais/efeitos · negação por país (403) não chama autenticação nem grava tentativa · erro de decisão responde 503 (indecidível, sem vazar regras) · bloqueio por país registra log_login_block com IP, país, motivo e user-agent … |
| `src/components/security/__tests__/RateLimitConfigPanel.test.tsx` | 36 | RateLimitConfigPanel · Rendering · renders title · renders description … |
| `src/components/talkx/__tests__/talkxRoute.test.ts` | 36 | Talk X route contract (X052) · sem parâmetros abre a Visão geral e não normaliza nada · lê a aba e a sub-visão gravadas · tab=monitor é aba conhecida e não pede normalização … |
| `src/features/talk-me/__tests__/TalkMeView.test.tsx` | 36 | TalkMeView · mostra os dados reais e mantém o atendimento mais antigo selecionado · navega manualmente sem autoplay e oferece fallback para áudio e cadastro incompleto · aceita uma única identidade e só abre o chat depois da confirmação do servidor … |
| `src/hooks/gamification/__tests__/useLeaderboard.test.tsx` | 36 | useLeaderboard — leitura do servidor · pede o ranking à RPC com o período corrente e o teto da equipe inteira · refaz a consulta com o período escolhido na tela · mapeia a linha da RPC para o modelo da tela … |
| `src/lib/__tests__/slaTimeline.test.ts` | 36 | slaStatusForDuration · sem duração não há situação · sem prazo válido não há situação · dentro do prazo com folga é  … |
| `src/components/email/__tests__/EmailChatThread.test.tsx` | 35 | EmailChatThread · preserva a leitura antiga, avisa sobre nova mensagem e desce sob comando · não usa rolagem animada quando movimento reduzido está ativo · lifecycle: setSelectedThreadId … |
| `src/components/inbox/__tests__/linkPreviewUtils.test.ts` | 35 | isImageUrl · aceita as extensões de imagem conhecidas · ignora maiúsculas/minúsculas · aceita quando a extensão vem antes de query string … |
| `src/components/inbox/copilot/__tests__/RadarPanel.test.tsx` | 35 | RadarPanel CV-051 · renderiza o painel com aria-label  · renderiza versão recolhida com botão de expandir · chama onToggleCollapsed ao clicar em recolher … |
| `src/lib/__tests__/chartColors.test.ts` | 35 | chartColors · CHART_COLORS · has primary colors · has semantic colors … |
| `src/components/inbox/contact-details/__tests__/EditContactDialog.test.tsx` | 34 | EditContactDialog · renders dialog title · pre-fills contact name · pre-fills contact phone … |
| `src/features/talk-me/__tests__/useTalkMeQueue.test.tsx` | 34 | useTalkMeQueue · não consulta as RPCs enquanto a feature flag está desabilitada · carrega apenas a fila autorizada, normaliza os dados e remove o contato após o aceite · bloqueia duplo clique local enquanto o primeiro aceite aguarda o servidor … |
| `src/lib/__tests__/formatters.test.ts` | 34 | formatRelativeTime · usa o sufixo e o locale pt-BR em minutos · aceita string ISO e epoch (número) · formatSmartDate … |
| `src/lib/__tests__/mapboxGeocode.test.ts` | 34 | reverseGeocodeAddress · consulta lng,lat em pt com o token e devolve o place_name · coordenadas praticamente iguais (~1 m) e chamadas simultâneas compartilham uma consulta · estoura o timeout, aborta a requisição e devolve null … |
| `src/lib/__tests__/zappSchemas.test.ts` | 34 | zappSchemas · contatoSchema · validates valid contact · rejects missing nome … |
| `src/lib/calls/__tests__/phone.test.ts` | 34 | normalizeE164BR · normaliza os 10 formatos de entrada para a mesma forma E.164 · mantém fixo de 10 dígitos (assinante começando em 2–5) · recompõe o nono dígito em vários DDDs … |
| `tests/contracts/ai-capabilities.contract.test.ts` | 34 | IA-036 — BASE_CAPABILITIES: cada tipo anuncia apenas o que garante · lovable_ai: texto + tools/json/streaming · openai_compatible: texto + tools/json/streaming · google_gemini: texto + tools/json/streaming … |
| `src/components/catalog/__tests__/ExternalProductCatalog.test.tsx` | 33 | ExternalProductCatalog — CT-15 (primitivos da tela principal) · renderiza a grade com CatalogProductCard e a paginação do Talk X · mostra o estado vazio do Talk X quando não há produtos · mostra o estado de dados indisponíveis quando a edge falha (CATALOG_UPSTREAM_ERROR) … |
| `src/components/inbox/__tests__/LocationPicker.test.tsx` | 33 | LocationPicker · não oferece localização em tempo real (o provedor só entrega localização pontual) · mantém  · envia só coordenadas, nome e endereço — sem o campo isLive — e fecha o diálogo … |
| `src/components/mfa/__tests__/MFABackupCodes.test.tsx` | 33 | MFABackupCodes · Rendering · renders title and description · renders exactly 10 backup codes by default … |
| `src/lib/calls/__tests__/session.test.ts` | 33 | session — estado inicial · devolve um objeto novo, ocioso e sem sessão · session — transições válidas (Apêndice C) · ${caso.de} + ${caso.evento.type} → ${caso.para} … |
| `supabase/functions/multiplix-audience/index.test.ts` | 33 | F08: só destinatário classificado como eligible entra no disparo · F08: linha sem company_id não vira destinatário · F08: sem classificação explícita o destinatário entra como eligible · F08: campos que não existem no contrato não passam para a RPC … |
| `src/components/email/__tests__/EmailContactPanel.test.tsx` | 32 | EmailContactPanel · renders only the safe company fields returned by the Email context · does not mistake a disabled CRM integration for a missing company · informs an authorized user when the explicit company link fails … |
| `src/components/gmail/__tests__/EmailComposer.test.tsx` | 32 | EmailComposer — inicialização e comportamento de envio · modo new: campo Para vazio e botão Enviar desabilitado · restaura rascunho isolado da conta e sinaliza anexos que precisam ser selecionados novamente · remove a sessão local e o draft remoto ao confirmar descarte de conteúdo restaurado … |
| `src/components/onboarding/__tests__/OnboardingTour.test.tsx` | 32 | TourProvider · provides default inactive state · starts tour with steps · navigates forward through steps … |
| `src/hooks/__tests__/useResourcePrefetch.test.ts` | 32 | usePrefetch · exposes prefetch function · exposes schedulePrefetch function · exposes cancelPrefetch function … |
| `src/hooks/integrations/__tests__/useGmail.test.ts` | 32 | useGmail · accounts query · retorna lista via callGmailFunction · fallback para supabase.rpc quando callGmailFunction lança … |
| `src/lib/__tests__/accessError.test.ts` | 32 | isAccessDeniedError — entradas inválidas · false para null · false para undefined · false para string … |
| `src/lib/__tests__/pdfThumbnail.test.ts` | 32 | renderPdfThumbnail — pdfjs-dist só sob demanda · não carrega pdfjs-dist no import do módulo e só o carrega na primeira miniatura · não tem import estático de pdfjs-dist no arquivo-fonte (o contrato M03 varre o resto) · aponta o worker para o asset resolvido com ?url e manda os BYTES baixados ao getDocument … |
| `src/lib/calls/__tests__/callStatus.test.ts` | 32 | normalizeStatus · mantém o status persistido  · traduz o legado completed → ended · traduz o legado ongoing → answered … |
| `supabase/functions/external-send-message/index.test.ts` | 32 | sem segredo configurado a edge falha fechada (503) · segredo curto nao autoriza nada · segredo correto autoriza e segredo errado nao · service_role e CRON_SECRET nao sao credencial de outro sistema (401) … |
| `src/components/inbox/__tests__/PlaybackSpeed.test.tsx` | 31 | AudioMessagePlayer - Playback Speed Controls · renders speed button with default 1x · speed button is visible for sent messages · speed button is visible for received messages … |
| `src/components/inbox/__tests__/useInteractiveMessage.test.ts` | 31 | useInteractiveMessage — limites do WhatsApp · aceita 3 botões e recusa o 4º com aviso · aceita 10 seções e recusa a 11ª com aviso · aceita 10 itens numa seção e recusa o 11º com aviso … |
| `src/components/inbox/location-picker/__tests__/useLocationPicker.test.tsx` | 31 | useLocationPicker · carrega o mapa e limpa o spinner no evento load · container que só aparece depois da troca de aba ainda cria o mapa e arma o watchdog · timeout do token vira mensagem de timeout e é reportado … |
| `src/components/notifications/__tests__/SoundVolumeControl.test.tsx` | 31 | SoundVolumeControl — sobe e desce o volume dos alertas · com o painel aberto, sobe o volume de 5 em 5 com a roda para cima · com o painel aberto, desce o volume de 5 em 5 com a roda para baixo · com o painel FECHADO a roda não mexe no volume (B5 — rolar a sidebar não ajusta) … |
| `src/components/talkx/__tests__/TalkXCampaignScheduled.test.tsx` | 31 | Tela 10 — configurações de agendamento (X137) · separa data e horário na parede local do fuso da campanha · o mínimo da data é hoje NO FUSO DA CAMPANHA, não hoje em UTC · salvar grava o mesmo instante e o mesmo fuso que foram lidos, com o perfil e a supressão … |
| `src/hooks/analytics/__tests__/useAIStats.test.tsx` | 31 | calculateTrend — variação entre janelas · (%s -> %s) = %s/change %s/%% %s · variação abaixo de 1% é reportada como estável, sem número inventado · DASH-074: anterior zero com atual positivo é alta SEM base — nunca  … |
| `src/hooks/evolution/__tests__/useEvolutionApiCore.test.ts` | 31 | tempo limite: 45 s com AbortController · aborta a chamada pendurada e sobe erro em pt-BR com  · não aborta antes da hora: em 44,999 s a chamada continua em voo e o signal segue vivo · resposta que chega antes do limite não é abortada depois: o timer não sobra … |
| `supabase/functions/promogifts-catalog/index.actions.test.ts` | 31 | CT-77 sem Authorization devolve 401 e nem toca no client externo · CT-77 ação desconhecida devolve 422 no envelope único · CT-77 sem secrets do catálogo (e sem client injetado) devolve 503 CATALOG_NOT_CONFIGURED · CT-77 list_products devolve data + meta.total e aplica busca sem acento e OR de cores … |
| `src/components/inbox/chat/motion/__tests__/chat-motion.test.tsx` | 30 | AnimatedNumber · (1) com movimento reduzido entrega o valor final na hora, em pt-BR · (2) sem redução conta de 0 até o valor EXATO (não para em  · ShimmerSkeleton … |
| `src/components/inbox/tabs/__tests__/FileCard.test.tsx` | 30 | FileCard — layout do mockup (R04, S28–S31) · S28: a linha 1 e o nome; o nome completo/tecnico fica na dica · S29: a linha 2 e so tipo · tamanho, com virgula no decimal · S30: a linha 3 e a data curta do cartao … |
| `src/hooks/business/__tests__/useCrisisRoomAlerts.test.tsx` | 30 | planCrisisAlertSync · abre alerta quando a métrica cruza o limiar e não há ativo · não duplica: já há ativo da mesma métrica e severidade · escalada warning -> critical fecha o ativo e abre outro … |
| `src/hooks/copilot/__tests__/copilotSupervisorHooks.test.tsx` | 30 | useCopilotSellerSettings (CV-116) · sem linha o copiloto fica ligado · linha com opted_in=false desliga · desligar faz upsert da própria linha por seller_id … |
| `src/lib/__tests__/supervisorPriority.test.ts` | 30 | computePriority (regras P1-P4) · P1: sem atendente há exatamente 30 min (fronteira) · P1: 29 min sem atendente NÃO é P1 (fronteira abaixo) · P1: com atendente, 30 min de espera não dispara a regra de  … |
| `supabase/functions/_shared/promo-tarefas/horasUteis.test.ts` | 30 | somarDiasUteis / subtrairDiasUteis: fim de semana não conta: sexta + 1 = segunda; sábado + 1 = segunda · somarDiasUteis / subtrairDiasUteis: feriado no meio da semana é pulado · somarDiasUteis / subtrairDiasUteis: feriado na sexta + na segunda: quinta + 1 = terça · somarDiasUteis / subtrairDiasUteis: virada de ano: 31/12 + 1 = 02/01 com 01/01 feriado … |
| `tests/contracts/ai-resilience-prazos-retry.contract.test.ts` | 30 | (1) classifyFailure: transitório × permanente × estado desconhecido (IA-042) · %s → transient (pode reenviar) · %s → permanent (NUNCA reenviar) · erro de REDE (sem resposta HTTP) → transient … |
| `src/components/catalog/__tests__/ContactSelectionStep.test.tsx` | 29 | ContactSelectionStep · botão de enviar fica desabilitado sem contato selecionado · com contato selecionado, o botão habilita e mostra o nome · sem busca e sem resultados, mostra o estado vazio de  … |
| `src/components/inbox/tabs/journey/__tests__/JourneyStatsHero.test.tsx` | 29 | JourneyStatsHero — estrutura e dados · renderiza os dois blocos com os valores do contato e do período · mantém a grade de 2 colunas no celular e 4 no desktop nos dois blocos de cartões · com dados vazios mostra traços e estados vazios, sem quebrar … |
| `src/components/team-chat/__tests__/team-chat-comprehensive.test.ts` | 29 | Team Chat — autenticação · useSendTeamMessage recusa o envio sem perfil e não chega ao banco · useSendTeamMessage grava a mensagem quando há perfil · Team Chat — regras usadas pela produção … |
| `src/hooks/__tests__/useChatSearch.test.ts` | 29 | useChatSearch · returns empty results initially · searches text content after debounce · excludes deleted messages … |
| `src/hooks/chat/__tests__/useConversationActions.test.ts` | 29 | useConversationActions · archiveContact · arquiva pela RPC set_conversations_status (a mesma do /archive e do lote) e NÃO mexe no responsável · anuncia o novo estado no evento que atualiza chip/lista sem esperar refetch … |
| `src/hooks/system/__tests__/useGeoBlocking.test.ts` | 29 | useGeoBlocking — leitura dos dados · carrega settings e as duas listas, com ordem decrescente por created_at · lista vazia (data null) não quebra e vira lista vazia · exceção de rede na primeira leitura avisa e encerra o carregamento … |
| `src/lib/journey/__tests__/model.test.ts` | 29 | KIND_TO_CATEGORY · cobre todos os tipos finos e só eles · CATEGORY_META · cobre todas as categorias e só elas … |
| `src/services/__tests__/contact-bulk.service.test.ts` | 29 | emptyOutcome / pendingIds · emptyOutcome devolve listas NOVAS a cada chamada (mutar uma não afeta a outra) · pendingIds junta recusados e falhos, na ordem (recusados primeiro) · applyContactFieldUpdate … |
| `supabase/functions/assistant-gateway/index.test.ts` | 29 | 401 quando o JWT não autentica · 422 quando não há pedido · 503 da guarda de IA é repassado sem chamar capacidade · panorama devolve resposta com >=3 fontes e a origem de cada pedaço … |
| `tests/contracts/ia131-audio-meme-conteudo.contract.test.ts` | 29 | (1) ai-audio-input: download AUTENTICADO e limites · baixa o objeto no endpoint autenticado e devolve base64 + formato mp3 · identidade de serviço usa a service role EXPLÍCITA (fluxo interno) · sem storageIdentity falha FECHADO, sem nenhuma rede … |
| `src/components/contacts/__tests__/ExternalDataIntegration.test.tsx` | 28 | useExternalEmpresas · usa a ação estreita  · não cai mais no RPC admin-only nem no select genérico · sem  … |
| `src/components/gmail/__tests__/GmailInboxView.test.tsx` | 28 | GmailInboxView · exibe estado  · renderiza a lista de threads do inbox quando há conta ativa · pasta inicial (Inbox) consulta o rótulo INBOX e não filtra em memória … |
| `src/components/layout/__tests__/Sidebar.test.tsx` | 28 | Sidebar — nav primária e grupos compartilham uma única área de rolagem · Multiplix continua entre Contatos e Catálogo, e todos os três estão dentro do mesmo container com scroll · staff SEM a permissão nomeada não vê Multiplix na nav primária (papel não basta — F25) · agente COM a permissão nomeada vê Multiplix na nav primária (F25) … |
| `src/components/talkx/__tests__/TalkXHealthCard.test.tsx` | 28 | TalkXHealthCard — status atual (X148) · envio recente:  · envio parado:  · sem ajuda para abrir, o card não renderiza botão sem ação … |
| `src/components/ui/__tests__/VolumeDial.test.tsx` | 28 | VolumeDial — papel, nome e valores acessíveis · expõe role=slider focável com min/max/now/valuetext · usa valueLabel no centro e no texto falado quando informado · não tem violação de acessibilidade … |
| `src/hooks/crm/__tests__/useContactsSearch.test.tsx` | 28 | useContactsSearch — parâmetros enviados ao banco · primeira carga manda os parâmetros default e NÃO manda include_legacy · trocar de aba vira contact_type_filter e volta para a página 0 · useContactsSearch — paginação e contagem … |
| `src/hooks/system/__tests__/useDeepLinkTelefone.test.ts` | 28 | useDeepLinkTelefone — sem telefone na URL · não busca nada quando a URL não tem ?telefone= · useDeepLinkTelefone — número recusado · avisa e não busca quando o DDD não existe … |
| `src/lib/__tests__/telefoneBR.test.ts` | 28 | normalizarTelefoneBR — celular · 11 dígitos sem país ganha o 55 · 13 dígitos com país passa igual · formato +55 (11) 98765-4321 … |
| `supabase/functions/revoke-auth-sessions/index.test.ts` | 28 | global self: usuário comum pode revogar as próprias sessões sem ser admin · global de terceiro por usuário comum é recusado (403) · global de terceiro por admin é permitido (revoga por user_id) · local exige target_session_id … |
| `src/components/catalog/__tests__/useSendProduct.test.tsx` | 27 | useSendToContact — CT-04: caption na primeira foto, texto só sem foto · 3 fotos viram 3 mensagens (não 4), só a primeira com o texto como caption · sem foto, o texto vai como mensagem de texto (1 mensagem) · 1 foto usa o mesmo caminho de 1 mensagem (sem texto solto) … |
| `src/lib/__tests__/scenario-simulation.test.ts` | 27 | Simulação: computeChurnRisk (500 contatos aleatórios) · score sempre dentro de [0, 100] · riskLevel sempre coerente com o score · reasons nunca vazio e payload sempre completo … |
| `supabase/functions/_shared/__tests__/ai-response-contracts.test.ts` | 27 | análise bem formada passa e preserva os valores · sentiment fora do vocabulário canônico é rejeitado · sentimentScore em string é rejeitado (não vira 80) · sentimentScore fora da faixa 0-100 é rejeitado … |
| `supabase/functions/evolution-api/connect-go-token.test.ts` | 27 | connect: erro de rede/DNS na GO → 200 + go_unreachable (antes: 500 do catch-all) · connect: QR gerado grava tentativa  · connect: falha da GO grava  · connect: sem conexão cadastrada o histórico é ignorado e o connect segue normal … |
| `tests/contracts/ai-conversation-summary-contract.test.ts` | 27 | ai-conversation-summary — sem fallback que invente análise (IA-023) · não inventa defaults numéricos para sentimento/satisfação ausentes · não usa o fallback textual que sintetizava um resumo · não aplica o default de churnRisk nem clamp em braço … |
| `e2e/skins-e2e.spec.ts` | 26 | CP8 — fidelidade das 19 skins · as 19 skins aplicam as vars exatas do catálogo e a cor pintada (sidebar/fundo, ΔE76 ≤ 6) · modo claro mantém a skin: corporate, gx-classic e diversity · raio: GX trava em 10px, clássica em 14px, presets rápidos seguem livres … |
| `src/components/inbox/__tests__/VirtualizedRealtimeList.test.tsx` | 26 | VirtualizedRealtimeList — badge de canal e mini-avatar do atendente · mostra o badge do canal para Instagram, mas não para WhatsApp · esconde o mini-avatar quando a conversa é do próprio usuário logado (compara com o profile.id, não com o auth id — #349) · sem entrada no agentsMap para o assigned_to, não quebra e não mostra mini-avatar … |
| `src/components/inbox/chat/__tests__/ChatPanelHeader.test.tsx` | 26 | ChatPanelHeader · renders contact name · renders avatar fallback initials · R2-INB-030: sem sinal de presença, não afirma Online e mostra estado neutro … |
| `src/components/ui/__tests__/message-reactions.test.tsx` | 26 | ReactionBadge · mostra emoji e contagem no nome acessível (plural) · usa singular no nome acessível quando é só uma reação · aria-pressed=true quando eu já reagi … |
| `src/hooks/__tests__/useSearchHistory.test.ts` | 26 | useSearchHistory · initializes with empty history · adds item to history · ignores empty queries … |
| `src/hooks/integrations/__tests__/useExternalDB.test.ts` | 26 | useExternalSelect · usa limit 50 / offset 0 por padrão e devolve os dados · repassa select, filtros, ordem, paginacao e modo de contagem · não busca quando a flag do CRM está desligada … |
| `src/lib/__tests__/quarantineStore.test.ts` | 26 | subscribe / getSnapshot · chama o listener a cada mudança e para depois do unsubscribe · mantém a mesma referência de snapshot enquanto nada muda (contrato do useSyncExternalStore) · get … |
| `src/segments/__tests__/segmentRules.test.ts` | 26 | normalizeRules · returns an empty v2 set for null input · converts numeric text to number on number fields · keeps numeric-looking text as string on text fields … |
| `src/components/inbox/__tests__/MediaVolume.test.tsx` | 25 | volume das mídias — controle, aplicação e separação dos alertas · E38/E39: com a mídia em mudo, o alerta continua saindo no ganho de settings.soundVolume · E40: mexer no volume da mídia não cria nem altera nó WebAudio dos alertas · E38: mexer no volume da mídia não escreve nas configurações de notificação (soundVolume) … |
| `src/hooks/__tests__/useReauthentication.test.tsx` | 25 | useReauthentication · initializes with correct default state · reauthenticate succeeds with correct password · reauthenticate keeps AAL2 untouched when the session is already elevated … |
| `src/hooks/chat/__tests__/useContactMedia.test.tsx` | 25 | useContactMedia — paginacao por keyset (etapa 41) · pede 60+1 por pagina e para no fim quando a pagina vem incompleta · pagina cheia (61 linhas) tem proxima pagina e o cursor (created_at, id) entra no 2o .or() · aceite etapa 41: 201 itens em 4 paginas de 60 e o 201o aparece no fim … |
| `src/hooks/chat/__tests__/useFilesViewState.test.tsx` | 25 | useFilesViewState — preferencias (localStorage) · storage ausente: comeca no default decidido em D3 (grid, 4 colunas) · storage invalido: JSON quebrado, versao desconhecida e valores fora do dominio caem no default · sanitiza campo a campo: viewMode valido com columns invalido mantem o viewMode … |
| `src/hooks/voice/__tests__/consultaDeConversa.test.ts` | 25 | vocabulário · só as duas que exigem a conversa em foco · as que escrevem nunca entram aqui · recusa lixo … |
| `src/lib/calls/__tests__/persistence.test.ts` | 25 | upsertMyCall — mapa p_* da RPC · grava a chamada tocando com os nomes exatos dos parâmetros · grava o fim com status/motivo/duração e OMITE o que não tem valor · upsertMyCall — retry idempotente … |
| `supabase/functions/_shared/promo-tarefas/envelope.test.ts` | 25 | lerChaves: vazio nao devolve chave nenhuma (fail-closed) · lerChaves: formato v1 (texto e virgula) continua valendo · lerChaves: JSON com nomes · lerChaves: JSON por sistema vira sistema.nome … |
| `supabase/functions/chatbot-l1/index.test.ts` | 25 | IA-CHATBOT-001: flow de OUTRA conexão não atende esta conexão (nada é respondido) · IA-CHATBOT-001: histórico do prompt traz só as mensagens da conexão da mensagem · IA-CHATBOT-001: com dois flows ativos, o escolhido é o da conexão da mensagem · IA-CHATBOT-001: requisição SEM connectionId é rejeitada sem tocar flow, histórico nem IA … |
| `supabase/functions/multiplix-dispatch/actions/__tests__/inspect.test.ts` | 25 | F48 preview: cada bloco reproduz EXATAMENTE o payload do worker para o destinatario · F48 preview: conteudo com placeholders é identico ao worker para outro destinatario · F48 preview: sem blocos, cai no template do dispatch — o MESMO payload do worker atual · F48 preview: destinatario de outro dono/inexistente responde 404 nomeado … |
| `e2e/navegacao-modulos.spec.ts` | 24 | Navegação por todos os módulos (desktop) · abre as 42 entradas mapeadas, o modo Quadro de Tarefas e a busca global sem erro de console nem requisição falha · Navegação por todos os módulos (celular 390x844) · abre as 42 entradas mapeadas pelo menu móvel, o modo Quadro de Tarefas e a busca do cabeçalho sem erro de console nem requisição falha … |
| `src/components/inbox/__tests__/ConversationTabs.test.tsx` | 24 | etapa 75 — ConversationTabs (8 abas da fusão) · renderiza as 8 abas e nenhuma aba removida · badge de Tarefas mostra tasksOpen · não renderiza badge quando o contador é zero … |
| `src/components/inbox/chat/__tests__/ChatSearchBar.test.tsx` | 24 | ChatSearchBar · renders nothing when closed · renders input and filters when open · finds messages by text content … |
| `src/hooks/evolution/__tests__/useEvolutionMessaging.test.ts` | 24 | mapeamento ação -> payload da edge function · $name envia $action com o corpo do roteador · envia a mensagem pelo caminho da edge function, nunca direto para a Evolution · expõe exatamente as funções do contrato (nada a mais, nada a menos) … |
| `src/hooks/system/__tests__/useSecurityPushNotifications.test.ts` | 24 | useSecurityPushNotifications — envio do alerta · com push disponível envia notificação com IP, urgência e vibração longa · severidade baixa não exige interação e usa vibração curta · descrição ausente cai no texto padrão … |
| `src/lib/__tests__/e2e-messaging-fixture.test.ts` | 24 | e2e/messaging.spec.ts — o spec real (R2-INF-007) · com conversa alheia em PRIMEIRO lugar envia para a fixture e nunca para ela · com a fixture no topo segue enviando (caminho feliz preservado) · sem a fixture visivel aborta sem clicar, digitar ou enviar … |
| `src/services/__tests__/navigation.service.test.ts` | 24 | NavigationService integration maturity · keeps incomplete integrations out of production-ready groups · exposes every navigation id exactly once across primary and grouped menus · preserves the full-layout contract for workspace views … |
| `supabase/functions/talkx-scheduler/index.test.ts` | 24 | X015 auth: sem x-cron-secret e sem Authorization → 401 · X015 auth: x-cron-secret errado → 401 · X015 auth: x-cron-secret correto → passa e o tick sem campanhas fecha 200 · X015 auth: Authorization Bearer com a service key → passa (não é 401) … |
| `src/components/calls/__tests__/CallDialog.test.tsx` | 23 | CallDialog — aceite T21: abrir o diálogo NÃO insere em  · disca pelo provider e não toca em nenhum caminho de escrita da tabela  · não disca de novo quando a chamada já existe ( · disca UMA única vez por abertura, mesmo com  … |
| `src/components/catalog/__tests__/sendProductUtils.test.ts` | 23 | groupVariantsByColor · agrupa variantes pela cor e coleta thumbs sem duplicar · usa  · lista vazia retorna array vazio … |
| `src/components/contacts/__tests__/useContactFormValidation.test.ts` | 23 | useContactFormValidation — checkEmailDuplicate · debounces query by 500 ms — no call before timeout · consecutive changes within 500 ms fire only one query (last value wins) · escapes % wildcard in email passed to ilike … |
| `src/components/email/__tests__/EmailChatReplyBar.test.tsx` | 23 | EmailChatReplyBar · resolvedTo display · reply inbound: mostra from_address no  · reply outbound: mostra to_addresses[0] no  … |
| `src/components/inbox/__tests__/StatusChips.test.tsx` | 23 | StatusChips · renderiza as contagens calculadas pelo filtro da Inbox, sem exigir a lista bruta · renders the 6 chips (no Spam — não existe no modelo) · maps  … |
| `src/components/inbox/contact-details/__tests__/ContactActionButtons.test.tsx` | 23 | ContactActionButtons · abre o dropdown de  · abre o dropdown de  · desabilita o botão de e-mail quando o contato não tem e-mail … |
| `src/components/inbox/location-picker/__tests__/SuggestionList.test.tsx` | 23 | SuggestionList — pausa de 429 (A3-04) · oferece  · espera acabada não mostra  · E57: a contagem de sugestões é anunciada em região viva (getByRole( … |
| `src/components/inbox/tabs/__tests__/AudioPlayButton.test.tsx` | 23 | AudioPlayButton (A02/D03/D04) · D03: montar não assina nem cria áudio; a URL sai no PRIMEIRO clique e o som toca · D04: mostra o tempo restante e a barra fina enquanto toca; ao terminar volta ao play · D03: erro de URL expirada renova UMA vez e volta a tocar, sem mensagem de falha … |
| `src/hooks/__tests__/useDashboardWidgets.test.ts` | 23 | useDashboardWidgets · initializes with default widgets · all widgets have required fields · visibleWidgets only contains visible widgets … |
| `src/hooks/__tests__/useSLACalculation.test.ts` | 23 | calculateStatus · returns ok when completed on time · returns breached when completed late · returns ok with plenty of time remaining … |
| `src/hooks/calls/__tests__/useCallChannels.test.ts` | 23 | capacidadesPorCanal — VoIP · registrado e sem problema de microfone: disca, recebe e recusa · reconectando: não disca nem recebe, motivo  · conectando cai na mesma família de reconexão … |
| `src/hooks/integrations/__tests__/useEvolutionApi.payloads.test.ts` | 23 | mapeamento ação -> payload da edge function · $name envia $action com o corpo do roteador · expõe exatamente as funções do contrato (nada a mais, nada a menos) · leitura devolve o dado da edge function … |
| `src/hooks/integrations/__tests__/useMultiplixDispatches.edge.test.tsx` | 23 | useMultiplixDispatches — leituras via edge  · useMultiplixDispatchesList chama dispatch.list com JWT e entrega as linhas · useMultiplixDispatchesList aceita a lista direta em data · useMultiplixDispatch pede o disparo por id na edge (dispatch_id no payload) … |
| `src/lib/__tests__/filesPeriod.adversarial.test.ts` | 23 | filesPeriod (adversarial) — fuso: o corte é o dia LOCAL, não a fatia UTC do ISO · premissa: a suíte roda a oeste de UTC (UTC-3) · o último milissegundo do dia local entra, mesmo com a fatia UTC já no dia seguinte · o primeiro milissegundo do dia local entra (fatia UTC ainda é o MESMO dia, em UTC-3) … |
| `src/lib/calls/__tests__/events.test.ts` | 23 | events — constantes do contrato · usa os nomes de evento do Apêndice D (novo) e do legado · events — round-trip de dispatchStartCall/onStartCall · emite CustomEvent tipado em document e entrega o payload intacto … |
| `supabase/functions/get-call-recording/index.test.ts` | 23 | T73: sem tipo na origem assume audio/mpeg · T73: repassa faixa, tamanho e suporte a ranges · T73: sem tamanho/faixa, nao inventa cabecalho · T73: audio de cliente nunca e cacheado por intermediario … |
| `tests/contracts/ai-conversation-analysis-contract.test.ts` | 23 | IA-023 · a análise não inventa dado quando a IA não devolve · não tem mais os defaults fabricados (50 / 3 /  · não sintetiza análise a partir de texto livre ( · usa o contrato numérico em vez de clamp com fallback … |
| `e2e/email-navy-visual.spec.ts` | 22 | rota real renderiza lista, conversa e compositor com o tema do sistema sem chamadas externas mutáveis · workspace do Email não introduz violações axe · superfícies do Email herdam os mesmos tokens do sistema em claro e escuro · busca, ajuda e foco do diálogo funcionam por teclado … |
| `src/__tests__/rls-boundary.test.ts` | 22 | RLS boundary - anon role (SELECT returns empty) · ${table}: anon SELECT returns [] (RLS filters all rows) · RLS boundary - anon role (writes blocked with 42501) · ${table}: anon INSERT -> 42501 … |
| `src/components/dashboard/__tests__/useSentimentData.test.tsx` | 22 | useSentimentData · monta sem lançar exceção e sai do loading (guarda contra TDZ de fetchData no useEffect) · erro na RPC é capturado — nunca escapa do hook e loading sempre volta a false · falha na leitura secundária de agentes mantém os dados principais e sinaliza leitura incompleta … |
| `src/components/inbox/__tests__/CloseConversationDialog.test.tsx` | 22 | CloseConversationDialog — ações válidas por estado · estado open: oferece Encerrar e Arquivar, não oferece Reabrir · estado waiting: oferece Encerrar e Reabrir, não oferece Arquivar · estado resolved: oferece Reabrir e Arquivar, não oferece Encerrar … |
| `src/components/settings/__tests__/SettingsView.test.tsx` | 22 | SettingsView — guard das abas staff-only (RBAC) · agente: nenhum dos 11 paineis staff-only monta no DOM · agente: nenhuma das 11 abas staff-only aparece na barra · não existe mais o salvar global no cabeçalho (a aba Aparência é dona do salvar) … |
| `src/components/talkx/__tests__/TalkXRecipientRowActions.test.tsx` | 22 | TalkXRecipientRowActions · renderiza  · renderiza  · NÃO renderiza  … |
| `src/hooks/communication/__tests__/useCallEngineSink.test.ts` | 22 | useCallEngineSink — ponte para estado, timer e toast (T09) · status, mute e erro caem no setter/toast certos · onSession escreve a direção na REF (o sink é memoizado) e no estado · atendida liga o cronômetro e encerrada o para (nunca invertidos) … |
| `src/hooks/evolution/__tests__/useEvolutionGroups.test.ts` | 22 | mapeamento ação -> payload da edge function · $name envia $action com o corpo do roteador · expõe exatamente as funções do contrato (nada a mais, nada a menos) · leitura devolve o dado da edge function … |
| `src/hooks/inbox/__tests__/chipCounts.test.ts` | 22 | countByChip — contadores pelas regras da lista · conta pelo estado persistido, não por  · exclui adiadas de todos os chips, como a lista · showAll acompanha a lista: Em atendimento passa a ser Todas … |
| `src/hooks/integrations/__tests__/useTalkXCampaignPace.test.ts` | 22 | paceFromServer (X018) · lê o payload real da RPC · contas como string e decimais não viram NaN · sem *_remaining o saldo é calculado do teto menos o enviado … |
| `src/hooks/sip/__tests__/useSipConnection.test.ts` | 22 | useSipConnection · registers the incoming-invitation delegate on connect · SL-002: as opções do SessionDescriptionHandler exigem RTCP muxado e bundle (mídia só pela sessão DTLS) · T15: 403 no REGISTER vira  … |
| `src/hooks/ui/__tests__/useSwipeNavigation.test.tsx` | 22 | zona de borda · arrasto que começa fora da borda não navega · borda esquerda com histórico volta ao arrastar além do limite · borda direita com histórico avança ao arrastar para a esquerda … |
| `src/hooks/voice/__tests__/voiceActionPlan.test.ts` | 22 | navigate · navega para a seção pedida · sem seção não anuncia navegação · search … |
| `src/styles/__tests__/cp1FidelidadeCarvao.test.ts` | 22 | SL181 · CP1 ΔE — page/card/sidebar em carvão (dark) · fundo da página é #0e0e10 (ΔE = 0) — o mesmo rgb(14,14,16) do ledger CP1 · card é hsl(240 5% 10%) (ΔE = 0 contra o alvo do plano) · sidebar fica na família carvão, um degrau mais fundo que a página (ΔE ≤ 1,5) … |
| `supabase/functions/_shared/__tests__/voice-consulta.test.ts` | 22 | só as leituras sem contexto de tela entram no vocabulário · as acoes que dependem da conversa ou escrevem ficam de fora · ehConsultaFonte recusa lixo e aceita fonte válida · só as buscas exigem termo … |
| `supabase/functions/create-user/index.test.ts` | 22 | R2-AUTH-016 (a): falha no upsert de user_roles -> erro + deleteUser · R2-AUTH-016b (a2): sem role no corpo grava  · R2-AUTH-016b (a3): domínio não confiável recebe o papel pedido · R2-AUTH-016 (b): update de profiles falha -> erro + deleteUser … |
| `tests/contracts/ai-response-contracts.behavior.contract.test.ts` | 22 | IA-025 · estrutura correta passa · aceita a saída completa · aceita a saída mínima e não inventa os opcionais · IA-025 · JSON válido com valor errado é rejeitado (não corrigido) … |
| `tests/contracts/contraste-aa-componentes.contract.test.ts` | 22 | contraste AA — o parser de tokens não pode quebrar por causa do arquivo · acha o token no SEGUNDO bloco :root (tokens.css com 2 blocos) · ignora menção ao seletor dentro de comentário · não se perde com chave aninhada dentro do bloco … |
| `src/__tests__/a11y/icon-button-names.test.ts` | 21 | varredura de botões de ícone — casos sintéticos · detecta <Button size=\ · não acusa quando há aria-label · não acusa quando há title … |
| `src/components/calls/__tests__/calls-access.test.ts` | 21 | Telefonia — acesso e fronteiras (T07) · encontra a superfície de telefonia (o teste não passa por vacuidade) · nenhum arquivo da telefonia carrega a chave service_role · o hook de SIP não fala SIP direto: a fronteira é o adapter (invariante do T09) … |
| `src/components/groups/__tests__/GroupsView.test.tsx` | 21 | GroupsView · renders the page title · shows empty state when no groups · renders groups when data loads … |
| `src/components/inbox/chat/__tests__/ConversationTabs.cp8.test.tsx` | 21 | CP8 · geometria das 8 abas · a barra mantém a altura do header do painel (53px) e não volta aos 48px do plano · a aba ativa mede 36px (h-9) — dentro do alvo 36±2 do E.2 · todas as 8 abas têm a mesma altura (nenhuma aba encolhe ao ser selecionada) … |
| `src/components/inbox/tabs/__tests__/fileDisplay.card.test.ts` | 21 | formatCardDate (S22) — data curta do cartão · mesmo dia local vira  · dia anterior vira  · virada de dia 23:59 → 00:01: a mensagem das 23:59 vira  … |
| `src/components/ui/__tests__/command-palette.a11y.test.tsx` | 21 | CommandPalette — campo e lista anunciados (combobox/listbox) · não duplica option/id quando um acesso rápido também está nos recentes · o campo é combobox nomeado que aponta para a lista e para o item ativo · as setas mudam o aria-activedescendant e o aria-selected para o item seguinte … |
| `src/hooks/__tests__/useApplicableSLA.test.ts` | 21 | SLA Resolution Hierarchy · returns system default when no rules or configs exist · returns global config fallback when no granular rules match · prioritizes contact-level rule over company-level … |
| `src/hooks/admin/__tests__/useCrmSyncHealth.test.tsx` | 21 | useCrmSyncHealth · chama a RPC get_crm_sync_health sem argumento · entrega as contagens da fila no formato da tela · recusa do servidor vira acesso negado, sem resumo nenhum … |
| `src/hooks/business/__tests__/useClientWallet.test.tsx` | 21 | useClientWallet — carga das regras · ordena por prioridade decrescente e resolve agente e conexão por id · regra sem conexão não consulta a tabela de conexões para o join · erro de RLS na primeira leitura não derruba a tela: lista vazia e o resto carrega … |
| `src/hooks/crm/__tests__/useContactsKpi.test.ts` | 21 | aggregateKpi · conta novos30 e novosPrev30 corretamente e calcula o delta · deltaNovosPct = null quando prev < MIN_PREV 50 · deltaNovosPct = null quando não há registros em nenhuma janela e prev < 50 … |
| `src/hooks/integrations/__tests__/useTalkXCampaignLogs.test.ts` | 21 | logRowFromServer · mapeia a linha da RPC para o contrato da tela · descarta linha sem id ou sem created_at em vez de renderizar lixo · normaliza campos opcionais vazios e negativos … |
| `src/hooks/system/__tests__/useSupabaseConnectivity.test.ts` | 21 | connectivityProbeUrl — chave pública na query (sem 401 no console) · anexa a anon key como ?apikey= (codificada) e tira barras finais da base · sem chave, cai na URL nua (comportamento antigo) · useSupabaseConnectivity — sonda leve, sem a Edge  … |
| `src/hooks/voice/__tests__/acaoDeEscritaDeVoz.test.ts` | 21 | vocabulário · só as duas que gravam · não aceita as de leitura (já resolvidas em outro caminho) · montagem da intenção (não grava nada) … |
| `src/lib/__tests__/rlsConversationAccess.test.ts` | 21 | RLS real: contacts (schema resolvido das migrations) · o conjunto de policies bate com o manifest do schema real · SELECT delega ao predicado canonico can_edit_contact (dono, fila ou admin) · INSERT exige admin/supervisor OU auto-atribuicao (assigned_to = proprio perfil) … |
| `supabase/functions/_shared/__tests__/webhook-auth-gates.test.ts` | 21 | whatsapp-webhook: POST sem assinatura -> 401 antes de qualquer efeito (sem SUPABASE_URL configurada) · whatsapp-webhook: assinatura HMAC inválida -> 401 · whatsapp-webhook: replay — assinatura válida de OUTRO corpo -> 401 · whatsapp-webhook: sem WHATSAPP_APP_SECRET configurado -> 401 (falha fechada, mesmo com header bem formado) … |
| `supabase/functions/detect-new-device/index.test.ts` | 21 | extractAuthSessionId extrai session_id do claim JWT · extractAuthSessionId devolve null sem claim ou com token malformado · extractAuthSessionId ignora session_id fora do claim (só o token conta) · decideSessionUpsert atualiza linha existente da mesma sessão Auth … |
| `supabase/functions/multiplix-dispatch/__tests__/draft.test.ts` | 21 | MX08 draft.create:  · MX08 draft.create:  · MX08 draft.create: sem ids de empresa/contato nao ha rascunho (ninguem decide o publico pelo corpo) · MX08 draft.create: a RPC recebe p_created_by = profiles.id (o auth.uid difere) … |
| `src/components/contacts/__tests__/useContactsCRUD.test.tsx` | 20 | useContactsCRUD — edição não apaga endereço (C1) · E01 — editar só o nome preserva endereço e coordenada da linha completa · E05 — abre a edição com 1 fetch pelo id · E05 — falha do getById não perde endereço: o update não escreve os campos de endereço … |
| `src/components/gmail/__tests__/EmailThreadView.test.tsx` | 20 | EmailThreadView · chama setSelectedThreadId com thread.id no mount · chama setSelectedThreadId(null) no unmount · exibe o subject da thread no header … |
| `src/components/inbox/__tests__/AdvancedMessageMenu.menu-avancado.test.tsx` | 20 | AdvancedMessageMenu — Status/Story só para quem pode publicar · o agente (não supervisor) não vê a opção Status/Story · enquanto os papéis carregam a opção fica escondida (não pisca para o agente) · o admin vê a opção e publicar exige confirmação de que todos os contatos verão … |
| `src/components/inbox/__tests__/SLAIndicator.test.tsx` | 20 | SLAIndicator · renders nothing when first response given and within SLA · shows first response countdown when waiting for response · renders nothing after on-time response even if conversation stays open (sem SLA de resolução) … |
| `src/components/inbox/__tests__/useFileUploadLogic.test.tsx` | 20 | useFileUploadLogic — storage path · escopa o upload por contato e sanitiza o nome do arquivo · nunca envia sem contactId selecionado (encaminha para seleção externa) · repete a mesma sanitização em envio de fila (múltiplos arquivos) … |
| `src/components/inbox/collaboration/__tests__/HandoffDialog.test.tsx` | 20 | HandoffDialog — aviso por resultado (sem falso  · sucesso total (noteSaved=true): fecha o diálogo e mostra toast.success · sucesso parcial (noteSaved=false): avisa que a nota não foi salva, sem toast.success · callback rejeita (ID inválido, RLS, nada gravado): toast.error e diálogo ABERTO … |
| `src/components/talkx/__tests__/useCampaignRowActions.test.tsx` | 20 | campaignRowActions — matriz das ações por status (X080) · rascunho: ver, editar, iniciar (com público), duplicar e excluir · rascunho sem público não oferece  · agendada: ver agendamento, editar, iniciar, duplicar, cancelar e excluir … |
| `src/hooks/__tests__/useTextToSpeech.test.ts` | 20 | useTextToSpeech · initializes with isLoading false · initializes with isPlaying false · initializes with null currentMessageId … |
| `src/hooks/__tests__/useWarRoomAlerts.test.tsx` | 20 | useWarRoomAlerts · fetches unread alerts · exposes dismissAlert function · accepts soundEnabled parameter … |
| `src/hooks/admin/__tests__/useSupervisorQueue.test.tsx` | 20 | useSupervisorQueue — leitura e priorização · lê conversas abertas com os filtros certos, resolve nomes e ordena P1→P4 · conversas resolvidas/fechadas/deletadas não entram na fila · corta em 200 mantendo as MAIS ANTIGAS e sinaliza  … |
| `src/hooks/chat/__tests__/useConversationHistoryTimeline.test.ts` | 20 | buildTimeline · agrupa mensagens consecutivas do mesmo remetente em <=10min numa unica rajada · nao agrupa mensagens do mesmo remetente além de 10 minutos · agrupa eventos por dia (yyyy-MM-dd) … |
| `src/hooks/dashboard/__tests__/useScheduledReportConfigs.test.tsx` | 20 | useScheduledReportConfigs.sendNow (DASH-085) · sent → toast de sucesso e chama a edge com o configId · partial (207, success:false) → aviso com entregues/total, sem erro · duplicate (200) → informa que já foi enviado no ciclo, sem anunciar envio … |
| `src/hooks/realtime/__tests__/messageTypeClassification.test.ts` | 20 | classifyMessageType · enquete vira unsupported/poll · visualização única vira unsupported/view_once · contato compartilhado vira unsupported/contact … |
| `src/lib/__tests__/deepLinkZapp.test.ts` | 20 | normalizarTelefoneDeepLink · formata para 55 + DDD + número · recusa o que não é telefone brasileiro completo · normalizarGruposDeepLink … |
| `src/lib/__tests__/offlineQueue.test.ts` | 20 | createOfflineQueue · enfileira e drena na ordem de composição (3 mensagens offline, 3 na mesma ordem) · não duplica o mesmo envio: a mesma chave continua sendo uma mensagem só · para na primeira falha e mantém a ordem para a próxima tentativa … |
| `src/services/__tests__/outbound-message.service.test.ts` | 20 | sendOutboundMessage · enqueues first and only then asks the authenticated delivery gateway to dispatch · does not dispatch when authorization or validation prevents enqueueing · foto com URL inválida: o enqueue rejeitado impede o dispatch e propaga a falha … |
| `src/utils/__tests__/notificationSounds.test.ts` | 20 | notificationSounds · playNotificationSound · plays default message sound without error · plays with chime sound type … |
| `supabase/functions/_shared/messaging/__tests__/personalize.test.ts` | 20 | personalize resolves the built-in placeholders (nome/apelido/nome_completo/empresa) · personalize {{apelido}} cai no primeiro nome quando o contato nao tem apelido · personalize built-in sem valor entra em missing e mantem o texto vazio (X020) · personalize falls back to a bracket placeholder for an unresolved variable instead of throwing … |
| `supabase/functions/_shared/promo-tarefas/chaveNegocio.test.ts` | 20 | todo formato declarado no registro é legível por este módulo · os 4 formatos do plano estão declarados nos tipos certos · formato mal escrito é recusado, não compilado em silêncio · {ciclo} e {k} só aceitam número; {id} aceita uuid e código … |
| `scripts/db-audit/check-catalog-fresh.test.mjs` | 19 | aceita conjuntos identicos em ordem diferente · falha quando surge coluna nova no banco · falha quando o tipo de uma coluna muda · falha quando a nulabilidade de uma coluna muda … |
| `scripts/db-audit/check-triple-parity.test.mjs` | 19 | paridade tripla verde quando as tres pernas batem (generated_at ignorado) · detecta divergencia arquivos↔ledger (sha256/count) · detecta edge em disco fora do manifesto e vice-versa · detecta grants-baseline desatualizado … |
| `scripts/db-audit/talkx-segment-lifecycle.test.mjs` | 19 | A1: aplica a migration X101 · A2: rascunho de segmento existente nao altera as regras publicadas · A3: segmento novo nasce como draft, nao como active · A4: rascunho sem nome em segmento novo e recusado … |
| `src/components/admin/__tests__/CronJobsTab.tarefas.test.tsx` | 19 | CronJobsTab — leitura da agenda do banco · anuncia o carregamento enquanto a RPC não respondeu · consulta admin_list_cron_jobs sem argumentos · mostra nome, agenda, situação, última execução e resultado de cada job … |
| `src/components/calls/__tests__/NewCallPanel.test.tsx` | 19 | NewCallPanel (T56/T59/T60) · tem o segmentado VoIP/WhatsApp como radiogroup, independente das abas do historico · lembra o canal escolhido no localStorage · desabilita a opcao sem capacidade de discar … |
| `src/components/contacts/__tests__/ContactEngagementScore.test.tsx` | 19 | calculateEngagement · retorna level=hot quando recência + frequência + volume >= 70 · retorna level=warm quando score >= 40 e < 70 · retorna level=cold quando score >= 15 e < 40 … |
| `src/components/contacts/__tests__/ContactFormEndereco.test.tsx` | 19 | ContactForm — endereço · mostra os seis campos de endereço · CEP é guardado só com dígitos e exibido com máscara · CEP ignora letras e para em 8 dígitos … |
| `src/components/dashboard/__tests__/DashboardView.test.tsx` | 19 | DashboardView — guard de navegacao de abas (RBAC) · agente: barra de abas mostra so as 3 pessoais, nunca IA/SLA/Equipe/Sentimento/Relatorios · agente: clicar em  · staff (supervisor): o mesmo botao  … |
| `src/components/inbox/__tests__/ContactDetails.mobile-iniciais-sentimento.test.tsx` | 19 | ContactDetailsResponsive — painel no celular · monta como sheet de altura definida e painel de largura total · anuncia o painel ao leitor de tela (título + descrição ligados ao diálogo) · no desktop não monta sheet — o painel lateral continua igual … |
| `src/components/inbox/__tests__/FileUploader.u4-u6-motivo-e-tokens.test.tsx` | 19 | U4 — o motivo da falha aparece em texto na fila · mostra o motivo do upload que falhou, não só o selo  · mostra o motivo do arquivo inválido (limite/tipo) também na fila · U4 — Esc e clique fora não descartam o envio em andamento … |
| `src/components/inbox/__tests__/GlobalSearchFilters.test.tsx` | 19 | GlobalSearchFilters — mostra e esconde · não renderiza nada quando show é false · mostra os três grupos de filtro quando show é true · GlobalSearchFilters — filtro por tipo … |
| `src/components/inbox/ai-tools/__tests__/a11y-ferramentas-ia.test.tsx` | 19 | ToolPanel — diálogo modal com teclado · expõe role=dialog, aria-modal e nome pelo título · fecha com Esc a partir do painel · prende o foco: Tab no último controle volta ao primeiro e Shift+Tab no primeiro vai ao último … |
| `src/components/inbox/contact-details/__tests__/ContactIntelligencePanel.test.tsx` | 19 | ContactIntelligencePanel — churn e melhores horários · mostra o risco de churn com nível e motivo devolvidos pelo CRM · mostra os melhores horários observados · não repete DISC, rapport nem gatilhos (já estão na seção Singu) … |
| `src/components/inbox/contact-details/sidebar/__tests__/sidebarSections.test.ts` | 19 | sidebarSections — migração do localStorage (etapa 44) · storage antigo só com seções que não existem mais → default (seções atuais abertas) · storage antigo com valor válido sobrevive e migra para a chave nova · chave nova tem precedência sobre a antiga … |
| `src/components/inbox/media-gallery/__tests__/MediaPreviewDialog.test.tsx` | 19 | MediaPreviewDialog (etapa 30 — visualizador único e navegável) · título = displayName e nome técnico no DialogDescription · abrir o 2º de 3: Próximo vai ao 3º, Anterior volta ao 2º · setas ← → percorrem a coleção filtrada … |
| `src/components/inbox/tabs/__tests__/FileDetailPanel.test.tsx` | 19 | FileDetailContent — SL-083 (G4/G5) · G5: mostra a URL assinada em lote sem pedir assinatura individual · G5: quando a URL em lote falha, renova UMA vez pelo locator durável · G4: não oferece  … |
| `src/components/inbox/tabs/__tests__/FilesToolbar.test.tsx` | 19 | FilesToolbar (etapa 11) · expõe busca, ordenação, o funil, Selecionar e Layout na ordem do plano · quebra em segunda linha em vez de rolar (flex-wrap) e a busca tem mínimo de 220px · digitar na busca avisa o hook … |
| `src/components/inbox/tabs/__tests__/NotesTab.test.tsx` | 19 | NotesTab · mostra a nota na categoria correta · entrega ao banner de importação o contato e os textos das promessas já registradas (IA-093) · não monta o banner de importação enquanto as notas carregam nem quando a leitura falhou … |
| `src/components/talkx/__tests__/useTalkXLifecycle.test.tsx` | 19 | useTalkXLifecycle — controlador único (X050) · pausa com motivo usando a operação existente  · pausa sem motivo envia  · cancela pela  … |
| `src/hooks/__tests__/useAudioRecorder.mime.test.ts` | 19 | pickRecorderMime — formato suportado pelo MediaRecorder · escolhe webm;codecs=opus quando o navegador suporta tudo · cai para mp4/aac quando o navegador não grava webm (Safari/iOS antigo) · devolve undefined quando nenhum formato é suportado … |
| `src/hooks/__tests__/useQueueAnalytics.test.tsx` | 19 | useQueueAnalytics · fetches analytics data · returns daily data array · returns hourly data array … |
| `src/hooks/copilot/__tests__/radar-hooks-unificados.test.ts` | 19 | useLossRiskDetector (une useLossRiskAlert) · sinal do concorrente, que só a versão apagada tinha, é risco alto · separa a orientação do vendedor da mensagem para o cliente · considera o histórico recente do cliente … |
| `src/hooks/integrations/__tests__/useMultiplixDispatches.multiplix-audience.test.ts` | 19 | buildMultiplixAudienceSelectPayload — a intenção vai inteira e nada é expandido · omite o que não foi informado e não inventa chave nenhuma · público salvo viaja por referência (audience_id), nunca pelos membros · manual e exclude viram company_ids/contact_ids completos … |
| `src/hooks/sla/__tests__/useContactSlaTimeline.test.tsx` | 19 | useContactSlaTimeline — marcos reais · monta os marcos das linhas gravadas, do mais recente para o mais antigo · aplica o prazo da hierarquia do contato (2min), não o padrão do sistema · lê só o contato pedido e só os eventos de transferência do TR1 … |
| `src/hooks/sla/__tests__/useSLAConfigurations.test.tsx` | 19 | useSLAConfigurations — leitura · carrega as configurações ordenando por prioridade crescente · leitura que volta nula sem erro deixa a lista vazia · erro de RLS na leitura deixa a lista vazia sem travar a tela … |
| `src/hooks/talkx/__tests__/talkxAiSuggestions.test.ts` | 19 | sugestaoParaRegras · A: saida fora do formato nao vira regra · A: campo que nao existe no catalogo e descartado, nao aplicado · A: operador invalido para o tipo do campo e recusado (uuid nao aceita contem) … |
| `src/hooks/ui/__tests__/useVolumeRocker.test.tsx` | 19 | useVolumeRocker — painel, matriz de opções e fechamento · com enabled=false não muta, não ajusta, não abre e ignora a roda · com wheelEnabled=false a roda não ajusta nada (e a página pode rolar), mas as setas continuam · a roda ajusta ±step (com o painel aberto) e impede a rolagem da página junto … |
| `src/lib/__tests__/chunkReload.test.ts` | 19 | chunkReload — reconhecimento · reconhece as mensagens de chunk sem diferenciar maiusculas · reconhece erro nomeado ChunkLoadError sem mensagem conhecida · nao confunde erro comum com falha de chunk … |
| `src/lib/__tests__/deepLinkContato.test.ts` | 19 | nomeDoContatoNovo · usa o nome da origem quando vem preenchido · cai no número quando a origem não manda nome · corta nome absurdo vindo da URL em 120 caracteres … |
| `src/lib/__tests__/filesPeriod.test.ts` | 19 | filesPeriod — buildPeriodRange · all (Qualquer data) e last_interaction não filtram · Hoje vai da meia-noite ao fim do dia LOCAL · Últimos 7 dias começa no início do 7º dia anterior e termina no fim de hoje … |
| `src/lib/__tests__/postLoginRedirect.test.ts` | 19 | resolverDestinoPosLogin — destino interno preservado · usa ?next= e preserva query e hash · usa state.from como Location inteiro (shape do ProtectedRoute) · aceita state.from como string … |
| `supabase/functions/_shared/observability.test.ts` | 19 | correlation: ecoa o x-request-id válido do cliente · correlation: gera UUID quando o cabeçalho não veio · correlation: valor fora do formato é descartado (não ecoa espaço/meta-caractere) · correlation: valor curto demais é descartado … |
| `supabase/functions/file-security-scanner/index.test.ts` | 19 | file-security-scanner: preflight OPTIONS responde CORS sem consultar auth · file-security-scanner: sem Authorization devolve 401 e nao chama o provedor · file-security-scanner: GET devolve 405 · file-security-scanner: rate limit estourado devolve 429 … |
| `supabase/functions/recover-message-media/index.test.ts` | 19 | ok — baixa da Evolução, grava a URL permanente e atualiza a mensagem · ja_permanente — já no Storage: devolve a URL e NÃO chama a Evolução · indisponivel — a Evolução não devolve bytes: não grava media_url · indisponivel — sem conexão de origem: nem resolve instância nem chama a Evolução … |
| `tests/contracts/ia047-idempotencia-de-efeitos.contract.test.ts` | 19 | (1) banco: três colunas novas NULLABLE (IA-047) · (2) banco: três índices únicos PARCIAIS com o where correto (IA-047) · a migration NÃO cria índice único TOTAL sobre a coluna nova (risco de colisão com histórico) · (3) banco: aditivo, idempotente, com rollback e sem transação explícita … |
| `tests/contracts/requireauth-network-policy.contract.test.ts` | 19 | canonicalEndpointFromUrl — endpoint canônico estável a partir da URL · extrai o nome da função do gateway /functions/v1/<nome> · descarta sub-path e devolve só o nome da função · usa o primeiro segmento quando não há a barra functions/v1 … |
| `tests/contracts/sl059-ia010-provisionamento.contract.test.ts` | 19 | SL-059 / IA-010 — ambiente de ensaio provisionável sem tocar produção · o gerador existe no repositório e o plano cobre o §2 da IA-010 · todo registro nasce marcado: prefixo ENSAIO-, domínio de teste e faixa de telefone própria · nenhum dado pessoal real: sem CPF/CNPJ e sem telefone repetido no plano … |
| `src/components/automations/__tests__/AutomationEditorDialog.test.tsx` | 18 | AutomationEditorDialog — estado por registro (R2-MOD-001) · mostra os dados do registro aberto · ao trocar de registro (mesmo componente montado), não reaproveita o estado do anterior · ao abrir  … |
| `src/components/inbox/__tests__/InboxSavedFiltersMenu.test.tsx` | 18 | InboxSavedFiltersMenu — filtros salvos do inbox · lista vazia: orienta e mantém  · aplicar: o conteúdo do preset chega ao onApply e o menu fecha · salvar: grava o filtro que está na tela, com o nome digitado … |
| `src/components/inbox/ai-tools/__tests__/conteudoParaIA.test.ts` | 18 | conteudoParaIA · texto puro passa inalterado · áudio transcrito vira  · ptt também usa a transcrição … |
| `src/components/inbox/chat/__tests__/SendErrorBanner.test.tsx` | 18 | SendErrorBanner · sem falha não renderiza nada · com 2 mensagens em falha mostra o alerta e reenvia o texto da última falha de texto · o botão de reenvio vira spinner e depois check de enviado … |
| `src/components/inbox/tabs/__tests__/FilesTab.test.tsx` | 18 | FilesTab · etapa 16: a grade vem do mapa literal de colunas, sem breakpoint de viewport · renderiza os chips com as contagens reais por tipo · #144/OTH-002: erro na contagem mostra indisponível, nao um zero confirmado … |
| `src/components/talkx/__dev__/__tests__/TalkXKit.test.tsx` | 18 | TalkXKit — prancha de referência (X055) · sem ?talkxState= não mostra a faixa de estado forçado, mas monta as três seções · a seção de modais críticos desenha os 5 presets · ?talkxState=${estado} força o título  … |
| `src/components/talkx/kit/__tests__/talkxStates.matrix.test.tsx` | 18 | TalkXQueryBoundary (matriz de estados — X047) · carregando: mostra o esqueleto e marca aria-busy · erro: mostra o erro e NUNCA o vazio (nem com a lista vazia) · negacao do banco (42501): mostra  … |
| `src/hooks/__tests__/useChatKeyboardNavigation.test.ts` | 18 | useChatKeyboardNavigation · initializes with no selected message · initializes with isNavigating false · exposes exitNavigationMode function … |
| `src/hooks/__tests__/useIncomingCallListener.test.tsx` | 18 | useIncomingCallListener · subscribes to notifications scoped to the authenticated user · shows one ringing call from notification metadata and deduplicates replay · propagates the real call id from notification metadata (not the notification row id) … |
| `src/hooks/chat/__tests__/useAutomationSuggestions.test.tsx` | 18 | useAutomationSuggestions · não vai à Edge quando a última mensagem é do agente (lastInboundMessageId nulo) · chama a Edge com o contact_id e expõe as sugestões do contrato, com a fonte carimbada · espera o debounce antes de chamar (mensagem que ainda está chegando não gasta IA) … |
| `src/hooks/chat/journey/__tests__/useJourneyActors.test.tsx` | 18 | useJourneyActors — regras de quem agiu (S063) · usuário com perfil: nome e foto do perfil, em UMA consulta em lote · perfil ausente:  · erro/RLS negado não lança: o ator cai no  … |
| `src/hooks/communication/__tests__/useTranscriptionNotifications.filtros.test.ts` | 18 | sinalDeConclusao — não depende de payload.old · sem sinal de recência, evento com old só de id não é conclusão · carimbo antigo não passa; carimbo de agora passa · fronteira da janela (~30 s): 45 s já é antigo; 5 s ainda é recente … |
| `src/hooks/integrations/__tests__/useCatalogContactSearch.test.ts` | 18 | logCatalogSendEvent — CT-78 (implementação real, sem mock da função) · grava em catalog_send_events com o payload snake_case completo · campos opcionais ausentes viram null (nunca undefined) · aceita os 3 status possíveis sem transformá-los … |
| `src/hooks/integrations/__tests__/useMultiplixAudience.test.ts` | 18 | useMultiplixAudience — listagens de apoio · busca os ramos com a acao list_ramos e o token da sessao · busca as UFs com a acao list_ufs · recusa sem sessao, sem chegar a chamar a Edge … |
| `src/lib/__tests__/fileSenderIdentity.test.ts` | 18 | resolveSenderIdentity — quem enviou (R01 / D01) · sender= · sender= · agent_id do usuario logado vira  … |
| `src/lib/__tests__/localDay.test.ts` | 18 | localDayKey — dia no fuso LOCAL do navegador · usa o dia local, nao a fatia UTC do ISO · fim do dia local continua no proprio dia · devolve null para valor ausente ou invalido (nao estoura) … |
| `src/lib/calls/__tests__/duration.test.ts` | 18 | talkSeconds · usa talk_seconds quando existe · respeita talk_seconds = 0 (não recalcula pelos timestamps) · calcula answered_at → ended_at quando talk_seconds é null … |
| `supabase/functions/_shared/assistant-gateway.test.ts` | 18 | normaliza acento, caixa e espaço · panorama do cliente aciona agenda + resumo + temperatura · panorama aceita variações sem acento e  · pedido só de agenda não aciona modelo … |
| `supabase/functions/_shared/__tests__/evolution-webhook-messages.chatbot-l1.test.ts` | 18 | CHATBOT-L1: client_message_id é determinístico, UUID e distinto por mensagem · CHATBOT-L1: sem atendente + fluxo ativo + flag ligada → chama a edge ASSINADA e envia pelo pipeline oficial · CHATBOT-L1: DESLIGADO POR PADRÃO — flag ausente não chama a edge nem envia · CHATBOT-L1: flag desligada e leitura com erro (fail-closed) não respondem … |
| `supabase/functions/gmail-oauth/index.test.ts` | 18 | get-auth-url sem state responde 400 e não registra tentativa · get-auth-url com state registra a tentativa vinculada ao usuário e devolve a URL · exchange-code sem state responde 400 sem tocar no Google · exchange-code com state divergente/não registrado responde 403 sem tocar no Google … |
| `tests/contracts/_adv_vocabulary-consumers-gaps.test.ts` | 18 | ADVERSARIAL — defeitos de consumidor (comparação morta / ausência → valor) · $file :: $what · ADVERSARIAL — chaves de vocabulário EN fora do módulo canônico · $file :: $what … |
| `tests/contracts/ai-endpoints-auth.contract.test.ts` | 18 | endpoints de IA — ordem entre autenticação e gasto de provedor (IA-011) · ${fn} autentica o chamador antes de chamar o provedor · o contrato não confunde import com chamada (guarda do próprio teste) · cliente do voice-agent — credencial da sessão (IA-011, regressão A1) … |
| `tests/contracts/crm-sentiment-boundary.contract.test.ts` | 18 | sentimentForExternalCrm — mapa canônico pt-BR → domínio EN do CRM · cobre exatamente os 4 canônicos (nem a mais, nem a menos) · aceita variação de caixa/espaço do valor canônico · ausência não vira token — nunca inventa sentimento … |
| `src/components/admin/__tests__/adminDownloadPermission.test.ts` | 17 | useAdminData - can_download no handleSaveUser · envia can_download no payload de update · envia can_download=false quando desabilitado · UserWithRole interface … |
| `src/components/catalog/__tests__/CatalogAdvancedFilters.test.tsx` | 17 | CatalogAdvancedFilters — faixa de preço (slider real, E36) · sem stats, usa o teto de fallback (2000) — nunca hardcoded  · com stats.price_max, o teto vem dele (arredondado para cima) — nunca um valor fixo · inicializa o slider com priceMin/priceMax de filters, clampado ao teto real … |
| `src/components/connections/__tests__/InstanceSettingsDialog.config-perfil.test.tsx` | 17 | InstanceSettingsDialog — aba Config · carrega as configurações da instância e reflete os valores do provedor · salvar envia o estado completo da aba com o nome da instância · recusa do provedor não finge sucesso: mostra erro … |
| `src/components/contacts/__tests__/ContactViewsM.contrato.test.tsx` | 17 | ZD-098/ZD-097 — contraste AA dos tokens de Contatos · todo par de texto do modulo passa 4.5:1 no claro e no escuro · --contacts-quiet nao volta ao valor que reprovava no card escuro · ZD-098 — piso da escala tipografica … |
| `src/components/dashboard/__tests__/DashboardCard.test.tsx` | 17 | DashboardCard · renderiza os filhos dentro do card · SectionHeader · renderiza título, subtítulo e tile no tamanho 44 … |
| `src/components/dashboard/__tests__/WarRoomDashboard.estado-a11y.test.tsx` | 17 | WarRoomDashboard — carregando e erro · mostra esqueleto enquanto carrega, sem apresentar zero como se fosse medido · falha de leitura vira estado de erro com “Tentar de novo”, e o retry recarrega · WarRoomDashboard — nomes acessíveis e movimento … |
| `src/components/email/__tests__/EmailChatBubble.test.tsx` | 17 | sanitizeEmailHtml (h538172) · remove width fixo px de table/td mas mantém cores · mantém img (antes removida) e adiciona lazy + no-referrer · força target=_blank + rel=noopener em links … |
| `src/components/gmail/__tests__/ThreadListItem.test.tsx` | 17 | ThreadListItem · renderiza como button clicável · displayName prioridade 1: contact.name sobrepõe last_from_name · displayName prioridade 2: last_from_name quando sem contact.name … |
| `src/components/inbox/__tests__/QuickReplyCardList.test.tsx` | 17 | QuickReplyCardList — carregando · mostra três esqueletos de carregamento e nenhum template · QuickReplyCardList — vazio · sem favoritos avisa e não oferece criação … |
| `src/components/inbox/__tests__/inboxA11yLoteReacoes.test.tsx` | 17 | BulkActionsToolbar — barra do lote · faz a animação de saída: a barra some DEPOIS do AnimatePresence, não de uma vez · expõe a barra como toolbar nomeada e anuncia a contagem · não tem violação de axe com a barra aberta … |
| `src/components/inbox/chat/__tests__/historicoWhaticket.test.tsx` | 17 | intercalar · põe cada mensagem na sua data, no meio das do Zapp · segura o que é anterior à página do Zapp enquanto houver página mais antiga · mantém a ordem de entrega das mensagens do mesmo instante … |
| `src/components/inbox/copilot/__tests__/LiveSuggestions.test.tsx` | 17 | LiveSuggestions CV-041 · renderiza 3 cartões de sugestão · exibe labels de caminho corretos · chama onUse com o texto correto ao clicar em Usar … |
| … +2505 linhas — lista completa em `context.json` | | |

## L. Eventos de webhook tratados (contratos com sistemas externos)

| Evento | Arquivo |
|---|---|
| `image` | `src/components/inbox/LinkPreview.tsx` |
| `video` | `src/components/inbox/LinkPreview.tsx` |
| `delete` | `src/components/team-chat/useTeamChatPanel.ts` |
| `string` | `src/hooks/integrations/useMultiplixDispatches.ts` |
| `NOTIFICATION_CLICK` | `src/hooks/system/useSecurityPushNotifications.ts` |
| `SECURITY_ACTION` | `src/hooks/system/useSecurityPushNotifications.ts` |
| `RELEASE` | `src/lib/crossTabDrainLock.ts` |
| `RELEASE` | `src/lib/crossTabSendDedupe.ts` |
| `INVITE_RECEIVED` | `src/lib/calls/session.ts` |
| `CLAIM` | `src/lib/calls/tabLeaderStore.ts` |
| `RELEASE` | `src/lib/calls/tabLeaderStore.ts` |
| `cancel` | `supabase/functions/_shared/request-contracts.ts` |
| `pause` | `supabase/functions/_shared/request-contracts.ts` |
| `retry` | `supabase/functions/_shared/request-contracts.ts` |
| `selftest` | `supabase/functions/_shared/request-contracts.ts` |
| `test` | `supabase/functions/_shared/request-contracts.ts` |
| `music.completed` | `supabase/functions/elevenlabs-webhook/index.ts` |
| `quota.warning` | `supabase/functions/elevenlabs-webhook/index.ts` |
| `sfx.completed` | `supabase/functions/elevenlabs-webhook/index.ts` |
| `tts.completed` | `supabase/functions/elevenlabs-webhook/index.ts` |
| `tts.failed` | `supabase/functions/elevenlabs-webhook/index.ts` |
| `voice_clone.completed` | `supabase/functions/elevenlabs-webhook/index.ts` |
| `string` | `supabase/functions/evolution-api/index.ts` |
| `assets.sign` | `supabase/functions/multiplix-voices/index.ts` |
| `voices.list` | `supabase/functions/multiplix-voices/index.ts` |

## M. Efeitos colaterais (e-mail, SMS, cobrança, fila — não são idempotentes por padrão)

| Chamada | Arquivo |
|---|---|
| `invoke(` | `src/components/admin/ForceLogoutButton.tsx` |
| `invoke(` | `src/components/admin/SupervisorCopilot.tsx` |
| `invoke(` | `src/components/agents/InviteAgentDialog.tsx` |
| `invoke(` | `src/components/ai/AutoTicketClassifier.tsx` |
| `invoke(` | `src/components/ai/ChurnPredictionDashboard.tsx` |
| `invoke(` | `src/components/alerts/EvolutionDisconnectBanner.tsx` |
| `notifyDownloadBlocked` | `src/components/catalog/SendProductDialog.tsx` |
| `notifyDownloadBlocked` | `src/components/catalog/sendProductUtils.ts` |
| `invoke(` | `src/components/connections/ConnectionsView.tsx` |
| `messages.create` | `src/components/dashboard/ActivityHeatmap.tsx` |
| `notifyManager` | `src/components/dashboard/ProgressiveDisclosureDashboard.tsx` |
| `invoke(` | `src/components/diagnostics/ConnectionHealthPanel.tsx` |
| `.add('disco-mode'` | `src/components/effects/EasterEggs.tsx` |
| `.add('rainbow-mode'` | `src/components/effects/EasterEggs.tsx` |
| `sendEmail` | `src/components/email/EmailChatReplyBar.tsx` |
| `sendEmail` | `src/components/gmail/EmailComposer.tsx` |
| `invoke(` | `src/components/inbox/AIConversationAssistant.tsx` |
| `invoke(` | `src/components/inbox/AISuggestions.tsx` |
| `invoke(` | `src/components/inbox/AudioMessagePlayer.tsx` |
| `invoke(` | `src/components/inbox/ConversationSummary.tsx` |
| `invoke(` | `src/components/inbox/RealtimeTranscription.tsx` |
| `invoke(` | `src/components/inbox/chat/AIEnhanceButton.tsx` |
| `invoke(` | `src/components/inbox/chat/AIRewriteButton.tsx` |
| `invoke(` | `src/components/inbox/chat/MessageBubble.tsx` |
| `enqueue(` | `src/components/inbox/chat/useChatPanelHandlers.ts` |
| `notify` | `src/components/inbox/chat/motion/FlashRing.tsx` |
| `notify` | `src/components/inbox/chat/motion/PopBurst.tsx` |
| `notifyDownloadBlocked` | `src/components/inbox/media-gallery/mediaUtils.ts` |
| `notifyFailure` | `src/components/inbox/tabs/AudioPlayButton.tsx` |
| `invoke(` | `src/components/monitoring/MonitoringConnectionsList.tsx` |
| `invoke(` | `src/components/monitoring/hooks/useMonitoringActions.ts` |
| `notify_due_tasks` | `src/components/notifications/ReminderNotification.tsx` |
| `invoke(` | `src/components/security/PasswordResetRequestsPanel.tsx` |
| `invoke(` | `src/components/settings/ChatbotL1Config.tsx` |
| `invoke(` | `src/components/settings/ai-providers/useAIProviders.ts` |
| `invoke(` | `src/components/settings/media-library/AIGenerateDialog.tsx` |
| `invoke(` | `src/components/settings/media-library/useMediaLibrary.ts` |
| `invoke(` | `src/components/settings/media-library/useMediaUpload.ts` |
| `notify` | `src/components/settings/sla/SLARuleFormDialog.tsx` |
| `notify_on_warning` | `src/components/settings/sla/SLARuleFormDialog.tsx` |
| `notify_on_warning` | `src/components/settings/sla/SLARuleRow.tsx` |
| `.add('theme-transitioning'` | `src/components/settings/theme/presets.ts` |
| `.add('animate-pulse-subtle'` | `src/components/team-chat/TeamMessageItem.tsx` |
| `.add('high-contrast'` | `src/components/theme/HighContrastProvider.tsx` |
| `.add('large-text'` | `src/components/theme/HighContrastProvider.tsx` |
| `.add('reduced-motion'` | `src/components/theme/HighContrastProvider.tsx` |
| `invoke(` | `src/hooks/admin/useReparoAudios.ts` |
| `invoke(` | `src/hooks/admin/useSaudeSistema.ts` |
| `messages.create` | `src/hooks/agents/useAgentWorkload.ts` |
| `invoke(` | `src/hooks/auth/useWebAuthn.ts` |
| `invoke(` | `src/hooks/chat/useAutomationSuggestions.ts` |
| `notify` | `src/hooks/chat/useExclusiveAudio.ts` |
| `invoke(` | `src/hooks/chat/useNewConversation.ts` |
| `notifyAboutIncomingMessage` | `src/hooks/chat/useRealtimeMessages.ts` |
| `invoke(` | `src/hooks/chat/useScheduledReports.ts` |
| `notify` | `src/hooks/chat/useTeamChatNotifications.ts` |
| `invoke(` | `src/hooks/communication/useAudioMemes.ts` |
| `invoke(` | `src/hooks/communication/useVoiceAgent.ts` |
| `invoke(` | `src/hooks/connections/useConnectionsHealth.ts` |
| `invoke(` | `src/hooks/dashboard/useScheduledReportConfigs.ts` |
| `invoke(` | `src/hooks/evolution/useEvolutionApiCore.ts` |
| `invoke(` | `src/hooks/evolution/useEvolutionFlavor.ts` |
| `invoke(` | `src/hooks/gmail/gmailApi.ts` |
| `invoke(` | `src/hooks/groups/actions.ts` |
| `invoke(` | `src/hooks/inbox/useInboxBulkActions.ts` |
| `invoke(` | `src/hooks/inbox/useMensagemBloqueadaPorManutencao.ts` |
| `invoke(` | `src/hooks/inbox/useObjectionDetector.ts` |
| `notifyAboutIncomingMessage` | `src/hooks/inbox/useRealtimeInbox.ts` |
| `invoke(` | `src/hooks/inbox/useSentimentAlerts.ts` |
| `notifyCaller` | `src/hooks/inbox/useSentimentAlerts.ts` |
| `invoke(` | `src/hooks/integrations/useCatalogQuickSearch.ts` |
| `invoke(` | `src/hooks/integrations/useCustomEmojis.ts` |
| `invoke(` | `src/hooks/integrations/useExternalCatalog.ts` |
| `notifyDownloadBlocked` | `src/hooks/integrations/useGmail.ts` |
| `notifyGmailActionError` | `src/hooks/integrations/useGmail.ts` |
| `sendEmail` | `src/hooks/integrations/useGmail.ts` |
| `invoke(` | `src/hooks/integrations/useGmailOAuth.ts` |
| `invoke(` | `src/hooks/integrations/useKnowledgeBase.ts` |
| `invoke(` | `src/hooks/integrations/useMultiplixAudience.ts` |
| `invoke(` | `src/hooks/integrations/useMultiplixDispatches.ts` |
| `invoke(` | `src/hooks/integrations/useTalkX.ts` |
| `invoke(` | `src/hooks/integrations/useTalkXReportEmail.ts` |
| `invoke(` | `src/hooks/integrations/useWhatsAppMaintenanceWindow.ts` |
| `invoke(` | `src/hooks/integrations/useWhatsAppStatus.ts` |
| `notifyAboutIncomingMessage` | `src/hooks/realtime/incomingAlertScope.ts` |
| `notify` | `src/hooks/realtime/realtimeStatusStore.ts` |
| `notifyAboutIncomingMessage` | `src/hooks/realtime/useGlobalIncomingMessageAlerts.tsx` |
| `notifyAboutIncomingMessage` | `src/hooks/realtime/useRealtimeNotifications.ts` |
| `invoke(` | `src/hooks/security/useLimpezaSeguranca.ts` |
| `invoke(` | `src/hooks/security/usePasswordResetRequests.ts` |
| `notifyOnWarning` | `src/hooks/sla/useSLANotifications.ts` |
| `notify_on_warning` | `src/hooks/sla/useSLANotifications.ts` |
| `notify_on_warning` | `src/hooks/sla/useSLARules.ts` |
| `invoke(` | `src/hooks/sticker-picker/useStickerPicker.ts` |
| `messages.create` | `src/hooks/system/useCRUD.ts` |
| `notify` | `src/hooks/system/useSecurityPushNotifications.ts` |
| `notify_team_mentions` | `src/hooks/team-chat/useTeamChatMutations.ts` |
| `notify_team_mentions` | `src/hooks/team-chat/useTeamMentions.ts` |
| `notifyManager` | `src/hooks/team-chat/useTeamUnreadTotal.ts` |
| `invoke(` | `src/hooks/ui/useDeviceDetection.ts` |
| `.add('theme-transitioning'` | `src/hooks/ui/useTheme.ts` |
| `notify` | `src/hooks/ui/useTheme.ts` |
| `invoke(` | `src/hooks/ui/useUniversityHelp.ts` |
| `invoke(` | `src/lib/avisoDispositivo.ts` |
| `invoke(` | `src/lib/crmIntegration.ts` |
| `publish(` | `src/lib/crossTabDrainLock.ts` |
| `publish(` | `src/lib/crossTabSendDedupe.ts` |
| `notifyDownloadBlocked` | `src/lib/downloadFile.ts` |
| `invoke(` | `src/lib/externalProxy.ts` |
| `invoke(` | `src/lib/invokeEdge.ts` |
| `invoke(` | `src/lib/janelaDeManutencao.ts` |
| `invoke(` | `src/lib/mapboxToken.ts` |
| `enqueue(` | `src/lib/offlineQueue.ts` |
| `invoke(` | `src/lib/supabaseHelpers.ts` |
| `invoke(` | `src/lib/calls/sipProvisioning.ts` |
| `publish(` | `src/lib/calls/tabLeaderStore.ts` |
| `messages.create` | `src/lib/journey/rawRows.ts` |
| `notify_on_warning` | `src/lib/schemas/slaRule.ts` |
| `notify` | `src/lib/whatsapp/sendConnection.ts` |
| `invoke(` | `src/pages/ResetPassword.tsx` |
| `invoke(` | `src/services/deadLetter.service.ts` |
| `invoke(` | `src/services/evolution.service.ts` |
| `invoke(` | `src/services/fileSecurityScanner.service.ts` |
| `enqueue(` | `src/services/outbound-message.service.ts` |
| `enqueue(` | `supabase/functions/_shared/ai-providers.ts` |
| `enqueue(` | `supabase/functions/_shared/ai-usage.ts` |
| `.add('agenda'` | `supabase/functions/_shared/assistant-gateway.ts` |
| `.add('analisar_conversa'` | `supabase/functions/_shared/assistant-gateway.ts` |
| `.add('analisar_imagem'` | `supabase/functions/_shared/assistant-gateway.ts` |
| `.add('ancoragem_preco'` | `supabase/functions/_shared/assistant-gateway.ts` |
| `.add('calcular_prazo'` | `supabase/functions/_shared/assistant-gateway.ts` |
| `.add('etiquetar_conversa'` | `supabase/functions/_shared/assistant-gateway.ts` |
| `.add('melhorar_mensagem'` | `supabase/functions/_shared/assistant-gateway.ts` |
| `.add('recomendar_produto'` | `supabase/functions/_shared/assistant-gateway.ts` |
| `.add('resumo_conversa'` | `supabase/functions/_shared/assistant-gateway.ts` |
| `.add('risco_perda'` | `supabase/functions/_shared/assistant-gateway.ts` |
| `.add('sugerir_resposta'` | `supabase/functions/_shared/assistant-gateway.ts` |
| `.add('temperatura_lead'` | `supabase/functions/_shared/assistant-gateway.ts` |
| `.add('tratar_objecao'` | `supabase/functions/_shared/assistant-gateway.ts` |
| `sendWhatsAppAudio` | `supabase/functions/_shared/evolution-go-routes.ts` |
| `sendWhatsAppAudio` | `supabase/functions/_shared/evolution-send.ts` |
| `notify` | `supabase/functions/_shared/evolution-webhook-handlers.ts` |
| `notifyAdmins` | `supabase/functions/_shared/media-not-stored.ts` |
| `sendWhatsAppAudio` | `supabase/functions/_shared/messaging/evolution-go.ts` |
| `.add("link"` | `supabase/functions/_shared/messaging/personalize.ts` |
| `notify` | `supabase/functions/ai-auto-tag/index.ts` |
| `notifyError` | `supabase/functions/ai-auto-tag/index.ts` |
| `notifyEscalation` | `supabase/functions/connection-health-check/index.ts` |
| `sendWhatsAppAudio` | `supabase/functions/evolution-api/index.ts` |
| `enqueue(` | `supabase/functions/file-security-scanner/index.ts` |
| `sendWhatsAppAudio` | `supabase/functions/message-delivery/index.ts` |
| `sendWhatsAppAudio` | `supabase/functions/multiplix-send/index.ts` |
| `notify_searchbox_budget` | `supabase/functions/searchbox-budget-alert/index.ts` |
| `notifyCaller` | `supabase/functions/sentiment-alert/index.ts` |
| `sendWhatsAppAudio` | `supabase/functions/talkx-send/index.ts` |
| `notify` | `supabase/migrations/20260319210215_7e6c3714-7ce1-4cd3-930c-f25b87b10103.sql` |
| `notify_sicoob_on_reply` | `supabase/migrations/20260319210215_7e6c3714-7ce1-4cd3-930c-f25b87b10103.sql` |
| `notify` | `supabase/migrations/20260319210228_f33bb285-7797-4bfe-93c6-94f4096b83a6.sql` |
| `notify_sicoob_on_reply` | `supabase/migrations/20260319210228_f33bb285-7797-4bfe-93c6-94f4096b83a6.sql` |
| `notify_sicoob_on_reply` | `supabase/migrations/20260827130100_fix_sicoob_channel_type_c02.sql` |
| `notify_sicoob_on_reply` | `supabase/migrations/20260827140000_fix_sicoob_bridge_url_official_db.sql` |
| `notify_sicoob_on_reply` | `supabase/migrations/20260827150000_sicoob_bridge_use_pg_net.sql` |
| `notify_sicoob_on_reply` | `supabase/migrations/20260827210000_gmail_crypto_vault.sql` |
| `notify_due_reminders` | `supabase/migrations/20260925153000_revoke_anon_execute_notify_due_reminders.sql` |
| `notify` | `supabase/migrations/20260925170100_add_notify_due_reminders.sql` |
| `notify_due_reminders` | `supabase/migrations/20260925170100_add_notify_due_reminders.sql` |
| `notify_due_reminders` | `supabase/migrations/20260925203000_revoke_anon_execute_cron_only_functions.sql` |
| `notify` | `supabase/migrations/20260928140100_tasks_notify_due_cron.sql` |
| `notify_due_reminders` | `supabase/migrations/20260928140100_tasks_notify_due_cron.sql` |
| `notify_due_tasks` | `supabase/migrations/20260928140100_tasks_notify_due_cron.sql` |
| `notify_sicoob_on_reply` | `supabase/migrations/20260929380000_disable_sicoob_bridge_trigger.sql` |
| `notify` | `supabase/migrations/20260930141000_harden_notify_due_tasks_rpc_authorization.sql` |
| `notify_due_tasks` | `supabase/migrations/20260930141000_harden_notify_due_tasks_rpc_authorization.sql` |
| `notify` | `supabase/migrations/20261002511230_cron_ai_jobs_tick_fora_do_minuto_zero.sql` |
| `notify` | `supabase/migrations/20261002541230_pg_cron_escalonar_jobs.sql` |
| `notify_due_tasks` | `supabase/migrations/20261002601230_searchbox_budget_alert_cron.sql` |
| `notify_searchbox_budget` | `supabase/migrations/20261002601230_searchbox_budget_alert_cron.sql` |
| `notify` | `supabase/migrations/20261006235031_searchbox_budget_alert_email_ledger.sql` |
| `notify_searchbox_budget` | `supabase/migrations/20261006235031_searchbox_budget_alert_email_ledger.sql` |
| `notify_searchbox_budget` | `supabase/migrations/20261007004545_secd_caller_check_13.sql` |
| `messages.create` | `supabase/migrations/20261009162228_messages_internal_stamps_guard.sql` |
| `notify` | `supabase/migrations/20261011173000_admin_cron_jobs.sql` |
| `notify` | `supabase/migrations/20261011205122_tasks_rearm_on_remind_change.sql` |
| `notify_due_tasks` | `supabase/migrations/20261011205122_tasks_rearm_on_remind_change.sql` |
| `messages.create` | `supabase/migrations/20261014133908_agent_workload.sql` |
| `notify` | `supabase/migrations/20261126221500_remind_me_about_message.sql` |
| `notify_due_tasks` | `supabase/migrations/20261126221500_remind_me_about_message.sql` |
| `messages.create` | `supabase/migrations/20261129150000_dash035_heatmap_agregado_no_banco.sql` |
| `notify_due_tasks` | `supabase/migrations/20261204160000_lgpd1_guarda_aceita_cron.sql` |
| `notify` | `supabase/migrations/20261204230000_admin_list_cron_jobs_falhas.sql` |
| `messages.create` | `supabase/migrations/20261206233000_dash035_heatmap_dia_hora.sql` |
| `notify` | `supabase/migrations/20261207010000_par078_cron_rebalance_observabilidade.sql` |
| `notify_searchbox_budget` | `supabase/migrations/20261209073000_f12_r9_transfer_dept_dept_audit_is_admin.sql` |
| `notify` | `supabase/migrations/20261209110500_slaesc_aviso_ao_escalonar.sql` |
| `notify_sla_violations` | `supabase/migrations/20261209110500_slaesc_aviso_ao_escalonar.sql` |
| `notify_team_mentions` | `supabase/migrations/20261212090000_tc79_notify_team_mentions.sql` |
| `notify` | `supabase/migrations/20261219150000_promo_tarefas_agendado.sql` |
| `notify` | `supabase/migrations/20261219326000_rpc_sla_sem_execute_para_authenticated.sql` |
| `notify_sla_violations` | `supabase/migrations/20261219336000_record_sla_alert_fecha_warning_obsoleto.sql` |
| `notify_team_mentions` | `supabase/migrations/20261225210000_declara_automation_executions_e_tarefa_times_dp.sql` |
| `notify_sicoob_on_reply` | `supabase-export/BLOCO_01_schema_completo.sql` |
| `notify_sicoob_on_reply` | `supabase-export/BLOCO_04_functions.sql` |
| `notify_sicoob_on_reply` | `supabase-export/BLOCO_05_triggers.sql` |
| `notify_sicoob_on_reply` | `supabase-export/BLOCO_10_functions.sql` |
| `notify_sicoob_on_reply` | `supabase-export/BLOCO_15_triggers.sql` |

## N. Regras citadas em comentários do código

| Comentário | Arquivo |
|---|---|
| Debuggers must never reach first-party production code. Third-party | `eslint.config.js` |
| function_logs do Supabase por console. A regra segue valendo no resto do | `eslint.config.js` |
| E87: quarentena formal. Schema em e2e/quarantine.js; a validacao da forma e a cobranca | `playwright.config.ts` |
| do prazo vivem em scripts/ci/check-quarantine.mjs. | `playwright.config.ts` |
| (E2E_TEST_EMAIL/E2E_TEST_PASSWORD) e o backend de verdade. Por isso valem 2 APENAS | `playwright.config.ts` |
| A regra e travada por scripts/ci/playwright-config-e81.unit.mjs. | `playwright.config.ts` |
| outro SO não pode ser comparada com o render do Linux do `e2e-logado.yml`. | `playwright.config.ts` |
| a propria porta e' o comportamento util. O que nao pode acontecer e' | `playwright.config.ts` |
| 297,8 KB gzip. `vendor-icons-lazy` nao pode aparecer entre os iniciais do | `vite.config.ts` |
| bundle-budget lista os chunks iniciais; vendor-radix nao pode | `vite.config.ts` |
| sem esta regra cai num chunk "dist-*" importado pelo ChatPanel. | `vite.config.ts` |
| carga 33 e mais de 5 s com a maquina em carga 46-51 — ou seja, reprovava por PRAZO e nao | `vitest.contracts.config.ts` |
| 3139 #3140 #3141 #3142 #3144 #3145 #3147) e e exatamente o que voce deve auditar. | `analise-prs/resgate-261115/auditoria/ferramentas/auditar-pr.js` |
| 3139 #3140 #3141 #3142 #3144 #3145 #3147 #3149 #3150) e e exatamente o que voce deve auditar. | `analise-prs/resgate-261115/auditoria/ferramentas/auditar-veredito.js` |
| 100)}% vs commit base (limite: 30%)`, | `analise-prs/resgate-261118-lote2/scripts/ci/claude-md-guard.mjs` |
| 1. ledger com cabeçalho '--' no bruto (run 37355980323) → deve passar | `analise-prs/resgate-261118-lote2/scripts/db-audit/verify-ledger-statements.unit.mjs` |
| Se o parse falhar, o motivo deve ser claro (JSON inválido), não silencioso | `analise-prs/resgate-261118-lote2/scripts/db-audit/verify-ledger-statements.unit.mjs` |
| Teste unitario nunca deve alcancar banco: mesmo que o runner/CI tenha | `analise-prs/resgate-regra8-261118/scripts/ci/db-migrate-contratos.unit.mjs` |
| O aviso nao pode ir para o stdout: e' la que o workflow faz JSON.parse. | `analise-prs/resgate-regra8-261118/scripts/ci/db-migrate-contratos.unit.mjs` |
| E os retries de conexao valem SO no preflight, que e somente leitura -- no | `analise-prs/resgate-regra8-261118/scripts/ci/db-migrate-workflow.unit.mjs` |
| A validacao exporta SUPABASE_DB_URL no GITHUB_ENV com a MESMA string | `analise-prs/resgate-regra8-261118/scripts/ci/db-migrate-workflow.unit.mjs` |
| versions sem Deployment sao reportadas apenas para entradas apos o corte de | `analise-prs/resgate-regra8-261118/scripts/db-audit/check-ddl-deployments.mjs` |
| Unskewed requests must not pay the worst-case retention (nonce map capacity). | `infrastructure/preview-egress-proxy/main_test.go` |
| the app must remain usable even if a non-critical overlay fails to load. | `src/App.tsx` |
| Coluna da migration 20261128190000 (LGPD-1, expurgo por prazo) em messages e contacts. Item | `src/adapters/evolutionAdapter.ts` |
| Presenca real do WhatsApp: contato derivado apenas do historico nao tem | `src/adapters/evolutionAdapter.ts` |
| firstResponseAt DEVE ser null (cronometro conta). So usamos a linha | `src/adapters/inboxAdapter.ts` |
| * Global theme initializer — must be mounted at the app root. | `src/components/ThemeInitializer.tsx` |
| O campo "Limite de Chats" usa type=number, mas o navegador permite apagar o | `src/components/admin/AdminView.tsx` |
| grupos principais da navegação). A permissão `google_calendar` era oferecida aqui e | `src/components/admin/AdminView.tsx` |
| supervisor não deve nem ver a aba (evita abrir uma tela que só daria acesso negado). | `src/components/admin/AdminView.tsx` |
| `profiles.access_level` está DEPRECATED: o campo é registro, não permissão. */} | `src/components/admin/AdminView.tsx` |
| a cada 15 min) lê a tabela só para `(usuario, gasto)` e `(capacidade, erros)`. A regra | `src/components/admin/AiAlertThresholdsCard.tsx` |
| * Só leitura: a tabela concede apenas SELECT a `authenticated` (escrita é `service_role`), e | `src/components/admin/AiAlertThresholdsCard.tsx` |
| * Cartões em "não medido" — enquanto não há agregado bom (primeira carga, permissão | `src/components/admin/CrisisRoom.tsx` |
| Crítico = nenhum canal online: o limite cruzado é 0, não o total de canais. | `src/components/admin/CrisisRoom.tsx` |
| TODAS as sessões do usuário alvo. NUNCA atualizar apenas | `src/components/admin/ForceLogoutButton.tsx` |
| qualquer uma delas nao pode sobrescrever o ultimo dado bom com zero. | `src/components/admin/GmailWebhookMonitor.tsx` |
| * Status somente leitura do job diário que limpa `link_preview_cache` | `src/components/admin/LinkPreviewCacheMetricsCard.tsx` |
| * Status somente leitura do expurgo LGPD por prazo. Sem botão e sem interruptor: | `src/components/admin/RetencaoLgpdCard.tsx` |
| e cliques por tipo de resultado. Leitura apenas — esta tela NÃO exporta, não | `src/components/admin/SearchInsightsView.tsx` |
| * `null` = não medido (erro, sem permissão — a RPC devolve `[]` — ou resposta fora do formato). */ | `src/components/admin/SupervisorCopilot.tsx` |
| (regra react-hooks/purity). | `src/components/admin/SupervisorCopilot.tsx` |
| Limite do ramal no banco: `check (ramal ~ '^[0-9A-Za-z][0-9A-Za-z._@+-]{0,63}$')` | `src/components/admin/VoipRamalField.tsx` |
| em profiles.avatar_url (o bucket é privado e a URL assinada expira). */ | `src/components/admin/useAdminData.ts` |
| R2-AUTH-004 (item 6): desativar deve depender da operação server-side | `src/components/admin/useAdminData.ts` |
| Guarda o caminho do arquivo (não a URL assinada, que expira) | `src/components/admin/useAdminData.ts` |
| Guarda o caminho do arquivo (não a URL assinada, que expira) | `src/components/admin/useAdminData.ts` |
| A senha tem várias regras: mostra a que falhou, não só o tamanho mínimo. | `src/components/admin/useAdminData.ts` |
| não pode mostrá-lo. | `src/components/admin/useTarefasAgendadas.ts` |
| (regra `react-refresh/only-export-components` do lint do projeto). | `src/components/agents/inviteErrors.ts` |
| resultado do servidor continua "Calculado por regra", nunca "Gerado por IA". | `src/components/ai/ChurnPredictionDashboard.tsx` |
| soma de pontos por regra (0–100), não uma probabilidade calibrada, e nenhum modelo de | `src/components/ai/churnRisk.ts` |
| * IA-142: o score local é regra, não previsão de IA. */ | `src/components/ai/churnRisk.ts` |
| Testemunho — apenas no desktop */} | `src/components/auth/HeroBenefits.tsx` |
| * BUG-8 FIX: reset hasPermission whenever the user identity or the required | `src/components/auth/ProtectedRoute.tsx` |
| permission changes so stale permission state is never shown to a new user. | `src/components/auth/ProtectedRoute.tsx` |
| enquanto ainda estamos buscando permissão/MFA (o conteúdo segue fail closed). | `src/components/auth/ProtectedRoute.tsx` |
| só a rota tentada e o papel/permissão exigidos. `rotaNegada` muda quando a | `src/components/auth/ProtectedRoute.tsx` |
| condição vazia; a validação do save barra o campo obrigatório sem valor. | `src/components/automations/AutomationEditorDialog.tsx` |
| apenas a prop `automation` (o `open` só o esconde). Como os inicializadores de | `src/components/automations/AutomationEditorDialog.tsx` |
| somente dados comprovadamente incompatíveis com o novo tipo são removidos. | `src/components/automations/automationConstants.ts` |
| permissão de microfone à página (comportamento do navegador, não bug): nesse | `src/components/calls/CallDialog.tsx` |
| T75: mesma regra do `ActiveCallPanel` -- o botao responde ao toque com 0,98 e, | `src/components/calls/CallDialog.tsx` |
| demorar (o navegador pergunta a permissão) e um clique sem resposta na | `src/components/calls/CallDialog.tsx` |
| O navegador recusou (saída desconectada, sem permissão): o motivo fica na | `src/components/calls/CallDialog.tsx` |
| * Só admin e supervisor escolhem o escopo; agente comum vê apenas "Minhas ligações". */ | `src/components/calls/CallHistoryCard.tsx` |
| * A busca é o único campo com atraso: digitar não pode disparar uma consulta por | `src/components/calls/CallHistoryToolbar.tsx` |
| efeito, que a regra react-hooks/set-state-in-effect (com razão) barra. | `src/components/calls/CallHistoryToolbar.tsx` |
| * Numero ja pedido pelo clique-para-discar (T29). Preenche o campo SOMENTE se | `src/components/calls/DialPad.tsx` |
| * O toque soa em `soundVolume/100 * RING_GAIN_CAP` — no MÁXIMO 20 % de ganho, bem | `src/components/calls/IncomingCallAlert.tsx` |
| nunca deve ser plugado neste componente: quem abaixa o áudio do cliente não pode, sem | `src/components/calls/IncomingCallAlert.tsx` |
| * Foto que não carrega não pode virar um quadrado vazio: a falha fica ancorada | `src/components/calls/IncomingCallAlert.tsx` |
| Play ringtone only if sound is enabled and not in quiet hours | `src/components/calls/IncomingCallAlert.tsx` |
| porque aqui o agente JA apertou o botao - o painel nao pode so preencher e esperar. | `src/components/calls/NewCallPanel.tsx` |
| `setState` no proprio corpo, que a regra `react-hooks/set-state-in-effect` recusa. | `src/components/calls/RecordingPlayer.tsx` |
| a regra, nao um estado de erro: com D3=b (sem servico de gravacao) nem requisicao sai, | `src/components/calls/RecordingPlayer.tsx` |
| este componente saiba nada sobre permissao. | `src/components/calls/TelefoniaTopActions.tsx` |
| reivindica no boot não pode derrubar quem já segura a linha. | `src/components/calls/TelefoniaView.tsx` |
| apenas as proprias ligacoes. | `src/components/calls/TelefoniaView.tsx` |
| * Mostra no maximo 7 botoes deslizando em volta da pagina atual, em vez de listar | `src/components/calls/paginas.ts` |
| (regra `react-refresh/only-export-components`), e a constante e consumida tambem | `src/components/calls/periodos.ts` |
| valor fixo na UI (placeholder do campo "Máximo" usa priceCeiling, que já | `src/components/catalog/CatalogAdvancedFilters.tsx` |
| CT-28 — além do envio, a barra favorita os selecionados e impõe o limite de | `src/components/catalog/CatalogBulkBar.tsx` |
| * CT-28 — limite de produtos por envio em massa. Acima disso o envio é | `src/components/catalog/CatalogBulkBar.tsx` |
| * CT-28 — limite de produtos por envio (default `CATALOG_BULK_SEND_MAX`). */ | `src/components/catalog/CatalogBulkBar.tsx` |
| CT-28 — "limite 10 por envio com mensagem clara": acima do limite o botão | `src/components/catalog/CatalogBulkBar.tsx` |
| inicial). `lazy()` fica em ESCOPO DE MÓDULO: a regra | `src/components/catalog/CatalogProductCard.tsx` |
| CatalogCategoryLike no catalogShared: o rail não precisa (nem deve) | `src/components/catalog/CatalogRail.tsx` |
| isso: o bootstrap hoje devolve apenas categories/suppliers/stats. */ | `src/components/catalog/CatalogRail.tsx` |
| botão que não faz nada (regra do plano: nada morto). */ | `src/components/catalog/CatalogRail.tsx` |
| não existe URL pública confirmada para elas no repo (a regra do plano é nada | `src/components/catalog/CatalogRail.tsx` |
| `lazy()` fica em ESCOPO DE MÓDULO: a regra `react-hooks/static-components` | `src/components/catalog/ExternalProductCatalog.tsx` |
| opção do `TalkXPagination` (8/10/20/50): o limite existe para o corte não | `src/components/catalog/ExternalProductCatalog.tsx` |
| novo `limit` (o efeito de filtros não observa `pageSize` de propósito). | `src/components/catalog/ExternalProductCatalog.tsx` |
| nova) e a UI não pode quebrar por causa de um atalho. | `src/components/catalog/ExternalProductCatalog.tsx` |
| em ESCOPO DE MÓDULO: a regra react-hooks/static-components rejeita lazy no | `src/components/catalog/ExternalProductManagement.tsx` |
| resultado de cada persistência, então o sucesso conta apenas o que o | `src/components/catalog/ExternalProductManagement.tsx` |
| não duplicar a regra. */ | `src/components/catalog/ExternalProductManagement.tsx` |
| falha dele (id inexistente/sem permissão) devolve null, caindo no | `src/components/catalog/ExternalProductManagement.tsx` |
| N-058 — alvo de toque: no celular cada aba tem no mínimo 44 px | `src/components/catalog/ExternalProductManagement.tsx` |
| CT-72 — as 4 capas acima da dobra saem eager + fetchpriority=high (mesma regra da grade do catálogo). */ | `src/components/catalog/ExternalProductManagement.tsx` |
| * Templates na Meta (WhatsApp Business Cloud API) por conexão: listar | `src/components/catalog/MetaTemplatesDialog.tsx` |
| layout: MetaTile (Qtd. mínima / Prazo / Origem), SectionCard (Descrição / | `src/components/catalog/ProductDetailDialog.tsx` |
| * R2-MOD-046 — o override de navegação ‹ › não pode sobreviver ao | `src/components/catalog/ProductDetailDialog.tsx` |
| CT-31 — Qtd. mínima / Prazo / Origem em grade de 3 colunas (MetaTile) */} | `src/components/catalog/ProductDetailDialog.tsx` |
| produto com 11+ imagens abria acima do limite anunciado. | `src/components/catalog/SendProductDialog.tsx` |
| justamente para não entrarem na chave de reset — acrescentar foto não pode | `src/components/catalog/SendProductDialog.tsx` |
| máximo possível" (min entre as fotos visíveis e MAX_IMAGES). Sem isso, um | `src/components/catalog/SendProductDialog.tsx` |
| isso, um estado acima do limite (inicial ou restaurado) virava envio real | `src/components/catalog/SendProductDialog.tsx` |
| Y29 — sem permissão nem o fetch das fotos acontece: a porta única avisa e | `src/components/catalog/SendProductDialog.tsx` |
| R2-MOD-011 — o comando final revalida o teto: um estado acima do limite | `src/components/catalog/SendProductDialog.tsx` |
| (ex.: "Selecionar todas" com mais de 10 fotos visíveis) não pode virar | `src/components/catalog/SendProductDialog.tsx` |
| passo do contato) também recusa estado acima do limite. | `src/components/catalog/SendProductDialog.tsx` |
| * Só funciona com template APROVADO pela Meta numa conexão WhatsApp Business | `src/components/catalog/SendTemplateDialog.tsx` |
| A RLS permite escrita a admin e supervisor; agentes podem apenas consultar. | `src/components/catalog/WhatsAppTemplatesManager.tsx` |
| O gate acompanha essa permissão para não oferecer ações que falhariam no banco. | `src/components/catalog/WhatsAppTemplatesManager.tsx` |
| * O chamador deve substituir o endereco sem criar entrada de historico. */ | `src/components/catalog/catalogCategoryRoute.ts` |
| `null` = duplicado/malformado e nunca deve selecionar uma categoria. */ | `src/components/catalog/catalogCategoryRoute.ts` |
| Toda a exportação saiu do produto (regra do dono: nenhuma informação sai do | `src/components/catalog/catalogExport.ts` |
| * Tile de metadado do detalhe do produto (Qtd. mínima / Prazo / Origem), | `src/components/catalog/catalogShared.tsx` |
| * Constrói um `ExternalProduct` mínimo a partir de um `CatalogFavorite` | `src/components/catalog/catalogShared.tsx` |
| é conferido ANTES do `fetch` — sem permissão não há requisição de mídia nem | `src/components/catalog/sendProductUtils.ts` |
| * Jitter aleatório somado ao intervalo mínimo, para o ritmo não ser metronômico. */ | `src/components/catalog/useSendProduct.ts` |
| * Não é `Math.random()`: a regra S2245 do Sonar marca PRNG fraco como | `src/components/catalog/useSendProduct.ts` |
| CT-43 — debounce de 300 ms e mínimo de 2 caracteres: um único caractere | `src/components/catalog/useSendProduct.ts` |
| ou remount, porque staleTime apenas marca o cache como velho. | `src/components/catalog/useSendProduct.ts` |
| nenhum controle para definir a regra, a ação ou o destino — e `Salvar` | `src/components/chatbot/chatbotNodeConfig.ts` |
| fluxo usem a mesma regra. | `src/components/chatbot/chatbotNodeConfig.ts` |
| * Operadores oferecidos para a regra de um nó Condição. */ | `src/components/chatbot/chatbotNodeConfig.ts` |
| * Mínimo aceito para o atraso do nó Aguardar; abaixo disso não tem efeito prático. */ | `src/components/chatbot/chatbotNodeConfig.ts` |
| cartão, e alargar a validação para os tipos já configuráveis mudaria o | `src/components/chatbot/chatbotNodeConfig.ts` |
| limit(1) em vez de single(): single() força o header | `src/components/connections/BusinessHoursIndicator.tsx` |
| Check if current time is within business hours | `src/components/connections/BusinessHoursIndicator.tsx` |
| ja aciona o retry com backoff) nao deve esconder o badge — so !data | `src/components/connections/BusinessHoursIndicator.tsx` |
| Validação do telefone antes de criar: número brasileiro (DDI 55) precisa ter | `src/components/connections/ConnectionsView.tsx` |
| * Valida a URL da foto de perfil (http(s) e tamanho máximo). Devolve o problema em pt-BR, ou null. */ | `src/components/connections/InstanceSettingsDialog.tsx` |
| erro é o caso do atendente e não pode virar "Aquecimento iniciado". | `src/components/connections/NumberReputationMonitor.tsx` |
| * 13/11 — "o sistema deve buscar a chave sozinho". Aparece no diálogo de QR | `src/components/connections/SyncCredentialAction.tsx` |
| (`instance_token_invalid` / `instance_token_missing`). Regra do dono | `src/components/connections/SyncCredentialAction.tsx` |
| precedência — é o dado do banco, não uma segunda cópia da regra. | `src/components/contacts/BulkActionsBar.tsx` |
| - `canChangeTypeSelection` (permissão por contato, do banco) tem precedência | `src/components/contacts/BulkActionsBar.tsx` |
| axe acusa TODO o texto dele com a regra `region` (fora de `<main>`). | `src/components/contacts/ContactActivityTimeline.tsx` |
| horizontal (rótulo · trilho · contagem) com no máximo 680px de largura. | `src/components/contacts/ContactAnalyticsDashboard.tsx` |
| * Comparar é uma leitura lado a lado: no máximo 3 contatos (a CT-089 aplica o | `src/components/contacts/ContactCompareDialog.tsx` |
| mesmo limite na seleção do módulo). Menos de 2 não é comparação. | `src/components/contacts/ContactCompareDialog.tsx` |
| * Grade explícita quando a largura do contêiner já foi medida (regra do design). */ | `src/components/contacts/ContactContentArea.tsx` |
| * CT-082 — permissão de edição por contato (`can_delete_contacts`, o mesmo | `src/components/contacts/ContactDetailPanel.tsx` |
| erro e vazio são explicitamente tratados — contato sem envio não pode | `src/components/contacts/ContactDetailPanel.tsx` |
| * Regra 3 (item 5): campos cuja edição MANUAL pode invalidar a coordenada já gravada. */ | `src/components/contacts/ContactForm.tsx` |
| digitando — a resposta de um endereço que saiu de cena não pode valer para o endereço vigente. | `src/components/contacts/ContactForm.tsx` |
| Regra 3 da decisão 20260930-122408-sem-tarefa (opção a): o operador reescreveu o endereço à | `src/components/contacts/ContactForm.tsx` |
| Regra 2: a coordenada nova acompanha o endereço escolhido — o aviso de "coordenada velha" sai. | `src/components/contacts/ContactForm.tsx` |
| snapshot da prop foi capturado antes dele e nao pode sobrescreve-lo — senao | `src/components/contacts/ContactKanbanView.tsx` |
| Item so aparece quando o usuario pode excluir ESTE contato (a permissao | `src/components/contacts/ContactListItem.tsx` |
| `total_count` vem do servidor sobre o filtro inteiro (antes do LIMIT), não | `src/components/contacts/ContactToolbar.tsx` |
| do desenho de retenção: restaurar (mesma permissão de quem excluiu) e nada mais. | `src/components/contacts/ContactsTrashDialog.tsx` |
| de vez nem prazo na tela — o contato excluído fica guardado para sempre. | `src/components/contacts/ContactsTrashDialog.tsx` |
| deve ser bloqueado -- mesma semântica do item avulso (`undefined` = segue | `src/components/contacts/ContactsView.tsx` |
| permissão habilita; seleção sem informação não bloqueia. | `src/components/contacts/ContactsView.tsx` |
| * Mesclar não tem permissão por contato: a RPC `merge_contacts_atomic` recusa | `src/components/contacts/ContactsView.tsx` |
| (lido pela aba Histórico) e a regra de quem pode atribuir fica no banco | `src/components/contacts/TrocarResponsavelDialog.tsx` |
| resumo do Singu, quando existe) no que a tela deve mostrar. Regra única: | `src/components/contacts/contactDisplay.ts` |
| * O item "Excluir" só deve ser oferecido quando o usuário pode excluir aquele | `src/components/contacts/contactPermissions.ts` |
| * Por que não replicar a regra no front: a condição depende de `assigned_to` e | `src/components/contacts/contactPermissions.ts` |
| uma segunda cópia da regra — foi assim que "Editar" e "Excluir" divergiram | `src/components/contacts/contactPermissions.ts` |
| bloqueado (mesma regra do item avulso — `undefined` = segue disponível). O bug | `src/components/contacts/contactPermissions.ts` |
| * Basta UM selecionado conhecido com permissão para habilitar — o lote é parcial | `src/components/contacts/contactPermissions.ts` |
| * Decide se o botão "Mesclar" da barra de ações em massa deve ser oferecido. | `src/components/contacts/contactPermissions.ts` |
| * Diferente de excluir, mesclar não tem permissão por contato: a RPC | `src/components/contacts/contactPermissions.ts` |
| segunda cópia da regra. Ele devolve `boolean \| null` (`null` = consulta em | `src/components/contacts/contactPermissions.ts` |
| cópia da regra no cliente (foi assim que "Editar" e "Excluir" divergiram, | `src/components/contacts/contactPermissions.ts` |
| * Semântica idêntica à série: basta UM selecionado conhecido com permissão para | `src/components/contacts/contactPermissions.ts` |
| * Limite de contatos numa leitura/ação múltipla do módulo de contatos. */ | `src/components/contacts/contactSelectionLimits.ts` |
| consulta), só quem a página/filtro atual não tem — nunca refaz a regra de | `src/components/contacts/resolveMergeContacts.ts` |
| negócio no cliente, só completa o dado que falta. | `src/components/contacts/resolveMergeContacts.ts` |
| (mesmo predicado de permissão do banco). Contato sem linha na resposta | `src/components/contacts/types.ts` |
| * Exibe no máximo 2 sugestões ao mesmo tempo para não poluir a UI. | `src/components/copilot/AttachmentSuggestion.tsx` |
| * Motivos rápidos disponíveis (somente no thumbs down): | `src/components/copilot/CopilotFeedback.tsx` |
| * Card que exibe o resultado do cálculo de prazo de entrega. | `src/components/copilot/DeadlineCalcCard.tsx` |
| * Banner de aviso quando vendedor está prestes a dar desconto impulsivo. | `src/components/copilot/DiscountGuardrailBanner.tsx` |
| Deve ser filho do mesmo container relativo que envolve o textarea. | `src/components/copilot/GhostTextOverlay.tsx` |
| Aparece somente quando há ghost text ativo. | `src/components/copilot/GhostTextOverlay.tsx` |
| RADAR (que derivam de regra local e aparecem sozinhos), este custa uma | `src/components/copilot/ProductRecommendationCard.tsx` |
| Desconto — alerta inline (sempre visível enquanto o draft tem desconto) */} | `src/components/copilot/RadarPhase8Panel.tsx` |
| portao abaixo escondia o painel inteiro quando nenhum card de REGRA tinha | `src/components/copilot/RadarPhase8to15Panel.tsx` |
| Guardrail de desconto */} | `src/components/copilot/RadarPhase8to15Panel.tsx` |
| Prazo de entrega */} | `src/components/copilot/RadarPhase8to15Panel.tsx` |
| * Limite de aviso em segundos (padrão: 120 = 2 min). */ | `src/components/copilot/SpeedToLeadAlert.tsx` |
| * Limite crítico em segundos (padrão: 300 = 5 min). */ | `src/components/copilot/SpeedToLeadAlert.tsx` |
| * Exibe ao vendedor (e somente ao vendedor) um indicador discreto de que o | `src/components/copilot/TransparencyLabel.tsx` |
| Reforça a regra CV-064: sugestão vai para o rascunho, o vendedor decide o envio. | `src/components/copilot/TransparencyLabel.tsx` |
| CV-081-090 — Fase 9: catálogo, prazo, orçamento | `src/components/copilot/index.ts` |
| Enquanto a permissão de supervisor é checada, mostra um esqueleto do | `src/components/crm360/CRM360ExplorerView.tsx` |
| cache não pode aparecer como "Nenhuma análise", "Nenhum modelo" ou "0". | `src/components/dashboard/AIQuickAccess.tsx` |
| dado em cache não pode virar "0 análises / 0 alertas". Refetch que falha | `src/components/dashboard/AIStatsWidget.tsx` |
| Mesma regra para o tempo de resposta: só entra na média quem teve 1ª resposta medida. | `src/components/dashboard/AgentPerformancePanel.tsx` |
| DASH-016: perder o papel (staff → agente) enquanto a aba aberta é de gestão não pode | `src/components/dashboard/DashboardView.tsx` |
| * Alvo de cada desafio = regra do jogo (o que a tela NÃO pode inventar é o | `src/components/dashboard/DashboardWidgetRenderer.tsx` |
| * R2-SLA-001 — "no prazo" no dia: o denominador é a conversa avaliada; a pendente NÃO é sucesso. */ | `src/components/dashboard/SLAMetricsDashboard.tsx` |
| `totalConversations - totalBreaches`, que contava a pendente como "no prazo". | `src/components/dashboard/SLAMetricsDashboard.tsx` |
| por isso o "no prazo" usa só a 1ª resposta, senão conversa de outro dia vazaria aqui. | `src/components/dashboard/SLAMetricsDashboard.tsx` |
| Em 'Somente CSAT' só o CSAT conta: NPS sozinho não pode trocar o vazio por gráfico vazio. | `src/components/dashboard/SatisfactionMetrics.tsx` |
| que falhava no Resend (ou cujo dono perdeu permissão) parecia saudável. O | `src/components/dashboard/ScheduledReportsManager.tsx` |
| DASH-081: valida formato/domínio/limite antes de salvar — a edge só recusa | `src/components/dashboard/ScheduledReportsManager.tsx` |
| systemHealth.ts — regra pura da nota "Saúde do Sistema" (0-100) do painel principal. | `src/components/dashboard/systemHealth.ts` |
| Componente não pode exportar isto (lint react-refresh/only-export-components), por isso | `src/components/dashboard/systemHealth.ts` |
| a regra vive fora do .tsx. | `src/components/dashboard/systemHealth.ts` |
| * Pontos obtidos e o máximo do sinal. */ | `src/components/dashboard/systemHealth.ts` |
| gráfico diário e o ranking de agentes com apenas uma fatia. Agora a leitura | `src/components/dashboard/useSentimentData.ts` |
| 0-100 e o detalhe por sinal vêm da regra pura em ../systemHealth.ts, calculada no cliente | `src/components/dashboard/overview/SystemHealthCard.tsx` |
| de alerta do backend), então clique repetido não pode virar enxurrada. | `src/components/diagnostics/ConnectionHealthPanel.tsx` |
| * Detalhe por sinal: coleta falhada ou não executada não pode ser exibida como se | `src/components/diagnostics/DiagnosticsView.tsx` |
| Os mini-games NÃO creditam XP: o cliente não pode creditar XP (PB-18/D4) e | `src/components/gamification/miniGamesData.ts` |
| HTML sanitizado é a fonte visual da verdade quando existe (mesma regra do | `src/components/gmail/EmailThreadView.tsx` |
| Consulta fracassada nao e thread vazia: o array padrao vazio nao pode | `src/components/gmail/EmailThreadView.tsx` |
| período no banco; o que está carregado na tela deixa de ser o limite. | `src/components/inbox/AIConversationAssistant.tsx` |
| Geração falhou: o chip não pode continuar marcado como se o tom tivesse | `src/components/inbox/AISuggestions.tsx` |
| * Telefone do cartão de contato: 8 a 15 dígitos — o MESMO limite que o | `src/components/inbox/AdvancedMessageMenu.tsx` |
| (regra react-hooks/purity): alem de impuro, o sorteio acontecia a cada re-render — e o timer da | `src/components/inbox/AudioRecorder.tsx` |
| reabrir o canal — uma consulta lenta (ou travada) a `profiles` não pode | `src/components/inbox/ChatPanel.tsx` |
| vir da IA: a marca antiga não pode ser comparada com esse texto no envio. | `src/components/inbox/ChatPanel.tsx` |
| contato, então o anexo agendado não pode ficar fora de `<contact_id>/...`. | `src/components/inbox/ChatPanel.tsx` |
| isContentEditable: mesma situação em divs/spans editáveis — Esc deve | `src/components/inbox/ContactDetails.tsx` |
| O teto acompanha a janela: a lista não pode engolir o painel da conversa. | `src/components/inbox/ConversationListSidebar.tsx` |
| * Setas ajustam de pouco em pouco; Home/End vão ao mínimo/máximo. */ | `src/components/inbox/ConversationListSidebar.tsx` |
| vivas ficam de fora: uma mensagem que chega não pode descartar o resumo em voo. | `src/components/inbox/ConversationSummary.tsx` |
| * R2-INB-018: operação REAL do host para as ações rápidas que não são apenas | `src/components/inbox/GlobalSearch.tsx` |
| apenas fechavam a busca, sem abrir conversa nem gestão de respostas. | `src/components/inbox/GlobalSearch.tsx` |
| passar por `handleSearch`: o índice não pode sobrar fora dela. | `src/components/inbox/GlobalSearch.tsx` |
| disse o motivo (limite de 10 min, sem acesso, servidor fora). | `src/components/inbox/ImagePreview.tsx` |
| * Permissão `inbox.view_all` (não o papel): libera "Mostrar todos" e o filtro por agente. | `src/components/inbox/InboxFilters.tsx` |
| de gravar — a regra é a mesma função nos dois lugares). | `src/components/inbox/InboxSavedFiltersMenu.tsx` |
| `tecla`: a regra local/no-secret-compare confunde `.key` (tecla) com credencial. | `src/components/inbox/InboxSavedFiltersMenu.tsx` |
| a área de transferência não voltou: a regra do dono é não abrir caminho novo | `src/components/inbox/KnowledgeBaseSearchPanel.tsx` |
| Sem `load` nem `error` no prazo: vira erro com retry em vez de spinner eterno. | `src/components/inbox/LocationMessage.tsx` |
| useRef não pode ser lido/escrito durante o render (react-hooks/refs) - useState é o | `src/components/inbox/LocationPicker.tsx` |
| candidatos) — Enter com o campo vazio não pode abrir uma caixa vazia só com a atribuição. | `src/components/inbox/LocationPicker.tsx` |
| E26: falha do `/retrieve` (com o fallback do E16 já tentado) não pode fechar a lista — o | `src/components/inbox/LocationPicker.tsx` |
| Enquanto a lista visível é a da busca manual, o teclado não pode mexer no | `src/components/inbox/LocationPicker.tsx` |
| caminho de imagem (`profiles.can_download`); sem permissão, nem fetch nem anchor. | `src/components/inbox/MediaPreview.tsx` |
| fila, o guard só permite atribuir para o próprio usuário (mesma regra do | `src/components/inbox/RealtimeCollaboration.tsx` |
| retomá-la no vencimento do prazo (R2-INB-029). | `src/components/inbox/RealtimeInboxView.tsx` |
| já com conversas não lidas não é mensagem nova e não pode ser anunciado. | `src/components/inbox/RealtimeInboxView.tsx` |
| simples). Sem esta prop a aba é somente leitura — nunca fingimos salvar. | `src/components/inbox/TemplatesWithVariables.tsx` |
| Esc é do diálogo: não pode vazar para o painel de baixo (inbox fecha por baixo). | `src/components/inbox/VideoFullscreen.tsx` |
| pré-visualização. Valor desconhecido NÃO vira rótulo inventado (mesma regra | `src/components/inbox/VirtualizedRealtimeList.tsx` |
| R2-SLA-003: a linha enviava o prazo FIXO de 5 min ao badge compacto, | `src/components/inbox/VirtualizedRealtimeList.tsx` |
| mesmo quando uma regra granular (por contato/empresa/cargo/tipo/fila/ | `src/components/inbox/VirtualizedRealtimeList.tsx` |
| caimos no indicador com o prazo fixo anterior, sem chamar o hook e sem | `src/components/inbox/VirtualizedRealtimeList.tsx` |
| Regra 4 do cartao: nenhum setState depois de desmontar. | `src/components/inbox/VoiceChanger.tsx` |
| Regra 4: depois de desmontar, não entrega o blob nem mexe em estado. | `src/components/inbox/VoiceChanger.tsx` |
| desmontado) enquanto a permissão estava pendente. Nesse caso o stream | `src/components/inbox/VoiceChangerPicker.tsx` |
| O motivo real muda a ação do usuário: permissão negada, microfone | `src/components/inbox/VoiceChangerPicker.tsx` |
| Stop any current preview (e a geração anterior, que não pode tocar por baixo desta) | `src/components/inbox/VoiceSelector.tsx` |
| e um supervisor não pode marcar como lidos os sussurros endereçados a outro. | `src/components/inbox/WhisperMode.tsx` |
| * `HOVER_REVEAL_TAP` acrescenta o alvo de toque mínimo de 40 px | `src/components/inbox/hoverActions.ts` |
| muda de tamanho. Onde o ponto é um contêiner de ações, o mínimo vale para a | `src/components/inbox/hoverActions.ts` |
| * Regra (medida em produção em 03/10, item 6 do S41): | `src/components/inbox/resolveActiveTab.ts` |
| de teste do E2E — mesma regra do banco (resolve_outbound_whatsapp_connection). | `src/components/inbox/useChatMediaSending.ts` |
| ausente (objeto orfao); `null` = estado indeterminado (a consulta falhou). Somente | `src/components/inbox/useFileUploadLogic.ts` |
| for incerto: o retry nao pode refazer o upload (URL novo mudaria a actionKey) nem criar | `src/components/inbox/useFileUploadLogic.ts` |
| * Mínimo de caracteres para a busca virar evento (abaixo disso é navegação, não consulta). */ | `src/components/inbox/useGlobalSearchData.ts` |
| A tag entra na CONSULTA, antes do `.limit(10)`: filtrar em JS depois do | `src/components/inbox/useGlobalSearchData.ts` |
| LIMIT devolvia zero quando o contato marcado era o 11º da ordem. | `src/components/inbox/useGlobalSearchData.ts` |
| Regra dos três níveis (regras.md §4.2): o atendente sempre sabe que a conexão caiu. */} | `src/components/inbox/chat/ChatInputArea.tsx` |
| apenas consumimos o contrato — nenhuma consulta e feita neste componente. | `src/components/inbox/chat/ChatMessagesArea.tsx` |
| lendo e nada pode mover o scroll. Mesmo limite do painel de equipe. */ | `src/components/inbox/chat/ChatMessagesArea.tsx` |
| * Prazo seguro de 1ª resposta enquanto o prazo aplicável ainda não chegou do hook. */ | `src/components/inbox/chat/ChatPanelHeader.tsx` |
| Assumir/Devolver são RPCs que podem recusar por permissão (não é da fila) | `src/components/inbox/chat/ChatPanelHeader.tsx` |
| * Escalonamento máximo por item (cartão: no máximo 40 ms). */ | `src/components/inbox/chat/ChatSearchResultsList.tsx` |
| `event.key` comparado direto esbarra na regra local/no-secret-compare (o nome | `src/components/inbox/chat/ConversationTabs.tsx` |
| do membro tem "key"); o alias mantém a leitura e passa a regra. | `src/components/inbox/chat/ConversationTabs.tsx` |
| * Nº de e-mails não lidos do contato; o chip só deve ser montado com count > 0. */ | `src/components/inbox/chat/EmailUnreadChip.tsx` |
| * Acima de 99 o número visível vira `99+` (mesma regra do selo da sidebar — D01). */ | `src/components/inbox/chat/EmailUnreadChip.tsx` |
| embutido como `data:` URL. Prévia antiga guardada com URL remota não pode ser | `src/components/inbox/chat/LinkPreviewCard.tsx` |
| Code blocks (```...```) — must come before inline | `src/components/inbox/chat/MarkdownPreview.tsx` |
| * F-86/TC-79: quando informado, sugere apenas quem participa da conversa. Listar todos os | `src/components/inbox/chat/MentionAutocomplete.tsx` |
| não pode compartilhar o objeto da mensagem: apagar a mensagem/arquivo não pode quebrar o | `src/components/inbox/chat/MessageBubble.tsx` |
| então quem fala é o badge — o id cru não pode aparecer no balão. | `src/components/inbox/chat/MessageBubble.tsx` |
| * O balão não pode ficar vazio: sem ramo para `type === 'unsupported'` o `MessageBubble` | `src/components/inbox/chat/MessageBubbleUnsupported.tsx` |
| de primeira (a Edge de envio só grava tentativa quando há claim) e também de quem não pode | `src/components/inbox/chat/MessageSendAttemptsList.tsx` |
| coluna/migration/Edge nova. O corte é a regra da casa `react-refresh/only-export-components` | `src/components/inbox/chat/MessageSendHistorySheet.tsx` |
| AA do E.3; `--info` só no ícone), animação apenas com `motion-safe:`, nada de exportar/baixar novo | `src/components/inbox/chat/MessageSendHistorySheet.tsx` |
| de correção manual — o RPC resolve_unconfirmed_message valida a permissão no banco. | `src/components/inbox/chat/UnconfirmedMessagesPanel.tsx` |
| * Regra única (uma só fonte para o limiar): só afirma "Online" quando | `src/components/inbox/chat/contactPresence.ts` |
| 2 minutos — um `online` velho é sinal morto e não pode virar afirmação. | `src/components/inbox/chat/contactPresence.ts` |
| (regra react-refresh/only-export-components). | `src/components/inbox/chat/contactPresence.ts` |
| * O minimo que a regra de agrupamento precisa de uma mensagem. */ | `src/components/inbox/chat/groupWindow.ts` |
| `MessageSendHistorySheet.tsx`; o cálculo mora aqui porque a regra da casa | `src/components/inbox/chat/messageSendTimeline.ts` |
| entao nunca casa com pilula (volta `confirmed`). Mora aqui (e nao no `.tsx`) porque a regra | `src/components/inbox/chat/messageSendTimeline.ts` |
| * Limite de caracteres do editor de mensagem — fonte única (contador, botão e envio). */ | `src/components/inbox/chat/useChatInputLogic.ts` |
| * R2-INB-016 (item 312) — a assinatura de texto CONTA no limite de 4096: o limite representa | `src/components/inbox/chat/useChatInputLogic.ts` |
| `__tests__/ChatInputArea.limite-enter.test.tsx`, e não por convenção. | `src/components/inbox/chat/useChatInputLogic.ts` |
| * Grandeza do limite: corpo que vai ser enviado (sem espaços nas pontas, como o transporte | `src/components/inbox/chat/useChatInputLogic.ts` |
| (useChatPanelHandlers.handleSend), então lá o limite segue medindo o corpo do editor. | `src/components/inbox/chat/useChatInputLogic.ts` |
| ENVIO — com o editor aberto, o prazo pode vencer antes de o usuário salvar, e o | `src/components/inbox/chat/useChatPanelHandlers.ts` |
| não editável, sem permissão). Sem este mapa o atendente via só "Não foi possível | `src/components/inbox/chat/useChatPanelHandlers.ts` |
| editar" e não sabia se era prazo, permissão ou mensagem apagada. | `src/components/inbox/chat/useChatPanelHandlers.ts` |
| * R2-INB-016 (item 312) — limite de caracteres do editor. O botão Enviar já era | `src/components/inbox/chat/useChatPanelHandlers.ts` |
| … +2115 linhas — lista completa em `context.json` | |
