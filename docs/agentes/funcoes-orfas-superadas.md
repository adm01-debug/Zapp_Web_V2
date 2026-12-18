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

**`ops_alert_thresholds` não é mais órfã (17/12/2026).** A tabela continua com RLS habilitada sem policy — nada
mudou no perímetro —, mas agora tem tela em **Admin → Limiares**, pelas RPCs `limiares_ops_listar` /
`limiar_ops_salvar` (`SECURITY DEFINER`, leitura para admin ou supervisor, escrita só admin, trilha em
`audit_logs`). Mesmo caminho para `ai_alert_thresholds` (era só leitura) e `ai_model_prices` (INSERT barrado
pela RLS): `limiares_ia_listar`/`limiar_ia_salvar` e `precos_modelo_ia_listar`/`preco_modelo_ia_registrar`.
Migration `supabase/migrations/20261219216000_painel_limiares_ia_ops.sql`.

## Edges sem caller no repositório — varredura de 18/12/2026

Contrato `scripts/ci/edges-sem-caller.unit.mjs`: toda subpasta de `supabase/functions/` precisa de **chamador
literal** (`'nome'`/`"nome"`/`` `nome` ``, ou `/functions/v1/<nome>`) em `src`, `supabase/functions` ou
`supabase/migrations`, **ou** de uma linha nesta seção.

Duas formas legítimas de chamada não deixam nome literal e o contrato já as reconhece: (a) edge pública
(`[functions.<nome>]` com `verify_jwt = false` em `supabase/config.toml`) — quem chama é o emissor externo, e a
URL fica no painel dele; (b) edge disparada por pg_cron com endereço no Vault (`'<nome_com_underlines>_url'` em
`vault.decrypted_secrets`, como em `20261219160100_promo_eventos_despachante_cron.sql`).

As abaixo **não têm nenhuma das duas** e ficam registradas. Nenhuma é removida — o código está completo e
funcional; a decisão de ligar ou aposentar é do dono do produto.

| Edge | Situação |
|---|---|
| `elevenlabs-agent-token` | Emite token efêmero para o agente ElevenLabs. O front usa `elevenlabs-tts` (`TextToAudioButton`, `VoiceSelector`) e `elevenlabs-sts` (`VoiceChanger`), mas nenhuma tela pede o token do agente. Fica pronta para quando o agente conversacional for ligado na inbox. |
| `external-db-bridge` | Ponte de leitura/escrita no banco externo com allowlist de tabelas (`TABLE_ALLOWLIST`) e teto de linhas por chamada (ZAPP-08/09). O front consome o catálogo por `external-db-proxy`; a bridge fica como caminho de escrita, hoje sem tela que a use. |
| `multiplix-voices` | F64 (voz Multiplix): lista as vozes liberadas para o chamador e assina o ativo do bucket privado `multiplix-voice`. Nenhum painel Multiplix ainda abre o seletor de voz. |
| `send-rate-limit-alert` | Rotina interna de alerta de rate limit (R2-API-022) — escreve em `security_alerts`/`blocked_ips`/`notifications` com autorização própria. Chamada operacional, sem gatilho agendado ainda. |
| `sync-call-records` | T72 — reconcilia registros de chamada com o Bitrix24 (`voximplant.statistic.get`), casando por `peer_number` + `started_at` (±90 s). Nenhum cron a agenda ainda. |
| `voice-copilot-action` | Repassa ao `promogifts-catalog` o JWT do chamador para a busca por voz do copiloto. `VoiceActionBridge`/`VoiceCopilotFAB` estão montados, mas ainda não chamam esta edge. |

## Varredura de 17/12/2026 — o que sobrou sem tela, e por quê

Fechamento da varredura de "objeto de banco sem UI". Os 285 objetos de `public` foram conferidos no banco
vivo; o que tinha lacuna real virou tela nesta rodada (painel de eventos, aba Ecossistema, limiares de
IA/operação, RPCs de departamento, dispensa de alerta de fila, menções do Team Chat, roteamento de canal).
O que segue **não** leva tela, e aqui está o motivo de cada um — leia antes de propor painel.

### Motor de tarefas (`tarefa_*`, `acesso_*`) — módulo dormente, engine fechada no servidor

