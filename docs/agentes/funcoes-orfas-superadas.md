# Funções órfãs do banco mantidas de propósito (superadas / infra)

Decisão de 09/12/2026 (auditoria de órfãs). Nada aqui foi dropado. Cada função/tabela abaixo
**não tem tela por decisão**, e o motivo está registrado para ninguém religar sem saber.
Mudou a decisão → edite este arquivo na mesma PR.

## Gamificação do agente (C2)

| Objeto | Decisão | Por quê |
|---|---|---|
| `add_agent_xp` | só `service_role` | ADR-011 D4: agente logado inflava o próprio XP. Revogada do cliente em `20261012233536_gamification_revoke_client_rpcs.sql`. O teste `src/hooks/gamification/__tests__/gamificacaoSemEscritaNoCliente.test.ts` proíbe citá-la em código de produção. XP real entra por `grant_agent_achievement_internal`, chamado pelos gatilhos `handle_message_gamification` e `handle_conversation_closure_gamification`. |
| `increment_agent_messages` | só `service_role` (recontagem/backfill) | Superada pelo gatilho `trg_gamification_on_message_sent` → `handle_message_gamification()`, que faz o mesmo UPSERT, registra o dia ativo (streak) e concede marcos. Chamar a RPC além do gatilho duplicaria contagem. Leitura já integrada em `useAgentGamification.ts`. |
| `credit_agent_mini_game_xp` + tabela `agent_mini_game_xp_daily` | infra inerte, **decisão do dono pendente** | Regra desenhada: até 5 partidas/agente/mini-game/dia creditam XP. `TrainingMiniGames.tsx` diz que o cliente não credita XP (D4). A tabela tem RLS sem policy (intencional) e 0 linhas. **Atenção:** no banco vivo a função ainda está executável por `authenticated` (a revogação de 12/10 cobriu só 4 RPCs) — fechar com `REVOKE EXECUTE ... FROM authenticated` é DDL, vai pelo fluxo de `banco.md`. Religar o crédito exige o dono reverter a D4. |

## Multiplix — fila por destinatário (legado F32) (C7)

As 6 funções `*_multiplix_recipient*` estão `DEPRECATED (F32)` no banco, ACL só `service_role`,
0 linhas em `multiplix_recipients`/`multiplix_delivery_items`. A fila oficial é por item
(destinatário × bloco) e o worker `supabase/functions/multiplix-send/index.ts` usa só as versões `*_item`.

| Legado | Sucessora (usada pelo worker) |
|---|---|
| `claim_multiplix_recipient` | `claim_multiplix_item` (+ estado `failed_transient`, devolve `item_id`/`block_id`) |
| `complete_multiplix_recipient` | `complete_multiplix_item` (contadores recalculados por `count(*) FILTER`, idempotente) |
| `mark_multiplix_recipient_dispatch_started` | `mark_multiplix_item_dispatch_started` |
| `persist_multiplix_recipient_message_snapshot` | `persist_multiplix_item_message_snapshot` (snapshot por item) |
| `record_multiplix_recipient_sent` | `record_multiplix_item_sent` (contador recalculado) |
| `release_multiplix_recipient_claim` | `release_multiplix_item_claim` |

Não se mistura legado e item no mesmo disparo (contadores têm eixos diferentes). A guarda
`scripts/ci/multiplix-fila-legado.unit.mjs` falha se código vivo (`src/`, `supabase/functions/`, `api/`, `server/`)
citar uma das 6 funções legadas ou deixar de chamar as `*_item` no worker. Único consumidor legítimo do legado
é o teste de contrato `scripts/db-audit/multiplix-rls.test.sh`.

## Audio memes (C10)

`fn_list_audio_meme_categories` (EXECUTE de `authenticated` revogado deliberadamente em
`20261007004545_secd_caller_check_13.sql`). Superada: `AudioMemePicker.tsx` já deriva chips de categoria e
contagem do retorno de `fn_list_audio_memes_for_user` (que aceita `p_category`, `p_only_favs`, `p_search`), e
`src/lib/audioMemeCategories.ts` é a fonte única das 21 categorias. Uma RPC global duplicaria o cálculo local e
ignoraria busca/favoritos. Uso permitido: `service_role`/relatórios.

