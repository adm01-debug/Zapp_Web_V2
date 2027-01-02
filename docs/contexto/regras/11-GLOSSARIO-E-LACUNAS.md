# 11 · GLOSSÁRIO, DADOS DE REFERÊNCIA E LACUNAS

> Gerado automaticamente por AI Context Sync v1.3.2 · commit `22e689d2fd` · branch `main` · 2027-01-02 10:39 UTC
> Não edite à mão — regras humanas vão em `manual/`.

## Glossário do domínio (entidades do sistema)

| Termo | Significado / valores | Tamanho | Origem |
|---|---|---|---|
| `_rb_message_reactions_contato_20261007001008` | [RLS-sem-policy: intencional] Tabela de rebuild de 07/10/2026. Acesso apenas por service_role durante scripts de reconciliação. | 2 colunas | migration |
| `_rb_message_reactions_one_per_agent_20261107121000` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | types.ts |
| `_zapp_fn_before` | _(sem COMMENT ON TABLE — significado não documentado)_ | 2 colunas | types.ts |
| `_zapp_mig133_log` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | types.ts |
| `acesso_papeis` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `acesso_usuario` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | migration |
| `agent_achievements` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `agent_mini_game_xp_daily` | [RLS-sem-policy: intencional] Acumulador diário de XP do mini-game. Escrito pelos triggers/edge functions via service_role; leitura pela RPC security-definer get_agent_mini_game_stats. | 7 colunas | migration |
| `agent_presence` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `agent_skills` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `agent_stats` | _(sem COMMENT ON TABLE — significado não documentado)_ | 15 colunas | migration |
| `agent_visibility_grants` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `ai_alert_thresholds` | IA-058: limiar de anomalia por (escopo, alvo, sinal). limiar > 0; abaixo de min_samples o sinal não dispara. alvo_id = '*' vale para todo o escopo. | 8 colunas | migration |
| `ai_budget_reservations` | [RLS-sem-policy: intencional] Reservas de budget de IA gerenciadas exclusivamente pelo ai-jobs-worker (service_role). Nenhum acesso direto do front. | 10 colunas | migration |
| `ai_capability_blocks` | IA-058: bloqueio de UMA capacidade (modality, purpose). Só a linha bloqueada recusa; o resto do sistema atende. Retomada é manual (liberado_em). | 10 colunas | migration |
| `ai_conversation_tags` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `ai_jobs` | [RLS-sem-policy: intencional] Fila de jobs de IA. Leitura/escrita pelo ai-jobs-worker (service_role). Front acessa status via RPC ai_job_status (security-definer). | 24 colunas | migration |
| `ai_model_prices` | IA-055: tarifas versionadas por modelo/unidade. valid_from inclusivo, valid_to exclusivo (NULL = vigente). source separa tarifa interna de tarifa reconciliada com o extrato do provedor. | 11 colunas | migration |
| `ai_providers` | _(sem COMMENT ON TABLE — significado não documentado)_ | 15 colunas | migration |
| `ai_suggestion_outcomes` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | migration |
| `ai_usage_incidents` | IA-058: incidente de anomalia de consumo. Identidade = (escopo, alvo_id, sinal, janela). Ciclo: aberto -> reconhecido -> resolvido; reincidência reabre. | 19 colunas | migration |
| `ai_usage_logs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 16 colunas | migration |
| `ai_usage_outbox` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `allowed_countries` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `app_settings` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `assistant_profiles` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `audio_meme_favorites` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `audio_memes` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `audit_logs` | Trilha de auditoria: login, mudancas de role/permissao, client_error do front (errorReporter) e acoes sensiveis. Leitura restrita a admin. | 10 colunas | migration |
| `auth.users` | _(sem COMMENT ON TABLE — significado não documentado)_ | 1 colunas | migration |
| `auto_close_config` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `automation_executions` | Trilha de execucao das automacoes: uma linha por disparo, com trigger_type, event_key, matched_keyword e o que foi planejado, aplicado e pulado (actions_planned/applied/skipped em jsonb) mais o erro, quando houve. Escrita por run_automations (SECURITY DEFINER); leitura so de admin ou supervisor, pela policy "Authenticated can view automation executions". [SEM TELA: intencional por ora] O historico tem leitor natural em src/components/automations/AutomationsManager.tsx, mas em 26/12/2026 public.automations tem 0 linhas — sem automacao cadastrada o painel abriria vazio. Rever quando a primeira automacao for cadastrada. | 12 colunas | migration |
| `automation_tag_events` | [RLS-sem-policy: intencional] Etiqueta posta por pessoa a espera da automacao. So o gatilho de contacts e run_automation_tag_events. | 7 colunas | migration |
| `automations` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | migration |
| `away_message_log` | Registro de envio da mensagem de ausência por contato+conexão (janela de 24 h consultada por should_send_away_message). Só service_role, via RPC. | 4 colunas | migration |
| `away_messages` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `blocked_countries` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `blocked_ips` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | migration |
| `business_hours` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `calls` | _(sem COMMENT ON TABLE — significado não documentado)_ | 23 colunas | migration |
| `campaign_ab_variants` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | migration |
| `campaign_contacts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `campaigns` | _(sem COMMENT ON TABLE — significado não documentado)_ | 22 colunas | migration |
| `catalog_favorites` | Favoritos do catálogo por agente (E50). RLS por dono (policy ALL TO authenticated); grants  | 7 colunas | migration |
| `catalog_rate_limit_hits` | [RLS-sem-policy: intencional] Hits de rate limiting do catálogo de produtos. Gerenciado pela edge function promogifts-catalog via service_role. | 4 colunas | migration |
| `catalog_rate_limits` | [RLS-sem-policy: intencional] Configuração de rate limits do catálogo. Gerenciado pela edge function promogifts-catalog via service_role. | 4 colunas | migration |
| `catalog_send_events` | Log append-only de envios de produto do catálogo (E28). Uma linha por envio, com status  | 13 colunas | migration |
| `channel_connections` | _(sem COMMENT ON TABLE — significado não documentado)_ | 14 colunas | migration |
| `channel_routing_rules` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `chatbot_executions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 14 colunas | migration |
| `chatbot_flows` | _(sem COMMENT ON TABLE — significado não documentado)_ | 15 colunas | migration |
| `chave_mestra_alvo` | Declaração deste sistema (E039): qual tabela local é qual entidade do ecossistema. Só esta tabela muda de repo para repo. | 3 colunas | migration |
| `chave_mestra_registro` | Catálogo das chaves do dono (E039). Uma linha por entidade do ecossistema: qual coluna leva a chave, de que tipo e de qual sistema-dono. | 6 colunas | migration |
| `city_whitelist` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `client_wallet_rules` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `cliente_respondeu_endpoints` | Consumidores de cliente.respondeu v1. Cada linha = um sistema (champions, gifts, ...).  | 7 colunas | migration |
| `cliente_respondeu_outbox` | Fila duravel de cliente.respondeu v1: uma linha por (mensagem de cliente, sistema consumidor).  | 17 colunas | migration |
| `connection_alert_preferences` | Preferencias por usuario de alerta de conexao (canais: navegador/e-mail; tipos: degradada/desconectada). Uma linha por usuario; RLS por linha; sem DELETE. | 8 colunas | migration |
| `connection_health_logs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `contact_block_audit` | Trilha append-only do bloqueio/desbloqueio de contatos (substitui a etiqueta textual Bloqueado). Escrita apenas pelo trigger audit_contact_block_change. | 9 colunas | migration |
| `contact_consent_history` | CS1: consentimento LGPD por contato — uma linha por mudança aceita, com autor, data, de/para e origem. | 8 colunas | migration |
| `contact_custom_fields` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `contact_deletion_audit` | Trilha append-only de exclusao/restauracao/purge de contato. Gravada por trigger em public.contacts; escrita so via SECURITY DEFINER; leitura so admin/supervisor. | 9 colunas | migration |
| `contact_identity_map` | Mapa LID -> JID do WhatsApp (identidade anonima vs numero) para reconciliar contatos. | 5 colunas | migration |
| `contact_notes` | _(sem COMMENT ON TABLE — significado não documentado)_ | 13 colunas | migration |
| `contact_protection_policy` | CT-091: politica de protecao de contatos. scope_role NULL = padrao global; linha por papel sobrepoe. Só o admin altera. | 9 colunas | migration |
| `contacts` | Contato/cliente por canal (WhatsApp, e-mail, SICOOB): identidade, atribuicao (assigned_to, queue_id), classificacao por IA e conexao de origem. Uma linha = uma conversa/thread ativa com o contato. | 49 colunas | migration |
| `conversation_analyses` | _(sem COMMENT ON TABLE — significado não documentado)_ | 25 colunas | migration |
| `conversation_closures` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `conversation_events` | Linha do tempo de uma conversa: transferencias de agente/fila, abertura/fechamento e demais transicoes, com quem executou (performed_by) e metadata. | 11 colunas | migration |
| `conversation_memory` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | migration |
| `conversation_ownership` | IA-108: quem responde a conversa (atendente ou bot) e até quando. Posse vencida = livre. | 6 colunas | migration |
| `conversation_sla` | Instancia de SLA por contato: primeiro contato, primeira resposta (mark_first_response), resolucao e flags de violacao, ligada a sla_configurations. | 10 colunas | migration |
| `conversation_snoozes` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `conversation_tasks` | _(sem COMMENT ON TABLE — significado não documentado)_ | 21 colunas | migration |
| `copilot_conversation_scores` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `copilot_feedback` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | migration |
| `copilot_help_requests` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `copilot_insight_feedback` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `copilot_insights` | _(sem COMMENT ON TABLE — significado não documentado)_ | 15 colunas | migration |
| `copilot_learning_moments` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `copilot_objection_catalog` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `copilot_outcomes` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `copilot_presence` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `copilot_retention_aggregates` | CV-143 — agregados diários de uso do copiloto RADAR por atendente. | 10 colunas | migration |
| `copilot_seller_settings` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `copilot_sessions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 30 colunas | migration |
| `copilot_usage` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `crisis_room_alerts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | migration |
| `crm_contact_links` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `crm_sync_outbox` | _(sem COMMENT ON TABLE — significado não documentado)_ | 21 colunas | migration |
| `csat_auto_config` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `csat_surveys` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | migration |
| `custom_emojis` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `deal_activities` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `department_audit_logs` | Immutable audit trail for department membership and config changes | 7 colunas | migration |
| `department_invitations` | Pending invitations to join a department (token-based) | 13 colunas | migration |
| `department_invites` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `departments` | Organizational departments; each may own a team_conversation of type=department | 9 colunas | migration |
| `edge_rate_limits` | [RLS-sem-policy: intencional] Bucket de rate limiting das edge functions. Escrito/lido pelo middleware de rate limit (service_role). Cron cleanup-edge-rate-limits purga a cada 15 min. | 4 colunas | migration |
| `email_attachments` | Anexos de email_messages (unico por mensagem+attachment_id). | 7 colunas | migration |
| `email_labels` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `email_messages` | Mensagens de e-mail de uma email_thread (corpo texto/HTML sanitizado no front por src/lib/emailHtml.ts). | 24 colunas | migration |
| `email_signatures` | Assinaturas de e-mail do proprio usuario (nome, HTML) com no maximo uma padrao por dono (indice unico parcial em user_id when is_default). Dono em user_id = auth.uid(); acesso so do dono. | 7 colunas | migration |
| `email_threads` | Threads do Gmail sincronizadas por conta (gmail_accounts), com contato associado, atribuicao e remetente da ultima mensagem. | 20 colunas | migration |
| `entity_versions` | Histórico imutável e numerado por entidade (entity_type + entity_id + version_number). Gravado só por gatilho SECURITY DEFINER (entity_versions_snapshot); hoje versiona playbooks (criar/editar/excluir, 50 versões por entidade). Leitura admin/supervisor; INSERT bloqueado para authenticated. | 8 colunas | migration |
| `evento_destinos` | [RLS-sem-policy: intencional] Destinos registrados do kit de eventos. Lida e escrita pelas funcoes SECURITY DEFINER eventos_publicar, eventos_finalizar, eventos_reservar_lote e eventos_republicar_sem_destino. Sem grant a anon/authenticated: o front nunca a toca direto. | 8 colunas | migration |
| `evento_inbox` | [RLS-sem-policy: intencional] Entrada do kit de eventos (idempotencia por chave de negocio). Escrita por eventos_receber e reprocessada por eventos_reprocessar_entrada / eventos_reaplicar_colaboradores, todas SECURITY DEFINER. Sem grant a anon/authenticated. | 8 colunas | migration |
| `evento_publicacao_falha` | [RLS-sem-policy: intencional] Trilha das publicacoes que falharam, para republicacao dirigida por eventos_republicar_sem_destino. Preenchida por eventos_publicar (SECURITY DEFINER). Vazia e o estado desejado. Sem grant a anon/authenticated. | 11 colunas | migration |
| `external_channel_routing` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `external_collaborators` | _(sem COMMENT ON TABLE — significado não documentado)_ | 13 colunas | migration |
| `external_groups` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `external_message_log` | _(sem COMMENT ON TABLE — significado não documentado)_ | 13 colunas | migration |
| `external_project_keys` | Chave por sistema para o canal externo do Zapp; so o hash sha256 fica guardado. | 6 colunas | migration |
| `external_projects` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `favorite_contacts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `feature_flags` | Feature flags globais (key -> enabled). Leitura por qualquer usuario autenticado, escrita apenas admin via RLS. Consumido por useFeatureFlag no front. | 11 colunas | migration |
| `followup_executions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `followup_sequences` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `followup_steps` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `geo_blocking_settings` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `global_settings` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `gmail_accounts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 16 colunas | migration |
| `gmail_oauth_states` | [RLS-sem-policy: intencional] Estados temporários do fluxo OAuth do Gmail (PKCE/state). Criados e consumidos pela edge function gmail-oauth (service_role). Expiração automática. | 6 colunas | migration |
| `goals_configuration_history` | DASH-056 — histórico imutável das metas: cada mudança fecha a versão anterior (valid_to) e abre a nova (valid_from). | 12 colunas | migration |
| `goals_configurations` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | migration |
| `historico_ajustes` | Correções sobre mensagens do histórico. A mensagem original nunca muda; retirar a linha desfaz o ajuste. | 6 colunas | migration |
| `historico_arquivos` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `historico_cargas` | Cada execução da carga do histórico; permite conferir e localizar o que entrou em cada uma. | 6 colunas | migration |
| `historico_complementos` | O que outras fontes sabem de uma mensagem do histórico. Derivado: pode ser refeito por carga sem tocar na mensagem. | 0 colunas | migration |
| `historico_conversas` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | migration |
| `historico_nomes` | Assinatura ou título antigo (minúsculo, sem espaço sobrando) e a forma atual, de quem mudou de nome. | 4 colunas | migration |
| `historico_outro_numero` | Mensagens do histórico que são do WhatsApp de outro titular. Retirar a linha tira a mensagem da tela própria. | 3 colunas | migration |
| `historico_reacoes` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `instance_pauses` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | types.ts |
| `ip_whitelist` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `knowledge_base_articles` | _(sem COMMENT ON TABLE — significado não documentado)_ | 14 colunas | migration |
| `knowledge_base_chunks` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `knowledge_base_files` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `link_preview_cache` | [RLS-sem-policy: intencional] Cache de previews de links. Populado pela edge function fetch-link-preview (service_role). Grants a anon/authenticated revogados em 20261026220300. | 6 colunas | migration |
| `link_preview_cache_metrics` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `login_attempts` | Contador de falhas de login por e-mail com bloqueio exponencial (record_failed_login / is_account_locked / clear_login_attempts). Acesso apenas via SECURITY DEFINER e edges service_role. | 9 colunas | migration |
| `message_attempts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | migration |
| `message_favorites` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `message_pins` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `message_reactions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `message_reports` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `message_templates` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | migration |
| `messages` | Mensagens de todas as origens. O trigger trg_sicoob_reply (Sicoob Bridge) foi removido em 29/09/2026. | 44 colunas | migration |
| `meta_capi_events` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | migration |
| `mfa_backup_codes` | L-39: codigos de backup do 2FA (bcrypt). Acesso somente pelas RPCs mfa_gerar_codigos_backup / mfa_consumir_codigo_backup / mfa_backup_restantes. | 6 colunas | migration |
| `mfa_sessions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `multiplix_audience_members` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `multiplix_audiences` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | migration |
| `multiplix_blocks` | _(sem COMMENT ON TABLE — significado não documentado)_ | 16 colunas | migration |
| `multiplix_delivery_items` | _(sem COMMENT ON TABLE — significado não documentado)_ | 25 colunas | migration |
| `multiplix_dispatches` | _(sem COMMENT ON TABLE — significado não documentado)_ | 34 colunas | migration |
| `multiplix_events` | Trilha append-only do motor de envio Multiplix (F34). So cresce: DELETE sempre rejeitado e  | 8 colunas | migration |
| `multiplix_recipients` | _(sem COMMENT ON TABLE — significado não documentado)_ | 28 colunas | migration |
| `multiplix_voice_assets` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | migration |
| `multiplix_voice_grants` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `notifications` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | migration |
| `nps_surveys` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `number_reputation` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | migration |
| `ops.hermes_change_log` | _(sem COMMENT ON TABLE — significado não documentado)_ | 25 colunas | migration |
| `ops_alert_thresholds` | C-E35: limiares dos alertas operacionais (disco, conexoes, backup). Ajuste por UPDATE, sem deploy. | 6 colunas | migration |
| `optout_call_log` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `outbox` | [RLS-sem-policy: intencional] Outbox transacional do kit de eventos: o evento e gravado na mesma transacao do fato que o originou e so depois e despachado. Escrita por eventos_publicar, drenada por eventos_reservar_lote (SECURITY DEFINER). Sem grant a anon/authenticated. | 8 colunas | migration |
| `outbox_entregas` | [RLS-sem-policy: intencional] Uma linha por tentativa de entrega de cada evento do outbox. Escrita e fechada por eventos_reservar_lote / eventos_finalizar / eventos_reenfileirar / eventos_reenviar_janela (SECURITY DEFINER). O cron promo-eventos-despachante-1min a varre a cada minuto, por isso o alto idx_scan com zero linhas: e despachante acordando, nao defeito. Sem grant a anon/authenticated. | 8 colunas | migration |
| `outbox_events` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | types.ts |
| `passkey_credentials` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | migration |
| `password_reset_requests` | _(sem COMMENT ON TABLE — significado não documentado)_ | 13 colunas | migration |
| `performance_snapshots` | _(sem COMMENT ON TABLE — significado não documentado)_ | 14 colunas | migration |
| `permissions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `pinned_conversations` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `playbooks` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `pode_fechar_sinais` | [RLS-sem-policy: intencional] Trilha do sinal "pode fechar" detectado no webhook do WhatsApp. Escrita pela edge whatsapp-webhook (supabase/functions/whatsapp-webhook/index.ts:315) via service_role, de proposito fora da transacao da ingestao: falhar aqui nunca pode virar 500 para a Meta, e o desfecho fica registrado em vez de sumir em silencio. Vazia e o estado desejado. Sem grant a anon/authenticated. | 13 colunas | migration |
| `products` | _(sem COMMENT ON TABLE — significado não documentado)_ | 14 colunas | migration |
| `profiles` | Perfil de atendente ligado a auth.users: nome, avatar, departamento e role em cache (fonte de verdade de permissao = user_roles + role_permissions). | 21 colunas | migration |
| `prova_anterior` | _(sem COMMENT ON TABLE — significado não documentado)_ | 2 colunas | migration |
| `prova_hz503_asserts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 1 colunas | migration |
| `qr_attempts` | Historico de tentativas de conexao por QR Code. Escrita so pelo service_role (Edge Function); leitura por quem enxerga a conexao. Apagado aos 30 dias pelo job purge-qr-attempts. | 5 colunas | migration |
| `query_telemetry` | _(sem COMMENT ON TABLE — significado não documentado)_ | 13 colunas | migration |
| `queue_alert_dismissals` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `queue_goals` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `queue_members` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `queue_positions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `queue_skill_requirements` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | migration |
| `queues` | Filas de atendimento (prioridade, tempo maximo de espera) usadas na distribuicao de contatos. | 14 colunas | migration |
| `rate_limit_configs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `rate_limit_logs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | migration |
| `reconnection_logs` | Historico das tentativas de reconexao por conexao. Escrito pelo sistema (service_role); retencao de 30 dias. | 6 colunas | migration |
| `regras_tarefa` | _(sem COMMENT ON TABLE — significado não documentado)_ | 23 colunas | migration |
| `reminders` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | migration |
| `role_permissions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `sales_deals` | _(sem COMMENT ON TABLE — significado não documentado)_ | 17 colunas | migration |
| `sales_pipeline_stages` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `saved_filters` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `scheduled_messages` | _(sem COMMENT ON TABLE — significado não documentado)_ | 14 colunas | migration |
| `scheduled_report_attempts` | DASH-084: uma linha por tentativa de envio do relatorio agendado (enviado, parcial, falho ou ja enviado no ciclo). | 10 colunas | migration |
| `scheduled_report_configs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 24 colunas | migration |
| `scheduled_reports` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | migration |
| `search_events` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | types.ts |
| `searchbox_budget_alert_cron` | [RLS-sem-policy: intencional] Controle de execução do cron searchbox-budget-alert. Só service_role via pg_cron. | 4 colunas | migration |
| `searchbox_budget_alert_emails` | [RLS-sem-policy: intencional] Destinatários dos alertas de budget. Só service_role via edge function searchbox-budget-alert. | 9 colunas | migration |
| `security_acl_alerts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | types.ts |
| `security_alerts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | migration |
| `sicoob_contact_mapping` | [Inativa: integração Sicoob desligada pela decisão D2 de 29/09/2026 (20260929380000). Vazia, sem consumidor; mantida sem drop. RLS admin/supervisor.] | 7 colunas | migration |
| `sla_alert_events` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `sla_alert_preferences` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `sla_configurations` | Configuracoes de SLA (minutos para primeira resposta e resolucao, prioridade, default). | 9 colunas | migration |
| `sla_rules` | _(sem COMMENT ON TABLE — significado não documentado)_ | 15 colunas | migration |
| `sla_violations` | SLA-ESC: violações de SLA com faixa de escalonamento (150/200/300%% do prazo). Uma ativa por contato+tipo. | 12 colunas | migration |
| `stickers` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | migration |
| `storage.buckets` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `storage.objects` | _(sem COMMENT ON TABLE — significado não documentado)_ | 2 colunas | migration |
| `supabase_migrations.version_reservations` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `tags` | Etiquetas aplicaveis a contatos (contact_tags). | 1 colunas | migration |
| `talkx_ai_requests` | X076 — trilha de toda chamada de IA do Talk X: teto mensal, limite diario e cache de 24 h. cost_usd NULO = sem tarifa em ai_model_prices, nunca zero. | 13 colunas | migration |
| `talkx_alerts` | X033: alertas do motor Talk X. Um alerta aberto por (tipo, campanha); fechado sozinho quando o sinal deixa de disparar (resolved_at). Escrito por talkx_engine_alerts (service_role), lido por admin/supervisor. | 6 colunas | migration |
| `talkx_blacklist` | _(sem COMMENT ON TABLE — significado não documentado)_ | 15 colunas | migration |
| `talkx_campaign_events` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `talkx_campaign_segments` | Talk X (X057): segmentos de uma campanha, em ordem (position 1..10). A ordem define qual segmento "ganha" quando o mesmo contato aparece em mais de um. | 7 colunas | migration |
| `talkx_campaigns` | _(sem COMMENT ON TABLE — significado não documentado)_ | 79 colunas | migration |
| `talkx_compra_evento` | X039/X041: trilha do efeito pedido.formalizado no Talk X. Uma linha por pedido do Champions, com o desfecho da atribuicao (atribuida, sem_contato, sem_valor, acima_do_teto, sem_envio_na_janela, duplicada, falhou) e a conversao gravada em talkx_conversions. | 14 colunas | migration |
| `talkx_contact_attributes` | Talk X · projeção de atributos comerciais por contato (X037). Nesta leva só as colunas de compra/RFM (X040); as colunas de CRM entram por ALTER nas ondas de banco. | 31 colunas | migration |
| `talkx_conversions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | migration |
| `talkx_crm_link_issues` | X036: trilha por contato do vinculo em lote ZAPP -> CRM 360 (status + motivo + data). | 7 colunas | migration |
| `talkx_data_jobs` | Talk X · trilha de dados: catálogo dos jobs (X036). Leitura só admin/supervisor; escrita só service_role. | 7 colunas | migration |
| `talkx_ddd_regions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | migration |
| `talkx_delivery_log` | X033: log por destinatario do motor Talk X (etapa/tentativa/resultado/duracao). SEM telefone e SEM texto de mensagem — so ids, codigos e metricas. Escrita service_role (edge talkx-send), leitura admin/supervisor; expurgo de 30 dias pelo purge_talkx_expired_data. | 11 colunas | migration |
| `talkx_help_views` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `talkx_link_clicks` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `talkx_links` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | migration |
| `talkx_optout_keywords` | Talk X (X029): palavras de opt-out configuraveis. match_mode exact = mensagem inteira; contains = palavra em qualquer posicao. | 5 colunas | migration |
| `talkx_recipients` | _(sem COMMENT ON TABLE — significado não documentado)_ | 34 colunas | migration |
| `talkx_segment_count_history` | Talk X (X103): tamanho do publico elegivel de cada segmento, um ponto por dia (segment_id + counted_on). Gravado pela rotina talkx_snapshot_segment_counts; o cliente so le. | 6 colunas | migration |
| `talkx_segment_fields` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `talkx_segment_library_history` | Talk X (X103): retrato da biblioteca de segmentos por dia (chave counted_on). No mes corrente o dia e o de hoje; nos meses fechados e o ultimo dia do mes. Grava os MESMOS numeros dos KPIs (estoque total/crm360, uso real, entregues e conversoes). Leitura para admin/supervisor; escrita so pela rotina talkx_refresh_segment_library_history. | 7 colunas | migration |
| `talkx_segment_versions` | Talk X (X101): revisoes PUBLICADAS de um segmento (uma linha por publicacao). O gatilho talkx_segment_versions_trim mantem as 20 ultimas; reconstruir uma revisao antiga e o restore da etapa de publicacao. | 8 colunas | migration |
| `talkx_segments` | _(sem COMMENT ON TABLE — significado não documentado)_ | 22 colunas | migration |
| `talkx_settings` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `talkx_storage_purge_queue` | [RLS-sem-policy: intencional] Fila de purge de storage do TalkX. Gerenciada pela edge function talkx-storage-purge (service_role). | 9 colunas | migration |
| `talkx_suppression_reasons` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `talkx_template_variants` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `talkx_template_versions` | Historico imutavel de templates Talk X; escrita somente pela RPC atomica canonica. | 15 colunas | migration |
| `talkx_templates` | _(sem COMMENT ON TABLE — significado não documentado)_ | 26 colunas | migration |
| `talkx_test_send_claims` | [RLS-sem-policy: intencional] Claims para envios de teste do TalkX. Só service_role via talkx-send. | 5 colunas | migration |
| `talkx_test_sends` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | migration |
| `tarefa_anexos` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `tarefa_carteira` | [RLS-sem-policy: intencional] Carteira de responsaveis do Tarefas: de quem e cada cliente. Lida por tarefas_resolver_responsavel e mantida por tarefas_aplicar_carteira (SECURITY DEFINER). Sem grant a anon/authenticated. | 5 colunas | migration |
| `tarefa_checklist` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `tarefa_colunas` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `tarefa_comentarios` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `tarefa_config` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `tarefa_eventos` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `tarefa_feriados` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `tarefa_inbox` | [RLS-sem-policy: intencional] Entrada de eventos do Tarefas, consumida por tarefas_processar_evento (SECURITY DEFINER), que garante o processamento uma unica vez por evento. Sem grant a anon/authenticated. | 7 colunas | migration |
| `tarefa_modelos_aviso` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `tarefa_motivos_cancelamento` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `tarefa_papeis_vagos` | [RLS-sem-policy: intencional] Papeis sem dono no momento, abertos por tarefas_abrir_papel_vago e fechados por tarefas_fechar_papeis_preenchidos (SECURITY DEFINER). Sem grant a anon/authenticated. | 6 colunas | migration |
| `tarefa_quadros` | _(sem COMMENT ON TABLE — significado não documentado)_ | 14 colunas | migration |
| `tarefa_robo_execucoes` | _(sem COMMENT ON TABLE — significado não documentado)_ | 15 colunas | migration |
| `tarefa_robo_passos` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `tarefa_robo_versoes` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `tarefa_robos` | _(sem COMMENT ON TABLE — significado não documentado)_ | 16 colunas | migration |
| `tarefa_rodizio_posicao` | [RLS-sem-policy: intencional] Posicao corrente do rodizio por papel, avancada por tarefas_rodizio_escolher (SECURITY DEFINER) para distribuir tarefa sem repetir a mesma pessoa. Sem grant a anon/authenticated. | 3 colunas | migration |
| `tarefa_times_dp` | De-para OPCIONAL entre o departamento que vem do Departamento Pessoal (dp_departamento)  | 3 colunas | migration |
| `tarefas` | _(sem COMMENT ON TABLE — significado não documentado)_ | 50 colunas | migration |
| `team_chat_media_acl_r2_db_020_rb` | [RLS-sem-policy: intencional] Tabela de rebuild para ACL de mídia do Team Chat. Só service_role durante scripts de migração. | 5 colunas | migration |
| `team_conversation_members` | Members of a team conversation with read/mute state | 9 colunas | migration |
| `team_conversations` | Chat conversations between team members (direct, group, department) | 11 colunas | migration |
| `team_message_mentions` | TC-79/F-86: quem foi mencionado em cada mensagem do Team Chat (append-only; a cascata leva consigo a mensagem excluída). | 5 colunas | migration |
| `team_message_reactions` | Emoji reactions on team messages (one per user per emoji per message) | 6 colunas | migration |
| `team_message_receipts` | Delivery and read receipts for team messages | 7 colunas | migration |
| `team_messages` | Messages within a team conversation | 15 colunas | migration |
| `training_sessions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | migration |
| `user_devices` | _(sem COMMENT ON TABLE — significado não documentado)_ | 13 colunas | migration |
| `user_roles` | Papeis por usuario (admin, supervisor, agent, special_agent). Alteracoes auditadas em audit_logs por trigger. | 4 colunas | migration |
| `user_service_accounts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | migration |
| `user_sessions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | migration |
| `user_settings` | _(sem COMMENT ON TABLE — significado não documentado)_ | 39 colunas | migration |
| `vault.decrypted_secrets` | _(sem COMMENT ON TABLE — significado não documentado)_ | 2 colunas | migration |
| `voice_command_logs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `voip_profile_credentials` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | types.ts |
| `warroom_alerts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | migration |
| `webauthn_challenges` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `webhook_failures` | Dead-letter dos webhooks (endpoint, evento, payload truncado, erro, retries). ACL restrita a service_role. | 13 colunas | migration |
| `webhook_rate_limits` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | migration |
| `whatsapp_connection_queues` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | migration |
| `whatsapp_connections` | Instancias da Evolution GO conectadas (instance_id unico), status da sessao e configuracao de webhook. | 25 colunas | migration |
| `whatsapp_flows` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | migration |
| `whatsapp_groups` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | migration |
| `whatsapp_templates` | _(sem COMMENT ON TABLE — significado não documentado)_ | 14 colunas | migration |
| `whisper_messages` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | migration |
| `app_role` (enum) | admin, supervisor, special_agent, agent |  | banco |
| `channel_type` (enum) | whatsapp, instagram, telegram, messenger, webchat, email |  | banco |
| `service_account_type` (enum) | google_sheets, google_docs, google_calendar, google_drive, dropbox |  | banco |
| `ai_provider_type` (enum) | lovable_ai, openai_compatible, google_gemini, custom_webhook, custom_agent |  | banco |
| `multiplix_dispatch_status` (enum) | draft, scheduled, sending, paused, completed, completed_with_failures, failed, cancelled |  | banco |
| … +557 linhas — lista completa em `context.json` | | | |