| Objeto | Decisão | Por quê |
|---|---|---|
| `tarefa_config`, `tarefa_robos`, `tarefa_robo_versoes`, `tarefa_robo_passos`, `tarefa_robo_execucoes`, `tarefa_rodizio_posicao`, `tarefa_papeis_vagos`, `tarefa_times_dp` | sem tela | O quadro de tarefas JÁ tem UI: o kit `src/vendor/promo-tarefas` está roteado (`src/pages/lazyViews.ts:26`, `TasksModule`) e lê `tarefas`, `tarefa_quadros`, `tarefa_colunas`, `tarefa_checklist`, `tarefa_comentarios`, `tarefa_anexos`, `tarefa_eventos`, `tarefa_motivos_cancelamento` e a RPC `tarefas_cronometro`. O resto é **engine**: as funções que tocam essas tabelas (`tarefas_config`, `tarefas_robo_*`, `tarefas_robos_rodar`, `tarefas_rodizio_escolher`, `tarefas_abrir_papel_vago`, `tarefas_aplicar_colaborador`…) **não têm EXECUTE para `authenticated`** — rodam por gatilho, cron e `service_role`. Dar tela a elas exigiria criar RPC e grant novos. |
| `acesso_usuario`, `acesso_papeis` | sem tela | Espelho do DP consumido por `tarefas_meu_colaborador_id`, `tarefas_pode`, `tarefas_disponivel`, `tarefas_ocupantes`, `tarefas_resolver_responsavel` e `tarefas_aplicar_acesso` — é o substrato de permissão do kit, não um cadastro de usuário. Policies são de leitura do próprio (`auth_user_id = auth.uid()` / `colaborador_id = tarefas_meu_colaborador_id()`). |

**Estado em 17/12/2026 (banco oficial):** `tarefas` 0, `tarefa_quadros` 0, `tarefa_robos` 0,
`tarefa_robo_execucoes` 0, `tarefa_rodizio_posicao` 0, `tarefa_papeis_vagos` 0, `tarefa_times_dp` 0,
`acesso_usuario` 0, `acesso_papeis` 0, `tarefa_config` 3 (padrões). O módulo inteiro está **dormente**: sem
quadro cadastrado não existe tarefa, e sem colaborador espelhado não existe responsável. Painel de robô ou de
rodízio hoje mostraria tabela vazia — o que falta é decisão de negócio (usar ou não o módulo), não tela.

### Porta `cliente.respondeu` — ativar é com segredo, não com tela

| Objeto | Decisão | Por quê |
|---|---|---|
| `cliente_respondeu_endpoints`, `cliente_respondeu_outbox`, `cliente_respondeu_outbox_enfileirar()` | sem tela, por segurança | Nenhum dos dois tem grant para `authenticated` (policies só `service_role`). Ativar um consumidor é **uma chamada autenticada por `x-cron-secret`** na edge `cliente-respondeu-despachar` (`?acao=destino`), com o segredo guardado no Vault (`cliente_respondeu_outbox_drain_cron_secret`) e o segredo do destino também — ver `docs/integracoes/cliente-respondeu-v1.md` §4. Um cadastro pela UI levaria segredo de servidor para o navegador, o que AGENTS.md proíbe. O cron `cliente-respondeu-despachar` roda a cada 2 min; em 17/12/2026 há **0 endpoints** e **0 linhas na outbox** (nenhum consumidor ativado ainda — decisão do dono). |

### `pode_fechar_sinais_pendentes` — view de diagnóstico do agente

Grant só para `zapp_agente_leitura` (o papel de leitura dos agentes de IA), sem policy e sem grant para
`authenticated`. Carrega `telefone` em claro, então levar essa view para a UI exigiria mascarar o campo e abrir
grant novo. A malha de eventos que ela diagnostica já tem tela: aba **Eventos** do Admin
(`src/components/admin/EventosTab.tsx`), que lê pelas RPCs `eventos_*`, com telefone mascarado.

### Não eram órfãs (falso-positivo da varredura por `src/`)

| Objeto | Quem chama |
|---|---|
| `notify_sla_violations()` | cron `sla-escalation-notify` (a cada 5 min) |
| `record_sla_resolution_outcome(uuid, timestamptz)` | gatilho `trg_sla_desfecho_resolucao` em `contacts` |
| `conversation_event_assign_performed_by()`, `copilot_sessions_updated_at()` | funções de gatilho (não são chamáveis pelo front por desenho) |