## Módulo "Campanhas" legado, pré-TalkX

`campaigns` + `campaign_ab_variants` (FK `campaign_ab_variants_campaign_id_fkey` → `campaigns` ON DELETE
CASCADE). 0 linhas nas duas, 0 caller em `src/`/`supabase/functions/`, nenhuma função de `public` referencia
`campaign_ab_variants` desde `20260916190000_fix_talkx_benchmarks_and_campaign_report.sql` (removeu o `JOIN`
contra a tabela errada do `talkx_campaign_report`). Sucessor: módulo TalkX inteiro
(`talkx_campaigns`/`talkx_recipients`/`talkx_template_variants`), já em uso real
(`src/hooks/integrations/useTalkXTemplates.ts`, `supabase/functions/talkx-send/*`). Nenhuma PR aberta ou
mergeada toca nessas duas tabelas. DROP é seguro (0 dependência externa) mas é decisão do dono (DDL).

## Rate limit do catálogo — tabela antiga

`catalog_rate_limits`. Obsoleta desde `20261003122707_catalogo_rate_limit_hits_append_only.sql` (comentário
de topo explícito), substituída por `catalog_rate_limit_hits` (append-only; `catalog_rate_limit_hit()` hoje só
lê/escreve nela, confirmado em `pg_get_functiondef`). RLS habilitada sem policy (bloqueio intencional, mesmo
padrão da sucessora); 5 linhas residuais de antes do corte, sem escrita nova. **Atenção:** a migration
`20261026220300_classificar_rls_sem_policy.sql` sobrescreveu o `COMMENT ON TABLE` com um texto genérico que
some com a nota de obsolescência — o comentário vivo hoje contradiz este registro; a fonte de verdade é o
código da função, não o `COMMENT`.

## Convite de departamento — tabela antiga

`department_invites` (migration `20261102012200`). Superada por `department_invitations`, que é a usada em
código. RLS de `department_invites` já restringe a admin (0 risco de exposição), 0 caller, 0 linhas.

## MFA customizado — tabela nunca ligada

`mfa_sessions`. Criada para um módulo de MFA customizado, mas o MFA real do produto usa a API nativa
`supabase.auth.mfa` (GoTrue, schema `auth`) — a tabela ficou morta desde a origem: 0 linhas, 0 caller, 0 FK
entrante. Não confundir com `mfa_backup_codes` (essa sim em uso, códigos de backup do MFA nativo).

## Views de leitura restrita para agentes de IA

`gmail_accounts_safe`, `profiles_public`, `slo_inbound_latency_daily`, `whatsapp_connections_agent`,
`whatsapp_connections_public` — nenhuma tem caller em `src/`/`supabase/functions/` nem é usada por outra
função/view/policy/cron. **Não são órfãs**: são a superfície de leitura (sem colunas sensíveis — sem token
OAuth do Gmail, sem API key de conexão WhatsApp, sem e-mail de perfil) concedida ao papel somente-leitura
`zapp_agente_leitura` (`docs/contexto/supabase/roles.md`), usado por agentes de IA e automação de
diagnóstico/relatório — não pelo app. Confirmar o grant antes de propor DROP ou "ligar à UI".

## Dois gaps reais já em correção — não duplicar

Achados pela mesma auditoria de 10/12/2026, mas **já com PR aberta cobrindo o caller/UI que falta** — não
abrir PR nova para estes, só revisar/mergear as existentes (ambas contêm migration, ficam abertas para o
dono por `docs/agentes/banco.md`):

| Tabela(s) | PR aberta |
|---|---|
| `copilot_conversation_scores`, `copilot_learning_moments`, `copilot_objection_catalog`, `copilot_seller_settings`, `copilot_usage` (classificada ali como `SUPERADO_MANTER_DOCUMENTADO`) | #3754 `claude/feat-copilot-radar-261209-0300` |
| `crisis_room_alerts`, `entity_versions`, `sicoob_contact_mapping`, `team_chat_media_acl_r2_db_020_rb` | #3763 `claude/feat-tabelas-sem-consumidor-261209-0322` |