## Dados de referência (seed — planos, categorias, perfis fixos)

| Tabela | Colunas | Valores | Origem |
|---|---|---|---|
| `goals_configurations` | `profile_id, goal_type, daily_target, weekly_target, monthly_target, is_active` | `(NEW.id, 'messages_sent', CASE WHEN NEW.role IN ('admin', 'supervisor') THEN 10 ELSE 50 END, CASE WHEN NEW.role IN ('admin', 'supervisor') THEN 50 ELSE 250 END, CASE WHEN NEW.role IN ('admin', 'supervisor') THEN 200 ELSE 1000 END, true), (NEW.id, 'contacts_handled', CASE WHEN NEW.role IN ('admin', 'supervisor') THEN 3 ELSE 10 END, CASE WHEN NEW.role IN ('admin', 'supervisor') THEN 15 ELSE 50 END, …` | `docs/contexto/supabase/migrations/20260925190001_dashboard_e42_seed_goals_by_role.sql` |
| `goals_configurations` | `profile_id, goal_type, daily_target, weekly_target, monthly_target, is_active` | `(NEW.id, 'messages_sent', CASE WHEN NEW.role IN ('admin', 'supervisor') THEN 10 ELSE 50 END, CASE WHEN NEW.role IN ('admin', 'supervisor') THEN 50 ELSE 250 END, CASE WHEN NEW.role IN ('admin', 'supervisor') THEN 200 ELSE 1000 END, true), (NEW.id, 'contacts_handled', CASE WHEN NEW.role IN ('admin', 'supervisor') THEN 3 ELSE 10 END, CASE WHEN NEW.role IN ('admin', 'supervisor') THEN 15 ELSE 50 END, …` | `supabase/migrations/20260925190001_dashboard_e42_seed_goals_by_role.sql` |
| `permissions` | `name, description, category` | `('multiplix.audience.suppliers', 'Multiplix: enviar para fornecedores', 'multiplix'), ('multiplix.audience.carriers', 'Multiplix: enviar para transportadoras', 'multiplix'), ('multiplix.audience.customers.own', 'Multiplix: enviar para a propria carteira de clientes', 'multiplix'), ('multiplix.audience.customers.all', 'Multiplix: enviar para todos os clientes', 'multiplix'), ('multiplix.audience.ad …` | `supabase/migrations/20260926150000_seed_multiplix_audience_permissions.sql` |

## Auditoria de consistência (código × schema) — trate como NÃO VERIFICADO

> `status`: inclui estados só de UI/realtime (ex.: `uploading`, `SUBSCRIBED`) que nunca vão ao banco — confira o arquivo antes de concluir que falta valor no enum.

| Tipo | Problema | Onde |
|---|---|---|
| status | valor `Auditar` para `phase` usado no código não existe em nenhum enum do banco/TS | `escreve:analise-prs/resgate-261115/auditoria/ferramentas/auditar-pr.js`<br>`escreve:analise-prs/resgate-261115/auditoria/ferramentas/auditar-veredito.js` |
| status | valor `Confirmar` para `phase` usado no código não existe em nenhum enum do banco/TS | `escreve:analise-prs/resgate-261115/auditoria/ferramentas/auditar-pr.js`<br>`escreve:analise-prs/resgate-261115/auditoria/ferramentas/auditar-veredito.js` |
| status | valor `suspended` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/calls/IncomingCallAlert.tsx`<br>`compara:src/components/monitoring/hooks/useMonitoringNotifications.ts`<br>`compara:src/hooks/chat/useTeamChatNotifications.ts`<br>`compara:src/lib/mediaVolumeElement.ts` |
| status | valor `object` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/email/EmailChatInbox.tsx`<br>`compara:src/components/team-chat/TeamChatView.tsx`<br>`compara:src/hooks/system/useNavigationHistory.ts`<br>`compara:src/lib/postLoginRedirect.ts` |
| status | valor `ativa` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/monitoring/MonitoringInstancePauses.tsx` |
| status | valor `retomada` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/monitoring/MonitoringInstancePauses.tsx` |
| status | valor `leaving` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/chat/useTypingPresence.ts` |
| status | valor `Registered` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/sip/useSipConnection.ts` |
| status | valor `Unregistered` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/sip/useSipConnection.ts` |
| status | valor `Terminated` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/sip/useSipConnection.ts`<br>`compara:src/lib/calls/adapters/CallEngine.ts` |
| status | valor `SUBSCRIBED` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/system/useDiagnosticsData.ts` |
| status | valor `CHANNEL_ERROR` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/system/useDiagnosticsData.ts` |
| status | valor `TIMED_OUT` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/system/useDiagnosticsData.ts` |
| status | valor `CLOSED` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/system/useDiagnosticsData.ts` |
| status | valor `Establishing` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/lib/calls/adapters/CallEngine.ts` |
| status | valor `Established` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/lib/calls/adapters/CallEngine.ts`<br>`compara:src/lib/calls/adapters/SipCallAdapter.ts` |
| status | valor `confirmed` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/_shared/effect-reconcile.ts`<br>`escreve:supabase/functions/_shared/effect-reconcile.ts` |
| status | valor `unconfirmed` para `state` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/_shared/effect-reconcile.ts` |
| status | valor `readself` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/_shared/evolution-go-adapter.ts` |
| status | valor `low_confidence` para `state` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/classify-audio-meme/index.ts`<br>`escreve:supabase/functions/classify-emoji/index.ts`<br>`escreve:supabase/functions/classify-sticker/index.ts` |
| status | valor `input_error` para `state` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/classify-emoji/index.ts`<br>`escreve:supabase/functions/classify-sticker/index.ts` |
| status | valor `provider_error` para `state` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/classify-emoji/index.ts`<br>`escreve:supabase/functions/classify-sticker/index.ts` |
| status | valor `unexpected_error` para `state` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/classify-emoji/index.ts`<br>`escreve:supabase/functions/classify-sticker/index.ts` |
| status | valor `string` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/evolution-api/index.ts` |
| status | valor `invalid_output` para `state` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/voice-agent/index.ts` |
| status | valor `opt_in` para `consent_status` usado no código não existe em nenhum enum do banco/TS | `escreve:src/adapters/evolutionAdapter.ts` |
| status | valor `ativo` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:src/components/crm360/CompanyFormDialog.tsx` |
| status | valor `uploading` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/inbox/FileUploader.tsx`<br>`escreve:src/components/inbox/useFileUploadLogic.ts` |
| status | valor `SUBSCRIBED` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/inbox/collaboration/ViewersIndicator.tsx`<br>`compara:src/hooks/analytics/useRealtimeDashboard.ts`<br>`compara:src/hooks/chat/useTypingPresence.ts`<br>`compara:src/hooks/communication/useAudioMemes.ts` |
| status | valor `demo` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/integrations/IntegrationsHub.tsx`<br>`escreve:src/components/integrations/IntegrationsHub.tsx` |
| status | valor `verified` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/mfa/MFASettings.tsx`<br>`compara:src/components/mfa/MFAVerify.tsx`<br>`compara:src/components/security/SecurityOverview.tsx`<br>`compara:src/components/security/SecuritySettingsPanel.tsx` |
| status | valor `testing` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/monitoring/MonitoringConnectionsList.tsx`<br>`compara:src/components/monitoring/MonitoringWebhookPanel.tsx`<br>`escreve:src/components/monitoring/hooks/useMonitoringActions.ts` |
| status | valor `pending_setup` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/omnichannel/OmnichannelInbox.tsx`<br>`compara:src/components/omnichannel/OmnichannelManager.tsx`<br>`escreve:src/components/omnichannel/OmnichannelManager.tsx` |
| status | valor `qr_pending` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/omnichannel/OmnichannelInbox.tsx`<br>`compara:supabase/functions/_shared/evolution-webhook-handlers.ts`<br>`compara:supabase/functions/connection-health-check/index.ts`<br>`compara:supabase/functions/evolution-webhook/index.ts` |
| status | valor `paid` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/payments/PaymentLinksView.tsx` |
| status | valor `unmeasured` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:src/components/security/SecurityOverview.tsx` |
| status | valor `on` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/security/SecurityOverview.tsx` |
| status | valor `enabled` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/security/SecuritySettingsPanel.tsx`<br>`escreve:src/components/security/SecuritySettingsPanel.tsx` |
| status | valor `fallback` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/settings/ai-providers/AIProviderHealthPanel.tsx`<br>`compara:supabase/functions/_shared/ai-usage.ts` |
| status | valor `decided` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/talkx/TalkXCampaignRunning.tsx`<br>`compara:src/components/talkx/tracking/TalkXPausedAnalyticsTab.tsx`<br>`compara:src/hooks/integrations/useTalkXAbStats.ts`<br>`escreve:src/hooks/integrations/useTalkXAbStats.ts` |
| status | valor `insufficient_data` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/talkx/TalkXCampaignRunning.tsx`<br>`compara:src/components/talkx/tracking/TalkXPausedAnalyticsTab.tsx`<br>`escreve:src/hooks/integrations/useTalkXAbStats.ts` |
| status | valor `published` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx` |
| status | valor `fulfilled` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/analytics/useGoalNotifications.ts`<br>`compara:src/hooks/integrations/useWhatsAppStatus.ts`<br>`compara:src/lib/commandPaletteSearch.ts`<br>`compara:supabase/functions/gmail-cron-sync/index.ts` |
| status | valor `unverified` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/auth/useMFA.ts` |
| status | valor `won` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/chat/useConversationHistoryTimeline.ts`<br>`compara:src/hooks/crm/useContactCrm360.ts`<br>`compara:src/lib/journey/mappers.ts` |
| status | valor `CHANNEL_ERROR` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/chat/useTeamChatNotifications.ts`<br>`compara:src/hooks/communication/useAudioMemes.ts`<br>`compara:src/hooks/realtime/useSupabaseRealtime.ts`<br>`compara:src/hooks/team-chat/useTeamConversations.ts` |
| status | valor `TIMED_OUT` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/chat/useTeamChatNotifications.ts`<br>`compara:src/hooks/communication/useAudioMemes.ts`<br>`compara:src/hooks/realtime/useSupabaseRealtime.ts`<br>`compara:src/hooks/team-chat/useTeamConversations.ts` |
| status | valor `offer` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/communication/useIncomingCallListener.ts`<br>`compara:supabase/functions/_shared/notification-events.ts` |
| status | valor `not-found` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:src/hooks/inbox/useRealtimeInbox.ts` |
| status | valor `string` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/inbox/useRecuperarMidia.ts`<br>`compara:src/lib/calls/terminoRemoto.ts`<br>`compara:src/services/outbound-message.service.ts`<br>`compara:supabase/functions/_shared/evolution-webhook-handlers.ts` |
| status | valor `segstatus` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:src/hooks/integrations/useTalkXSegments.ts` |
| status | valor `CLOSED` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/realtime/useSupabaseRealtime.ts` |
| status | valor `request_error` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/_shared/ai-usage.ts` |
| status | valor `nao_guardado` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/_shared/media-not-stored.ts` |
| status | valor `approved_email_failed` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/approve-password-reset/index.ts` |
| status | valor `FOUND` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/file-security-scanner/index.ts` |
| status | valor `unhealthy` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/health/index.ts` |
| status | valor `selectContact` para `step` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/catalog/CatalogBulkSendDialog.tsx`<br>`compara:src/components/catalog/SendProductDialog.tsx`<br>`compara:src/components/catalog/useSendProduct.ts` |
| status | valor `configure` para `step` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/catalog/SendProductDialog.tsx`<br>`escreve:src/components/catalog/useSendProduct.ts` |
| status | valor `intro` para `step` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/mfa/MFAEnroll.tsx` |
| status | valor `qr` para `step` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/mfa/MFAEnroll.tsx` |
| status | valor `stop` para `step` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/talkx-send/index.ts` |
| status | valor `loaded` para `stage` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/catalog/catalogShared.tsx`<br>`escreve:src/components/catalog/catalogShared.tsx` |
| status | valor `lead` para `stage` usado no código não existe em nenhum enum do banco/TS | `escreve:src/hooks/copilot/radarMockData.ts` |
| status | valor `diagnostico` para `stage` usado no código não existe em nenhum enum do banco/TS | `escreve:src/hooks/copilot/radarMockData.ts` |
| status | valor `negociacao` para `stage` usado no código não existe em nenhum enum do banco/TS | `escreve:src/hooks/copilot/radarMockData.ts` |
| status | valor `fechado` para `stage` usado no código não existe em nenhum enum do banco/TS | `escreve:src/hooks/copilot/radarMockData.ts` |
| status | valor `string` para `stage` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/integrations/useTalkXCampaignLogs.ts`<br>`compara:src/lib/mapboxToken.ts` |
| status | valor `rpc_error` para `stage` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/_shared/ai-budget.ts` |
| status | valor `no_rows` para `stage` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/_shared/ai-budget.ts` |
| status | valor `bad_shape` para `stage` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/_shared/ai-budget.ts` |
| status | valor `exception` para `stage` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/_shared/ai-budget.ts` |
| status | valor `no_credentials` para `health_status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/connections/ConnectionCard.tsx` |
| status | valor `string` para `cron_last_status` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/admin/useCrmSyncHealth.ts` |
| status | valor `string` para `call_status` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/communication/useIncomingCallListener.ts` |
| status | valor `string` para `transcription_status` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/ai-transcribe-audio/index.ts` |
| status | valor `string` para `connection_status` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/integrations/useTalkXServerResumePrecheck.ts` |
| coluna | coluna `company_id` usada no código não existe no schema de `contacts` |  |
| coluna | coluna `relationship_score` usada no código não existe no schema de `contacts` |  |
| coluna | coluna `relationship_stage` usada no código não existe no schema de `contacts` |  |
| coluna | coluna `sentiment` usada no código não existe no schema de `contacts` |  |
| coluna | coluna `source` usada no código não existe no schema de `contacts` |  |
| coluna | coluna `is_new` usada no código não existe no schema de `products` |  |
| coluna | coluna `novelty_expires_at` usada no código não existe no schema de `products` |  |
| tabela | tabela `a` usada no código não existe nas migrations/types do repo | `scripts/ai-context/cenarios.mjs` |
| tabela | tabela `alem_do_limite` usada no código não existe nas migrations/types do repo | `scripts/ci/inventario-rotas.unit.mjs` |
| tabela | tabela `audit_log` usada no código não existe nas migrations/types do repo | `scripts/ci/supabase-usage-guard-forward-projection.unit.mjs` |
| tabela | tabela `avatars` usada no código não existe nas migrations/types do repo | `src/components/admin/useAdminData.ts`<br>`src/components/settings/AvatarUpload.tsx` |
| tabela | tabela `carriers` usada no código não existe nas migrations/types do repo | `supabase/functions/crm-integration/index.ts` |
| tabela | tabela `categories` usada no código não existe nas migrations/types do repo | `supabase/functions/promogifts-catalog/index.ts` |
| tabela | tabela `clientes` usada no código não existe nas migrations/types do repo | `supabase/functions/external-db-bridge/filters-validation.test.ts` |
| tabela | tabela `coisas` usada no código não existe nas migrations/types do repo | `scripts/ci/inventario-rotas.unit.mjs` |
| tabela | tabela `companies` usada no código não existe nas migrations/types do repo | `supabase/functions/crm-integration/index.ts` |
| tabela | tabela `company_addresses` usada no código não existe nas migrations/types do repo | `supabase/functions/crm-integration/index.ts` |
| tabela | tabela `company_social_media` usada no código não existe nas migrations/types do repo | `supabase/functions/crm-integration/index.ts` |
| tabela | tabela `contact_phones` usada no código não existe nas migrations/types do repo | `supabase/functions/crm-integration/index.ts` |
| tabela | tabela `contatos` usada no código não existe nas migrations/types do repo | `scripts/ci/inventario-banco.unit.mjs` |
| tabela | tabela `customers` usada no código não existe nas migrations/types do repo | `supabase/functions/crm-integration/index.ts` |
| tabela | tabela `dashboard_table` usada no código não existe nas migrations/types do repo | `scripts/ai-context/gerar.unit.mjs` |
| tabela | tabela `de_outra_feature` usada no código não existe nas migrations/types do repo | `scripts/ci/inventario-rotas.unit.mjs` |
| tabela | tabela `emails` usada no código não existe nas migrations/types do repo | `scripts/ai-context/gerar.unit.mjs` |
| tabela | tabela `fantasma` usada no código não existe nas migrations/types do repo | `scripts/ai-context/cenarios.mjs` |
| tabela | tabela `fixture_table` usada no código não existe nas migrations/types do repo | `scripts/ai-context/gerar.unit.mjs` |
| tabela | tabela `fotos` usada no código não existe nas migrations/types do repo | `scripts/ci/inventario-rotas.unit.mjs` |
| tabela | tabela `ghost_table` usada no código não existe nas migrations/types do repo | `scripts/ai-context/gerar.unit.mjs` |
| tabela | tabela `ignorada` usada no código não existe nas migrations/types do repo | `scripts/ci/gerar-matriz-edge-tabela.unit.mjs` |
| tabela | tabela `inventado` usada no código não existe nas migrations/types do repo | `scripts/ci/supabase-usage-guard-forward-projection.unit.mjs` |
| tabela | tabela `jobs` usada no código não existe nas migrations/types do repo | `scripts/db-audit/supabase-usage-guard.test.mjs` |
| tabela | tabela `mv` usada no código não existe nas migrations/types do repo | `scripts/ci/supabase-usage-guard-forward-projection.unit.mjs` |
| tabela | tabela `nao_e_da_feature` usada no código não existe nas migrations/types do repo | `scripts/ci/inventario-rotas.unit.mjs` |
| tabela | tabela `nao_existe` usada no código não existe nas migrations/types do repo | `scripts/ci/supabase-usage-guard-forward-projection.unit.mjs` |
| tabela | tabela `neta_da_outra_feature` usada no código não existe nas migrations/types do repo | `scripts/ci/inventario-rotas.unit.mjs` |
| tabela | tabela `nova` usada no código não existe nas migrations/types do repo | `scripts/ci/supabase-usage-guard-forward-projection.unit.mjs` |
| tabela | tabela `outra` usada no código não existe nas migrations/types do repo | `scripts/ci/inventario-banco.unit.mjs` |
| tabela | tabela `payments` usada no código não existe nas migrations/types do repo | `scripts/ai-context/gerar.unit.mjs` |
| tabela | tabela `product_variants` usada no código não existe nas migrations/types do repo | `supabase/functions/promogifts-catalog/index.ts` |
| tabela | tabela `projecao_nova` usada no código não existe nas migrations/types do repo | `scripts/ci/db-inventory-doc.unit.mjs` |
| tabela | tabela `runtime_table` usada no código não existe nas migrations/types do repo | `scripts/ai-context/gerar.unit.mjs` |
| tabela | tabela `shared_nao_conta` usada no código não existe nas migrations/types do repo | `scripts/ci/gerar-matriz-edge-tabela.unit.mjs` |
| tabela | tabela `so_no_teste` usada no código não existe nas migrations/types do repo | `scripts/ci/inventario-rotas.unit.mjs` |
| tabela | tabela `so_teste` usada no código não existe nas migrations/types do repo | `scripts/ai-context/cenarios.mjs` |
| tabela | tabela `suppliers` usada no código não existe nas migrations/types do repo | `supabase/functions/crm-integration/index.ts`<br>`supabase/functions/promogifts-catalog/index.ts` |
| tabela | tabela `t` usada no código não existe nas migrations/types do repo | `scripts/ai-context/cenarios.mjs`<br>`scripts/ci/supabase-usage-guard-forward-projection.unit.mjs`<br>`scripts/db-audit/supabase-usage-guard.test.mjs` |
| tabela | tabela `t1` usada no código não existe nas migrations/types do repo | `scripts/ai-context/cenarios.mjs`<br>`scripts/ci/inventario-rotas.unit.mjs` |
| tabela | tabela `tabela` usada no código não existe nas migrations/types do repo | `scripts/ci/gerar-matriz-edge-tabela.mjs`<br>`scripts/inventario/gerar-banco.mjs`<br>`scripts/inventario/gerar-repo.mjs` |
| tabela | tabela `tabela_depois_da_url` usada no código não existe nas migrations/types do repo | `scripts/ai-context/gerar.unit.mjs` |
| tabela | tabela `tabela_fantasma` usada no código não existe nas migrations/types do repo | `scripts/ai-context/gerar.unit.mjs` |
| tabela | tabela `tabela_normal` usada no código não existe nas migrations/types do repo | `scripts/ai-context/gerar.unit.mjs` |
| tabela | tabela `tabela_viva` usada no código não existe nas migrations/types do repo | `scripts/ci/check-remocoes-destrutivas.unit.mjs` |
| tabela | tabela `tools_runtime` usada no código não existe nas migrations/types do repo | `scripts/ai-context/gerar.unit.mjs` |
| tabela | tabela `tx` usada no código não existe nas migrations/types do repo | `scripts/ai-context/cenarios.mjs` |
| tabela | tabela `v` usada no código não existe nas migrations/types do repo | `scripts/ci/supabase-usage-guard-forward-projection.unit.mjs` |
| tabela | tabela `w_novo` usada no código não existe nas migrations/types do repo | `scripts/ci/supabase-usage-guard-forward-projection.unit.mjs` |
| tabela | tabela `x` usada no código não existe nas migrations/types do repo | `scripts/ci/supabase-usage-guard-forward-projection.unit.mjs`<br>`scripts/db-audit/supabase-usage-guard.mjs` |
| tabela | tabela `x_novo` usada no código não existe nas migrations/types do repo | `scripts/ci/supabase-usage-guard-forward-projection.unit.mjs` |
| rls | `ai_jobs`: RLS ligado sem nenhuma política → só service_role acessa |  |
| rls | `gmail_oauth_states`: RLS ligado sem nenhuma política → só service_role acessa |  |
| rls | `link_preview_cache`: RLS ligado sem nenhuma política → só service_role acessa |  |
| rls | `messages`: front faz DELETE mas nenhuma política RLS permite DELETE → vai falhar/retornar vazio para usuários | `src/components/monitoring/hooks/useMonitoringActions.ts` |
| rls | `pode_fechar_sinais`: RLS ligado sem nenhuma política → só service_role acessa |  |
| rls | `query_telemetry`: front faz SELECT mas nenhuma política RLS permite SELECT → vai falhar/retornar vazio para usuários | `src/pages/AdminTelemetriaPage.tsx` |
| rls | `sla_alert_preferences`: acessada do front (1 arquivo(s)) sem RLS (disabled) | `src/hooks/sla/useSlaAlertPreferences.ts` |
| rls | `sla_violations`: RLS ligado sem nenhuma política → só service_role acessa | `src/hooks/sla/useSlaViolations.ts` |
| rls | `talkx_test_send_claims`: RLS ligado sem nenhuma política → só service_role acessa |  |
| rls | `whisper_messages`: front faz UPDATE mas nenhuma política RLS permite UPDATE → vai falhar/retornar vazio para usuários | `src/components/inbox/WhisperMode.tsx` |
| edge | edge function `dashboard-edge` invocada mas não existe em supabase/functions/ | `scripts/ai-context/gerar.unit.mjs` |
| edge | edge function `edge-a` invocada mas não existe em supabase/functions/ | `scripts/ci/inventario-rotas.unit.mjs` |
| edge | edge function `edge-com-caller` invocada mas não existe em supabase/functions/ | `scripts/ci/edges-sem-caller.unit.mjs` |
| edge | edge function `fixture-edge` invocada mas não existe em supabase/functions/ | `scripts/ai-context/gerar.unit.mjs` |
| edge | edge function `ghost-edge` invocada mas não existe em supabase/functions/ | `scripts/ai-context/gerar.unit.mjs` |
| edge | edge function `inexistente` invocada mas não existe em supabase/functions/ | `scripts/ai-context/cenarios.mjs` |
| edge | edge function `orphan-fn` invocada mas não existe em supabase/functions/ | `scripts/ai-context/gerar.unit.mjs` |
| edge | edge function `other` invocada mas não existe em supabase/functions/ | `scripts/ai-context/cenarios.mjs` |
| edge | edge function `runtime-fn` invocada mas não existe em supabase/functions/ | `scripts/ai-context/gerar.unit.mjs` |
| edge | edge function `runtime-missing` invocada mas não existe em supabase/functions/ | `scripts/ai-context/gerar.unit.mjs` |
| edge | edge function `tools-edge` invocada mas não existe em supabase/functions/ | `scripts/ai-context/gerar.unit.mjs` |
| rpc | RPC `abrir_rascunho_deep_link` chamada mas não definida nas migrations/types | `supabase/functions/deep-link-draft/index.ts` |
| rpc | RPC `anon` chamada mas não definida nas migrations/types | `supabase/tests/admin_unlock_login_autorizacao.sql` |
| rpc | RPC `authenticated` chamada mas não definida nas migrations/types | `supabase/tests/admin_unlock_login_autorizacao.sql` |
| rpc | RPC `criar_rascunho_deep_link` chamada mas não definida nas migrations/types | `supabase/functions/deep-link-draft/index.ts` |
| rpc | RPC `dashboard_rpc` chamada mas não definida nas migrations/types | `scripts/ai-context/gerar.unit.mjs` |
| rpc | RPC `demo` chamada mas não definida nas migrations/types | `scripts/supabase_snapshot/test_snapshot.py` |
| rpc | RPC `f` chamada mas não definida nas migrations/types | `scripts/ci/supabase-usage-guard-forward-projection.unit.mjs` |
| rpc | RPC `fixture_rpc` chamada mas não definida nas migrations/types | `scripts/ai-context/gerar.unit.mjs` |
| rpc | RPC `fn` chamada mas não definida nas migrations/types | `scripts/ci/supabase-usage-guard-forward-projection.unit.mjs`<br>`scripts/supabase_snapshot/snapshot.py` |
| rpc | RPC `fn_literal` chamada mas não definida nas migrations/types | `scripts/db-audit/supabase-usage-guard.test.mjs` |
| rpc | RPC `fn_servico` chamada mas não definida nas migrations/types | `scripts/ci/inventario-rotas.unit.mjs` |
| rpc | RPC `get_companies_by_phones_batch` chamada mas não definida nas migrations/types | `supabase/functions/crm-integration/index.ts` |
| rpc | RPC `get_contact_360_by_phone` chamada mas não definida nas migrations/types | `scripts/ci/crm-integration-contract.unit.mjs`<br>`supabase/functions/crm-integration/index.ts` |
| rpc | RPC `get_search_insights` chamada mas não definida nas migrations/types | `docs/_arquivo/auditoria-supabase-261022/propostas/P002-get-search-insights-wrapper.sql` |
| rpc | RPC `ghost_rpc` chamada mas não definida nas migrations/types | `scripts/ai-context/gerar.unit.mjs` |
| rpc | RPC `log_event` chamada mas não definida nas migrations/types | `scripts/ci/supabase-usage-guard-forward-projection.unit.mjs` |
| rpc | RPC `multiplix_count_audience` chamada mas não definida nas migrations/types | `supabase/functions/multiplix-audience/index.ts`<br>`supabase/functions/multiplix-dispatch/actions/audience.ts`<br>`tests/contracts/multiplix-audience.contract.test.ts` |
| rpc | RPC `multiplix_list_ramos` chamada mas não definida nas migrations/types | `supabase/functions/multiplix-audience/index.ts`<br>`tests/contracts/multiplix-audience.contract.test.ts` |
| rpc | RPC `multiplix_list_ufs` chamada mas não definida nas migrations/types | `supabase/functions/multiplix-audience/index.ts`<br>`tests/contracts/multiplix-audience.contract.test.ts` |
| rpc | RPC `multiplix_resolve_recipients` chamada mas não definida nas migrations/types | `supabase/functions/multiplix-audience/index.ts`<br>`supabase/functions/multiplix-dispatch/actions/audience.ts`<br>`tests/contracts/multiplix-audience.contract.test.ts` |
| rpc | RPC `multiplix_search_audience` chamada mas não definida nas migrations/types | `supabase/functions/multiplix-audience/index.ts`<br>`supabase/functions/multiplix-dispatch/actions/audience.ts`<br>`tests/contracts/multiplix-audience.contract.test.ts` |
| rpc | RPC `nome` chamada mas não definida nas migrations/types | `scripts/supabase_snapshot/snapshot.py` |
| rpc | RPC `r1` chamada mas não definida nas migrations/types | `scripts/ai-context/cenarios.mjs`<br>`scripts/ci/inventario-rotas.unit.mjs` |
| rpc | RPC `runtime_rpc` chamada mas não definida nas migrations/types | `scripts/ai-context/gerar.unit.mjs` |
| rpc | RPC `same_day_rpc` chamada mas não definida nas migrations/types | `scripts/ci/supabase-usage-guard-forward-projection.unit.mjs` |
| rpc | RPC `sync_interaction_from_zapp` chamada mas não definida nas migrations/types | `scripts/ci/crm-integration-contract.unit.mjs`<br>`supabase/functions/crm-integration/index.ts` |
| rpc | RPC `tools_rpc` chamada mas não definida nas migrations/types | `scripts/ai-context/gerar.unit.mjs` |
| rpc | RPC `x` chamada mas não definida nas migrations/types | `scripts/db-audit/supabase-usage-guard.mjs`<br>`scripts/db-audit/supabase-usage-guard.test.mjs`<br>`scripts/inventario/gerar-rotas.mjs` |
| rpc | RPC `y` chamada mas não definida nas migrations/types | `scripts/db-audit/supabase-usage-guard.mjs` |
| rpc | RPC `zapp_catalog_stats` chamada mas não definida nas migrations/types | `supabase/functions/promogifts-catalog/index.ts` |
| dinâmico | 4 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `scripts/ci/inventario-rotas.unit.mjs` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `scripts/inventario/gerar-banco.mjs` |
| dinâmico | 2 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `scripts/regras_negocio/generate.py` |
| dinâmico | 3 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/__tests__/rls-boundary.test.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/components/admin/useAdminData.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/components/alerts/__tests__/EvolutionDisconnectBanner.realtime.test.tsx` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/components/schedule/__tests__/ScheduleCalendarView.a11y.test.tsx` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/components/schedule/__tests__/ScheduleCalendarView.agenda.test.tsx` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/components/security/__tests__/AuditLogDashboard.hoje-janela24h.test.tsx` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/components/security/__tests__/AuditLogDashboard.test.tsx` |
| dinâmico | 8 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/components/settings/media-library/useMediaLibrary.ts` |
| dinâmico | 2 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/components/settings/media-library/useMediaUpload.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/components/talkx/useTalkXMediaUpload.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/components/team-chat/__tests__/team-chat-comprehensive.test.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/__tests__/useScheduledMessages.test.tsx` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/chat/useContactMedia.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/chat/__tests__/useLatestAnalysis.test.tsx` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/communication/useAudioPlayer.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/copilot/useCopilotRetention.ts` |
| dinâmico | 2 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/crm/useAgentPresence.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/integrations/useKnowledgeBase.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/integrations/__tests__/useTalkXInsights.defeito-223.test.tsx` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/security/useContactAuditTrail.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/sticker-picker/__tests__/useStickerPicker.recentes.test.tsx` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/system/useGeoBlocking.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/system/useLinkPreviewCacheMetrics.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/team-chat/uploadTeamMedia.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/team-chat/__tests__/useSetTeamMemberFlags.test.tsx` |
| dinâmico | 2 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/lib/supabaseHelpers.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/services/contact.service.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/test/mocks/tarefas.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/_shared/ai-conversation-pipeline.ts` |
| dinâmico | 2 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/_shared/effect-reconcile.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/_shared/evolution-api-proxy.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/_shared/evolution-types.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/_shared/rate-limit-log.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/ai-kb-ingest/index.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/crm-integration/index.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/external-db-bridge/index.test.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/external-db-bridge/index.ts` |
| dinâmico | 2 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/external-db-proxy/index.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/migrate-media-storage/index.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/multiplix-dispatch/__tests__/draft.test.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/multiplix-dispatch/actions/lifecycle.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/multiplix-send/index.test.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/multiplix-voices/index.ts` |
| dinâmico | 3 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/send-scheduled-report/index.ts` |
| dinâmico | 6 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/talkx-ai/index.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/talkx-send/process-recipient.ts` |
| dinâmico | 5 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/talkx-storage-purge/index.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/webauthn/index.test.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `tests/contracts/ai-vision-classifiers-mock.contract.test.ts` |
| segurança | função `talkx_increment_delivered` é SECURITY DEFINER sem `set search_path` (risco de escalação) | `supabase/migrations/20260911120000_talkx_e87_external_id_delivered.sql` |
| segurança | função `z296_hits` é SECURITY DEFINER sem `set search_path` (risco de escalação) | `supabase/tests/catalog_rate_limit_policy_confiavel.sql` |
| segurança | função `z296_aplicar_rollback` é SECURITY DEFINER sem `set search_path` (risco de escalação) | `supabase/tests/catalog_rate_limit_policy_confiavel.sql` |
| segurança | função `zz_prova_secd` é SECURITY DEFINER sem `set search_path` (risco de escalação) | `supabase/tests/security_acl_alerts_monitor.sql` |
| webhook | edge function `multiplix-voices` processa eventos de webhook sem sinal de idempotência (evento duplicado = efeito duplicado) | `supabase/functions/multiplix-voices/index.ts` |