3 tabelas (`ai_usage_outbox`, `public.outbox_events`, `public.talkx_ai_requests`) eram falso-negativo da busca
original de 10/12/2026: têm caller real via `fetch` direto ao REST (`ai-usage.ts`) ou indireção por variável
(`talkx-ai/index.ts: TABELA_TRILHA`), que o grep literal `.from('<tabela>')` não captura.

## Views sem caller — varredura de 10/12/2026

Das 14 views de `public`, 2 não têm nenhum caller em `src/`, `supabase/functions/` nem em outra função SQL
(confirmado via `pg_get_functiondef` de todas as funções de `public`). As outras 12, incluindo
`talkx_campaign_optouts` (sem caller em código, mas usada dentro da função `talkx_template_stats`), estão em uso.

| View | Situação |
|---|---|
| `gmail_accounts_safe` | Órfã — `src/hooks/integrations/useGmail.ts` lê direto de `gmail_accounts` (tabela base), que já tem RLS própria (`Users can view their own gmail accounts`, SELECT escopado ao dono; INSERT/UPDATE/DELETE bloqueados para `authenticated`). A view nunca foi adotada pelo front. Grants de INSERT/UPDATE/DELETE para `authenticated` na view são inofensivos: por ser view simples (1 tabela, sem JOIN/agregação) ela é auto-updatable no Postgres, mas a escrita reescrita ainda passa pelas policies da tabela base — não é um jeito de contornar o bloqueio. |
| `whatsapp_connections_public` | Órfã — superada por `whatsapp_connections_safe` (5 callers: `ChannelConnectionSelector`/`useWhatsAppConnections` etc.) e `whatsapp_connections_agent` (1 caller). Mesmos grants amplos e mesma proteção via RLS da tabela base `whatsapp_connections`. |

Nenhum DROP proposto — decisão do dono se quer manter como legado documentado ou remover em migration própria.
173 triggers em `public` conferidos: todos habilitados (`tgenabled='O'`), nenhum desligado silenciosamente.
0 tabelas de `public` com RLS desligado (`relrowsecurity=false`) — todas as 230 têm RLS habilitado. 21 tabelas têm
RLS habilitado sem nenhuma policy (bloqueio total, só `service_role` acessa — padrão seguro e já intencional em
boa parte delas: filas/rate-limit/cache/log internos como `edge_rate_limits`, `catalog_rate_limit_hits`,
`link_preview_cache`, `away_message_log`, `search_events`, `ai_jobs`, `ai_budget_reservations`,
`talkx_storage_purge_queue`, `talkx_test_send_claims`, `gmail_oauth_states`, `mfa_backup_codes`,
`voip_profile_credentials`, `ops_alert_thresholds`, `searchbox_budget_alert_cron`/`_emails`,
`agent_mini_game_xp_daily` já documentada acima) — nenhuma dessas 21 expõe dado a `anon`/`authenticated` sem
policy, não é risco de segurança real.

## Edges sem chamador em código — varredura de 17/12/2026

Das 105 pastas de `supabase/functions/`, **11** não têm o nome citado como literal nem como rota
`/functions/v1/<nome>` em `src/`, noutra edge ou numa migration. Onze não é onze problema: sete são
chamadas de fora do código (navegador, webhook de serviço externo, outro sistema do ecossistema, ou
cron com a URL no vault) e uma já tem PR aberta. O contrato
`scripts/ci/edges-sem-caller.unit.mjs` cobra esta tabela: edge nova sem chamador quebra o CI até
alguém escrever aqui como ela roda.

### Chamadas de fora do código — não são órfãs