## Lacunas — o que este contexto NÃO consegue responder (perguntas para o dono do negócio)

- `copilot_sessions.state_version` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `copilot_sessions.brinde_state` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `copilot_insights.state_version` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `messages.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `messages.transcription_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `whatsapp_connections.health_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `whatsapp_connections.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `contacts.consent_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `contacts.conversation_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `contacts.presence_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `contacts.state` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `contact_notes.promise_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `scheduled_messages.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `conversation_analyses.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `whatsapp_templates.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `csat_surveys.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `sales_deals.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `knowledge_base_articles.embedding_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `knowledge_base_files.processing_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `whatsapp_flows.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `followup_steps.step_order` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `followup_executions.current_step` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `followup_executions.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `scheduled_report_configs.last_attempt_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `channel_connections.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `connection_health_logs.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `gmail_accounts.sync_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `email_threads.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `ai_usage_logs.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `talkx_campaigns.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `talkx_campaigns.draft_step` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `talkx_recipients.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `conversation_tasks.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `number_reputation.warmup_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `training_sessions.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `ops.hermes_change_log.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `talkx_delivery_log.http_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `gmail_oauth_states.state` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `talkx_template_versions.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `searchbox_budget_alert_emails.http_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `talkx_contact_attributes.state` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `talkx_contact_attributes.funnel_stage` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `talkx_contact_attributes.relationship_stage` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `talkx_test_sends.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `talkx_ddd_regions.state` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `message_attempts.provider_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `copilot_objection_catalog.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `scheduled_report_attempts.http_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `cliente_respondeu_outbox.ultimo_http_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `acesso_usuario.situacao` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `tarefas.status_mudou_em` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `_zapp_mig133_log.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- 193/295 tabelas sem `COMMENT ON TABLE` — o significado de negócio não está no schema: `copilot_presence`, `copilot_sessions`, `copilot_insights`, `copilot_insight_feedback`, `client_wallet_rules`, `calls`, `whatsapp_groups`, `message_templates`, `agent_stats`, `agent_achievements`, `queue_members`, `queue_goals` …
- Há tabelas usadas no código sem migration no repo — o schema real pode ter sido alterado pelo painel.

## Regras manuais presentes

- `manual/regras.md`