| Edge | Quem chama |
|---|---|
| `csp-report` | O navegador, pelo `report-uri`/`report-to` da CSP (`vercel.json:47` e `:51`). Sem auth por desenho: o navegador não manda JWT. |
| `whatsapp-webhook` | A Evolution GO na VPS Hostinger (webhook da instância `PRINCIPAL`). |
| `sync-call-records` | A telefonia externa, por webhook (teto de 30/min, junto de `elevenlabs-webhook`/`gmail-webhook` em `supabase/functions/_shared/__tests__/webhook-rate-limit.test.ts:3`). |
| `external-send-message` | Os outros sistemas do ecossistema Promo (Promo_Gifts_V4, Promo_Champions_V2.1): é a porta oficial de mensagem deles, não uma tela daqui. |
| `external-db-bridge` | Os mesmos sistemas, com allowlist de tabela e operação no próprio arquivo. |
| `eventos-despachante` | O cron `promo-eventos-despachante-1min` (`* * * * *`), que lê a URL do vault (`select decrypted_secret from vault.decrypted_secrets`) — por isso o nome não aparece no SQL da migration. |
| `multiplix-voices` | Ninguém hoje, e é de propósito: faz parte da voz do Multiplix, cujo backend está pela metade (ver a seção da fila por destinatário acima). Dar tela faria `multiplix-send/index.ts:857` lançar `multiplix_block_pending_media` em backoff. Decisão do dono. |

### Com PR aberta — não duplicar

| Edge | PR |
|---|---|
| `talkx-report` | #4220 `claude/feat-talkx-relatorio-email-261217-0740` — botão "E-mail" no relatório da campanha (`src/components/talkx/report/TalkXCampaignReport.tsx`). |

### Órfãs de verdade — decisão do dono, não falta de tela

| Edge | Situação | Por que não tem tela |
|---|---|---|
| `voice-copilot-action` | 10 ações prontas, com authz por ação (`_shared/voice-copilot-authz.ts`), zero chamadores | **Cada ação já tem tela equivalente**: `search_contacts` → busca da inbox (`?q=`); `search_tasks` → aba Tarefas; `search_catalog_products` → CmdK (que chama a MESMA edge de catálogo, `promogifts-catalog`); `get_conversation_summary` → aba IA / `ConversationSummary.tsx`; `get_dashboard_metrics` → Dashboard; `assign_conversation` → `AgentReassignmentPanel.tsx`; `create_note` → aba Notas; `list_agents` → view `agents`; `get_queue_status` → view `queues`; `search_files_in_conversation` → aba Arquivos (`FilesTab.tsx` + toolbar, tabela, detalhe e "Ver na conversa"), bem mais completa que as 20 linhas da edge. O que falta não é tela: é o classificador. `voice-agent` só devolve `search/filter/navigate/sort/clear/answer` (`_shared/ai-response-contracts.ts:268`), nenhum dos 10 nomes. Ampliar o vocabulário mexe no prompt da IA paga e no contrato compartilhado — **chamar o dono**. |
| `elevenlabs-agent-token` | Emite token de conversa do ConvAI da ElevenLabs, com kill switch pela flag `voice` | A voz de hoje é transcrever → LLM → TTS (`elevenlabs-scribe-token` em `useVoiceAgent.ts:307`). O ConvAI é outro produto: conversa full-duplex, **cobrada por minuto**, e exige `ELEVENLABS_AGENT_ID` configurado. Custo recorrente novo → **chamar o dono**. |
| `send-rate-limit-alert` | Escreve `security_alerts`, `blocked_ips` e `notifications`; gate por `INTERNAL_ALERT_SECRET` no header `X-Internal-Secret` | O **destino já tem tela**: `BlockedIPsPanel.tsx`, `SecurityOverview.tsx` e `RateLimitRealtimeAlerts.tsx`. Falta quem chame: nenhum cron, nenhuma edge. Ligar significa escolher o gatilho (qual limite, qual janela) e **bloquear IP de cliente** — decisão de segurança → **chamar o dono**. |
| `multiplix-voices` | Ver a tabela acima | Backend pela metade. |

Nenhuma destas é código morto por descuido: as três primeiras têm teste de contrato próprio em
`supabase/functions/<nome>/index.test.ts` e autorização fechada. O que falta em cada uma é uma decisão
de negócio (custo, segurança ou escopo do produto), não uma tela.
