# CHANGELOG do snapshot Supabase

Diff semântico gerado a cada coleta em que algo mudou.

## 2027-01-02 11:10 UTC

- **constraints** alterado (2): `public.historico_cargas.historico_cargas_origem_check`, `public.historico_complementos.historico_complementos_fonte_check`
- **migrations** adicionado (1): `20270102010000_historico_fonte_bitrix`

## 2027-01-02 02:15 UTC

- **functions** alterado (3): `public.historico_pode_abrir_arquivo(p_caminho text)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`
- **migrations** adicionado (1): `20270101230000_historico_abrir_arquivo_rapido`

## 2027-01-02 01:12 UTC

- **colunas** adicionado (7): `public.historico_nomes.antigo`, `public.historico_nomes.atual`, `public.historico_nomes.criado_em`, `public.historico_nomes.so_equipe`, `public.historico_outro_numero.criado_em`, `public.historico_outro_numero.mensagem_id`, `public.historico_outro_numero.titular`
- **constraints** adicionado (6): `public.historico_nomes.historico_nomes_antigo_check`, `public.historico_nomes.historico_nomes_atual_check`, `public.historico_nomes.historico_nomes_pkey`, `public.historico_outro_numero.historico_outro_numero_mensagem_id_fkey`, `public.historico_outro_numero.historico_outro_numero_pkey`, `public.historico_outro_numero.historico_outro_numero_titular_check`
- **functions** adicionado (4): `public.historico_assinatura_atual(p_texto text, p_equipe boolean)`, `public.historico_nome_atual(p_nome text)`, `public.historico_outro_numero_conversa(p_conversa_id uuid, p_antes_de timestamp with time zone, p_antes_ordem integer, p_antes_id uuid, p_limite integer)`, `public.historico_outro_numero_lista()`
- **functions** alterado (10): `public.get_profile_id_for_user(_user_id uuid)`, `public.get_visible_agent_ids(_user_id uuid)`, `public.historico_arquivos_do_contato(p_contact_id uuid, p_antes_de timestamp with time zone, p_antes_id uuid, p_limite integer)`, `public.historico_buscar(p_termo text, p_tipo text, p_so_links boolean, p_desde timestamp with time zone, p_tags text[], p_limite integer)`, `public.historico_da_conversa(p_contact_id uuid, p_antes_de timestamp with time zone, p_antes_ordem integer, p_antes_id uuid, p_limite integer)`, `public.historico_da_conversa_sem_contato(p_conversa_id uuid, p_antes_de timestamp with time zone, p_antes_ordem integer, p_antes_id uuid, p_limite integer)`, `public.historico_pode_abrir_arquivo(p_caminho text)`, `public.historico_sem_contato()`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`
- **indexes** adicionado (2): `public.historico_nomes_pkey`, `public.historico_outro_numero_pkey`
- **lints** adicionado (2): `rls_no_policies:public.historico_nomes`, `rls_no_policies:public.historico_outro_numero`
- **migrations** adicionado (1): `20270101210000_historico_nome_atual_e_outro_numero`
- **tabelas** adicionado (2): `public.historico_nomes`, `public.historico_outro_numero`

## 2027-01-01 19:09 UTC

- **colunas** adicionado (16): `public.historico_ajustes.apagada`, `public.historico_ajustes.criado_em`, `public.historico_ajustes.mensagem_id`, `public.historico_ajustes.motivo`, `public.historico_ajustes.oculta`, `public.historico_ajustes.sem_remetente`, `public.rascunhos_deep_link.consumido_em`, `public.rascunhos_deep_link.criado_em`, `public.rascunhos_deep_link.criador_id`, `public.rascunhos_deep_link.destinatario`, `public.rascunhos_deep_link.id`, `public.rascunhos_deep_link.origem`, `public.rascunhos_deep_link.ref`, `public.rascunhos_deep_link.referencia`, `public.rascunhos_deep_link.texto`, `public.rascunhos_deep_link.valido_ate`
- **constraints** adicionado (9): `public.historico_ajustes.historico_ajustes_check`, `public.historico_ajustes.historico_ajustes_mensagem_id_fkey`, `public.historico_ajustes.historico_ajustes_motivo_check`, `public.historico_ajustes.historico_ajustes_pkey`, `public.rascunhos_deep_link.rascunhos_deep_link_destinatario_check`, `public.rascunhos_deep_link.rascunhos_deep_link_pkey`, `public.rascunhos_deep_link.rascunhos_deep_link_referencia_check`, `public.rascunhos_deep_link.rascunhos_deep_link_referencia_key`, `public.rascunhos_deep_link.rascunhos_deep_link_texto_check`
- **functions** adicionado (2): `public.abrir_rascunho_deep_link(p_usuario uuid, p_referencia text)`, `public.criar_rascunho_deep_link(p_autor uuid, p_destinatario text, p_texto text, p_origem text, p_ref text)`
- **functions** alterado (8): `public.historico_arquivos_do_contato(p_contact_id uuid, p_antes_de timestamp with time zone, p_antes_id uuid, p_limite integer)`, `public.historico_buscar(p_termo text, p_tipo text, p_so_links boolean, p_desde timestamp with time zone, p_tags text[], p_limite integer)`, `public.historico_contar_arquivos(p_contact_id uuid)`, `public.historico_da_conversa(p_contact_id uuid, p_antes_de timestamp with time zone, p_antes_ordem integer, p_antes_id uuid, p_limite integer)`, `public.historico_da_conversa_sem_contato(p_conversa_id uuid, p_antes_de timestamp with time zone, p_antes_ordem integer, p_antes_id uuid, p_limite integer)`, `public.historico_pode_abrir_arquivo(p_caminho text)`, `public.historico_sem_contato()`, `public.run_automations(p_event text, p_contact_id uuid, p_content text, p_event_key text, p_connection_id uuid, p_agent_id uuid, p_desde timestamp with time zone)`
- **indexes** adicionado (5): `public.historico_ajustes_pkey`, `public.rascunhos_deep_link_criador_idx`, `public.rascunhos_deep_link_pkey`, `public.rascunhos_deep_link_referencia_key`, `public.rascunhos_deep_link_validade_idx`
- **lints** adicionado (4): `policy_auth_fn_not_wrapped:public.rascunhos_deep_link.rascunhos_deep_link_apagar_do_criador`, `policy_auth_fn_not_wrapped:public.rascunhos_deep_link.rascunhos_deep_link_criar_do_criador`, `policy_auth_fn_not_wrapped:public.rascunhos_deep_link.rascunhos_deep_link_do_criador`, `rls_no_policies:public.historico_ajustes`
- **migrations** adicionado (3): `20261231234500_close_conversation_motivo_valido`, `20261231235900_rascunho_deep_link`, `20270101030000_historico_ajustes`
- **policies (RLS)** adicionado (3): `public.rascunhos_deep_link.rascunhos_deep_link_apagar_do_criador`, `public.rascunhos_deep_link.rascunhos_deep_link_criar_do_criador`, `public.rascunhos_deep_link.rascunhos_deep_link_do_criador`
- **tabelas** adicionado (2): `public.historico_ajustes`, `public.rascunhos_deep_link`

## 2027-01-01 10:12 UTC

- **functions** alterado (4): `public.automation_trigger_matches(p_trigger_type text, p_trigger_config jsonb, p_content text, p_contact_id uuid, p_connection_id uuid, p_at timestamp with time zone)`, `public.close_conversation_atomic(p_contact_id uuid, p_client_request_id uuid, p_close_reason text, p_outcome text, p_classification text, p_notes text)`, `public.contact_conversation_key(p_contact_id uuid, p_depois_de timestamp with time zone)`, `public.run_automations(p_event text, p_contact_id uuid, p_content text, p_event_key text, p_connection_id uuid, p_agent_id uuid, p_desde timestamp with time zone)`

## 2027-01-01 07:13 UTC

- **functions** alterado (4): `public.get_profile_id_for_user(_user_id uuid)`, `public.get_visible_agent_ids(_user_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`

## 2027-01-01 02:17 UTC

- **colunas** adicionado (24): `public.automation_executions.idempotentes`, `public.automation_tag_events.contact_id`, `public.automation_tag_events.created_at`, `public.automation_tag_events.error`, `public.automation_tag_events.id`, `public.automation_tag_events.processed_at`, `public.automation_tag_events.requested_by`, `public.automation_tag_events.tag`, `public.historico_complementos.arquivo_sha256`, `public.historico_complementos.carga_id`, `public.historico_complementos.citada_autor`, `public.historico_complementos.citada_id`, `public.historico_complementos.citada_texto`, `public.historico_complementos.fonte`, `public.historico_complementos.mensagem_id`, `public.historico_complementos.metodo`, `public.historico_complementos.nome_arquivo`, `public.historico_complementos.texto_recuperado`, `public.historico_reacoes.carga_id`, `public.historico_reacoes.da_equipe`, `public.historico_reacoes.emoji`, `public.historico_reacoes.fonte`, `public.historico_reacoes.mensagem_id`, `public.historico_reacoes.reagiu_em`
- **constraints** adicionado (16): `public.automation_tag_events.automation_tag_events_contact_id_fkey`, `public.automation_tag_events.automation_tag_events_pkey`, `public.automation_tag_events.automation_tag_events_requested_by_fkey`, `public.historico_complementos.historico_complementos_arquivo_sha256_fkey`, `public.historico_complementos.historico_complementos_carga_id_fkey`, `public.historico_complementos.historico_complementos_check`, `public.historico_complementos.historico_complementos_check1`, `public.historico_complementos.historico_complementos_citada_autor_check`, `public.historico_complementos.historico_complementos_fonte_check`, `public.historico_complementos.historico_complementos_mensagem_id_fkey`, `public.historico_complementos.historico_complementos_pkey`, `public.historico_reacoes.historico_reacoes_carga_id_fkey`, `public.historico_reacoes.historico_reacoes_emoji_check`, `public.historico_reacoes.historico_reacoes_fonte_check`, `public.historico_reacoes.historico_reacoes_mensagem_id_fkey`, `public.historico_reacoes.historico_reacoes_pkey`
- **constraints** alterado (1): `public.historico_cargas.historico_cargas_origem_check`
- **functions** adicionado (5): `public.contact_conversation_key(p_contact_id uuid, p_depois_de timestamp with time zone)`, `public.historico_da_conversa_sem_contato(p_conversa_id uuid, p_antes_de timestamp with time zone, p_antes_ordem integer, p_antes_id uuid, p_limite integer)`, `public.historico_sem_contato()`, `public.run_automation_tag_events(p_limit integer)`, `public.run_automations(p_event text, p_contact_id uuid, p_content text, p_event_key text, p_connection_id uuid, p_agent_id uuid, p_desde timestamp with time zone)`
- **functions** removido (1): `public.run_automations(p_event text, p_contact_id uuid, p_content text, p_event_key text, p_connection_id uuid, p_agent_id uuid)`
- **functions** alterado (10): `public.automation_trigger_matches(p_trigger_type text, p_trigger_config jsonb, p_content text, p_contact_id uuid, p_connection_id uuid, p_at timestamp with time zone)`, `public.enroll_followup_sequence(p_contact_id uuid, p_trigger_event text)`, `public.fn_enqueue_csat_on_closure()`, `public.historico_da_conversa(p_contact_id uuid, p_antes_de timestamp with time zone, p_antes_ordem integer, p_antes_id uuid, p_limite integer)`, `public.historico_pode_abrir_arquivo(p_caminho text)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`, `public.run_automation_time_inactive_tick()`, `public.trg_enroll_followup_on_close()`, `public.trg_run_automations_on_tag_added()`
- **indexes** adicionado (9): `public.automation_tag_events_contact_id_idx`, `public.automation_tag_events_pendentes_idx`, `public.automation_tag_events_pkey`, `public.automation_tag_events_requested_by_idx`, `public.historico_complementos_arquivo_idx`, `public.historico_complementos_carga_idx`, `public.historico_complementos_pkey`, `public.historico_reacoes_carga_idx`, `public.historico_reacoes_pkey`
- **lints** adicionado (2): `rls_no_policies:public.historico_complementos`, `rls_no_policies:public.historico_reacoes`
- **migrations** adicionado (4): `20261229113000_acompanhamento_pesquisa_e_automacao_por_etiqueta`, `20261229130000_automacao_uma_vez_por_conversa`, `20261231120000_historico_sem_contato`, `20261231233000_historico_outras_fontes`
- **policies (RLS)** adicionado (1): `public.automation_tag_events.automation_tag_events_deny_clientes`
- **tabelas** adicionado (3): `public.automation_tag_events`, `public.historico_complementos`, `public.historico_reacoes`

## 2026-12-31 17:17 UTC

- **functions** alterado (7): `public.automation_trigger_matches(p_trigger_type text, p_trigger_config jsonb, p_content text, p_contact_id uuid, p_connection_id uuid, p_at timestamp with time zone)`, `public.close_conversation_atomic(p_contact_id uuid, p_client_request_id uuid, p_close_reason text, p_outcome text, p_classification text, p_notes text)`, `public.enroll_followup_sequence(p_contact_id uuid, p_trigger_event text)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`, `public.run_automation_time_inactive()`, `public.run_automations(p_event text, p_contact_id uuid, p_content text, p_event_key text, p_connection_id uuid, p_agent_id uuid)`

## 2026-12-31 11:16 UTC

- **colunas** adicionado (40): `public.historico_arquivos.bytes`, `public.historico_arquivos.caminho`, `public.historico_arquivos.enviado_em`, `public.historico_arquivos.mimetype`, `public.historico_arquivos.sha256`, `public.historico_cargas.descricao`, `public.historico_cargas.encerrada_em`, `public.historico_cargas.id`, `public.historico_cargas.iniciada_em`, `public.historico_cargas.origem`, `public.historico_cargas.relatorio`, `public.historico_conversas.carga_id`, `public.historico_conversas.contact_id`, `public.historico_conversas.grupo`, `public.historico_conversas.id`, `public.historico_conversas.motivo`, `public.historico_conversas.nome`, `public.historico_conversas.primeira_mensagem`, `public.historico_conversas.situacao`, `public.historico_conversas.telefone`, `public.historico_conversas.whatsapp_group_id`, `public.mensagens_historico.apagada`, `public.mensagens_historico.arquivo_sha256`, `public.mensagens_historico.atendente_codigo`, `public.mensagens_historico.atendente_nome`, `public.mensagens_historico.atendimento_id`, `public.mensagens_historico.autor`, `public.mensagens_historico.aviso`, `public.mensagens_historico.carga_id`, `public.mensagens_historico.conteudo`, `public.mensagens_historico.conversa_id`, `public.mensagens_historico.criada_em`, `public.mensagens_historico.dados`, `public.mensagens_historico.id`, `public.mensagens_historico.message_id`, `public.mensagens_historico.nota_interna`, `public.mensagens_historico.ordem`, `public.mensagens_historico.possivel_repetida`, `public.mensagens_historico.tipo`, `public.mensagens_historico.tipo_origem`
- **constraints** adicionado (22): `public.historico_arquivos.historico_arquivos_bytes_check`, `public.historico_arquivos.historico_arquivos_caminho_key`, `public.historico_arquivos.historico_arquivos_pkey`, `public.historico_arquivos.historico_arquivos_sha256_check`, `public.historico_cargas.historico_cargas_origem_check`, `public.historico_cargas.historico_cargas_pkey`, `public.historico_conversas.historico_conversas_carga_id_fkey`, `public.historico_conversas.historico_conversas_check`, `public.historico_conversas.historico_conversas_check1`, `public.historico_conversas.historico_conversas_check2`, `public.historico_conversas.historico_conversas_contact_id_fkey`, `public.historico_conversas.historico_conversas_pkey`, `public.historico_conversas.historico_conversas_situacao_check`, `public.historico_conversas.historico_conversas_whatsapp_group_id_fkey`, `public.mensagens_historico.mensagens_historico_arquivo_sha256_fkey`, `public.mensagens_historico.mensagens_historico_autor_check`, `public.mensagens_historico.mensagens_historico_carga_id_fkey`, `public.mensagens_historico.mensagens_historico_check`, `public.mensagens_historico.mensagens_historico_conversa_id_fkey`, `public.mensagens_historico.mensagens_historico_ordem_check`, `public.mensagens_historico.mensagens_historico_pkey`, `public.mensagens_historico.mensagens_historico_tipo_check`
- **functions** adicionado (10): `public.historico_arquivos_do_contato(p_contact_id uuid, p_antes_de timestamp with time zone, p_antes_id uuid, p_limite integer)`, `public.historico_buscar(p_termo text, p_tipo text, p_so_links boolean, p_desde timestamp with time zone, p_tags text[], p_limite integer)`, `public.historico_contar_arquivos(p_contact_id uuid)`, `public.historico_contato_nao_anonimiza()`, `public.historico_da_conversa(p_contact_id uuid, p_antes_de timestamp with time zone, p_antes_ordem integer, p_antes_id uuid, p_limite integer)`, `public.historico_distribui_ao_voltar()`, `public.historico_gravar_lote(p_carga uuid, p_arquivos jsonb, p_mensagens jsonb)`, `public.historico_ligar_conversas(p_carga uuid, p_conexao uuid, p_conversas jsonb)`, `public.historico_nao_se_apaga()`, `public.historico_pode_abrir_arquivo(p_caminho text)`
- **functions** alterado (10): `public.auto_assign_contact()`, `public.auto_assign_to_queue_agent()`, `public.get_profile_id_for_user(_user_id uuid)`, `public.get_visible_agent_ids(_user_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`, `public.is_privileged_contact_caller()`, `public.lgpd_purge_por_prazo(p_limit integer)`, `public.phone_variants(p_phone text)`, `public.queue_pick_agent(p_queue_id uuid, p_contact_id uuid)`
- **indexes** adicionado (14): `public.historico_arquivos_caminho_key`, `public.historico_arquivos_pkey`, `public.historico_cargas_pkey`, `public.historico_conversas_carga_idx`, `public.historico_conversas_contato_idx`, `public.historico_conversas_grupo_idx`, `public.historico_conversas_pkey`, `public.mensagens_historico_arquivo_idx`, `public.mensagens_historico_carga_idx`, `public.mensagens_historico_data_idx`, `public.mensagens_historico_linha_idx`, `public.mensagens_historico_pkey`, `public.mensagens_historico_texto_idx`, `public.mensagens_historico_tipo_idx`
- **lints** adicionado (4): `rls_no_policies:public.historico_arquivos`, `rls_no_policies:public.historico_cargas`, `rls_no_policies:public.historico_conversas`, `rls_no_policies:public.mensagens_historico`
- **migrations** adicionado (1): `20261230200000_historico_whaticket`
- **policies (RLS)** adicionado (1): `storage.objects.historico_whaticket_le_quem_ve_a_conversa`
- **tabelas** adicionado (4): `public.historico_arquivos`, `public.historico_cargas`, `public.historico_conversas`, `public.mensagens_historico`
- **triggers** adicionado (6): `public.contacts.contacts_historico_nao_anonimiza`, `public.historico_arquivos.historico_arquivos_protegida`, `public.historico_conversas.historico_conversas_protegida`, `public.mensagens_historico.mensagens_historico_protegida`, `public.mensagens_historico.mensagens_historico_sem_truncate`, `public.messages.historico_distribui_ao_voltar`

## 2026-12-30 21:11 UTC

- **functions** alterado (7): `public.get_profile_id_for_user(_user_id uuid)`, `public.get_visible_agent_ids(_user_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`, `public.is_privileged_contact_caller()`, `public.phone_variants(p_phone text)`, `public.queue_pick_agent(p_queue_id uuid, p_contact_id uuid)`

## 2026-12-29 22:11 UTC

- **functions** adicionado (2): `public.confere_endereco_de_anexo()`, `public.pasta_do_anexo(p_url text)`
- **functions** alterado (1): `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`
- **migrations** adicionado (1): `20261229111500_endereco_de_anexo_formato_exato`
- **triggers** adicionado (1): `public.messages.trg_confere_endereco_de_anexo`

## 2026-12-29 17:25 UTC

- **colunas** adicionado (2): `public.copilot_sessions.aberta_em`, `public.copilot_sessions.aberta_por`
- **functions** adicionado (5): `public.copilot_conversa_aberta(p_contact_id uuid)`, `public.copilot_sessao_segue_atendente()`, `public.copilot_sessions_protege_dono()`, `public.perfil_alteracao_pela_tabela()`, `public.perfil_mantem_campos_protegidos(p_role text, p_access_level text, p_permissions jsonb, p_is_active boolean)`
- **functions** alterado (12): `public.accept_department_invite(p_code text)`, `public.current_profile_id()`, `public.dashboard_leaderboard(p_period text, p_limit integer)`, `public.enqueue_copilot_tick_on_contact_message()`, `public.grant_agent_achievement(p_profile_id uuid, p_type text, p_name text, p_description text, p_xp_reward integer)`, `public.handle_conversation_closure_gamification()`, `public.is_admin(_user_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`, `public.ops_alert_check()`, `public.ops_health_snapshot()`, `public.register_agent_active_day(p_profile_id uuid, p_day date)`
- **migrations** adicionado (1): `20261229110000_lote_oito_consertos`
- **policies (RLS)** alterado (1): `public.profiles.Block sensitive field changes by non-admins`
- **triggers** adicionado (3): `public.contacts.copilot_sessao_segue_atendente_trig`, `public.copilot_sessions.copilot_sessions_protege_dono_trig`, `public.profiles.trg_perfil_alteracao_pela_tabela`

## 2026-12-29 16:50 UTC

- **functions** adicionado (1): `public.is_canonical_outbound_media_locator(p_path text)`
- **functions** alterado (3): `public.enqueue_outbound_message(p_contact_id uuid, p_client_message_id uuid, p_content text, p_message_type text, p_media_url text, p_reply_to_id uuid, p_whatsapp_connection_id uuid, p_caption text)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`
- **migrations** adicionado (2): `20261227060000_envio_aceita_anexo_de_nome_comum`, `20261227062000_midia_abre_pela_pasta_do_contato`
- **policies (RLS)** alterado (3): `storage.objects.Users can read assigned audio messages`, `storage.objects.Users can read assigned whatsapp media`, `storage.objects.whatsapp media readable via visible message`

## 2026-12-29 13:17 UTC

- **functions** alterado (5): `public.enqueue_outbound_message(p_contact_id uuid, p_client_message_id uuid, p_content text, p_message_type text, p_media_url text, p_reply_to_id uuid, p_whatsapp_connection_id uuid, p_caption text)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`, `public.resolve_outbound_whatsapp_connection(p_explicit_connection_id uuid, p_assigned_connection_id uuid)`, `public.user_has_permission(_user_id uuid, _permission_name text)`

## 2026-12-28 22:52 UTC

- **functions** alterado (1): `public.ingest_inbound_message(p_connection_id uuid, p_phone text, p_push_name text, p_content text, p_message_type text, p_media_url text, p_external_id text, p_created_at timestamp with time zone)`

## 2026-12-27 22:32 UTC

- **functions** alterado (12): `public.apply_chatbot_engine_cron()`, `public.current_profile_id()`, `public.enqueue_outbound_message(p_contact_id uuid, p_client_message_id uuid, p_content text, p_message_type text, p_media_url text, p_reply_to_id uuid, p_whatsapp_connection_id uuid, p_caption text)`, `public.get_department_whatsapp_mode(p_department_id uuid)`, `public.get_profile_id_for_user(_user_id uuid)`, `public.get_profile_role_for_check(p_user_id uuid)`, `public.get_visible_agent_ids(_user_id uuid)`, `public.hold_conversation(p_contact_id uuid, p_minutes integer)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_privileged_contact_caller()`, `public.messages_pausa_bot_quando_humano_responde()`, `public.transfer_team_conversation_department(p_conversation_id uuid, p_to_department_id uuid)`

## 2026-12-27 07:17 UTC

- **functions** alterado (4): `public.conversation_closure_day(p_created_at timestamp with time zone)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.register_conversation_ownership(p_contact_id uuid, p_connection_id uuid, p_minutes integer)`, `public.tarefas_meu_colaborador_id()`
- **lints** adicionado (3): `policy_auth_fn_not_wrapped:public.tarefa_times_dp.tarefa_times_dp_admin_apagar`, `policy_auth_fn_not_wrapped:public.tarefa_times_dp.tarefa_times_dp_admin_atualizar`, `policy_auth_fn_not_wrapped:public.tarefa_times_dp.tarefa_times_dp_admin_inserir`
- **migrations** adicionado (3): `20261225210000_declara_automation_executions_e_tarefa_times_dp`, `20261227050000_tarefa_times_dp_escrita_admin`, `20261227051000_corrige_comment_tarefa_times_dp`
- **policies (RLS)** adicionado (3): `public.tarefa_times_dp.tarefa_times_dp_admin_apagar`, `public.tarefa_times_dp.tarefa_times_dp_admin_atualizar`, `public.tarefa_times_dp.tarefa_times_dp_admin_inserir`
- **tabelas** alterado (2): `public.automation_executions`, `public.tarefa_times_dp`
- **views** alterado (1): `public.pode_fechar_sinais_pendentes`

## 2026-12-27 05:14 UTC

- **functions** alterado (5): `public.is_admin_or_supervisor(_user_id uuid)`, `public.run_automations(p_event text, p_contact_id uuid, p_content text, p_event_key text, p_connection_id uuid, p_agent_id uuid)`, `public.tarefas_aplicar_colaborador(p_tipo text, p_dados jsonb)`, `public.tarefas_meu_colaborador_id()`, `public.trigger_csat_dispatch()`

## 2026-12-25 18:09 UTC

- **functions** alterado (1): `public.trigger_talkx_engine_tick()`

## 2026-12-25 16:53 UTC

- **functions** alterado (2): `public.purge_talkx_expired_data(p_limit integer)`, `public.trigger_talkx_engine_tick()`
- **migrations** adicionado (1): `20261225200000_pausa_rotinas_de_expurgo`

## 2026-12-25 14:35 UTC

- **functions** alterado (2): `public.sla_monitor_check()`, `public.zapp_publicar_sinalizou_fechamento()`
- **migrations** adicionado (1): `20261221200000_integ_zapp_sinalizou_fechamento_sem_singu_contato`

## 2026-12-24 23:28 UTC

- **colunas** adicionado (12): `public.ai_suggestion_outcomes.capability`, `public.ai_suggestion_outcomes.contact_id`, `public.ai_suggestion_outcomes.created_at`, `public.ai_suggestion_outcomes.created_by`, `public.ai_suggestion_outcomes.discard_reason`, `public.ai_suggestion_outcomes.event`, `public.ai_suggestion_outcomes.id`, `public.ai_suggestion_outcomes.latency_ms`, `public.ai_suggestion_outcomes.request_id`, `public.ai_suggestion_outcomes.suggestion_count`, `public.ai_suggestion_outcomes.suggestion_index`, `public.ai_suggestion_outcomes.suggestion_type`
- **constraints** adicionado (10): `public.ai_suggestion_outcomes.ai_suggestion_outcomes_created_by_fkey`, `public.ai_suggestion_outcomes.ai_suggestion_outcomes_discard_reason_check`, `public.ai_suggestion_outcomes.ai_suggestion_outcomes_event_check`, `public.ai_suggestion_outcomes.ai_suggestion_outcomes_event_shape_check`, `public.ai_suggestion_outcomes.ai_suggestion_outcomes_latency_check`, `public.ai_suggestion_outcomes.ai_suggestion_outcomes_pkey`, `public.ai_suggestion_outcomes.ai_suggestion_outcomes_request_id_check`, `public.ai_suggestion_outcomes.ai_suggestion_outcomes_suggestion_count_check`, `public.ai_suggestion_outcomes.ai_suggestion_outcomes_suggestion_index_check`, `public.ai_suggestion_outcomes.ai_suggestion_outcomes_suggestion_type_check`
- **functions** adicionado (1): `public.ai_utility_health(p_window_hours integer)`
- **functions** alterado (1): `public.is_admin_or_supervisor(_user_id uuid)`
- **indexes** adicionado (2): `public.ai_suggestion_outcomes_created_at_idx`, `public.ai_suggestion_outcomes_pkey`
- **lints** adicionado (1): `fk_without_index:public.ai_suggestion_outcomes.ai_suggestion_outcomes_created_by_fkey`
- **migrations** adicionado (1): `20261222030000_ia060_utilidade_da_ia`
- **policies (RLS)** adicionado (1): `public.ai_suggestion_outcomes.ai_suggestion_outcomes_insert_own`
- **tabelas** adicionado (1): `public.ai_suggestion_outcomes`

## 2026-12-24 18:50 UTC

- **constraints** alterado (11): `public.department_audit_logs.department_audit_logs_action_check`, `public.department_invitations.department_invitations_status_check`, `public.department_invitations.department_invitations_use_count_within_max`, `public.regras_tarefa.regras_tarefa_condicao_valida`, `public.regras_tarefa.regras_tarefa_responsavel_valido`, `public.scheduled_messages.scheduled_messages_message_type_valid_check`, `public.scheduled_messages.scheduled_messages_status_valid_check`, `public.tarefa_anexos.tarefa_anexos_arquivo_check`, `public.tarefas.tarefas_prazo_finito`, `public.voice_command_logs.voice_command_logs_response_length_check`, `public.voice_command_logs.voice_command_logs_transcript_length_check`
- **functions** alterado (13): `public.check_sla_violations()`, `public.eventos_publicar(p_tipo text, p_origem text, p_dados jsonb, p_ids jsonb, p_chave_unica text, p_versao integer)`, `public.eventos_reenviar_janela(p_destino text, p_de timestamp with time zone, p_ate timestamp with time zone)`, `public.eventos_reservar_lote(p_limite integer)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`, `public.record_sla_alert(p_contact_id uuid, p_alert_type text, p_severity text)`, `public.record_sla_resolution_outcome(p_contact_id uuid, p_resolved_at timestamp with time zone)`, `public.sla_violation_upsert(p_contact_id uuid, p_queue_id uuid, p_assigned_to uuid, p_tipo text, p_faixa integer, p_target integer, p_elapsed integer)`, `public.tarefas_aplicar_carteira(p_evento_id uuid, p_dados jsonb)`, `public.tarefas_fechar_papeis_preenchidos(p_tipo text)`, `public.tarefas_processar_evento(p_evento_id uuid, p_tipo text, p_origem text, p_dados jsonb)`, `public.tarefas_rodizio_escolher(p_chave text, p_membros uuid[], p_criterio text, p_quadro_id uuid, p_time_id text)`
- **lints** removido (2): `view_security_definer:public.evento_fila_saude`, `view_security_definer:public.pode_fechar_sinais_pendentes`
- **migrations** adicionado (4): `20261219336000_record_sla_alert_fecha_warning_obsoleto`, `20261221150000_valida_constraints_not_valid`, `20261221160000_declara_deny_all_intencional`, `20261221170000_views_evento_fila_saude_pode_fechar_security_invoker`
- **tabelas** alterado (10): `public.evento_destinos`, `public.evento_inbox`, `public.evento_publicacao_falha`, `public.outbox`, `public.outbox_entregas`, `public.pode_fechar_sinais`, `public.tarefa_carteira`, `public.tarefa_inbox`, `public.tarefa_papeis_vagos`, `public.tarefa_rodizio_posicao`
- **views** alterado (2): `public.evento_fila_saude`, `public.pode_fechar_sinais_pendentes`

## 2026-12-24 14:38 UTC

- **functions** alterado (5): `public.check_sla_alert_events()`, `public.check_sla_violations()`, `public.record_sla_resolution_outcome(p_contact_id uuid, p_resolved_at timestamp with time zone)`, `public.resolve_applicable_first_response_minutes(p_contact_id uuid)`, `public.sla_violation_upsert(p_contact_id uuid, p_queue_id uuid, p_assigned_to uuid, p_tipo text, p_faixa integer, p_target integer, p_elapsed integer)`
- **migrations** adicionado (1): `20261219326000_rpc_sla_sem_execute_para_authenticated`

## 2026-12-24 13:49 UTC

- **functions** alterado (2): `public.record_sla_resolution_outcome(p_contact_id uuid, p_resolved_at timestamp with time zone)`, `public.register_first_response_internal(p_contact_id uuid, p_responded_at timestamp with time zone, p_before_created_at timestamp with time zone)`
- **migrations** adicionado (1): `20261219316000_sla_ciclo_unico_por_conversa`

## 2026-12-24 13:12 UTC

- **functions** alterado (1): `public.trg_sla_desfecho_resolucao()`
- **migrations** adicionado (1): `20261219306000_sla_reabertura_simetrica`

## 2026-12-24 11:39 UTC

- **functions** alterado (5): `public.is_admin_or_supervisor(_user_id uuid)`, `public.reassign_absent_agents(inactive_minutes integer)`, `public.reassign_overloaded_agents()`, `public.run_queue_rebalance()`, `public.run_queue_rebalance_tick()`
- **migrations** adicionado (1): `20261219286000_rebalance_fila_guarda_sem_substituto`

## 2026-12-22 14:13 UTC

- **functions** alterado (1): `public.is_admin_or_supervisor(_user_id uuid)`

## 2026-12-22 04:40 UTC

- **functions** alterado (6): `public.evento_inbox_efeito_pedido_formalizado()`, `public.eventos_aplicar_efeito_pedido_formalizado(p_tipo text, p_ids jsonb, p_dados jsonb)`, `public.eventos_publicar(p_tipo text, p_origem text, p_dados jsonb, p_ids jsonb, p_chave_unica text, p_versao integer)`, `public.record_talkx_conversion(p_campaign_id uuid, p_external_ref text, p_value numeric, p_source text, p_currency text, p_link_id uuid, p_recipient_id uuid, p_occurred_at timestamp with time zone, p_attribution jsonb)`, `public.talkx_contato_do_singu(p_singu_contato_id text, p_singu_empresa_id text)`, `public.talkx_registrar_venda_pedido(p_pedido_id text, p_contato_singu text, p_empresa_singu text, p_ocorrido_em timestamp with time zone, p_valor numeric, p_fonte text, p_dados jsonb)`

## 2026-12-21 21:48 UTC

- **colunas** adicionado (14): `public.talkx_compra_evento.atualizado_em`, `public.talkx_compra_evento.campaign_id`, `public.talkx_compra_evento.champions_pedido_id`, `public.talkx_compra_evento.conversion_id`, `public.talkx_compra_evento.criado_em`, `public.talkx_compra_evento.evento_id`, `public.talkx_compra_evento.formalizado_em`, `public.talkx_compra_evento.motivo`, `public.talkx_compra_evento.recipient_id`, `public.talkx_compra_evento.singu_contato_id`, `public.talkx_compra_evento.singu_empresa_id`, `public.talkx_compra_evento.status`, `public.talkx_compra_evento.valor`, `public.talkx_compra_evento.zapp_contact_id`
- **constraints** adicionado (5): `public.talkx_compra_evento.talkx_compra_evento_campaign_id_fkey`, `public.talkx_compra_evento.talkx_compra_evento_pkey`, `public.talkx_compra_evento.talkx_compra_evento_recipient_id_fkey`, `public.talkx_compra_evento.talkx_compra_evento_status_check`, `public.talkx_compra_evento.talkx_compra_evento_zapp_contact_id_fkey`
- **functions** adicionado (5): `public.evento_inbox_efeito_pedido_formalizado()`, `public.eventos_aplicar_efeito_pedido_formalizado(p_tipo text, p_ids jsonb, p_dados jsonb)`, `public.eventos_reaplicar_pedidos(p_limite integer)`, `public.talkx_contato_do_singu(p_singu_contato_id text, p_singu_empresa_id text)`, `public.talkx_registrar_venda_pedido(p_pedido_id text, p_contato_singu text, p_empresa_singu text, p_ocorrido_em timestamp with time zone, p_valor numeric, p_fonte text, p_dados jsonb)`
- **functions** alterado (1): `public.record_talkx_conversion(p_campaign_id uuid, p_external_ref text, p_value numeric, p_source text, p_currency text, p_link_id uuid, p_recipient_id uuid, p_occurred_at timestamp with time zone, p_attribution jsonb)`
- **indexes** adicionado (3): `public.talkx_compra_evento_contato_idx`, `public.talkx_compra_evento_pkey`, `public.talkx_compra_evento_status_idx`
- **lints** adicionado (3): `fk_without_index:public.talkx_compra_evento.talkx_compra_evento_campaign_id_fkey`, `fk_without_index:public.talkx_compra_evento.talkx_compra_evento_recipient_id_fkey`, `rls_no_policies:public.talkx_compra_evento`
- **migrations** adicionado (1): `20261221120000_integ_pedido_formalizado_atribui_conversao_talkx`
- **tabelas** adicionado (1): `public.talkx_compra_evento`
- **triggers** adicionado (1): `public.evento_inbox.evento_inbox_pedido_formalizado`

## 2026-12-21 17:48 UTC

- **functions** alterado (1): `public.talkx_recompute_purchase_metrics(p_limit integer)`
- **migrations** adicionado (1): `20261221130000_x040_religa_job_recompute_purchase_metrics`

## 2026-12-21 14:43 UTC

- **functions** alterado (4): `public.check_sla_violations()`, `public.resolve_applicable_first_response_minutes(p_contact_id uuid)`, `public.resolve_applicable_resolution_minutes(p_contact_id uuid)`, `public.sla_violation_upsert(p_contact_id uuid, p_queue_id uuid, p_assigned_to uuid, p_tipo text, p_faixa integer, p_target integer, p_elapsed integer)`
- **migrations** adicionado (1): `20261219296000_sla_violations_ciclo_vigente`

## 2026-12-21 13:42 UTC

- **functions** alterado (7): `public.can_edit_contact(p_assigned_to uuid, p_queue_id uuid)`, `public.can_edit_contact(p_assigned_to uuid, p_queue_id uuid, p_visible_agent_ids uuid[], p_profile_id uuid, p_is_admin boolean)`, `public.get_profile_id_for_user(_user_id uuid)`, `public.get_visible_agent_ids(_user_id uuid)`, `public.inbox_unread_total()`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`
- **migrations** adicionado (1): `20261219276000_inbox_unread_total_contexto_unico`

## 2026-12-21 12:38 UTC

- **indexes** adicionado (1): `public.idx_ai_jobs_lease_reaper`
- **migrations** adicionado (1): `20261219266000_indice_reaper_lease_ai_jobs`

## 2026-12-21 02:17 UTC

- **functions** alterado (5): `public.add_department_member(p_department_id uuid, p_profile_id uuid)`, `public.delete_department_invite(p_invite_id uuid)`, `public.remove_department_member(p_department_id uuid, p_profile_id uuid)`, `public.tarefas_admin_config_listar()`, `public.tarefas_admin_config_salvar(p_itens jsonb)`

## 2026-12-21 00:36 UTC

- **functions** alterado (1): `public.is_admin_or_supervisor(_user_id uuid)`
- **lints** adicionado (7): `policy_auth_fn_not_wrapped:public.external_channel_routing.external_channel_routing_admin_insert`, `policy_auth_fn_not_wrapped:public.external_channel_routing.external_channel_routing_admin_read`, `policy_auth_fn_not_wrapped:public.external_channel_routing.external_channel_routing_admin_update`, `policy_auth_fn_not_wrapped:public.external_collaborators.external_collaborators_admin_read`, `policy_auth_fn_not_wrapped:public.external_groups.external_groups_admin_insert`, `policy_auth_fn_not_wrapped:public.external_groups.external_groups_admin_read`, `policy_auth_fn_not_wrapped:public.external_groups.external_groups_admin_update`
- **lints** removido (3): `policy_auth_fn_not_wrapped:public.external_channel_routing.external_channel_routing_admin_all`, `policy_auth_fn_not_wrapped:public.external_collaborators.external_collaborators_admin_all`, `policy_auth_fn_not_wrapped:public.external_groups.external_groups_admin_all`
- **migrations** adicionado (2): `20261219246000_declara_queue_alert_dismissals`, `20261219256000_realinha_rls_external_admin`
- **policies (RLS)** adicionado (7): `public.external_channel_routing.external_channel_routing_admin_insert`, `public.external_channel_routing.external_channel_routing_admin_read`, `public.external_channel_routing.external_channel_routing_admin_update`, `public.external_collaborators.external_collaborators_admin_read`, `public.external_groups.external_groups_admin_insert`, `public.external_groups.external_groups_admin_read`, `public.external_groups.external_groups_admin_update`
- **policies (RLS)** removido (3): `public.external_channel_routing.external_channel_routing_admin_all`, `public.external_collaborators.external_collaborators_admin_all`, `public.external_groups.external_groups_admin_all`

## 2026-12-20 17:16 UTC

- **functions** alterado (1): `public.talkx_campaign_reply_stats(p_campaign_id uuid)`

## 2026-12-20 15:10 UTC

- **functions** adicionado (2): `public.tarefas_admin_config_listar()`, `public.tarefas_admin_config_salvar(p_itens jsonb)`
- **functions** alterado (2): `public.is_admin(_user_id uuid)`, `public.tarefas_meu_colaborador_id()`
- **migrations** adicionado (1): `20261219236000_tarefas_config_admin`

## 2026-12-20 14:16 UTC

- **functions** adicionado (10): `public.tarefas_modelo_aviso_aprovar(p_id uuid, p_aprovar boolean)`, `public.tarefas_modelo_aviso_ligar(p_id uuid, p_ativo boolean)`, `public.tarefas_modelo_aviso_salvar(p_modelo jsonb)`, `public.tarefas_pode_aprovar_aviso()`, `public.tarefas_pode_configurar(p_time_id text)`, `public.tarefas_pode_configurar_algum()`, `public.tarefas_regra_remover(p_id uuid, p_apagar boolean)`, `public.tarefas_regra_salvar(p_regra jsonb)`, `public.tarefas_robo_ligar(p_id uuid, p_ativo boolean)`, `public.tarefas_robo_salvar(p_robo jsonb)`
- **functions** alterado (5): `public.tarefas_condicao_valida(p_cond jsonb, p_nivel integer)`, `public.tarefas_config(p_chave text, p_padrao jsonb)`, `public.tarefas_meu_colaborador_id()`, `public.tarefas_responsavel_valido(p_resp jsonb)`, `public.tarefas_robo_acao_valida(a jsonb)`
- **migrations** adicionado (1): `20261219226000_promo_tarefas_rpcs_de_tela`

## 2026-12-20 08:14 UTC

- **colunas** adicionado (10): `public.crm_sync_outbox.cadastro_waits`, `public.v_crm_outbox_cadastro_pendente.attempt_count`, `public.v_crm_outbox_cadastro_pendente.available_at`, `public.v_crm_outbox_cadastro_pendente.cadastro_waits`, `public.v_crm_outbox_cadastro_pendente.created_at`, `public.v_crm_outbox_cadastro_pendente.id`, `public.v_crm_outbox_cadastro_pendente.last_error_code`, `public.v_crm_outbox_cadastro_pendente.normalized_phone`, `public.v_crm_outbox_cadastro_pendente.status`, `public.v_crm_outbox_cadastro_pendente.updated_at`
- **constraints** adicionado (1): `public.crm_sync_outbox.crm_sync_outbox_cadastro_waits_check`
- **functions** adicionado (5): `public.evento_inbox_efeito_colaborador()`, `public.eventos_aplicar_efeito_colaborador(p_tipo text, p_ids jsonb, p_dados jsonb)`, `public.eventos_reaplicar_colaboradores(p_limite integer)`, `public.external_sync_colaborador(p_dp_colaborador_id text, p_email text, p_full_name text, p_phone_e164 text, p_active boolean)`, `public.requeue_crm_sync_outbox(p_status text, p_error_code text, p_limit integer)`
- **functions** alterado (1): `public.fail_crm_sync_outbox(p_id uuid, p_lease_token uuid, p_error_code text)`
- **migrations** adicionado (5): `20261218090000_crm_outbox_cadastro_pendente`, `20261219120000_ct086_desliga_expurgo_lixeira_contatos`, `20261219130000_cliente_respondeu_outbox_v1`, `20261219140000_cliente_respondeu_cadastra_destino`, `20261219160300_eventos_inbox_colaborador`
- **triggers** adicionado (1): `public.evento_inbox.evento_inbox_colaborador`
- **views** adicionado (1): `public.v_crm_outbox_cadastro_pendente`

## 2026-12-18 23:10 UTC

- **functions** alterado (2): `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`, `public.talkx_audience_query(p_rules jsonb, p_contact_ids uuid[], p_respect_suppression boolean)`

## 2026-12-16 15:11 UTC

- **colunas** adicionado (1): `public.contacts.zapp_ultimo_sinal_em`
- **colunas** alterado (1): `public.evento_destinos.url`
- **functions** adicionado (2): `public.zapp_limpar_sinal_ao_reabrir()`, `public.zapp_publicar_sinalizou_fechamento()`
- **functions** alterado (1): `public.eventos_publicar(p_tipo text, p_origem text, p_dados jsonb, p_ids jsonb, p_chave_unica text, p_versao integer)`
- **migrations** adicionado (2): `20261219195000_integ_zapp_publica_sinalizou_fechamento`, `20261219196000_integ_zapp_destinos_barramento`
- **triggers** adicionado (2): `public.contacts.trg_zapp_limpa_sinal_ao_reabrir`, `public.contacts.trg_zapp_publica_sinalizou_fechamento`
- **vault secrets (nomes)** adicionado (2): `promo_eventos_cron_secret`, `promo_eventos_despachante_url`

## 2026-12-16 14:13 UTC

- **colunas** adicionado (316): `public.acesso_papeis.ativo`, `public.acesso_papeis.atualizado_em`, `public.acesso_papeis.colaborador_id`, `public.acesso_papeis.desde`, `public.acesso_papeis.id`, `public.acesso_papeis.origem_evento_id`, `public.acesso_papeis.papel`, `public.acesso_papeis.sistema`, `public.acesso_papeis.valido_ate`, `public.acesso_usuario.ativo`, `public.acesso_usuario.atualizado_em`, `public.acesso_usuario.auth_user_id`, `public.acesso_usuario.cargo_id`, `public.acesso_usuario.chefe_id`, `public.acesso_usuario.colaborador_id`, `public.acesso_usuario.departamento_id`, `public.acesso_usuario.dp_atualizado_em`, `public.acesso_usuario.email`, `public.acesso_usuario.situacao`, `public.acesso_usuario.valido_ate`, `public.evento_destinos.ativo`, `public.evento_destinos.criado_em`, `public.evento_destinos.max_tentativas`, `public.evento_destinos.nome`, `public.evento_destinos.nome_chave`, `public.evento_destinos.segredo_env`, `public.evento_destinos.tipos`, `public.evento_destinos.url`, `public.evento_fila_saude.ativo`, `public.evento_fila_saude.com_erro`, `public.evento_fila_saude.destino`, `public.evento_fila_saude.idade_minutos`, `public.evento_fila_saude.mortos`, `public.evento_fila_saude.pendentes`, `public.evento_fila_saude.sem_destino`, `public.evento_inbox.dados`, `public.evento_inbox.evento_id`, `public.evento_inbox.ids`, `public.evento_inbox.ocorrido_em`, `public.evento_inbox.origem` … (+276)
- **constraints** adicionado (112): `public.acesso_papeis.acesso_papeis_colaborador_id_sistema_papel_key`, `public.acesso_papeis.acesso_papeis_papel_check`, `public.acesso_papeis.acesso_papeis_pkey`, `public.acesso_usuario.acesso_usuario_auth_user_id_key`, `public.acesso_usuario.acesso_usuario_pkey`, `public.evento_destinos.evento_destinos_max_tentativas_check`, `public.evento_destinos.evento_destinos_nome_chave_check`, `public.evento_destinos.evento_destinos_pkey`, `public.evento_destinos.evento_destinos_segredo_env_check`, `public.evento_destinos.evento_destinos_url_check`, `public.evento_inbox.evento_inbox_pkey`, `public.evento_publicacao_falha.evento_publicacao_falha_pkey`, `public.outbox.outbox_dados_check`, `public.outbox.outbox_ids_check`, `public.outbox.outbox_pkey`, `public.outbox.outbox_tipo_check`, `public.outbox_entregas.outbox_entregas_destino_fkey`, `public.outbox_entregas.outbox_entregas_evento_id_fkey`, `public.outbox_entregas.outbox_entregas_pkey`, `public.outbox_entregas.outbox_entregas_status_check`, `public.pode_fechar_sinais.pode_fechar_sinais_external_id_key`, `public.pode_fechar_sinais.pode_fechar_sinais_pkey`, `public.pode_fechar_sinais.pode_fechar_sinais_status_check`, `public.regras_tarefa.regras_tarefa_check`, `public.regras_tarefa.regras_tarefa_check1`, `public.regras_tarefa.regras_tarefa_checklist_modelo_check`, `public.regras_tarefa.regras_tarefa_coluna_id_fkey`, `public.regras_tarefa.regras_tarefa_conclusao_check`, `public.regras_tarefa.regras_tarefa_condicao_valida`, `public.regras_tarefa.regras_tarefa_pkey`, `public.regras_tarefa.regras_tarefa_prioridade_check`, `public.regras_tarefa.regras_tarefa_quadro_id_fkey`, `public.regras_tarefa.regras_tarefa_responsavel_valido`, `public.regras_tarefa.regras_tarefa_sla_horas_uteis_check`, `public.tarefa_anexos.tarefa_anexos_arquivo_check`, `public.tarefa_anexos.tarefa_anexos_pkey`, `public.tarefa_anexos.tarefa_anexos_tarefa_id_fkey`, `public.tarefa_carteira.tarefa_carteira_pkey`, `public.tarefa_checklist.tarefa_checklist_pkey`, `public.tarefa_checklist.tarefa_checklist_tarefa_id_fkey` … (+72)
- **functions** adicionado (67): `public.eventos_finalizar(p_evento_id uuid, p_destino text, p_ok boolean, p_erro text)`, `public.eventos_publicar(p_tipo text, p_origem text, p_dados jsonb, p_ids jsonb, p_chave_unica text, p_versao integer)`, `public.eventos_receber(p_evento_id uuid, p_tipo text, p_origem text, p_ocorrido_em timestamp with time zone, p_ids jsonb, p_dados jsonb)`, `public.eventos_reenfileirar(p_evento_id uuid, p_destino text)`, `public.eventos_reenviar_janela(p_destino text, p_de timestamp with time zone, p_ate timestamp with time zone)`, `public.eventos_reprocessar_entrada(p_evento_id uuid)`, `public.eventos_republicar_sem_destino(p_tipo text, p_limite integer)`, `public.eventos_reservar_lote(p_limite integer)`, `public.promo_tarefas_agenda_saude()`, `public.tarefas_abrir_papel_vago(p_papel text, p_escopo text, p_sistema_papel text, p_sistema text, p_time_id text, p_evento_id uuid)`, `public.tarefas_ajustar_para_janela(p_instante timestamp with time zone, p_feriados date[], p_abre time without time zone, p_fecha time without time zone, p_fuso text)`, `public.tarefas_andar_dias_uteis(p_dia date, p_n integer, p_sentido integer, p_feriados date[])`, `public.tarefas_antes_de_gravar()`, `public.tarefas_api_atualizar(p_tarefa_id uuid, p_versao bigint, p_patch jsonb, p_autor_id uuid)`, `public.tarefas_api_listar(p_responsavel_id uuid, p_desde_seq bigint)`, `public.tarefas_aplicar_acesso(p_tipo text, p_evento_id uuid, p_dados jsonb)`, `public.tarefas_aplicar_carteira(p_evento_id uuid, p_dados jsonb)`, `public.tarefas_aplicar_colaborador(p_tipo text, p_dados jsonb)`, `public.tarefas_avaliar_condicao(p_condicao jsonb, p_dados jsonb)`, `public.tarefas_avaliar_folha(c jsonb, p_dados jsonb)`, `public.tarefas_condicao_data(p_valor jsonb)`, `public.tarefas_condicao_valida(p_cond jsonb, p_nivel integer)`, `public.tarefas_conferir_checklist()`, `public.tarefas_conferir_coluna()`, `public.tarefas_conferir_fechamento()`, `public.tarefas_config(p_chave text, p_padrao jsonb)`, `public.tarefas_cronometro(p_tarefa_id uuid, p_acao text, p_minutos integer)`, `public.tarefas_dia_util(p_data date, p_feriados date[])`, `public.tarefas_dias_uteis_entre(p_a date, p_b date, p_feriados date[])`, `public.tarefas_disponivel(p_colaborador_id uuid)`, `public.tarefas_eh_dia_util(p_data date)`, `public.tarefas_fechar_papeis_preenchidos(p_tipo text)`, `public.tarefas_feriados_do_espelho(p_uf text, p_cidade text)`, `public.tarefas_horas_uteis_entre(p_inicio timestamp with time zone, p_fim timestamp with time zone)`, `public.tarefas_meu_colaborador_id()`, `public.tarefas_ocupantes(p_papel text, p_departamento text, p_sistema text)`, `public.tarefas_origem(p_regra_id uuid, p_criado_por_id uuid, p_responsavel_id uuid)`, `public.tarefas_pode(p_acao text, p_responsavel_id uuid, p_criado_por_id uuid, p_time_id text)`, `public.tarefas_pode_mudar_prazo(p_responsavel_id uuid, p_criado_por_id uuid)`, `public.tarefas_pode_na_tarefa(p_acao text, p_tarefa_id uuid)` … (+27)
- **functions** alterado (2): `public.admin_cron_jobs_permitidos()`, `public.admin_list_cron_jobs()`
- **indexes** adicionado (77): `public.acesso_papeis_colaborador_id_sistema_papel_key`, `public.acesso_papeis_papel_idx`, `public.acesso_papeis_pkey`, `public.acesso_usuario_auth_user_id_key`, `public.acesso_usuario_chefe_idx`, `public.acesso_usuario_departamento_idx`, `public.acesso_usuario_pkey`, `public.evento_destinos_pkey`, `public.evento_inbox_pkey`, `public.evento_inbox_tipo_idx`, `public.evento_publicacao_falha_aberta_idx`, `public.evento_publicacao_falha_pkey`, `public.evento_publicacao_falha_vez_idx`, `public.outbox_entregas_pkey`, `public.outbox_entregas_vez_idx`, `public.outbox_pkey`, `public.outbox_tipo_chave_idx`, `public.outbox_tipo_idx`, `public.pode_fechar_sinais_external_id_key`, `public.pode_fechar_sinais_pendentes_idx`, `public.pode_fechar_sinais_pkey`, `public.regras_tarefa_coluna_id_idx`, `public.regras_tarefa_conclusao_idx`, `public.regras_tarefa_evento_idx`, `public.regras_tarefa_pkey`, `public.regras_tarefa_quadro_id_idx`, `public.tarefa_anexos_pkey`, `public.tarefa_anexos_tarefa_idx`, `public.tarefa_carteira_pkey`, `public.tarefa_checklist_pkey`, `public.tarefa_checklist_tarefa_idx`, `public.tarefa_colunas_pkey`, `public.tarefa_colunas_quadro_idx`, `public.tarefa_comentarios_pkey`, `public.tarefa_comentarios_tarefa_idx`, `public.tarefa_config_pkey`, `public.tarefa_eventos_pkey`, `public.tarefa_eventos_tarefa_idx`, `public.tarefa_feriados_data_ativos_idx`, `public.tarefa_feriados_dp_feriado_id_uk` … (+37)
- **lints** adicionado (15): `fk_without_index:public.outbox_entregas.outbox_entregas_destino_fkey`, `policy_auth_fn_not_wrapped:public.acesso_usuario.acesso_usuario_ler_proprio`, `realtime_replica_identity:public.tarefas`, `rls_no_policies:public.evento_destinos`, `rls_no_policies:public.evento_inbox`, `rls_no_policies:public.evento_publicacao_falha`, `rls_no_policies:public.outbox`, `rls_no_policies:public.outbox_entregas`, `rls_no_policies:public.pode_fechar_sinais`, `rls_no_policies:public.tarefa_carteira`, `rls_no_policies:public.tarefa_inbox`, `rls_no_policies:public.tarefa_papeis_vagos`, `rls_no_policies:public.tarefa_rodizio_posicao`, `view_security_definer:public.evento_fila_saude`, `view_security_definer:public.pode_fechar_sinais_pendentes`
- **migrations** adicionado (4): `20261219150000_promo_tarefas_agendado`, `20261219160000_promo_eventos`, `20261219160100_promo_eventos_despachante_cron`, `20261219160200_pode_fechar_sinais`
- **policies (RLS)** adicionado (27): `public.acesso_papeis.acesso_papeis_ler_proprio`, `public.acesso_usuario.acesso_usuario_ler_proprio`, `public.regras_tarefa.regras_tarefa_ler`, `public.tarefa_anexos.tarefa_anexos_criar`, `public.tarefa_anexos.tarefa_anexos_ler`, `public.tarefa_checklist.tarefa_checklist_criar`, `public.tarefa_checklist.tarefa_checklist_editar`, `public.tarefa_checklist.tarefa_checklist_ler`, `public.tarefa_colunas.tarefa_colunas_ler`, `public.tarefa_comentarios.tarefa_comentarios_criar`, `public.tarefa_comentarios.tarefa_comentarios_ler`, `public.tarefa_config.tarefa_config_ler`, `public.tarefa_eventos.tarefa_eventos_ler`, `public.tarefa_feriados.tarefa_feriados_ler`, `public.tarefa_modelos_aviso.tarefa_modelos_aviso_ler`, `public.tarefa_motivos_cancelamento.tarefa_motivos_cancelamento_ler`, `public.tarefa_quadros.tarefa_quadros_ler`, `public.tarefa_robo_execucoes.tarefa_robo_execucoes_ler`, `public.tarefa_robo_passos.tarefa_robo_passos_ler`, `public.tarefa_robo_versoes.tarefa_robo_versoes_ler`, `public.tarefa_robos.tarefa_robos_ler`, `public.tarefa_times_dp.tarefa_times_dp_ler`, `public.tarefas.tarefas_criar`, `public.tarefas.tarefas_editar`, `public.tarefas.tarefas_ler`, `storage.objects.tarefas_anexos_enviar`, `storage.objects.tarefas_anexos_ler`
- **realtime** adicionado (1): `supabase_realtime:public.tarefas`
- **tabelas** adicionado (29): `public.acesso_papeis`, `public.acesso_usuario`, `public.evento_destinos`, `public.evento_inbox`, `public.evento_publicacao_falha`, `public.outbox`, `public.outbox_entregas`, `public.pode_fechar_sinais`, `public.regras_tarefa`, `public.tarefa_anexos`, `public.tarefa_carteira`, `public.tarefa_checklist`, `public.tarefa_colunas`, `public.tarefa_comentarios`, `public.tarefa_config`, `public.tarefa_eventos`, `public.tarefa_feriados`, `public.tarefa_inbox`, `public.tarefa_modelos_aviso`, `public.tarefa_motivos_cancelamento`, `public.tarefa_papeis_vagos`, `public.tarefa_quadros`, `public.tarefa_robo_execucoes`, `public.tarefa_robo_passos`, `public.tarefa_robo_versoes`, `public.tarefa_robos`, `public.tarefa_rodizio_posicao`, `public.tarefa_times_dp`, `public.tarefas`
- **triggers** adicionado (9): `public.tarefa_comentarios.tarefas_robos_disparar_comentario`, `public.tarefa_robos.tarefas_robo_antes_de_gravar`, `public.tarefa_robos.tarefas_robo_guardar_versao`, `public.tarefas.tarefas_antes_de_gravar`, `public.tarefas.tarefas_conferir_checklist`, `public.tarefas.tarefas_conferir_coluna`, `public.tarefas.tarefas_conferir_fechamento`, `public.tarefas.tarefas_registrar_evento`, `public.tarefas.tarefas_robos_disparar`
- **views** adicionado (2): `public.evento_fila_saude`, `public.pode_fechar_sinais_pendentes`

## 2026-12-16 13:18 UTC

- **colunas** adicionado (11): `public.external_project_keys.active`, `public.external_project_keys.api_key_hash`, `public.external_project_keys.created_at`, `public.external_project_keys.note`, `public.external_project_keys.project`, `public.external_project_keys.updated_at`, `public.external_projects.ativo`, `public.external_projects.created_at`, `public.external_projects.nome`, `public.external_projects.slug`, `public.external_projects.updated_at`
- **constraints** adicionado (8): `public.external_channel_routing.external_channel_routing_project_fk`, `public.external_groups.external_groups_project_fk`, `public.external_message_log.external_message_log_project_fk`, `public.external_project_keys.external_project_keys_api_key_hash_check`, `public.external_project_keys.external_project_keys_pkey`, `public.external_project_keys.external_project_keys_project_fkey`, `public.external_projects.external_projects_pkey`, `public.external_projects.external_projects_slug_chk`
- **constraints** removido (3): `public.external_channel_routing.external_channel_routing_project_check`, `public.external_groups.external_groups_project_check`, `public.external_message_log.external_message_log_project_check`
- **functions** alterado (1): `public.admin_cron_jobs_permitidos()`
- **indexes** adicionado (3): `public.external_project_keys_hash_key`, `public.external_project_keys_pkey`, `public.external_projects_pkey`
- **lints** adicionado (4): `policy_auth_fn_not_wrapped:public.external_project_keys.external_project_keys_admin_read`, `policy_auth_fn_not_wrapped:public.external_projects.external_projects_admin_insert`, `policy_auth_fn_not_wrapped:public.external_projects.external_projects_admin_read`, `policy_auth_fn_not_wrapped:public.external_projects.external_projects_admin_update`
- **migrations** adicionado (3): `20261217090000_external_projetos_ecossistema`, `20261218120000_external_projects_cadastro`, `20261218140000_external_project_keys`
- **policies (RLS)** adicionado (4): `public.external_project_keys.external_project_keys_admin_read`, `public.external_projects.external_projects_admin_insert`, `public.external_projects.external_projects_admin_read`, `public.external_projects.external_projects_admin_update`
- **tabelas** adicionado (2): `public.external_project_keys`, `public.external_projects`

## 2026-12-16 04:26 UTC

- **functions** alterado (1): `public.is_admin_or_supervisor(_user_id uuid)`

## 2026-12-15 21:20 UTC

- **functions** alterado (1): `public.cadastrar_cliente_respondeu_destino(p_sistema text, p_url text, p_segredo_vault_nome text, p_segredo text)`

## 2026-12-15 15:16 UTC

- **functions** adicionado (1): `public.cadastrar_cliente_respondeu_destino(p_sistema text, p_url text, p_segredo_vault_nome text, p_segredo text)`

## 2026-12-15 13:16 UTC

- **colunas** adicionado (24): `public.cliente_respondeu_endpoints.ativo`, `public.cliente_respondeu_endpoints.created_at`, `public.cliente_respondeu_endpoints.id`, `public.cliente_respondeu_endpoints.segredo_vault_nome`, `public.cliente_respondeu_endpoints.sistema`, `public.cliente_respondeu_endpoints.updated_at`, `public.cliente_respondeu_endpoints.url`, `public.cliente_respondeu_outbox.canal`, `public.cliente_respondeu_outbox.created_at`, `public.cliente_respondeu_outbox.entregue_em`, `public.cliente_respondeu_outbox.esgotado_em`, `public.cliente_respondeu_outbox.gifts_orcamento_id`, `public.cliente_respondeu_outbox.id`, `public.cliente_respondeu_outbox.recebido_em`, `public.cliente_respondeu_outbox.singu_contato_id`, `public.cliente_respondeu_outbox.singu_empresa_id`, `public.cliente_respondeu_outbox.sistema`, `public.cliente_respondeu_outbox.status`, `public.cliente_respondeu_outbox.tentativas`, `public.cliente_respondeu_outbox.ultimo_erro`, `public.cliente_respondeu_outbox.ultimo_http_status`, `public.cliente_respondeu_outbox.zapp_conexao_id`, `public.cliente_respondeu_outbox.zapp_conversa_id`, `public.cliente_respondeu_outbox.zapp_mensagem_id`
- **constraints** adicionado (7): `public.cliente_respondeu_endpoints.cliente_respondeu_endpoints_pkey`, `public.cliente_respondeu_endpoints.cliente_respondeu_endpoints_sistema_check`, `public.cliente_respondeu_endpoints.cliente_respondeu_endpoints_sistema_key`, `public.cliente_respondeu_endpoints.cliente_respondeu_endpoints_url_check`, `public.cliente_respondeu_outbox.cliente_respondeu_outbox_pkey`, `public.cliente_respondeu_outbox.cliente_respondeu_outbox_status_check`, `public.cliente_respondeu_outbox.cliente_respondeu_outbox_unique`
- **functions** adicionado (3): `public.cliente_respondeu_outbox_enfileirar()`, `public.get_cliente_respondeu_outbox_drain_cron_secret()`, `public.get_cliente_respondeu_secret(p_nome text)`
- **functions** alterado (5): `public.contact_trash_purge_after(p_deleted_at timestamp with time zone)`, `public.contacts_trash(p_search text, p_limit integer, p_offset integer)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.purge_contacts(p_ids uuid[])`, `public.restore_contacts(p_ids uuid[])`
- **indexes** adicionado (6): `public.cliente_respondeu_endpoints_pkey`, `public.cliente_respondeu_endpoints_sistema_key`, `public.cliente_respondeu_outbox_pkey`, `public.cliente_respondeu_outbox_unique`, `public.idx_cliente_respondeu_outbox_mensagem`, `public.idx_cliente_respondeu_outbox_pendentes`
- **policies (RLS)** adicionado (2): `public.cliente_respondeu_endpoints.cliente_respondeu_endpoints_service_role`, `public.cliente_respondeu_outbox.cliente_respondeu_outbox_service_role`
- **tabelas** adicionado (2): `public.cliente_respondeu_endpoints`, `public.cliente_respondeu_outbox`
- **triggers** adicionado (1): `public.messages.trg_cliente_respondeu_outbox`
- **vault secrets (nomes)** adicionado (1): `cliente_respondeu_outbox_drain_cron_secret`

## 2026-12-15 11:17 UTC

- **functions** alterado (7): `public.can_edit_contact(p_assigned_to uuid, p_queue_id uuid)`, `public.can_edit_contact(p_assigned_to uuid, p_queue_id uuid, p_visible_agent_ids uuid[], p_profile_id uuid, p_is_admin boolean)`, `public.contact_trash_purge_after(p_deleted_at timestamp with time zone)`, `public.get_profile_id_for_user(_user_id uuid)`, `public.get_visible_agent_ids(_user_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.restore_contacts(p_ids uuid[])`

## 2026-12-15 00:34 UTC

- **colunas** adicionado (39): `public.external_channel_routing.audience`, `public.external_channel_routing.created_at`, `public.external_channel_routing.enabled`, `public.external_channel_routing.id`, `public.external_channel_routing.instance_id`, `public.external_channel_routing.project`, `public.external_channel_routing.updated_at`, `public.external_collaborators.active`, `public.external_collaborators.created_at`, `public.external_collaborators.email`, `public.external_collaborators.full_name`, `public.external_collaborators.id`, `public.external_collaborators.instance_id`, `public.external_collaborators.phone_e164`, `public.external_collaborators.project`, `public.external_collaborators.updated_at`, `public.external_collaborators.wa_jid`, `public.external_groups.active`, `public.external_groups.created_at`, `public.external_groups.display_name`, `public.external_groups.group_key`, `public.external_groups.id`, `public.external_groups.instance_id`, `public.external_groups.project`, `public.external_groups.updated_at`, `public.external_groups.wa_jid`, `public.external_message_log.audience`, `public.external_message_log.channel`, `public.external_message_log.completed_at`, `public.external_message_log.created_at`, `public.external_message_log.error_code`, `public.external_message_log.id`, `public.external_message_log.instance_id`, `public.external_message_log.metadata`, `public.external_message_log.project`, `public.external_message_log.provider_message_id`, `public.external_message_log.recipient_ref`, `public.external_message_log.request_id`, `public.external_message_log.status`
- **constraints** adicionado (17): `public.external_channel_routing.external_channel_routing_audience_check`, `public.external_channel_routing.external_channel_routing_pkey`, `public.external_channel_routing.external_channel_routing_project_audience_key`, `public.external_channel_routing.external_channel_routing_project_check`, `public.external_collaborators.external_collaborators_phone_e164_check`, `public.external_collaborators.external_collaborators_pkey`, `public.external_collaborators.external_collaborators_project_check`, `public.external_collaborators.external_collaborators_project_email_key`, `public.external_groups.external_groups_jid_is_group`, `public.external_groups.external_groups_pkey`, `public.external_groups.external_groups_project_check`, `public.external_groups.external_groups_project_key_key`, `public.external_message_log.external_message_log_audience_check`, `public.external_message_log.external_message_log_pkey`, `public.external_message_log.external_message_log_project_check`, `public.external_message_log.external_message_log_request_recipient_key`, `public.external_message_log.external_message_log_status_check`
- **indexes** adicionado (10): `public.external_channel_routing_pkey`, `public.external_channel_routing_project_audience_key`, `public.external_collaborators_pkey`, `public.external_collaborators_project_email_key`, `public.external_groups_pkey`, `public.external_groups_project_key_key`, `public.external_message_log_pkey`, `public.external_message_log_project_created_idx`, `public.external_message_log_request_recipient_key`, `public.external_message_log_status_idx`
- **lints** adicionado (4): `policy_auth_fn_not_wrapped:public.external_channel_routing.external_channel_routing_admin_all`, `policy_auth_fn_not_wrapped:public.external_collaborators.external_collaborators_admin_all`, `policy_auth_fn_not_wrapped:public.external_groups.external_groups_admin_all`, `policy_auth_fn_not_wrapped:public.external_message_log.external_message_log_admin_read`
- **migrations** adicionado (1): `20261214120000_external_send_message`
- **policies (RLS)** adicionado (4): `public.external_channel_routing.external_channel_routing_admin_all`, `public.external_collaborators.external_collaborators_admin_all`, `public.external_groups.external_groups_admin_all`, `public.external_message_log.external_message_log_admin_read`
- **tabelas** adicionado (4): `public.external_channel_routing`, `public.external_collaborators`, `public.external_groups`, `public.external_message_log`

## 2026-12-14 05:40 UTC

- **functions** alterado (1): `public.talkx_help_top_topics(p_days integer)`

## 2026-12-13 22:50 UTC

- **colunas** adicionado (23): `public.chatbot_executions.resume_at`, `public.chatbot_executions.steps`, `public.chatbot_executions.warnings`, `public.chatbot_executions.whatsapp_connection_id`, `public.copilot_help_requests.resolved_at`, `public.copilot_help_requests.resolved_by`, `public.copilot_objection_catalog.reviewed_at`, `public.copilot_objection_catalog.reviewed_by`, `public.queue_alert_dismissals.alert_type`, `public.queue_alert_dismissals.created_at`, `public.queue_alert_dismissals.id`, `public.queue_alert_dismissals.kind`, `public.queue_alert_dismissals.metric_value`, `public.queue_alert_dismissals.profile_id`, `public.queue_alert_dismissals.queue_id`, `public.queue_alert_dismissals.severity`, `public.queue_alert_dismissals.threshold_value`, `public.sla_violations.notified_at`, `public.team_message_mentions.conversation_id`, `public.team_message_mentions.created_at`, `public.team_message_mentions.id`, `public.team_message_mentions.mentioned_profile_id`, `public.team_message_mentions.message_id`
- **constraints** adicionado (13): `public.chatbot_executions.chatbot_executions_whatsapp_connection_id_fkey`, `public.copilot_objection_catalog.copilot_objection_catalog_status_check`, `public.queue_alert_dismissals.queue_alert_dismissals_alert_type_check`, `public.queue_alert_dismissals.queue_alert_dismissals_kind_check`, `public.queue_alert_dismissals.queue_alert_dismissals_pkey`, `public.queue_alert_dismissals.queue_alert_dismissals_profile_id_fkey`, `public.queue_alert_dismissals.queue_alert_dismissals_queue_id_fkey`, `public.queue_alert_dismissals.queue_alert_dismissals_severity_check`, `public.team_message_mentions.team_message_mentions_conversation_id_fkey`, `public.team_message_mentions.team_message_mentions_mentioned_profile_id_fkey`, `public.team_message_mentions.team_message_mentions_message_id_fkey`, `public.team_message_mentions.team_message_mentions_message_id_mentioned_profile_id_key`, `public.team_message_mentions.team_message_mentions_pkey`
- **functions** adicionado (22): `public.add_department_member(p_department_id uuid, p_profile_id uuid)`, `public.apply_chatbot_engine_cron()`, `public.bump_chatbot_flow_execution(p_flow_id uuid)`, `public.contact_trash_purge_after(p_deleted_at timestamp with time zone)`, `public.contacts_trash(p_search text, p_limit integer, p_offset integer)`, `public.delete_department_invite(p_invite_id uuid)`, `public.entity_versions_snapshot()`, `public.fn_enqueue_csat_on_closure()`, `public.get_chatbot_engine_cron_secret()`, `public.get_csat_dispatch_cron_secret()`, `public.hold_conversation_from_device(p_contact_id uuid, p_connection_id uuid, p_owner_user_id uuid, p_minutes integer)`, `public.messages_pausa_bot_quando_humano_responde()`, `public.notify_sla_violations()`, `public.notify_team_mentions(p_message_id uuid)`, `public.purge_contacts(p_ids uuid[])`, `public.purge_talkx_expired_data_tick(p_limit integer)`, `public.purge_voice_command_logs_tick(p_retention_days integer, p_limit integer)`, `public.record_sla_resolution_outcome(p_contact_id uuid, p_resolved_at timestamp with time zone)`, `public.remove_department_member(p_department_id uuid, p_profile_id uuid)`, `public.restore_contacts(p_ids uuid[])`, `public.trg_sla_desfecho_resolucao()`, `public.trigger_csat_dispatch()`
- **functions** alterado (24): `public.can_edit_contact(p_assigned_to uuid, p_queue_id uuid)`, `public.can_edit_contact(p_assigned_to uuid, p_queue_id uuid, p_visible_agent_ids uuid[], p_profile_id uuid, p_is_admin boolean)`, `public.current_profile_id()`, `public.dashboard_contact_counts(p_since timestamp with time zone, p_until timestamp with time zone, p_queue uuid, p_agent uuid)`, `public.delete_contact(p_id uuid)`, `public.delete_contacts(p_ids uuid[])`, `public.enqueue_copilot_tick_on_contact_message()`, `public.get_department_whatsapp_mode(p_department_id uuid)`, `public.get_profile_id_for_user(_user_id uuid)`, `public.get_visible_agent_ids(_user_id uuid)`, `public.handle_inbound_message_reopen()`, `public.hold_conversation(p_contact_id uuid, p_minutes integer)`, `public.is_admin(_user_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.messages_sla_first_response_trigger()`, `public.purge_talkx_expired_data(p_limit integer)`, `public.purge_voice_command_logs(p_retention_days integer, p_limit integer)`, `public.resolve_applicable_resolution_minutes(p_contact_id uuid)`, `public.search_contacts(search_term text, contact_type_filter text, company_filter text, job_title_filter text, tag_filter text, date_from timestamp with time zone, sort_field text, sort_direction text, page_size integer, page_offset integer, include_legacy boolean)`, `public.search_team_messages(p_conversation_id uuid, p_query text, p_limit integer)`, `public.sla_first_response_by_actor(p_since timestamp with time zone)`, `public.sla_first_response_metrics(p_since timestamp with time zone)`, `public.talkx_audience_query(p_rules jsonb, p_contact_ids uuid[], p_respect_suppression boolean)`, `public.transfer_team_conversation_department(p_conversation_id uuid, p_to_department_id uuid)`
- **indexes** adicionado (11): `public.copilot_help_requests_open_per_conversation`, `public.copilot_objection_catalog_status_created_idx`, `public.idx_chatbot_executions_contato_pausada`, `public.idx_chatbot_executions_retomada`, `public.queue_alert_dismissals_latest_idx`, `public.queue_alert_dismissals_pkey`, `public.sla_violations_sem_aviso_idx`, `public.team_message_mentions_message_id_mentioned_profile_id_key`, `public.team_message_mentions_pkey`, `public.team_message_mentions_profile_idx`, `public.ux_crisis_room_alerts_active_metric`
- **lints** adicionado (12): `fk_without_index:public.chatbot_executions.chatbot_executions_whatsapp_connection_id_fkey`, `fk_without_index:public.queue_alert_dismissals.queue_alert_dismissals_profile_id_fkey`, `fk_without_index:public.team_message_mentions.team_message_mentions_conversation_id_fkey`, `policy_auth_fn_not_wrapped:public.copilot_help_requests.copilot_help_requests_update`, `policy_auth_fn_not_wrapped:public.copilot_insights.copilot_insights_supervisor_select`, `policy_auth_fn_not_wrapped:public.copilot_objection_catalog.copilot_objection_catalog_insert`, `policy_auth_fn_not_wrapped:public.copilot_objection_catalog.copilot_objection_catalog_select`, `policy_auth_fn_not_wrapped:public.copilot_objection_catalog.copilot_objection_catalog_update`, `policy_auth_fn_not_wrapped:public.copilot_outcomes.copilot_outcomes_select`, `policy_auth_fn_not_wrapped:public.copilot_sessions.copilot_sessions_supervisor_select`, `policy_auth_fn_not_wrapped:public.department_audit_logs.dept_audit_select_own_dept`, `policy_auth_fn_not_wrapped:public.team_message_mentions.team_message_mentions_membro_ou_mencionado`
- **migrations** adicionado (24): `20261209031000_csat_enfileirar_e_despachar`, `20261209031400_talkx_segment_library_history_cron`, `20261209032200_crisis_room_alerts_dedupe`, `20261209032210_entity_versions_playbooks`, `20261209032220_comment_sicoob_contact_mapping`, `20261209040000_dash025_myactive_open_restaurar`, `20261209043000_x126_restaura_filtro_consent_revogado`, `20261209053000_058_lgpd_purge_cron_service_role_claim`, `20261209063000_f12_r9_talkx_test_sends_is_admin`, `20261209073000_f12_r9_transfer_dept_dept_audit_is_admin`, `20261209110500_slaesc_aviso_ao_escalonar`, `20261209120000_dash021_desfecho_resolucao_sla`, `20261209130000_l04_motor_de_fluxos_chatbot`, `20261209160000_copilot_supervisor_catalogo_optin`, `20261209170000_csat_nota_nao_reabre_conversa`, `20261209180000_sla_autoria_pelo_evento_de_atribuicao`, `20261209181000_bot_pausa_quando_humano_responde`, `20261210090000_r9_f12_get_department_whatsapp_mode_is_admin_or_supervisor`, `20261210120000_w41_inline_visibility_predicate_search_contacts`, `20261212000100_tc005_membros_e_convites_por_rpc`, `20261212070000_filaper_dispensa_alerta_de_fila`, `20261212090000_tc79_notify_team_mentions`, `20261212100000_ia108c_posse_pelo_eco_do_aparelho`, `20261213173000_ct086_lixeira_de_contatos`
- **policies (RLS)** adicionado (7): `public.copilot_help_requests.copilot_help_requests_update`, `public.copilot_insights.copilot_insights_supervisor_select`, `public.copilot_objection_catalog.copilot_objection_catalog_update`, `public.copilot_sessions.copilot_sessions_supervisor_select`, `public.queue_alert_dismissals.queue_alert_dismissals_own_insert`, `public.queue_alert_dismissals.queue_alert_dismissals_own_read`, `public.team_message_mentions.team_message_mentions_membro_ou_mencionado`
- **policies (RLS)** alterado (5): `public.copilot_objection_catalog.copilot_objection_catalog_insert`, `public.copilot_objection_catalog.copilot_objection_catalog_select`, `public.copilot_outcomes.copilot_outcomes_select`, `public.department_audit_logs.dept_audit_select_own_dept`, `public.talkx_test_sends.talkx_test_sends_owner_admin_read`
- **tabelas** adicionado (2): `public.queue_alert_dismissals`, `public.team_message_mentions`
- **tabelas** alterado (2): `public.entity_versions`, `public.sicoob_contact_mapping`
- **triggers** adicionado (4): `public.contacts.trg_sla_desfecho_resolucao`, `public.conversation_closures.trg_enqueue_csat_on_closure`, `public.messages.trg_messages_pausa_bot_humano`, `public.playbooks.trg_playbooks_entity_versions`
- **vault secrets (nomes)** adicionado (2): `chatbot_engine_cron_secret`, `csat_dispatch_cron_secret`

## 2026-12-11 05:23 UTC

- **functions** alterado (5): `public.claim_due_csat_surveys(p_limit integer)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.messages_sla_first_response_trigger()`, `public.register_first_response_internal(p_contact_id uuid, p_responded_at timestamp with time zone, p_before_created_at timestamp with time zone)`, `public.talkx_refresh_segment_library_history(p_months integer, p_timezone text)`

## 2026-12-10 11:08 UTC

- **functions** alterado (10): `public.can_edit_contact(p_assigned_to uuid, p_queue_id uuid)`, `public.can_edit_contact(p_assigned_to uuid, p_queue_id uuid, p_visible_agent_ids uuid[], p_profile_id uuid, p_is_admin boolean)`, `public.check_sla_violations()`, `public.fn_capture_csat_replies(p_limit integer)`, `public.get_profile_id_for_user(_user_id uuid)`, `public.get_visible_agent_ids(_user_id uuid)`, `public.handle_inbound_message_reopen()`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.messages_heatmap_day_hour(p_from timestamp with time zone, p_to timestamp with time zone)`, `public.reopen_conversation_core(p_contact_id uuid, p_performed_by uuid)`

## 2026-12-09 23:07 UTC

- **functions** alterado (9): `public.credit_agent_mini_game_xp(p_profile_id uuid, p_game_id text, p_xp integer)`, `public.current_profile_id()`, `public.get_department_whatsapp_connection_name(p_instance_id text)`, `public.get_voip_profile_credentials(p_profile_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`, `public.log_unauthorized_inbox_scope(p_scope text)`, `public.release_scheduled_report_claim(p_config_id uuid)`, `public.sincronizar_promessas_da_memoria(p_contact_id uuid, p_autor_id uuid)`, `public.user_has_permission(_user_id uuid, _permission_name text)`
- **migrations** adicionado (2): `20261209031600_ia093_sincronizar_promessas_para_atendente`, `20261209033000_revoke_credit_agent_mini_game_xp`

## 2026-12-09 06:44 UTC

- **functions** adicionado (3): `public.check_sla_alert_events_tick()`, `public.run_automation_time_inactive_tick()`, `public.run_followup_sequences_tick(p_limit integer)`
- **functions** alterado (5): `public.check_sla_alert_events()`, `public.record_sla_alert(p_contact_id uuid, p_alert_type text, p_severity text)`, `public.run_automation_time_inactive()`, `public.run_followup_sequences(p_limit integer)`, `public.talkx_campaign_queue_by_segment(p_campaign_id uuid)`
- **migrations** adicionado (1): `20261208141500_crons_service_role_claim`

## 2026-12-08 21:53 UTC

- **colunas** adicionado (94): `public.ai_alert_thresholds.alvo_id`, `public.ai_alert_thresholds.escopo`, `public.ai_alert_thresholds.habilitado`, `public.ai_alert_thresholds.limiar`, `public.ai_alert_thresholds.min_samples`, `public.ai_alert_thresholds.sinal`, `public.ai_alert_thresholds.updated_at`, `public.ai_alert_thresholds.updated_by`, `public.ai_capability_blocks.bloqueado_em`, `public.ai_capability_blocks.bloqueado_por`, `public.ai_capability_blocks.incident_id`, `public.ai_capability_blocks.liberado_em`, `public.ai_capability_blocks.liberado_por`, `public.ai_capability_blocks.modality`, `public.ai_capability_blocks.motivo`, `public.ai_capability_blocks.pause_reason`, `public.ai_capability_blocks.purpose`, `public.ai_capability_blocks.status`, `public.ai_usage_incidents.alvo_id`, `public.ai_usage_incidents.created_at`, `public.ai_usage_incidents.detalhe`, `public.ai_usage_incidents.escopo`, `public.ai_usage_incidents.id`, `public.ai_usage_incidents.janela`, `public.ai_usage_incidents.limiar`, `public.ai_usage_incidents.modality`, `public.ai_usage_incidents.ocorrencias`, `public.ai_usage_incidents.purpose`, `public.ai_usage_incidents.reconhecido_em`, `public.ai_usage_incidents.reconhecido_por`, `public.ai_usage_incidents.resolvido_em`, `public.ai_usage_incidents.samples`, `public.ai_usage_incidents.severidade`, `public.ai_usage_incidents.sinal`, `public.ai_usage_incidents.status`, `public.ai_usage_incidents.ultima_deteccao`, `public.ai_usage_incidents.valor`, `public.automation_executions.actions_applied`, `public.automation_executions.actions_planned`, `public.automation_executions.actions_skipped` … (+54)
- **colunas** removido (1): `public.departments.whatsapp_api_key`
- **constraints** adicionado (43): `public.ai_alert_thresholds.ai_alert_thresholds_escopo_check`, `public.ai_alert_thresholds.ai_alert_thresholds_limiar_check`, `public.ai_alert_thresholds.ai_alert_thresholds_min_samples_check`, `public.ai_alert_thresholds.ai_alert_thresholds_pkey`, `public.ai_alert_thresholds.ai_alert_thresholds_sinal_check`, `public.ai_alert_thresholds.ai_alert_thresholds_updated_by_fkey`, `public.ai_capability_blocks.ai_capability_blocks_bloqueado_por_fkey`, `public.ai_capability_blocks.ai_capability_blocks_incident_id_fkey`, `public.ai_capability_blocks.ai_capability_blocks_liberado_por_fkey`, `public.ai_capability_blocks.ai_capability_blocks_pkey`, `public.ai_capability_blocks.ai_capability_blocks_status_check`, `public.ai_usage_incidents.ai_usage_incidents_escopo_check`, `public.ai_usage_incidents.ai_usage_incidents_identidade_key`, `public.ai_usage_incidents.ai_usage_incidents_pkey`, `public.ai_usage_incidents.ai_usage_incidents_reconhecido_por_fkey`, `public.ai_usage_incidents.ai_usage_incidents_severidade_check`, `public.ai_usage_incidents.ai_usage_incidents_sinal_check`, `public.ai_usage_incidents.ai_usage_incidents_status_check`, `public.automation_executions.automation_executions_automation_id_fkey`, `public.automation_executions.automation_executions_contact_id_fkey`, `public.automation_executions.automation_executions_event_key_key`, `public.automation_executions.automation_executions_pkey`, `public.contact_notes.contact_notes_promise_cancelada_ck`, `public.contact_notes.contact_notes_promise_owner_id_fkey`, `public.contact_notes.contact_notes_promise_status_check`, `public.knowledge_base_chunks.knowledge_base_chunks_article_id_fkey`, `public.knowledge_base_chunks.knowledge_base_chunks_intervalo_ck`, `public.knowledge_base_chunks.knowledge_base_chunks_ordem_uk`, `public.knowledge_base_chunks.knowledge_base_chunks_pkey`, `public.mfa_backup_codes.mfa_backup_codes_pkey`, `public.mfa_backup_codes.mfa_backup_codes_user_id_fkey`, `public.ops_alert_thresholds.ops_alert_thresholds_pkey`, `public.scheduled_report_configs.scheduled_report_configs_frequency_check`, `public.scheduled_report_configs.scheduled_report_configs_last_delivery_status_check`, `public.scheduled_report_configs.scheduled_report_configs_report_type_check`, `public.talkx_crm_link_issues.talkx_crm_link_issues_contact_id_fkey`, `public.talkx_crm_link_issues.talkx_crm_link_issues_pkey`, `public.talkx_crm_link_issues.talkx_crm_link_issues_status_check`, `public.talkx_segment_count_history.talkx_segment_count_history_contact_count_check`, `public.talkx_segment_count_history.talkx_segment_count_history_pkey` … (+3)
- **functions** adicionado (56): `public.ai_alert_tick(p_janela_minutos integer)`, `public.ai_capability_blocked(p_modality text, p_purpose text)`, `public.ai_capability_unblock(p_modality text, p_purpose text, p_motivo text)`, `public.ai_usage_capability_key(p_function_name text, p_metadata jsonb)`, `public.ai_usage_incident_ack(p_incident_id uuid, p_motivo text)`, `public.ai_usage_incident_register(p_escopo text, p_alvo_id text, p_sinal text, p_janela timestamp with time zone, p_valor numeric, p_detalhe jsonb, p_samples integer)`, `public.ai_usage_incident_resolve(p_incident_id uuid)`, `public.ai_usage_snapshot(p_since timestamp with time zone, p_until timestamp with time zone, p_top integer)`, `public.archive_talkx_segment(p_segment_id uuid)`, `public.automation_trigger_matches(p_trigger_type text, p_trigger_config jsonb, p_content text, p_contact_id uuid, p_connection_id uuid, p_at timestamp with time zone)`, `public.check_sla_alert_events()`, `public.discard_talkx_segment_draft(p_segment_id uuid)`, `public.enroll_followup_sequence(p_contact_id uuid, p_trigger_event text)`, `public.get_department_whatsapp_connection_name(p_instance_id text)`, `public.managerial_shift_window()`, `public.messages_heatmap_day_hour(p_from timestamp with time zone, p_to timestamp with time zone)`, `public.mfa_backup_restantes()`, `public.mfa_consumir_codigo_backup(p_codigo text)`, `public.mfa_gerar_codigos_backup(p_codigos text[])`, `public.multiplix_pressao_de_contato(p_company_ids uuid[], p_dias integer)`, `public.ops_alert_check()`, `public.ops_health_snapshot()`, `public.publish_talkx_segment(p_segment_id uuid, p_expected_revision integer, p_note text)`, `public.queue_rebalance_cron_runs(p_limit integer)`, `public.restore_talkx_segment(p_segment_id uuid)`, `public.run_automation_time_inactive()`, `public.run_automations(p_event text, p_contact_id uuid, p_content text, p_event_key text, p_connection_id uuid, p_agent_id uuid)`, `public.run_followup_sequences(p_limit integer)`, `public.save_talkx_segment_draft(p_segment_id uuid, p_expected_revision integer, p_payload jsonb)`, `public.save_talkx_template(p_template_id uuid, p_expected_updated_at timestamp with time zone, p_name text, p_content text, p_category text, p_status text, p_media_url text, p_media_type text, p_tags text[], p_custom_variables text[], p_note text, p_interactive jsonb)`, `public.scheduled_report_configs_set_owner()`, `public.sincronizar_promessas_da_memoria(p_contact_id uuid, p_autor_id uuid)`, `public.sla_alert_severity(p_inicio timestamp with time zone, p_target_minutes integer, p_pct_para_risco integer)`, `public.sla_first_response_metrics(p_since timestamp with time zone)`, `public.sla_hex32(p_valor bigint)`, `public.sla_incident_key(p_ids text[])`, `public.sla_mon_resolve_answered()`, `public.sla_mon_run(p_window_hours integer)`, `public.sla_monitor_check()`, `public.talkx_attribute_purchases(p_since timestamp with time zone, p_limit integer)` … (+16)
- **functions** removido (2): `public.save_talkx_template(p_template_id uuid, p_expected_updated_at timestamp with time zone, p_name text, p_content text, p_category text, p_status text, p_media_url text, p_media_type text, p_tags text[], p_custom_variables text[], p_note text)`, `public.update_talkx_template_with_snapshot(p_template_id uuid, p_expected_updated_at timestamp with time zone, p_name text, p_description text, p_category text, p_content text, p_media_url text, p_media_type text, p_tags text[], p_status text, p_custom_variables text[])`
- **functions** alterado (60): `public.admin_cron_jobs_permitidos()`, `public.ai_rate_limit_purge(p_older_than timestamp with time zone)`, `public.ai_usage_cost_summary(p_since timestamp with time zone, p_until timestamp with time zone, p_top_functions integer)`, `public.backoff_scheduled_report(p_config_id uuid)`, `public.close_conversation_atomic(p_contact_id uuid, p_client_request_id uuid, p_close_reason text, p_outcome text, p_classification text, p_notes text)`, `public.crm_sync_outbox_cron_enabled()`, `public.current_profile_id()`, `public.dashboard_contact_counts(p_since timestamp with time zone, p_until timestamp with time zone, p_queue uuid, p_agent uuid)`, `public.dashboard_kpi(p_from timestamp with time zone, p_until timestamp with time zone, p_queue uuid, p_agent uuid)`, `public.dashboard_kpi(p_since timestamp with time zone, p_queue uuid, p_agent uuid)`, `public.dashboard_leaderboard(p_period text, p_limit integer)`, `public.edit_message(p_message_id uuid, p_new_content text)`, `public.get_department_whatsapp_api_key(p_department_id uuid)`, `public.get_department_whatsapp_config(p_department_id uuid)`, `public.get_department_whatsapp_credentials(p_department_id uuid)`, `public.get_department_whatsapp_mode(p_department_id uuid)`, `public.get_profile_id_for_user(_user_id uuid)`, `public.get_send_metrics(p_since timestamp with time zone, p_connection_id uuid)`, `public.get_talkx_cron_secret()`, `public.guard_message_immutable_columns()`, `public.guard_talkx_template_update()`, `public.has_role(_user_id uuid, _role app_role)`, `public.hold_conversation(p_contact_id uuid, p_minutes integer)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`, `public.ops_metrics(p_window_hours integer)`, `public.purge_talkx_expired_data(p_limit integer)`, `public.purge_voice_command_logs(p_retention_days integer, p_limit integer)`, `public.record_scheduled_report_attempt(p_config_id uuid, p_occurrence_key text, p_status text, p_delivered integer, p_total integer, p_failed integer, p_http_status integer, p_error text, p_advance_occurrence boolean)`, `public.record_sla_alert(p_contact_id uuid, p_alert_type text, p_severity text)`, `public.record_talkx_conversion(p_campaign_id uuid, p_external_ref text, p_value numeric, p_source text, p_currency text, p_link_id uuid, p_recipient_id uuid, p_occurred_at timestamp with time zone, p_attribution jsonb)`, `public.record_talkx_recipient_sent(p_recipient_id uuid, p_claim_token uuid, p_external_id text)`, `public.release_conversation_ownership(p_contact_id uuid)`, `public.release_scheduled_report_claim(p_config_id uuid)`, `public.resolve_applicable_first_response_minutes(p_contact_id uuid)`, `public.resolve_applicable_resolution_minutes(p_contact_id uuid)`, `public.return_conversation_to_queue(p_contact_id uuid, p_reason text)`, `public.run_queue_rebalance()`, `public.save_talkx_template_variants(p_template_id uuid, p_expected_updated_at timestamp with time zone, p_variants jsonb)`, `public.secd_caller_ok(p_subject_user_id uuid, p_admin_only boolean)` … (+20)
- **indexes** adicionado (23): `public.ai_alert_thresholds_pkey`, `public.ai_capability_blocks_pkey`, `public.ai_usage_incidents_identidade_key`, `public.ai_usage_incidents_pkey`, `public.automation_executions_event_key_key`, `public.automation_executions_pkey`, `public.idx_ai_usage_incidents_abertos`, `public.idx_ai_usage_incidents_capacidade`, `public.idx_automation_executions_automation_created`, `public.idx_automation_executions_contact_created`, `public.idx_contact_notes_promise_abertas`, `public.idx_contacts_city_state`, `public.idx_kb_articles_content_sha256`, `public.idx_mfa_backup_codes_pendentes`, `public.idx_talkx_crm_link_issues_status`, `public.idx_talkx_segment_count_history_segment_day`, `public.knowledge_base_chunks_ordem_uk`, `public.knowledge_base_chunks_pkey`, `public.mfa_backup_codes_pkey`, `public.ops_alert_thresholds_pkey`, `public.talkx_crm_link_issues_pkey`, `public.talkx_segment_count_history_pkey`, `public.talkx_segment_count_history_segment_day_key`
- **lints** adicionado (16): `fk_without_index:public.ai_alert_thresholds.ai_alert_thresholds_updated_by_fkey`, `fk_without_index:public.ai_capability_blocks.ai_capability_blocks_bloqueado_por_fkey`, `fk_without_index:public.ai_capability_blocks.ai_capability_blocks_incident_id_fkey`, `fk_without_index:public.ai_capability_blocks.ai_capability_blocks_liberado_por_fkey`, `fk_without_index:public.ai_usage_incidents.ai_usage_incidents_reconhecido_por_fkey`, `fk_without_index:public.contact_notes.contact_notes_promise_owner_id_fkey`, `fk_without_index:public.talkx_templates.talkx_templates_approved_by_fkey`, `policy_auth_fn_not_wrapped:public.ai_alert_thresholds.Admin e supervisor leem limiares de ia`, `policy_auth_fn_not_wrapped:public.ai_capability_blocks.Admin e supervisor leem bloqueios de ia`, `policy_auth_fn_not_wrapped:public.ai_usage_incidents.Admin e supervisor leem incidentes de ia`, `policy_auth_fn_not_wrapped:public.automation_executions.Authenticated can view automation executions`, `policy_auth_fn_not_wrapped:public.knowledge_base_chunks.kb_chunks_leitura_publicada`, `policy_auth_fn_not_wrapped:public.talkx_crm_link_issues.Admins and supervisors read crm link issues`, `policy_auth_fn_not_wrapped:public.talkx_segment_count_history.talkx_segment_count_history_select`, `rls_no_policies:public.mfa_backup_codes`, `rls_no_policies:public.ops_alert_thresholds`
- **migrations** adicionado (50): `20261201120000_x038_agendador_job_atributos_crm`, `20261203190000_slamon_monitor_no_servidor`, `20261203190500_sla_mon_alerta_estouro`, `20261203200000_dash084_registro_de_falha_e_backoff`, `20261203210000_dash025_myactive_estados`, `20261204030000_dash081_check_config_relatorio`, `20261204050000_dash025_myactive_so_aberta`, `20261204060000_dash085_status_envio_relatorio`, `20261204070000_dash086_janela_relatorio_config`, `20261204091000_dash031_sla_metricas_agregadas`, `20261204121000_sla_mon_cron_servidor`, `20261204150000_ia108b_posse_devolucao_concorrencia`, `20261204193000_dash013_card_fila_preservado_na_dash051`, `20261204200000_lgpd1_gatilho_aceita_expurgo`, `20261204270000_ai_jobs_tick_timeout`, `20261205120000_x040_rfm_restore_from_conversions`, `20261205130000_l09_cron_auto_close_inativas`, `20261205140000_crm_outbox_semear_segredos`, `20261205150000_058_agendar_jobs_lgpd_purge`, `20261205160000_x036_despachante_talkx_data_jobs`, `20261205170000_l05_l06_executores_automacao_followup`, `20261205180000_x056_cidade_uf_origem_em_contacts`, `20261205181000_x125_origem_crm360_no_servidor`, `20261205182000_x126_estagio_funil_e_rfm_no_motor`, `20261205183000_x041_atribuicao_restaurada_sobre_conversoes`, `20261205184000_x036_vinculo_em_lote_crm`, `20261205185000_ia058_alerta_consumo_anomalo`, `20261205190000_ia083_ingestao_rastreavel`, `20261205191000_ia093_compromissos_estados`, `20261205192000_ia049_outbox_consumo_ia`, `20261205200000_ce35_alertas_operacionais_servidor`, `20261205210000_sl062_departments_segredo_vault`, `20261205220000_x100_motor_le_whitelist`, `20261205230000_x073_overview_lidas_receita`, `20261205231000_x074_heatmap_hora_da_resposta`, `20261206090000_x096_interactive_no_template`, `20261206180000_evo2_pressao_de_contato`, `20261206200000_x146_forecast_estimativa`, `20261206210000_x126_filtros_funil_rfm`, `20261206220000_x090_aprovacao_template` … (+10)
- **policies (RLS)** adicionado (7): `public.ai_alert_thresholds.Admin e supervisor leem limiares de ia`, `public.ai_capability_blocks.Admin e supervisor leem bloqueios de ia`, `public.ai_usage_incidents.Admin e supervisor leem incidentes de ia`, `public.automation_executions.Authenticated can view automation executions`, `public.knowledge_base_chunks.kb_chunks_leitura_publicada`, `public.talkx_crm_link_issues.Admins and supervisors read crm link issues`, `public.talkx_segment_count_history.talkx_segment_count_history_select`
- **tabelas** adicionado (9): `public.ai_alert_thresholds`, `public.ai_capability_blocks`, `public.ai_usage_incidents`, `public.automation_executions`, `public.knowledge_base_chunks`, `public.mfa_backup_codes`, `public.ops_alert_thresholds`, `public.talkx_crm_link_issues`, `public.talkx_segment_count_history`
- **triggers** adicionado (4): `public.contacts.trg_run_automations_on_tag_added`, `public.conversation_closures.trg_enroll_followup_on_close`, `public.messages.trg_run_automations_on_inbound`, `public.scheduled_report_configs.trg_scheduled_report_configs_owner`

## 2026-12-07 23:38 UTC

- **functions** adicionado (1): `public.ai_jobs_health(p_window_hours integer)`
- **functions** alterado (4): `public.crm_sync_outbox_cron_enabled()`, `public.fail_crm_sync_outbox(p_id uuid, p_lease_token uuid, p_error_code text)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.trigger_crm_sync_outbox()`
- **migrations** adicionado (3): `20261204210000_ai_jobs_health_rpc`, `20261204250000_crm_outbox_cron_silencio`, `20261204260000_crm_outbox_motivos_finais`
- **vault secrets (nomes)** adicionado (2): `crm_sync_outbox_cron_secret`, `crm_sync_outbox_url`

## 2026-12-07 10:16 UTC

- **functions** adicionado (1): `public.run_queue_rebalance_tick()`
- **functions** alterado (11): `public.admin_cron_jobs_permitidos()`, `public.admin_list_cron_jobs()`, `public.get_send_metrics(p_since timestamp with time zone, p_connection_id uuid)`, `public.instance_auth_event_series(p_window text)`, `public.is_admin(_user_id uuid)`, `public.ops_metrics(p_window_hours integer)`, `public.prevent_contact_assignee_hijack()`, `public.reassign_absent_agents(inactive_minutes integer)`, `public.resolve_contact_guard_actor()`, `public.run_queue_rebalance()`, `public.trigger_auto_close_conversations()`
- **migrations** adicionado (3): `20261204220000_auto_close_cron_gateway_headers`, `20261204230000_admin_list_cron_jobs_falhas`, `20261204240000_run_queue_rebalance_tick`

## 2026-12-07 01:30 UTC

- **functions** alterado (2): `public.is_privileged_contact_caller()`, `public.lgpd_purge_por_prazo(p_limit integer)`
- **migrations** adicionado (1): `20261204190000_lgpd1_desliga_expurgo_730`

## 2026-12-06 18:34 UTC

- **functions** alterado (22): `public.ai_sentiment_summary(p_days integer)`, `public.contacts_stats_series(p_include_legacy boolean)`, `public.conversation_owner(p_contact_id uuid, p_connection_id uuid)`, `public.crm_sync_outbox_cron_enabled()`, `public.dashboard_contact_counts(p_since timestamp with time zone, p_until timestamp with time zone, p_queue uuid, p_agent uuid)`, `public.departments_overview()`, `public.edit_message(p_message_id uuid, p_new_content text)`, `public.get_crm_sync_health()`, `public.hold_conversation(p_contact_id uuid, p_minutes integer)`, `public.inbox_wait_summary(p_queue_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_privileged_contact_caller()`, `public.lgpd_purge_por_prazo(p_limit integer)`, `public.list_message_attempts(p_message_id uuid)`, `public.list_message_attempts_admin(p_message_id uuid)`, `public.my_active_sessions()`, `public.notify_due_tasks()`, `public.release_conversation_ownership(p_contact_id uuid)`, `public.set_contact_blocked(p_contact_id uuid, p_blocked boolean)`, `public.set_team_member_role(p_conversation_id uuid, p_profile_id uuid, p_new_role text)`, `public.talkx_engine_cron_runs(p_limit integer)`, `public.trigger_crm_sync_outbox()`
- **migrations** adicionado (3): `20261204160000_lgpd1_guarda_aceita_cron`, `20261204170000_crm_sync_health_motor`, `20261204180000_dash051_sla_rate_elegibilidade`

## 2026-12-06 09:57 UTC

- **functions** alterado (4): `public.admin_unlock_login(p_email text)`, `public.agent_workload()`, `public.get_identity_matrix()`, `public.request_department_access(p_department_id uuid)`

## 2026-12-06 04:11 UTC

- **functions** adicionado (2): `public.get_auto_close_conversations_cron_secret()`, `public.trigger_auto_close_conversations()`
- **functions** alterado (1): `public.close_conversation_atomic(p_contact_id uuid, p_client_request_id uuid, p_close_reason text, p_outcome text, p_classification text, p_notes text)`
- **migrations** adicionado (1): `20261130150000_auto_close_conversations_cron`
- **vault secrets (nomes)** adicionado (1): `auto_close_conversations_cron_secret`

## 2026-12-05 20:24 UTC

- **colunas** adicionado (2): `public.contacts.anonymized_at`, `public.messages.anonymized_at`
- **functions** adicionado (1): `public.lgpd_purge_por_prazo(p_limit integer)`
- **functions** alterado (10): `public.can_edit_contact(p_assigned_to uuid, p_queue_id uuid)`, `public.can_edit_contact(p_assigned_to uuid, p_queue_id uuid, p_visible_agent_ids uuid[], p_profile_id uuid, p_is_admin boolean)`, `public.dashboard_sentiment_alerts(p_since timestamp with time zone)`, `public.delete_contact(p_id uuid)`, `public.delete_contacts(p_ids uuid[])`, `public.get_profile_id_for_user(_user_id uuid)`, `public.get_visible_agent_ids(_user_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.prevent_contact_assignee_hijack()`, `public.resolve_contact_guard_actor()`
- **indexes** adicionado (2): `public.idx_contacts_anonymization_due`, `public.idx_messages_anonymization_due`
- **migrations** adicionado (4): `20261128190000_lgpd1_expurgo_por_prazo`, `20261129200100_cv115_delete_contact_apaga_radar`, `20261130170000_par078_grant_guard_exec_para_cron`, `20261202150000_dash020_sentiment_alerts_sem_dado_sensivel`

## 2026-12-05 02:17 UTC

- **functions** alterado (3): `public.dashboard_contact_counts(p_since timestamp with time zone, p_until timestamp with time zone, p_queue uuid, p_agent uuid)`, `public.get_profile_id_for_user(_user_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`
- **migrations** adicionado (1): `20261204080000_dash013_pendentes_fila_agente`

## 2026-12-04 19:40 UTC

- **colunas** adicionado (29): `public.contact_consent_history.changed_at`, `public.contact_consent_history.changed_by`, `public.contact_consent_history.contact_id`, `public.contact_consent_history.from_status`, `public.contact_consent_history.id`, `public.contact_consent_history.note`, `public.contact_consent_history.source`, `public.contact_consent_history.to_status`, `public.goals_configuration_history.changed_by`, `public.goals_configuration_history.daily_target`, `public.goals_configuration_history.goal_configuration_id`, `public.goals_configuration_history.goal_type`, `public.goals_configuration_history.id`, `public.goals_configuration_history.is_active`, `public.goals_configuration_history.monthly_target`, `public.goals_configuration_history.profile_id`, `public.goals_configuration_history.queue_id`, `public.goals_configuration_history.valid_from`, `public.goals_configuration_history.valid_to`, `public.goals_configuration_history.weekly_target`, `public.slo_inbound_latency_daily.dentro_do_prazo_pct`, `public.slo_inbound_latency_daily.dia`, `public.slo_inbound_latency_daily.estouradas`, `public.slo_inbound_latency_daily.latencia_maxima_s`, `public.slo_inbound_latency_daily.latencia_media_s`, `public.slo_inbound_latency_daily.latencia_p50_s`, `public.slo_inbound_latency_daily.latencia_p90_s`, `public.slo_inbound_latency_daily.latencia_p95_s`, `public.slo_inbound_latency_daily.respondidas`
- **constraints** adicionado (13): `public.contact_consent_history.contact_consent_history_changed_by_fkey`, `public.contact_consent_history.contact_consent_history_contact_id_fkey`, `public.contact_consent_history.contact_consent_history_from_status_check`, `public.contact_consent_history.contact_consent_history_pkey`, `public.contact_consent_history.contact_consent_history_source_check`, `public.contact_consent_history.contact_consent_history_to_status_check`, `public.goals_configuration_history.goals_configuration_history_changed_by_fkey`, `public.goals_configuration_history.goals_configuration_history_goal_configuration_id_fkey`, `public.goals_configuration_history.goals_configuration_history_pkey`, `public.goals_configuration_history.goals_configuration_history_profile_id_fkey`, `public.goals_configuration_history.goals_configuration_history_queue_id_fkey`, `public.goals_configuration_history.goals_history_owner_check`, `public.goals_configuration_history.goals_history_period_check`
- **functions** adicionado (5): `public.dashboard_active_conversations(p_since timestamp with time zone, p_agent_id uuid)`, `public.goal_target_at(p_goal_configuration_id uuid, p_at timestamp with time zone)`, `public.goal_target_at_period(p_goal_configuration_ids uuid[], p_at timestamp with time zone)`, `public.goals_configurations_historico()`, `public.talkx_current_profile_id()`
- **functions** alterado (5): `public.enforce_contacts_consent_status_guard()`, `public.get_profile_id_for_user(_user_id uuid)`, `public.get_visible_agent_ids(_user_id uuid)`, `public.has_role(_user_id uuid, _role app_role)`, `public.is_admin_or_supervisor(_user_id uuid)`
- **indexes** adicionado (6): `public.contact_consent_history_pkey`, `public.goals_configuration_history_aberta_uidx`, `public.goals_configuration_history_owner_idx`, `public.goals_configuration_history_owner_queue_idx`, `public.goals_configuration_history_pkey`, `public.idx_contact_consent_history_contact`
- **lints** adicionado (4): `fk_without_index:public.contact_consent_history.contact_consent_history_changed_by_fkey`, `fk_without_index:public.goals_configuration_history.goals_configuration_history_changed_by_fkey`, `policy_auth_fn_not_wrapped:public.contact_consent_history.contact_consent_history_select`, `policy_auth_fn_not_wrapped:public.goals_configuration_history.Metas: historico visivel para quem ve a meta`
- **migrations** adicionado (5): `20261204090000_x061_bucket_talkx_media`, `20261204100000_dash036_contagem_ativas`, `20261204120000_dash056_vigencia_metas`, `20261204130000_obs2_slo_inbound_latency_daily`, `20261204140000_cs1_consentimento_historico`
- **policies (RLS)** adicionado (6): `public.contact_consent_history.contact_consent_history_select`, `public.goals_configuration_history.Metas: historico visivel para quem ve a meta`, `storage.objects.talkx_media_delete`, `storage.objects.talkx_media_insert`, `storage.objects.talkx_media_select`, `storage.objects.talkx_media_update`
- **tabelas** adicionado (2): `public.contact_consent_history`, `public.goals_configuration_history`
- **triggers** adicionado (1): `public.goals_configurations.goals_configurations_historico`
- **views** adicionado (1): `public.slo_inbound_latency_daily`

## 2026-12-04 11:18 UTC

- **colunas** adicionado (14): `public.scheduled_report_attempts.config_id`, `public.scheduled_report_attempts.created_at`, `public.scheduled_report_attempts.delivered`, `public.scheduled_report_attempts.error`, `public.scheduled_report_attempts.failed`, `public.scheduled_report_attempts.http_status`, `public.scheduled_report_attempts.id`, `public.scheduled_report_attempts.occurrence_key`, `public.scheduled_report_attempts.status`, `public.scheduled_report_attempts.total`, `public.scheduled_report_configs.consecutive_failures`, `public.scheduled_report_configs.last_attempt_at`, `public.scheduled_report_configs.last_attempt_error`, `public.scheduled_report_configs.last_attempt_status`
- **constraints** adicionado (6): `public.scheduled_report_attempts.scheduled_report_attempts_config_id_fkey`, `public.scheduled_report_attempts.scheduled_report_attempts_delivered_check`, `public.scheduled_report_attempts.scheduled_report_attempts_failed_check`, `public.scheduled_report_attempts.scheduled_report_attempts_pkey`, `public.scheduled_report_attempts.scheduled_report_attempts_status_check`, `public.scheduled_report_attempts.scheduled_report_attempts_total_check`
- **functions** adicionado (4): `public.backoff_scheduled_report(p_config_id uuid)`, `public.record_scheduled_report_attempt(p_config_id uuid, p_occurrence_key text, p_status text, p_delivered integer, p_total integer, p_failed integer, p_http_status integer, p_error text, p_advance_occurrence boolean)`, `public.release_scheduled_report_claim(p_config_id uuid)`, `public.talkx_insights(p_from timestamp with time zone, p_to timestamp with time zone)`
- **functions** alterado (2): `public.is_admin_or_supervisor(_user_id uuid)`, `public.trigger_due_scheduled_report_configs()`
- **indexes** adicionado (2): `public.idx_scheduled_report_attempts_config`, `public.scheduled_report_attempts_pkey`
- **lints** adicionado (1): `policy_auth_fn_not_wrapped:public.scheduled_report_attempts.scheduled_report_attempts_select_scope`
- **policies (RLS)** adicionado (1): `public.scheduled_report_attempts.scheduled_report_attempts_select_scope`
- **tabelas** adicionado (1): `public.scheduled_report_attempts`

## 2026-12-02 14:24 UTC

- **functions** alterado (2): `public.current_profile_id()`, `public.dashboard_hourly_volume(p_days integer, p_queue uuid, p_agent uuid)`

## 2026-12-02 07:23 UTC

- **functions** alterado (1): `public.talkx_campaign_recipients_page(p_campaign_id uuid, p_page_size integer, p_cursor text, p_status text, p_search text, p_segment_id uuid)`

## 2026-12-02 06:31 UTC

- **functions** alterado (2): `public.is_admin_or_supervisor(_user_id uuid)`, `public.leave_team_group(p_conversation_id uuid)`

## 2026-12-02 03:36 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages`
- **realtime** removido (7): `supabase_realtime_messages_publication:realtime.messages_2026_11_28`, `supabase_realtime_messages_publication:realtime.messages_2026_11_29`, `supabase_realtime_messages_publication:realtime.messages_2026_11_30`, `supabase_realtime_messages_publication:realtime.messages_2026_12_01`, `supabase_realtime_messages_publication:realtime.messages_2026_12_02`, `supabase_realtime_messages_publication:realtime.messages_2026_12_03`, `supabase_realtime_messages_publication:realtime.messages_2026_12_04`

## 2026-12-01 18:22 UTC

- **functions** alterado (4): `public.is_admin(_user_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.log_audit_event(p_action text, p_entity_type text, p_entity_id text, p_details jsonb, p_user_agent text)`, `public.prevent_profile_privilege_escalation()`
- **migrations** adicionado (1): `20261130160000_profiles_is_active_so_admin`

## 2026-12-01 10:18 UTC

- **functions** alterado (1): `public.talkx_campaign_heatmap(p_campaign_id uuid)`

## 2026-12-01 09:26 UTC

- **functions** alterado (2): `public.dashboard_hourly_volume(p_days integer, p_queue uuid, p_agent uuid)`, `public.dashboard_sentiment_alerts(p_since timestamp with time zone)`

## 2026-12-01 07:23 UTC

- **functions** alterado (1): `public.remove_team_member(p_conversation_id uuid, p_profile_id uuid)`

## 2026-12-01 06:31 UTC

- **functions** alterado (1): `public.get_team_inbox()`

## 2026-12-01 05:18 UTC

- **functions** alterado (2): `public.warroom_agent_today(p_date date)`, `public.warroom_queue_stats()`

## 2026-12-01 04:21 UTC

- **functions** alterado (2): `public.dashboard_kpi(p_from timestamp with time zone, p_until timestamp with time zone, p_queue uuid, p_agent uuid)`, `public.dashboard_kpi(p_since timestamp with time zone, p_queue uuid, p_agent uuid)`

## 2026-12-01 00:48 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_12_04`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_27`

## 2026-11-30 04:17 UTC

- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_26`

## 2026-11-30 01:15 UTC

- **colunas** adicionado (21): `public.conversation_ownership.contact_id`, `public.conversation_ownership.held_until`, `public.conversation_ownership.owner_kind`, `public.conversation_ownership.owner_user_id`, `public.conversation_ownership.updated_at`, `public.conversation_ownership.whatsapp_connection_id`, `public.scheduled_report_configs.claimed_at`, `public.scheduled_report_configs.claimed_until`, `public.scheduled_report_configs.last_occurrence_key`, `public.scheduled_report_configs.occurrence_key`, `public.talkx_campaigns.interactive`, `public.talkx_contact_attributes.city`, `public.talkx_contact_attributes.company`, `public.talkx_contact_attributes.crm_sentiment`, `public.talkx_contact_attributes.crm_synced_at`, `public.talkx_contact_attributes.lead_source`, `public.talkx_contact_attributes.owner_id`, `public.talkx_contact_attributes.relationship_score`, `public.talkx_contact_attributes.relationship_stage`, `public.talkx_contact_attributes.seller_name`, `public.talkx_contact_attributes.state`
- **constraints** adicionado (5): `public.conversation_ownership.conversation_ownership_contact_id_fkey`, `public.conversation_ownership.conversation_ownership_owner_kind_check`, `public.conversation_ownership.conversation_ownership_owner_user_id_fkey`, `public.conversation_ownership.conversation_ownership_pkey`, `public.talkx_campaigns.talkx_campaigns_interactive_valid`
- **functions** adicionado (17): `public.claim_scheduled_report(p_config_id uuid, p_occurrence_key text, p_lease_seconds integer)`, `public.conversation_owner(p_contact_id uuid, p_connection_id uuid)`, `public.hold_conversation(p_contact_id uuid, p_minutes integer)`, `public.messages_daily_counts(p_from timestamp with time zone, p_to timestamp with time zone)`, `public.nps_metrics(p_from timestamp with time zone, p_to timestamp with time zone)`, `public.register_conversation_ownership(p_contact_id uuid, p_connection_id uuid, p_minutes integer)`, `public.release_conversation(p_contact_id uuid, p_connection_id uuid)`, `public.release_conversation_ownership(p_contact_id uuid)`, `public.sla_first_response_by_actor(p_since timestamp with time zone)`, `public.talkx_apply_contact_attributes_batch(p_rows jsonb)`, `public.talkx_campaign_send_payload(p_campaign_id uuid, p_recipient_id uuid)`, `public.talkx_contact_attributes_batch(p_contact_ids uuid[])`, `public.talkx_interactive_is_valid(p_value jsonb)`, `public.talkx_interactive_reserve_text(p_value jsonb, p_body text)`, `public.talkx_sync_contact_attribute_mirror()`, `public.talkx_sync_seller_name_on_profile()`, `public.talkx_validate_interactive(p_value jsonb)`
- **functions** alterado (19): `public.assume_conversation(p_contact_id uuid)`, `public.can_edit_contact(p_assigned_to uuid, p_queue_id uuid)`, `public.can_edit_contact(p_assigned_to uuid, p_queue_id uuid, p_visible_agent_ids uuid[], p_profile_id uuid, p_is_admin boolean)`, `public.claim_outbound_message(p_message_id uuid, p_agent_id uuid, p_worker text, p_lease_seconds integer)`, `public.confirm_talkx_campaign_launch(p_campaign_id uuid, p_expected_revision bigint, p_confirmations jsonb)`, `public.dashboard_contact_counts(p_since timestamp with time zone, p_until timestamp with time zone, p_queue uuid, p_agent uuid)`, `public.fail_outbound_message(p_message_id uuid, p_claim_token uuid, p_retryable boolean)`, `public.get_profile_id_for_user(_user_id uuid)`, `public.guard_message_delivery_internal_fields()`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`, `public.is_valid_talkx_schedule_timezone(p_timezone text)`, `public.mark_outbound_post_started(p_message_id uuid, p_claim_token uuid)`, `public.return_conversation_to_queue(p_contact_id uuid, p_reason text)`, `public.save_talkx_campaign_draft(p_campaign_id uuid, p_expected_revision bigint, p_creation_key uuid, p_payload jsonb)`, `public.talkx_resolve_speed_pace(p_speed_profile text, p_send_interval_min integer, p_send_interval_max integer, p_typing_delay_min integer, p_typing_delay_max integer)`, `public.talkx_sync_campaign_segments(p_campaign_id uuid, p_segment_ids uuid[])`, `public.transfer_conversation(p_contact_id uuid, p_to_agent_id uuid, p_to_queue_id uuid, p_note text, p_expected_agent_id uuid, p_expect_unassigned boolean)`, `public.validate_talkx_send_weekdays(p_weekdays jsonb, p_error text)`
- **indexes** adicionado (6): `public.conversation_ownership_pkey`, `public.idx_scheduled_report_configs_next_send`, `public.talkx_contact_attributes_company_idx`, `public.talkx_contact_attributes_owner_idx`, `public.talkx_contact_attributes_stage_idx`, `public.talkx_contact_attributes_state_city_idx`
- **lints** adicionado (6): `fk_without_index:public.conversation_ownership.conversation_ownership_owner_user_id_fkey`, `policy_auth_fn_not_wrapped:public.conversation_ownership.conversation_ownership_select_staff`, `policy_auth_fn_not_wrapped:storage.objects.talkx_media_delete_proprio_ou_admin`, `policy_auth_fn_not_wrapped:storage.objects.talkx_media_insert_proprio_prefixo`, `policy_auth_fn_not_wrapped:storage.objects.talkx_media_select_proprio_ou_admin`, `policy_auth_fn_not_wrapped:storage.objects.talkx_media_update_proprio_prefixo`
- **migrations** adicionado (14): `20261127200000_pd79_outbound_post_started`, `20261129140000_dash034_nps_agregado_no_banco`, `20261129150000_dash035_heatmap_agregado_no_banco`, `20261129160000_ia108_lease_de_posse_bot_atendente`, `20261129161000_ia108_transfer_registra_posse`, `20261129162000_ia108_assumir_e_devolver_registram_posse`, `20261129170000_dash022_sla_autoria_do_fato`, `20261129171000_dash024_estoque_x_fluxo`, `20261129172000_dash084_execucao_idempotente`, `20261129173000_x061_bucket_talkx_media`, `20261129180000_x037_projecao_atributos_crm`, `20261129181000_x038_atributos_em_lotes`, `20261129190000_x119_x130_campanha_interativa`, `20261129190100_x119_rpc_rascunho_interativo`
- **policies (RLS)** adicionado (5): `public.conversation_ownership.conversation_ownership_select_staff`, `storage.objects.talkx_media_delete_proprio_ou_admin`, `storage.objects.talkx_media_insert_proprio_prefixo`, `storage.objects.talkx_media_select_proprio_ou_admin`, `storage.objects.talkx_media_update_proprio_prefixo`
- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_12_03`
- **tabelas** adicionado (1): `public.conversation_ownership`
- **triggers** adicionado (3): `public.contacts.talkx_contact_attr_mirror_ins`, `public.contacts.talkx_contact_attr_mirror_upd`, `public.profiles.talkx_seller_name_on_profile_upd`

## 2026-11-29 09:13 UTC

- **colunas** adicionado (11): `public.sla_violations.assigned_to`, `public.sla_violations.contact_id`, `public.sla_violations.detected_at`, `public.sla_violations.elapsed_minutes`, `public.sla_violations.escalation_pct`, `public.sla_violations.id`, `public.sla_violations.queue_id`, `public.sla_violations.resolved_at`, `public.sla_violations.resolved_by`, `public.sla_violations.target_minutes`, `public.sla_violations.violation_type`
- **constraints** adicionado (9): `public.sla_violations.sla_violations_assigned_to_fkey`, `public.sla_violations.sla_violations_contact_id_fkey`, `public.sla_violations.sla_violations_elapsed_minutes_check`, `public.sla_violations.sla_violations_escalation_pct_check`, `public.sla_violations.sla_violations_pkey`, `public.sla_violations.sla_violations_queue_id_fkey`, `public.sla_violations.sla_violations_resolved_by_fkey`, `public.sla_violations.sla_violations_target_minutes_check`, `public.sla_violations.sla_violations_violation_type_check`
- **functions** adicionado (4): `public.check_sla_violations()`, `public.resolve_applicable_resolution_minutes(p_contact_id uuid)`, `public.run_queue_rebalance()`, `public.sla_violation_upsert(p_contact_id uuid, p_queue_id uuid, p_assigned_to uuid, p_tipo text, p_faixa integer, p_target integer, p_elapsed integer)`
- **functions** alterado (4): `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`, `public.reassign_absent_agents(inactive_minutes integer)`, `public.reassign_overloaded_agents()`, `public.resolve_applicable_first_response_minutes(p_contact_id uuid)`
- **indexes** adicionado (3): `public.sla_violations_ativos_uidx`, `public.sla_violations_fila_ativa_idx`, `public.sla_violations_pkey`
- **lints** adicionado (3): `fk_without_index:public.sla_violations.sla_violations_assigned_to_fkey`, `fk_without_index:public.sla_violations.sla_violations_resolved_by_fkey`, `policy_auth_fn_not_wrapped:public.sla_violations.sla_violations_select_contato_visivel`
- **migrations** adicionado (2): `20261129120000_slaesc_escalonamento_automatico`, `20261129130000_par078_rebalanceamento_automatico`
- **policies (RLS)** adicionado (1): `public.sla_violations.sla_violations_select_contato_visivel`
- **tabelas** adicionado (1): `public.sla_violations`

## 2026-11-29 00:46 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_12_02`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_25`

## 2026-11-28 23:18 UTC

- **functions** alterado (1): `public.talkx_campaign_launch_checks(p_campaign_id uuid)`

## 2026-11-28 21:18 UTC

- **functions** alterado (1): `public.talkx_campaign_recipients_page(p_campaign_id uuid, p_page_size integer, p_cursor text, p_status text, p_search text, p_segment_id uuid)`

## 2026-11-28 20:18 UTC

- **functions** alterado (1): `public.talkx_monitor_panel(p_campaign_id uuid, p_window_minutes integer, p_bucket text, p_day date, p_segment_id uuid)`

## 2026-11-28 03:15 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_12_01`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_24`

## 2026-11-27 03:16 UTC

- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_23`

## 2026-11-27 02:19 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_30`

## 2026-11-27 01:14 UTC

- **functions** alterado (3): `public.archive_talkx_template(p_template_id uuid, p_archived boolean)`, `public.delete_talkx_template(p_template_id uuid)`, `public.duplicate_talkx_template(p_template_id uuid)`

## 2026-11-27 00:44 UTC

- **functions** alterado (4): `public.admin_cron_jobs_permitidos()`, `public.admin_list_cron_jobs()`, `public.admin_toggle_cron_job(p_jobname text, p_ativo boolean)`, `public.is_admin(_user_id uuid)`

## 2026-11-26 23:42 UTC

- **functions** alterado (1): `public.is_admin_or_supervisor(_user_id uuid)`

## 2026-11-26 22:22 UTC

- **functions** alterado (4): `public.is_admin_or_supervisor(_user_id uuid)`, `public.talkx_connection_send_budget(p_connection_id uuid)`, `public.talkx_connection_send_budget_internal(p_connection_id uuid)`, `public.talkx_multiplix_connection_sent_count(p_connection_id uuid, p_since timestamp with time zone)`

## 2026-11-26 20:49 UTC

- **functions** alterado (1): `public.is_admin_or_supervisor(_user_id uuid)`

## 2026-11-26 19:17 UTC

- **functions** adicionado (1): `public.webhook_dead_letter_fila(p_limit integer)`
- **functions** alterado (8): `public.admin_list_cron_jobs()`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.recalcular_retencao_copiloto(p_dias integer)`, `public.run_copilot_retention(p_target_date date)`, `public.talkx_campaign_pace(p_campaign_id uuid)`, `public.talkx_connection_send_budget(p_connection_id uuid)`, `public.talkx_connection_send_budget_internal(p_connection_id uuid)`, `public.talkx_multiplix_connection_sent_count(p_connection_id uuid, p_since timestamp with time zone)`
- **migrations** adicionado (6): `20261127130000_painel_tarefas_visiveis`, `20261127140000_fix_retencao_copiloto`, `20261127150000_recover_talkx_send_budget_internal`, `20261127160000_talkx_test_sends_grant_read`, `20261127170000_rpc_resumo_orcamento_ia`, `20261127180000_dead_letter_fila_rpc`

## 2026-11-26 17:15 UTC

- **functions** adicionado (3): `public.recalcular_retencao_copiloto(p_dias integer)`, `public.resumo_orcamento_ia(p_dias integer)`, `public.run_copilot_retention(p_target_date date)`
- **functions** removido (1): `public.run_copilot_retention()`
- **functions** alterado (5): `public.handle_new_user_role()`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.record_sla_alert(p_contact_id uuid, p_alert_type text, p_severity text)`, `public.resolve_sla_alert(p_event_id uuid)`, `public.talkx_connection_send_budget_internal(p_connection_id uuid)`
- **lints** adicionado (1): `policy_auth_fn_not_wrapped:public.copilot_retention_aggregates.admin_supervisor_retention`
- **policies (RLS)** adicionado (1): `public.copilot_retention_aggregates.admin_supervisor_retention`

## 2026-11-26 15:17 UTC

- **functions** alterado (1): `public.get_my_protection_policy()`

## 2026-11-26 13:25 UTC

- **functions** alterado (1): `public.talkx_segment_tags(p_segment uuid)`

## 2026-11-26 12:19 UTC

- **functions** adicionado (1): `public.talkx_connection_send_budget_internal(p_connection_id uuid)`
- **functions** alterado (3): `public.talkx_campaign_pace(p_campaign_id uuid)`, `public.talkx_connection_send_budget(p_connection_id uuid)`, `public.talkx_multiplix_connection_sent_count(p_connection_id uuid, p_since timestamp with time zone)`
- **migrations** adicionado (1): `20261127001500_talkx_campaign_pace_orcamento_interno`
- **migrations** alterado (1): `20261126234500_paridade_policies_admin_prod`

## 2026-11-26 04:15 UTC

- **functions** alterado (8): `public.archive_talkx_template(p_template_id uuid, p_archived boolean)`, `public.delete_talkx_template(p_template_id uuid)`, `public.duplicate_talkx_template(p_template_id uuid)`, `public.get_profile_id_for_user(_user_id uuid)`, `public.guard_talkx_template_delete()`, `public.ingest_inbound_message(p_connection_id uuid, p_phone text, p_push_name text, p_content text, p_message_type text, p_media_url text, p_external_id text, p_created_at timestamp with time zone)`, `public.is_admin(_user_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`
- **lints** adicionado (12): `policy_auth_fn_not_wrapped:public.campaign_contacts.Admins can insert campaign contacts`, `policy_auth_fn_not_wrapped:public.campaign_contacts.Admins can view campaign contacts`, `policy_auth_fn_not_wrapped:public.campaigns.Admins can insert campaigns`, `policy_auth_fn_not_wrapped:public.chatbot_flows.Admins can insert chatbot flows`, `policy_auth_fn_not_wrapped:public.followup_sequences.Admins can view followup sequences`, `policy_auth_fn_not_wrapped:public.followup_steps.Admins can view followup steps`, `policy_auth_fn_not_wrapped:public.meta_capi_events.Admins can view capi events`, `policy_auth_fn_not_wrapped:public.products.Admins can insert products`, `policy_auth_fn_not_wrapped:public.scheduled_reports.Admins can insert scheduled reports`, `policy_auth_fn_not_wrapped:public.scheduled_reports.Admins can view scheduled reports`, `policy_auth_fn_not_wrapped:public.security_alerts.Admins can insert security alerts`, `policy_auth_fn_not_wrapped:public.whatsapp_templates.Admins can insert templates`
- **migrations** adicionado (1): `20261126234500_paridade_policies_admin_prod`
- **policies (RLS)** adicionado (12): `public.campaign_contacts.Admins can insert campaign contacts`, `public.campaign_contacts.Admins can view campaign contacts`, `public.campaigns.Admins can insert campaigns`, `public.chatbot_flows.Admins can insert chatbot flows`, `public.followup_sequences.Admins can view followup sequences`, `public.followup_steps.Admins can view followup steps`, `public.meta_capi_events.Admins can view capi events`, `public.products.Admins can insert products`, `public.scheduled_reports.Admins can insert scheduled reports`, `public.scheduled_reports.Admins can view scheduled reports`, `public.security_alerts.Admins can insert security alerts`, `public.whatsapp_templates.Admins can insert templates`

## 2026-11-26 03:24 UTC

- **colunas** adicionado (10): `public.city_whitelist.city_key`, `public.city_whitelist.city_name`, `public.city_whitelist.created_at`, `public.city_whitelist.created_by`, `public.city_whitelist.id`, `public.city_whitelist.is_active`, `public.conversation_tasks.message_id`, `public.geo_blocking_settings.city_whitelist_enabled`, `public.webhook_failures.external_id`, `public.webhook_failures.replay_payload`
- **colunas** alterado (1): `public.talkx_templates.archived_at`
- **constraints** adicionado (6): `public.city_whitelist.city_whitelist_city_key_key`, `public.city_whitelist.city_whitelist_city_key_not_empty`, `public.city_whitelist.city_whitelist_city_name_check`, `public.city_whitelist.city_whitelist_created_by_fkey`, `public.city_whitelist.city_whitelist_pkey`, `public.conversation_tasks.conversation_tasks_message_id_fkey`
- **functions** adicionado (7): `public.archive_talkx_template(p_template_id uuid, p_archived boolean)`, `public.delete_talkx_template(p_template_id uuid)`, `public.duplicate_talkx_template(p_template_id uuid)`, `public.guard_talkx_template_delete()`, `public.normalize_city_name(p_city text)`, `public.remind_me_about_message(p_message_id uuid, p_remind_at timestamp with time zone, p_note text)`, `public.resolve_network_policy(p_ip text, p_country_code text, p_city text, p_endpoint text, p_default_max_requests integer, p_default_window_seconds integer)`
- **functions** removido (1): `public.resolve_network_policy(p_ip text, p_country_code text, p_endpoint text, p_default_max_requests integer, p_default_window_seconds integer)`
- **functions** alterado (11): `public.current_profile_id()`, `public.get_profile_id_for_user(_user_id uuid)`, `public.guard_talkx_template_update()`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`, `public.notify_due_tasks()`, `public.pin_message(p_message_id uuid)`, `public.report_message(p_message_id uuid, p_reason text, p_note text)`, `public.set_talkx_template_updated_at()`, `public.toggle_message_favorite(p_message_id uuid)`, `public.unpin_message(p_message_id uuid)`
- **indexes** adicionado (4): `public.city_whitelist_city_key_key`, `public.city_whitelist_pkey`, `public.idx_tasks_owner_message`, `public.webhook_failures_replay_pendente_idx`
- **lints** adicionado (4): `fk_without_index:public.city_whitelist.city_whitelist_created_by_fkey`, `fk_without_index:public.conversation_tasks.conversation_tasks_message_id_fkey`, `policy_auth_fn_not_wrapped:public.city_whitelist.Admins can manage city whitelist`, `policy_auth_fn_not_wrapped:public.whatsapp_connections.Admins can delete connections`
- **migrations** adicionado (6): `20261126010000_webhook_failures_replay`, `20261126010508_city_whitelist_network_policy`, `20261126011000_connections_delete_admin_only`, `20261126213000_talkx_template_duplicate_archive_delete`, `20261126213001_talkx_template_delete_atomic`, `20261126221500_remind_me_about_message`
- **policies (RLS)** adicionado (1): `public.city_whitelist.Admins can manage city whitelist`
- **policies (RLS)** alterado (1): `public.whatsapp_connections.Admins can delete connections`
- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_29`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_22`
- **tabelas** adicionado (1): `public.city_whitelist`
- **triggers** adicionado (1): `public.talkx_templates.trg_guard_talkx_template_delete`

## 2026-11-26 02:29 UTC

- **constraints** adicionado (2): `public.ai_providers.ai_providers_api_endpoint_safe`, `public.ai_providers.ai_providers_api_key_secret_name_safe`
- **functions** adicionado (2): `public.ai_provider_endpoint_is_safe(endpoint text)`, `public.ai_provider_secret_name_is_safe(secret_name text)`
- **functions** alterado (1): `public.crisis_room_snapshot()`
- **migrations** adicionado (1): `20261125120000_ai_providers_endpoint_secret_binding`

## 2026-11-26 01:20 UTC

- **migrations** adicionado (1): `20261125130000_ia009_kill_switch_chaves`

## 2026-11-26 00:33 UTC

- **functions** alterado (2): `public.count_multiplix_dead_letters(p_dispatch_id uuid)`, `public.list_multiplix_dead_letters(p_limit integer, p_dispatch_id uuid)`

## 2026-11-25 03:16 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_28`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_21`

## 2026-11-24 22:11 UTC

- **tabelas** alterado (225): `_bkp_261023.agent_stats`, `_bkp_261023.contacts`, `_bkp_261023.csat_surveys`, `_bkp_261023.functions_before`, `_bkp_261023.global_settings`, `_bkp_261023.policies_before`, `_bkp_261023.schema_migrations`, `_bkp_261023.team_messages`, `_bkp_261023.user_settings`, `ops.hermes_change_log`, `public._rb_message_reactions_contato_20261007001008`, `public._rb_message_reactions_one_per_agent_20261107121000`, `public._zapp_fn_before`, `public._zapp_mig133_log`, `public.agent_achievements`, `public.agent_mini_game_xp_daily`, `public.agent_presence`, `public.agent_skills`, `public.agent_stats`, `public.agent_visibility_grants`, `public.ai_budget_reservations`, `public.ai_conversation_tags`, `public.ai_jobs`, `public.ai_model_prices`, `public.ai_providers`, `public.ai_usage_logs`, `public.ai_usage_outbox`, `public.allowed_countries`, `public.app_settings`, `public.assistant_profiles`, `public.audio_meme_favorites`, `public.audio_memes`, `public.audit_logs`, `public.auto_close_config`, `public.automations`, `public.away_message_log`, `public.away_messages`, `public.blocked_countries`, `public.blocked_ips`, `public.business_hours` … (+185)
- **views** alterado (16): `ops._relation_dictionary_base`, `ops.application_data_dictionary`, `ops.managed_schema_dictionary`, `public.catalog_send_stats`, `public.channel_connections_safe`, `public.gmail_accounts_safe`, `public.password_reset_requests_safe`, `public.profiles_public`, `public.searchbox_usage_daily`, `public.talkx_campaign_metrics`, `public.talkx_campaign_optouts`, `public.talkx_engine_health`, `public.team_message_read_state`, `public.whatsapp_connections_agent`, `public.whatsapp_connections_public`, `public.whatsapp_connections_safe`

## 2026-11-24 17:13 UTC

- **colunas** adicionado (58): `ops._relation_dictionary_base.column_description`, `ops._relation_dictionary_base.column_name`, `ops._relation_dictionary_base.data_type`, `ops._relation_dictionary_base.default_or_generation_expression`, `ops._relation_dictionary_base.dictionary_scope`, `ops._relation_dictionary_base.estimated_rows`, `ops._relation_dictionary_base.foreign_key_targets`, `ops._relation_dictionary_base.generated_kind`, `ops._relation_dictionary_base.identity_generation`, `ops._relation_dictionary_base.is_nullable`, `ops._relation_dictionary_base.object_description`, `ops._relation_dictionary_base.object_name`, `ops._relation_dictionary_base.object_type`, `ops._relation_dictionary_base.ordinal_position`, `ops._relation_dictionary_base.primary_key_constraint`, `ops._relation_dictionary_base.primary_key_position`, `ops._relation_dictionary_base.rls_enabled`, `ops._relation_dictionary_base.rls_forced`, `ops._relation_dictionary_base.rls_policy_count`, `ops._relation_dictionary_base.schema_name`, `ops.application_data_dictionary.column_description`, `ops.application_data_dictionary.column_name`, `ops.application_data_dictionary.data_type`, `ops.application_data_dictionary.default_or_generation_expression`, `ops.application_data_dictionary.estimated_rows`, `ops.application_data_dictionary.foreign_key_targets`, `ops.application_data_dictionary.generated_kind`, `ops.application_data_dictionary.identity_generation`, `ops.application_data_dictionary.is_nullable`, `ops.application_data_dictionary.object_description`, `ops.application_data_dictionary.object_name`, `ops.application_data_dictionary.object_type`, `ops.application_data_dictionary.ordinal_position`, `ops.application_data_dictionary.primary_key_constraint`, `ops.application_data_dictionary.primary_key_position`, `ops.application_data_dictionary.rls_enabled`, `ops.application_data_dictionary.rls_forced`, `ops.application_data_dictionary.rls_policy_count`, `ops.application_data_dictionary.schema_name`, `ops.managed_schema_dictionary.column_description` … (+18)
- **lints** removido (405): `policy_auth_fn_not_wrapped:public.agent_achievements.Only admins can insert achievements directly`, `policy_auth_fn_not_wrapped:public.agent_achievements.Users can view own or admin all achievements`, `policy_auth_fn_not_wrapped:public.agent_skills.Admins can manage skills`, `policy_auth_fn_not_wrapped:public.agent_skills.Users can view own or admin all skills`, `policy_auth_fn_not_wrapped:public.agent_stats.Only admins can update agent stats`, `policy_auth_fn_not_wrapped:public.agent_stats.Users can insert own stats`, `policy_auth_fn_not_wrapped:public.agent_stats.Users can view agent stats`, `policy_auth_fn_not_wrapped:public.agent_visibility_grants.Admins and supervisors can manage visibility grants`, `policy_auth_fn_not_wrapped:public.agent_visibility_grants.Agents can view own grants`, `policy_auth_fn_not_wrapped:public.ai_conversation_tags.Admins can delete ai tags`, `policy_auth_fn_not_wrapped:public.ai_conversation_tags.Admins can update ai tags`, `policy_auth_fn_not_wrapped:public.ai_conversation_tags.Agents can delete tags on assigned contacts`, `policy_auth_fn_not_wrapped:public.ai_conversation_tags.Authenticated can view ai tags`, `policy_auth_fn_not_wrapped:public.ai_conversation_tags.Users can insert ai tags for assigned contacts`, `policy_auth_fn_not_wrapped:public.ai_providers.Admins can delete AI providers`, `policy_auth_fn_not_wrapped:public.ai_providers.Admins can insert AI providers`, `policy_auth_fn_not_wrapped:public.ai_providers.Admins can update AI providers`, `policy_auth_fn_not_wrapped:public.ai_providers.Admins can view AI providers`, `policy_auth_fn_not_wrapped:public.ai_usage_logs.Admins can view all AI usage logs`, `policy_auth_fn_not_wrapped:public.ai_usage_logs.Users can view own AI usage logs`, `policy_auth_fn_not_wrapped:public.allowed_countries.Admins can delete allowed countries`, `policy_auth_fn_not_wrapped:public.allowed_countries.Admins can insert allowed countries`, `policy_auth_fn_not_wrapped:public.allowed_countries.Admins can view allowed countries`, `policy_auth_fn_not_wrapped:public.audio_meme_favorites.Users manage own meme favorites`, `policy_auth_fn_not_wrapped:public.audio_memes.Authenticated users can insert audio memes`, `policy_auth_fn_not_wrapped:public.audio_memes.Authenticated users can update audio memes`, `policy_auth_fn_not_wrapped:public.audio_memes.Users can delete own audio memes`, `policy_auth_fn_not_wrapped:public.auto_close_config.Admins can manage auto-close config`, `policy_auth_fn_not_wrapped:public.automations.Admin/supervisor can create automations`, `policy_auth_fn_not_wrapped:public.automations.Admin/supervisor can delete automations`, `policy_auth_fn_not_wrapped:public.automations.Admin/supervisor can update automations`, `policy_auth_fn_not_wrapped:public.automations.Automations visible to admins only`, `policy_auth_fn_not_wrapped:public.away_messages.Admins can manage away messages`, `policy_auth_fn_not_wrapped:public.blocked_countries.Admins can delete blocked countries`, `policy_auth_fn_not_wrapped:public.blocked_countries.Admins can insert blocked countries`, `policy_auth_fn_not_wrapped:public.blocked_countries.Admins can view blocked countries`, `policy_auth_fn_not_wrapped:public.blocked_ips.Admins can delete blocked IPs`, `policy_auth_fn_not_wrapped:public.blocked_ips.Admins can insert blocked IPs`, `policy_auth_fn_not_wrapped:public.blocked_ips.Admins can update blocked IPs`, `policy_auth_fn_not_wrapped:public.blocked_ips.Only admins can view blocked IPs` … (+365)
- **policies (RLS)** removido (12): `public.campaign_contacts.Admins can insert campaign contacts`, `public.campaign_contacts.Admins can view campaign contacts`, `public.campaigns.Admins can insert campaigns`, `public.chatbot_flows.Admins can insert chatbot flows`, `public.followup_sequences.Admins can view followup sequences`, `public.followup_steps.Admins can view followup steps`, `public.meta_capi_events.Admins can view capi events`, `public.products.Admins can insert products`, `public.scheduled_reports.Admins can insert scheduled reports`, `public.scheduled_reports.Admins can view scheduled reports`, `public.security_alerts.Admins can insert security alerts`, `public.whatsapp_templates.Admins can insert templates`
- **policies (RLS)** alterado (439): `public.agent_achievements.Only admins can insert achievements directly`, `public.agent_achievements.Users can view own or admin all achievements`, `public.agent_presence.Users can insert own presence`, `public.agent_presence.Users can update own presence`, `public.agent_skills.Admins can manage skills`, `public.agent_skills.Users can view own or admin all skills`, `public.agent_stats.Only admins can update agent stats`, `public.agent_stats.Users can insert own stats`, `public.agent_stats.Users can view agent stats`, `public.agent_visibility_grants.Admins and supervisors can manage visibility grants`, `public.agent_visibility_grants.Agents can view own grants`, `public.ai_conversation_tags.Admins can delete ai tags`, `public.ai_conversation_tags.Admins can update ai tags`, `public.ai_conversation_tags.Agents can delete tags on assigned contacts`, `public.ai_conversation_tags.Authenticated can view ai tags`, `public.ai_conversation_tags.Users can insert ai tags for assigned contacts`, `public.ai_providers.Admins can delete AI providers`, `public.ai_providers.Admins can insert AI providers`, `public.ai_providers.Admins can update AI providers`, `public.ai_providers.Admins can view AI providers`, `public.ai_usage_logs.Admins can view all AI usage logs`, `public.ai_usage_logs.Users can view own AI usage logs`, `public.allowed_countries.Admins can delete allowed countries`, `public.allowed_countries.Admins can insert allowed countries`, `public.allowed_countries.Admins can view allowed countries`, `public.app_settings.app_settings_admin_all`, `public.assistant_profiles.assistant_profiles_insert`, `public.assistant_profiles.assistant_profiles_select`, `public.assistant_profiles.assistant_profiles_update`, `public.audio_meme_favorites.Users manage own meme favorites`, `public.audio_memes.Authenticated users can insert audio memes`, `public.audio_memes.Authenticated users can update audio memes`, `public.audio_memes.Users can delete own audio memes`, `public.audit_logs.Only admins can view audit logs`, `public.auto_close_config.Admins can manage auto-close config`, `public.automations.Admin/supervisor can create automations`, `public.automations.Admin/supervisor can delete automations`, `public.automations.Admin/supervisor can update automations`, `public.automations.Automations visible to admins only`, `public.away_messages.Admins can manage away messages` … (+399)
- **tabelas** alterado (6): `ops.hermes_change_log`, `public.contacts`, `public.departments`, `public.messages`, `public.role_permissions`, `public.user_roles`
- **views** adicionado (3): `ops._relation_dictionary_base`, `ops.application_data_dictionary`, `ops.managed_schema_dictionary`

## 2026-11-24 16:16 UTC

- **functions** alterado (3): `public.has_role(_user_id uuid, _role app_role)`, `public.is_admin(_user_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`

## 2026-11-24 15:13 UTC

- **functions** removido (2): `public.e2e_cleanup()`, `public.e2e_cleanup_conversation_closures()`
- **migrations** adicionado (1): `20261124120000_drop_rpcs_e2e_orfas`

## 2026-11-24 11:13 UTC

- **lints** removido (11): `policy_auth_fn_not_wrapped:public.copilot_feedback.copilot_feedback_insert`, `policy_auth_fn_not_wrapped:public.copilot_feedback.copilot_feedback_select`, `policy_auth_fn_not_wrapped:public.copilot_seller_settings.copilot_seller_settings_insert`, `policy_auth_fn_not_wrapped:public.copilot_seller_settings.copilot_seller_settings_select`, `policy_auth_fn_not_wrapped:public.copilot_seller_settings.copilot_seller_settings_update`, `policy_auth_fn_not_wrapped:public.copilot_usage.copilot_usage_insert`, `policy_auth_fn_not_wrapped:public.copilot_usage.copilot_usage_select`, `policy_auth_fn_not_wrapped:public.message_templates.Users can create their own templates`, `policy_auth_fn_not_wrapped:public.message_templates.Users can delete their own templates`, `policy_auth_fn_not_wrapped:public.message_templates.Users can update their own templates`, `policy_auth_fn_not_wrapped:public.message_templates.Users can view their templates and global ones`
- **policies (RLS)** alterado (11): `public.copilot_feedback.copilot_feedback_insert`, `public.copilot_feedback.copilot_feedback_select`, `public.copilot_seller_settings.copilot_seller_settings_insert`, `public.copilot_seller_settings.copilot_seller_settings_select`, `public.copilot_seller_settings.copilot_seller_settings_update`, `public.copilot_usage.copilot_usage_insert`, `public.copilot_usage.copilot_usage_select`, `public.message_templates.Users can create their own templates`, `public.message_templates.Users can delete their own templates`, `public.message_templates.Users can update their own templates`, `public.message_templates.Users can view their templates and global ones`

## 2026-11-24 10:13 UTC

- **lints** removido (16): `policy_auth_fn_not_wrapped:public.agent_presence.Users can insert own presence`, `policy_auth_fn_not_wrapped:public.agent_presence.Users can update own presence`, `policy_auth_fn_not_wrapped:public.assistant_profiles.assistant_profiles_insert`, `policy_auth_fn_not_wrapped:public.assistant_profiles.assistant_profiles_select`, `policy_auth_fn_not_wrapped:public.assistant_profiles.assistant_profiles_update`, `policy_auth_fn_not_wrapped:public.user_devices.Users can delete their own devices`, `policy_auth_fn_not_wrapped:public.user_devices.Users can insert their own devices`, `policy_auth_fn_not_wrapped:public.user_devices.Users can update their own devices`, `policy_auth_fn_not_wrapped:public.user_devices.Users can view their own devices`, `policy_auth_fn_not_wrapped:public.user_sessions.Authenticated can insert own sessions`, `policy_auth_fn_not_wrapped:public.user_sessions.Users can delete their own sessions`, `policy_auth_fn_not_wrapped:public.user_sessions.Users can update their own sessions`, `policy_auth_fn_not_wrapped:public.user_sessions.Users can view their own sessions`, `policy_auth_fn_not_wrapped:public.user_settings.Users can insert their own settings`, `policy_auth_fn_not_wrapped:public.user_settings.Users can update their own settings`, `policy_auth_fn_not_wrapped:public.user_settings.Users can view their own settings`
- **policies (RLS)** alterado (16): `public.agent_presence.Users can insert own presence`, `public.agent_presence.Users can update own presence`, `public.assistant_profiles.assistant_profiles_insert`, `public.assistant_profiles.assistant_profiles_select`, `public.assistant_profiles.assistant_profiles_update`, `public.user_devices.Users can delete their own devices`, `public.user_devices.Users can insert their own devices`, `public.user_devices.Users can update their own devices`, `public.user_devices.Users can view their own devices`, `public.user_sessions.Authenticated can insert own sessions`, `public.user_sessions.Users can delete their own sessions`, `public.user_sessions.Users can update their own sessions`, `public.user_sessions.Users can view their own sessions`, `public.user_settings.Users can insert their own settings`, `public.user_settings.Users can update their own settings`, `public.user_settings.Users can view their own settings`

## 2026-11-24 01:15 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_27`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_20`

## 2026-11-24 00:30 UTC

- **migrations** adicionado (1): `20261122200000_x076_talkx_ai_requests`

## 2026-11-23 23:18 UTC

- **indexes** adicionado (8): `public.idx_away_message_log_whatsapp_connection_id`, `public.idx_message_favorites_message_id`, `public.idx_message_pins_message_id`, `public.idx_message_reports_reporter_id`, `public.idx_talkx_campaign_segments_segment_id`, `public.idx_talkx_campaigns_ab_winner_decided_by`, `public.idx_talkx_campaigns_ab_winner_variant_id`, `public.idx_team_message_receipts_profile_id`
- **lints** removido (8): `fk_without_index:public.away_message_log.away_message_log_whatsapp_connection_id_fkey`, `fk_without_index:public.message_favorites.message_favorites_message_id_fkey`, `fk_without_index:public.message_pins.message_pins_message_id_fkey`, `fk_without_index:public.message_reports.message_reports_reporter_id_fkey`, `fk_without_index:public.talkx_campaign_segments.talkx_campaign_segments_segment_id_fkey`, `fk_without_index:public.talkx_campaigns.talkx_campaigns_ab_winner_decided_by_fkey`, `fk_without_index:public.talkx_campaigns.talkx_campaigns_ab_winner_variant_id_fkey`, `fk_without_index:public.team_message_receipts.team_message_receipts_profile_id_fkey`
- **tabelas** alterado (9): `_bkp_261023.agent_stats`, `_bkp_261023.contacts`, `_bkp_261023.csat_surveys`, `_bkp_261023.functions_before`, `_bkp_261023.global_settings`, `_bkp_261023.policies_before`, `_bkp_261023.schema_migrations`, `_bkp_261023.team_messages`, `_bkp_261023.user_settings`

## 2026-11-23 20:14 UTC

- **colunas** adicionado (13): `public.talkx_ai_requests.cost_usd`, `public.talkx_ai_requests.created_at`, `public.talkx_ai_requests.created_by`, `public.talkx_ai_requests.entity_id`, `public.talkx_ai_requests.entity_type`, `public.talkx_ai_requests.id`, `public.talkx_ai_requests.input_hash`, `public.talkx_ai_requests.kind`, `public.talkx_ai_requests.model`, `public.talkx_ai_requests.output`, `public.talkx_ai_requests.status`, `public.talkx_ai_requests.tokens_in`, `public.talkx_ai_requests.tokens_out`
- **constraints** adicionado (7): `public.talkx_ai_requests.talkx_ai_requests_cost_usd_check`, `public.talkx_ai_requests.talkx_ai_requests_created_by_fkey`, `public.talkx_ai_requests.talkx_ai_requests_kind_check`, `public.talkx_ai_requests.talkx_ai_requests_pkey`, `public.talkx_ai_requests.talkx_ai_requests_status_check`, `public.talkx_ai_requests.talkx_ai_requests_tokens_in_check`, `public.talkx_ai_requests.talkx_ai_requests_tokens_out_check`
- **functions** alterado (1): `public.is_admin_or_supervisor(_user_id uuid)`
- **indexes** adicionado (4): `public.talkx_ai_requests_cache_idx`, `public.talkx_ai_requests_mes_idx`, `public.talkx_ai_requests_pkey`, `public.talkx_ai_requests_usuario_dia_idx`
- **lints** adicionado (1): `policy_auth_fn_not_wrapped:public.talkx_ai_requests.talkx_ai_requests_admin_read`
- **migrations** adicionado (1): `20261122190000_ia055_precos_entrada_e_saida`
- **policies (RLS)** adicionado (1): `public.talkx_ai_requests.talkx_ai_requests_admin_read`
- **tabelas** adicionado (1): `public.talkx_ai_requests`

## 2026-11-23 06:31 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_26`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_19`

## 2026-11-22 19:11 UTC

- **constraints** alterado (1): `public.ai_model_prices.ai_model_prices_unit_check`
- **functions** alterado (1): `public.ai_usage_cost_summary(p_since timestamp with time zone, p_until timestamp with time zone, p_top_functions integer)`

## 2026-11-22 12:17 UTC

- **colunas** adicionado (7): `public.assistant_profiles.ajuda`, `public.assistant_profiles.atividade`, `public.assistant_profiles.created_at`, `public.assistant_profiles.foco`, `public.assistant_profiles.tom`, `public.assistant_profiles.updated_at`, `public.assistant_profiles.user_id`
- **constraints** adicionado (5): `public.assistant_profiles.assistant_profiles_ajuda_check`, `public.assistant_profiles.assistant_profiles_atividade_check`, `public.assistant_profiles.assistant_profiles_pkey`, `public.assistant_profiles.assistant_profiles_tom_check`, `public.assistant_profiles.assistant_profiles_user_id_fkey`
- **indexes** adicionado (1): `public.assistant_profiles_pkey`
- **lints** adicionado (3): `policy_auth_fn_not_wrapped:public.assistant_profiles.assistant_profiles_insert`, `policy_auth_fn_not_wrapped:public.assistant_profiles.assistant_profiles_select`, `policy_auth_fn_not_wrapped:public.assistant_profiles.assistant_profiles_update`
- **migrations** adicionado (1): `20261121190000_assistant_profiles`
- **policies (RLS)** adicionado (3): `public.assistant_profiles.assistant_profiles_insert`, `public.assistant_profiles.assistant_profiles_select`, `public.assistant_profiles.assistant_profiles_update`
- **tabelas** adicionado (1): `public.assistant_profiles`

## 2026-11-22 03:16 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_25`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_18`

## 2026-11-21 21:10 UTC

- **functions** alterado (1): `public.talkx_campaign_segment_progress(p_campaign_id uuid)`

## 2026-11-21 12:17 UTC

- **functions** adicionado (2): `public.get_scheduled_report_cron_secret()`, `public.trigger_due_scheduled_report_configs()`
- **migrations** adicionado (1): `20261120080000_scheduled_report_cron`
- **vault secrets (nomes)** adicionado (1): `scheduled_report_cron_secret`

## 2026-11-21 04:14 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_24`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_17`

## 2026-11-20 05:14 UTC

- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_16`

## 2026-11-20 02:18 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_23`

## 2026-11-19 11:13 UTC

- **functions** adicionado (1): `public.set_talkx_campaign_ab(p_campaign_id uuid, p_expected_revision bigint, p_ab_enabled boolean, p_ab_metric text, p_ab_min_sample integer)`
- **functions** alterado (3): `public.is_admin_or_supervisor(_user_id uuid)`, `public.persist_talkx_recipient_message_snapshot(p_recipient_id uuid, p_claim_token uuid, p_personalized_message text, p_media_url text, p_media_type text, p_variant_id uuid)`, `public.talkx_next_recipients(p_campaign_id uuid, p_limit integer)`
- **migrations** adicionado (3): `20261118210000_talkx_next_recipients_variant_id`, `20261118220000_talkx_snapshot_variante_primeiro_vale`, `20261119010000_talkx_set_campaign_ab`
- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_22`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_15`

## 2026-11-18 21:12 UTC

- **colunas** adicionado (6): `public.talkx_campaigns.ab_enabled`, `public.talkx_campaigns.ab_metric`, `public.talkx_campaigns.ab_min_sample`, `public.talkx_campaigns.ab_winner_decided_at`, `public.talkx_campaigns.ab_winner_decided_by`, `public.talkx_campaigns.ab_winner_variant_id`
- **constraints** adicionado (4): `public.talkx_campaigns.talkx_campaigns_ab_metric_check`, `public.talkx_campaigns.talkx_campaigns_ab_min_sample_check`, `public.talkx_campaigns.talkx_campaigns_ab_winner_decided_by_fkey`, `public.talkx_campaigns.talkx_campaigns_ab_winner_variant_id_fkey`
- **constraints** alterado (1): `public.talkx_campaign_events.talkx_campaign_events_type_check`
- **functions** adicionado (2): `public.decide_talkx_ab_winner(p_campaign_id uuid, p_variant_id uuid)`, `public.talkx_campaign_variant_stats(p_campaign_id uuid)`
- **functions** alterado (4): `public.is_admin_or_supervisor(_user_id uuid)`, `public.snapshot_talkx_campaign_audience(p_campaign_id uuid, p_expected_revision bigint)`, `public.talkx_assign_variant(p_contact_id uuid, p_template_id uuid)`, `public.talkx_audience_query(p_rules jsonb, p_contact_ids uuid[], p_respect_suppression boolean)`
- **lints** adicionado (2): `fk_without_index:public.talkx_campaigns.talkx_campaigns_ab_winner_decided_by_fkey`, `fk_without_index:public.talkx_campaigns.talkx_campaigns_ab_winner_variant_id_fkey`
- **migrations** adicionado (1): `20261118190000_talkx_x065_ab_campanha`

## 2026-11-18 20:14 UTC

- **migrations** adicionado (1): `20261118200000_talkx_cron_indice_falha_suave`

## 2026-11-18 15:13 UTC

- **functions** adicionado (2): `public.talkx_template_library_stats(p_days integer, p_top integer)`, `public.talkx_template_stats(p_template_id uuid, p_from timestamp with time zone, p_to timestamp with time zone)`
- **functions** alterado (2): `public.talkx_template_library_kpis()`, `public.talkx_template_metrics(p_template_id uuid)`
- **migrations** adicionado (1): `20261117120000_talkx_x091_template_stats_rpcs`

## 2026-11-18 03:16 UTC

- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_14`

## 2026-11-18 01:15 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_21`

## 2026-11-17 17:18 UTC

- **functions** alterado (3): `public.current_profile_id()`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_team_conversation_member(_user_id uuid, _conversation_id uuid)`
- **migrations** adicionado (1): `20261021000000_recreate_team_message_receipt_policies_canonical`

## 2026-11-17 16:18 UTC

- **functions** alterado (9): `public.complete_talkx_campaign_if_drained(p_campaign_id uuid)`, `public.get_talkx_cron_secret()`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.kick_talkx_campaign(p_campaign_id uuid)`, `public.purge_talkx_expired_data(p_limit integer)`, `public.sweep_talkx_stuck_recipients(p_limit integer)`, `public.talkx_engine_alerts()`, `public.talkx_engine_cron_runs(p_limit integer)`, `public.trigger_talkx_engine_tick()`
- **migrations** adicionado (1): `20261117110000_talkx_cron_tick_lock_e_janela`

## 2026-11-17 04:15 UTC

- **functions** alterado (1): `public.commit_copilot_tick(p_session_id uuid, p_state_version integer, p_patch jsonb, p_insights jsonb)`

## 2026-11-17 00:35 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_20`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_13`

## 2026-11-16 16:18 UTC

- **colunas** adicionado (10): `public.copilot_retention_aggregates.agg_date`, `public.copilot_retention_aggregates.avg_temperature`, `public.copilot_retention_aggregates.brinde_complete`, `public.copilot_retention_aggregates.created_at`, `public.copilot_retention_aggregates.id`, `public.copilot_retention_aggregates.insights_gen`, `public.copilot_retention_aggregates.profile_id`, `public.copilot_retention_aggregates.sessions_opened`, `public.copilot_retention_aggregates.ticks_processed`, `public.copilot_retention_aggregates.updated_at`
- **constraints** adicionado (3): `public.copilot_retention_aggregates.copilot_retention_aggregates_pkey`, `public.copilot_retention_aggregates.copilot_retention_aggregates_profile_id_agg_date_key`, `public.copilot_retention_aggregates.copilot_retention_aggregates_profile_id_fkey`
- **functions** adicionado (1): `public.run_copilot_retention()`
- **indexes** adicionado (4): `public.copilot_retention_aggregates_pkey`, `public.copilot_retention_aggregates_profile_id_agg_date_key`, `public.idx_copilot_insights_created_at`, `public.idx_copilot_retention_profile_date`
- **lints** adicionado (1): `policy_auth_fn_not_wrapped:public.copilot_retention_aggregates.own_retention`
- **migrations** adicionado (1): `20261115050000_copilot_retention_aggregates`
- **policies (RLS)** adicionado (2): `public.copilot_retention_aggregates.own_retention`, `public.copilot_retention_aggregates.service_role_retention`
- **tabelas** adicionado (1): `public.copilot_retention_aggregates`

## 2026-11-16 15:21 UTC

- **functions** adicionado (1): `public.commit_copilot_tick(p_session_id uuid, p_state_version integer, p_patch jsonb, p_insights jsonb)`
- **functions** alterado (1): `public.is_admin_or_supervisor(_user_id uuid)`
- **migrations** adicionado (2): `20261115030000_commit_copilot_tick`, `20261115040000_copilot_rls_supervisor`
- **policies (RLS)** alterado (6): `public.copilot_conversation_scores.copilot_conversation_scores_insert`, `public.copilot_conversation_scores.copilot_conversation_scores_select`, `public.copilot_conversation_scores.copilot_conversation_scores_update`, `public.copilot_help_requests.copilot_help_requests_select`, `public.copilot_learning_moments.copilot_learning_moments_insert`, `public.copilot_learning_moments.copilot_learning_moments_select`

## 2026-11-16 04:17 UTC

- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_12`

## 2026-11-16 03:18 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_19`

## 2026-11-15 20:12 UTC

- **functions** alterado (3): `public.auto_pause_instance(p_instance text, p_minutes integer, p_reason text)`, `public.pause_instance(p_instance text, p_minutes integer, p_reason text)`, `public.resume_instance(p_instance text)`

## 2026-11-15 06:21 UTC

- **functions** alterado (8): `public.get_multiplix_cron_secret()`, `public.is_instance_paused(p_instance text)`, `public.multiplix_connection_daily_usage(p_connection_id uuid)`, `public.multiplix_dispatch_window_is_open(p_dispatch_id uuid)`, `public.sweep_multiplix_stuck_items(p_limit integer)`, `public.sweep_multiplix_stuck_recipients(p_limit integer)`, `public.transition_multiplix_dispatch(p_dispatch_id uuid, p_action text, p_pause_reason text)`, `public.trigger_pending_multiplix_dispatches()`
- **migrations** adicionado (1): `20261115020000_multiplix_retoma_instance_paused`

## 2026-11-15 03:16 UTC

- **colunas** adicionado (1): `public.copilot_sessions.last_contact_message_at`
- **functions** adicionado (1): `public.enqueue_copilot_tick_on_contact_message()`
- **migrations** adicionado (1): `20261115010000_copilot_live_motor`
- **triggers** adicionado (1): `public.messages.trg_copilot_tick_on_contact_message`

## 2026-11-15 02:18 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_18`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_11`

## 2026-11-14 19:10 UTC

- **colunas** adicionado (4): `public.away_message_log.contact_id`, `public.away_message_log.id`, `public.away_message_log.sent_at`, `public.away_message_log.whatsapp_connection_id`
- **constraints** adicionado (3): `public.away_message_log.away_message_log_contact_id_fkey`, `public.away_message_log.away_message_log_pkey`, `public.away_message_log.away_message_log_whatsapp_connection_id_fkey`
- **functions** adicionado (2): `public.record_away_message(p_contact_id uuid, p_connection_id uuid)`, `public.should_send_away_message(p_contact_id uuid, p_connection_id uuid)`
- **functions** alterado (16): `public.accept_department_invite(p_code text)`, `public.admin_set_role(_user_id uuid, _role app_role)`, `public.create_department_invite(p_department_id uuid, p_max_uses integer, p_expires_hours integer)`, `public.fail_outbound_message(p_message_id uuid, p_claim_token uuid, p_retryable boolean)`, `public.is_admin(_user_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_within_business_hours(connection_id uuid)`, `public.merge_brinde_state(p_session_id uuid, p_delta jsonb, p_version integer)`, `public.merge_contacts_atomic(p_primary_id uuid, p_secondary_ids uuid[], p_merged_fields jsonb)`, `public.multiplix_bump_version_on_dispatch_edit()`, `public.multiplix_confirm_dispatch(p_dispatch_id uuid, p_actor_id uuid, p_allow_manage_all boolean, p_expected_version integer, p_scheduled_at timestamp with time zone, p_correlation_id uuid)`, `public.reject_repeated_conversation_closure_without_reopen()`, `public.require_contact_edit_permission(p_contact_id uuid)`, `public.set_conversation_status(p_contact_id uuid, p_next text, p_reason text)`, `public.set_conversations_status(p_contact_ids uuid[], p_next text, p_expected_current text, p_reason text, p_restore boolean)`, `public.transition_multiplix_dispatch(p_dispatch_id uuid, p_action text, p_pause_reason text)`
- **indexes** adicionado (2): `public.away_message_log_pkey`, `public.idx_away_message_log_contato_conexao_sent_at`
- **lints** adicionado (3): `fk_without_index:public.away_message_log.away_message_log_whatsapp_connection_id_fkey`, `policy_auth_fn_not_wrapped:public.department_invites.dept_invites_select_admin`, `rls_no_policies:public.away_message_log`
- **migrations** adicionado (6): `20261113170200_away_message_rpcs`, `20261114120000_set_conversations_status_encerramento_repetido`, `20261114120500_merge_contacts_phone_secundario_unique`, `20261114121000_department_invites_restringe_select`, `20261114130000_multiplix_start_exige_confirmacao`, `20261114173000_fix_merge_brinde_state_execute_grant`
- **policies (RLS)** adicionado (1): `public.department_invites.dept_invites_select_admin`
- **policies (RLS)** removido (1): `public.department_invites.dept_invites_select_authenticated`
- **tabelas** adicionado (1): `public.away_message_log`

## 2026-11-14 14:29 UTC

- **functions** alterado (1): `public.set_conversation_status(p_contact_id uuid, p_next text, p_reason text)`

## 2026-11-14 05:09 UTC

- **constraints** removido (1): `public.user_roles.user_roles_no_special_agent`
- **constraints** alterado (1): `public.contacts.chk_conversation_status_values`
- **functions** adicionado (4): `public.guard_conversation_status_direct_update()`, `public.set_conversations_status(p_contact_ids uuid[], p_next text, p_expected_current text, p_reason text, p_restore boolean)`, `public.sweep_stuck_outbound_messages(p_min_age interval, p_limit integer)`, `public.transfer_conversation(p_contact_id uuid, p_to_agent_id uuid, p_to_queue_id uuid, p_note text, p_expected_agent_id uuid, p_expect_unassigned boolean)`
- **functions** removido (1): `public.transfer_conversation(p_contact_id uuid, p_to_agent_id uuid, p_to_queue_id uuid, p_note text, p_expected_agent_id uuid)`
- **functions** alterado (24): `public.admin_set_role(_user_id uuid, _role app_role)`, `public.can_edit_contact(p_assigned_to uuid, p_queue_id uuid)`, `public.can_edit_contact(p_assigned_to uuid, p_queue_id uuid, p_visible_agent_ids uuid[], p_profile_id uuid, p_is_admin boolean)`, `public.dispatch_scheduled_messages(p_limit integer)`, `public.effective_role(_user_id uuid)`, `public.enforce_conversation_status_transition()`, `public.enqueue_group_outbound_message(p_group_id uuid, p_client_message_id uuid, p_content text, p_message_type text, p_media_url text, p_reply_to_id uuid, p_whatsapp_connection_id uuid, p_caption text)`, `public.enqueue_outbound_message(p_contact_id uuid, p_client_message_id uuid, p_content text, p_message_type text, p_media_url text, p_reply_to_id uuid, p_whatsapp_connection_id uuid, p_caption text)`, `public.enqueue_rich_outbound_message(p_contact_id uuid, p_client_message_id uuid, p_display_content text, p_message_type text, p_delivery_payload jsonb, p_reply_to_id uuid, p_whatsapp_connection_id uuid)`, `public.force_conversation_closure_author()`, `public.get_my_protection_policy()`, `public.get_profile_id_for_user(_user_id uuid)`, `public.has_role(_user_id uuid, _role app_role)`, `public.is_admin(_user_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`, `public.log_message_attempt(p_message_id uuid, p_attempt_no integer, p_outcome text, p_error_code text, p_error_message text, p_provider_status integer, p_provider_response jsonb, p_duration_ms integer)`, `public.mark_outbound_post_started(p_message_id uuid, p_claim_token uuid)`, `public.multiplix_audiences_validate_shared_roles()`, `public.require_contact_edit_permission(p_contact_id uuid)`, `public.resolve_outbound_whatsapp_connection(p_explicit_connection_id uuid, p_assigned_connection_id uuid)`, `public.set_conversation_status(p_contact_id uuid, p_next text, p_reason text)`, `public.sync_profile_role_from_user_roles()`, `public.user_has_permission(_user_id uuid, _permission_name text)`
- **migrations** adicionado (5): `20261113171300_conversation_status_regras_e_so_por_rpc`, `20261113171400_varredura_mensagens_presas_em_enviando`, `20261113171500_transfer_conversation_cas_sem_dono`, `20261113171600_agendadas_conexao_do_contato_caida`, `20261113172000_remove_enum_special_agent`
- **triggers** adicionado (1): `public.contacts.trg_contacts_conversation_status_rpc_only`
- **types/enums** alterado (1): `public.app_role`

## 2026-11-14 03:48 UTC

- **lints** removido (1): `view_security_definer:public.catalog_send_stats`
- **views** alterado (1): `public.catalog_send_stats`

## 2026-11-14 03:15 UTC

- **constraints** alterado (1): `public.chatbot_flows.chatbot_flows_trigger_type_check`
- **functions** adicionado (1): `public.update_own_profile(p_display_name text, p_avatar_url text, p_phone text, p_signature text, p_birthday text)`
- **functions** removido (1): `public.update_own_profile(p_display_name text, p_avatar_url text, p_phone text, p_email text, p_signature text, p_birthday text)`
- **functions** alterado (21): `public.add_agent_xp(p_profile_id uuid, p_xp integer)`, `public.ai_is_canonical_churn_risk(p_value text)`, `public.ai_is_canonical_priority(p_value text)`, `public.ai_is_canonical_sentiment(p_value text)`, `public.ai_is_canonical_urgency(p_value text)`, `public.ai_text_array(p_value jsonb)`, `public.copilot_sessions_updated_at()`, `public.current_profile_id()`, `public.enqueue_outbound_message(p_contact_id uuid, p_client_message_id uuid, p_content text, p_message_type text, p_media_url text, p_reply_to_id uuid, p_whatsapp_connection_id uuid, p_caption text)`, `public.grant_agent_achievement(p_profile_id uuid, p_type text, p_name text, p_description text, p_xp_reward integer)`, `public.handle_conversation_closure_gamification()`, `public.increment_agent_messages(p_profile_id uuid, p_type text)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)`, `public.is_within_business_hours(connection_id uuid)`, `public.secd_caller_ok(p_subject_user_id uuid, p_admin_only boolean)`, `public.set_default_whatsapp_connection(p_connection_id uuid)`, `public.talk_me_eligible_waiting_contacts(p_queue_id uuid, p_contact_id uuid)`, `public.talk_me_list_pending_messages(p_contact_id uuid, p_limit integer)`, `public.talkx_campaign_window_open(p_campaign_id uuid, p_at timestamp with time zone)`, `public.update_agent_streak(p_profile_id uuid, p_increment boolean)`
- **indexes** adicionado (3): `public.chatbot_flows_ai_l1_one_active_idx`, `public.idx_audit_logs_details_path_ops`, `public.sla_configurations_single_active_default_idx`
- **lints** adicionado (1): `policy_auth_fn_not_wrapped:storage.objects.whatsapp media readable via visible message`
- **lints** removido (2): `policy_auth_fn_not_wrapped:public.audit_logs.Only admins can view audit logs`, `policy_auth_fn_not_wrapped:storage.objects.Users can delete own team chat files`
- **migrations** adicionado (12): `20261113150000_audit_logs_trilha_conexao_rapida`, `20261113170000_fix_search_path_funcoes_ai_copilot`, `20261113170100_revoke_maintain_anon_authenticated`, `20261113170300_reaplica_business_hours_overnight`, `20261113170400_reaplica_whatsapp_media_select_scope`, `20261113170500_reaplica_talk_me_pending_history`, `20261113170600_reaplica_gamification_revoke_rpcs`, `20261113170700_reaplica_sla_single_default`, `20261113170800_reaplica_talkx_n102_window`, `20261113170900_reaplica_update_own_profile_sem_email`, `20261113171100_reaplica_chatbot_flows_ai_l1`, `20261113171200_reaplica_parciais_comments_team_chat_delete`
- **policies (RLS)** alterado (3): `public.audit_logs.Only admins can view audit logs`, `storage.objects.Users can delete own team chat files`, `storage.objects.whatsapp media readable via visible message`

## 2026-11-14 01:21 UTC

- **functions** alterado (5): `public.fail_outbound_message(p_message_id uuid, p_claim_token uuid, p_retryable boolean)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.resolve_unconfirmed_message(p_message_id uuid, p_outcome text)`, `public.talkx_campaign_recipients_page(p_campaign_id uuid, p_page_size integer, p_cursor text, p_status text, p_search text, p_segment_id uuid)`, `public.talkx_suppression_reasons_guard()`
- **indexes** adicionado (1): `public.talkx_suppression_reasons_label_lower_key`
- **migrations** adicionado (3): `20261112170000_resolve_unconfirmed_somente_sending`, `20261112171000_talkx_recipients_page_aceita_cancelled`, `20261112172000_talkx_suppression_reasons_hardening`
- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_17`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_10`

## 2026-11-13 23:34 UTC

- **functions** alterado (2): `public.has_role(_user_id uuid, _role app_role)`, `public.set_instance_token(p_connection_id uuid, p_token text)`

## 2026-11-13 17:50 UTC

- **roles** adicionado (1): `zapp_agente_leitura`
- **roles** alterado (1): `postgres`

## 2026-11-13 16:05 UTC

- **functions** adicionado (2): `public.force_conversation_closure_author()`, `public.resolve_outbound_whatsapp_connection(p_explicit_connection_id uuid, p_assigned_connection_id uuid)`
- **functions** removido (1): `public.transfer_conversation(p_contact_id uuid, p_to_agent_id uuid, p_to_queue_id uuid, p_note text)`
- **functions** alterado (5): `public.enqueue_group_outbound_message(p_group_id uuid, p_client_message_id uuid, p_content text, p_message_type text, p_media_url text, p_reply_to_id uuid, p_whatsapp_connection_id uuid, p_caption text)`, `public.enqueue_outbound_message(p_contact_id uuid, p_client_message_id uuid, p_content text, p_message_type text, p_media_url text, p_reply_to_id uuid, p_whatsapp_connection_id uuid, p_caption text)`, `public.enqueue_rich_outbound_message(p_contact_id uuid, p_client_message_id uuid, p_display_content text, p_message_type text, p_delivery_payload jsonb, p_reply_to_id uuid, p_whatsapp_connection_id uuid)`, `public.get_profile_id_for_user(_user_id uuid)`, `public.transfer_conversation(p_contact_id uuid, p_to_agent_id uuid, p_to_queue_id uuid, p_note text, p_expected_agent_id uuid)`
- **migrations** adicionado (3): `20261113130000_envio_sem_conexao_de_teste_nem_fallback_silencioso`, `20261113130100_transfer_conversation_unica_e_fila_aguardando`, `20261113130300_conversation_closures_closed_by_do_autor`
- **policies (RLS)** alterado (1): `public.conversation_closures.Agents can create closures for their contacts`
- **triggers** adicionado (1): `public.conversation_closures.trg_conversation_closures_force_author`

## 2026-11-13 03:45 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_16`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_09`

## 2026-11-13 02:51 UTC

- **functions** alterado (5): `public.is_admin_or_supervisor(_user_id uuid)`, `public.mark_pause_investigated(p_pause_id uuid, p_notes text)`, `public.talkx_blacklist_audit_trigger()`, `public.talkx_blacklist_no_delete()`, `public.talkx_campaign_recipients_page(p_campaign_id uuid, p_page_size integer, p_cursor text, p_status text, p_search text, p_segment_id uuid)`

## 2026-11-12 22:24 UTC

- **migrations** alterado (2): `20261031160000_copilot_radar_delta_columns`, `20261112160000_talkx_blacklist_reconcilia_e_higiene`

## 2026-11-12 21:13 UTC

- **colunas** adicionado (2): `public.talkx_blacklist.import_batch_id`, `public.talkx_blacklist.removal_reason`
- **functions** adicionado (1): `public.talkx_blacklist_no_delete()`
- **functions** alterado (3): `public.mark_pause_investigated(p_pause_id uuid, p_notes text)`, `public.sanitize_reset_request()`, `public.talkx_blacklist_audit_trigger()`
- **indexes** adicionado (3): `public.idx_instance_pauses_investigated_by`, `public.idx_talkx_blacklist_reason_code`, `public.idx_talkx_suppression_reasons_created_by`
- **lints** removido (4): `fk_without_index:public.instance_pauses.instance_pauses_investigated_by_fkey`, `fk_without_index:public.talkx_blacklist.talkx_blacklist_reason_code_fk`, `fk_without_index:public.talkx_suppression_reasons.talkx_suppression_reasons_created_by_fkey`, `policy_auth_fn_not_wrapped:public.talkx_blacklist.Admins can remove from blacklist`
- **migrations** adicionado (1): `20261112160000_talkx_blacklist_reconcilia_e_higiene`
- **policies (RLS)** removido (1): `public.talkx_blacklist.Admins can remove from blacklist`
- **triggers** adicionado (2): `public.talkx_blacklist.trg_talkx_blacklist_audit`, `public.talkx_blacklist.trg_talkx_blacklist_no_delete`

## 2026-11-12 11:37 UTC

- **colunas** adicionado (6): `public.copilot_insights.data`, `public.copilot_insights.latency_ms`, `public.copilot_insights.tier`, `public.copilot_sessions.intent`, `public.copilot_sessions.last_processed_message_at`, `public.copilot_sessions.sentiment`
- **colunas** alterado (1): `public.copilot_sessions.comm_style`
- **constraints** adicionado (1): `public.copilot_insights.copilot_insights_tier_check`
- **functions** alterado (1): `public.mark_outbound_post_started(p_message_id uuid, p_claim_token uuid)`
- **migrations** adicionado (1): `20261031160000_copilot_radar_delta_columns`

## 2026-11-12 11:05 UTC

- **functions** alterado (1): `public.resolve_unconfirmed_message(p_message_id uuid, p_outcome text)`

## 2026-11-12 10:18 UTC

- **colunas** adicionado (2): `public.messages.delivery_post_started_at`, `public.messages.manually_resolved_at`
- **colunas** alterado (1): `public.talkx_blacklist.reason_code`
- **constraints** adicionado (1): `public.talkx_blacklist.talkx_blacklist_reason_code_fk`
- **functions** adicionado (7): `public.mark_outbound_post_started(p_message_id uuid, p_claim_token uuid)`, `public.resolve_unconfirmed_message(p_message_id uuid, p_outcome text)`, `public.talkx_blacklist_audit_trigger()`, `public.talkx_blacklist_reason_active_guard()`, `public.talkx_block_recipient(p_recipient_id uuid)`, `public.talkx_campaign_recipients_page(p_campaign_id uuid, p_page_size integer, p_cursor text, p_status text, p_search text, p_segment_id uuid)`, `public.talkx_suppress_contact(p_contact_id uuid, p_phone text, p_reason text, p_reason_code text, p_origin text, p_source_message_id uuid, p_campaign_id uuid)`
- **functions** removido (2): `public.talkx_campaign_recipients_page(p_campaign_id uuid, p_page_size integer, p_cursor text, p_status text, p_search text)`, `public.talkx_suppress_contact(p_contact_id uuid, p_phone text, p_reason text, p_reason_code talkx_blacklist_reason, p_origin text, p_source_message_id uuid, p_campaign_id uuid)`
- **functions** alterado (5): `public.claim_outbound_message(p_message_id uuid, p_agent_id uuid, p_worker text, p_lease_seconds integer)`, `public.fail_outbound_message(p_message_id uuid, p_claim_token uuid, p_retryable boolean)`, `public.guard_message_delivery_internal_fields()`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.talkx_suppression_reasons_guard()`
- **lints** adicionado (1): `fk_without_index:public.talkx_blacklist.talkx_blacklist_reason_code_fk`
- **migrations** adicionado (5): `20261107180000_talkx_campaign_recipients_page_add_segment`, `20261108100000_talkx_suppression_reasons`, `20261108204000_revoke_anon_select_grants_all_tables`, `20261111160000_outbound_post_started`, `20261111170000_talkx_block_recipient`
- **triggers** adicionado (1): `public.talkx_blacklist.trg_talkx_blacklist_reason_active`
- **types/enums** removido (1): `public.talkx_blacklist_reason`
- **views** alterado (1): `public.talkx_campaign_optouts`

## 2026-11-12 09:00 UTC

- **functions** alterado (2): `public.is_admin_or_supervisor(_user_id uuid)`, `public.talkx_suppress_contact(p_contact_id uuid, p_phone text, p_reason text, p_reason_code talkx_blacklist_reason, p_origin text, p_source_message_id uuid, p_campaign_id uuid)`

## 2026-11-12 03:35 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_15`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_08`

## 2026-11-12 02:15 UTC

- **functions** alterado (3): `public.talkx_campaign_queue_by_segment(p_campaign_id uuid)`, `public.talkx_campaign_ranking(p_limit integer, p_metric text)`, `public.talkx_top_segments(p_limit integer)`

## 2026-11-12 01:38 UTC

- **functions** alterado (3): `public.get_profile_id_for_user(_user_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.mark_pause_investigated(p_pause_id uuid, p_notes text)`

## 2026-11-12 00:07 UTC

- **colunas** adicionado (3): `public.instance_pauses.investigated_at`, `public.instance_pauses.investigated_by`, `public.instance_pauses.investigation_notes`
- **constraints** adicionado (4): `public.instance_pauses.instance_pauses_investigacao_completa`, `public.instance_pauses.instance_pauses_investigated_by_fkey`, `public.instance_pauses.instance_pauses_notas_sem_html`, `public.instance_pauses.instance_pauses_notas_tamanho`
- **functions** adicionado (1): `public.mark_pause_investigated(p_pause_id uuid, p_notes text)`
- **functions** alterado (2): `public.get_profile_id_for_user(_user_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`
- **lints** adicionado (1): `fk_without_index:public.instance_pauses.instance_pauses_investigated_by_fkey`
- **migrations** adicionado (1): `20261111181000_instance_pause_investigation`

## 2026-11-11 22:22 UTC

- **colunas** adicionado (9): `public.copilot_sessions.brinde_state`, `public.talkx_suppression_reasons.active`, `public.talkx_suppression_reasons.code`, `public.talkx_suppression_reasons.created_at`, `public.talkx_suppression_reasons.created_by`, `public.talkx_suppression_reasons.is_system`, `public.talkx_suppression_reasons.label`, `public.talkx_suppression_reasons.sort_order`, `public.talkx_suppression_reasons.tone`
- **constraints** adicionado (4): `public.talkx_suppression_reasons.talkx_suppression_reasons_code_check`, `public.talkx_suppression_reasons.talkx_suppression_reasons_created_by_fkey`, `public.talkx_suppression_reasons.talkx_suppression_reasons_pkey`, `public.talkx_suppression_reasons.talkx_suppression_reasons_tone_check`
- **functions** adicionado (1): `public.talkx_suppression_reasons_guard()`
- **functions** alterado (3): `public.create_department_invite(p_department_id uuid, p_max_uses integer, p_expires_hours integer)`, `public.is_admin_or_supervisor(_user_id uuid)`, `public.talkx_suppress_contact(p_contact_id uuid, p_phone text, p_reason text, p_reason_code talkx_blacklist_reason, p_origin text, p_source_message_id uuid, p_campaign_id uuid)`
- **indexes** adicionado (1): `public.talkx_suppression_reasons_pkey`
- **lints** adicionado (3): `fk_without_index:public.talkx_suppression_reasons.talkx_suppression_reasons_created_by_fkey`, `policy_auth_fn_not_wrapped:public.talkx_suppression_reasons.talkx_suppression_reasons_update`, `policy_auth_fn_not_wrapped:public.talkx_suppression_reasons.talkx_suppression_reasons_write`
- **migrations** adicionado (2): `20261031140000_copilot_sessions_brinde_state`, `20261108090000_fix_create_department_invite_search_path`
- **policies (RLS)** adicionado (3): `public.talkx_suppression_reasons.talkx_suppression_reasons_read`, `public.talkx_suppression_reasons.talkx_suppression_reasons_update`, `public.talkx_suppression_reasons.talkx_suppression_reasons_write`
- **tabelas** adicionado (1): `public.talkx_suppression_reasons`
- **triggers** adicionado (1): `public.talkx_suppression_reasons.talkx_suppression_reasons_guard_trigger`

## 2026-11-11 17:44 UTC

- **functions** alterado (4): `public.claim_outbound_message(p_message_id uuid, p_agent_id uuid, p_worker text, p_lease_seconds integer)`, `public.fail_outbound_message(p_message_id uuid, p_claim_token uuid, p_retryable boolean)`, `public.guard_message_delivery_internal_fields()`, `public.is_admin_or_supervisor(_user_id uuid)`

## 2026-11-11 01:18 UTC

- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_07`

## 2026-11-11 00:35 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_14`

## 2026-11-10 16:16 UTC

- **functions** alterado (1): `public.is_admin_or_supervisor(_user_id uuid)`

## 2026-11-10 02:43 UTC

- **functions** alterado (2): `public.current_profile_id()`, `public.is_admin(_user_id uuid)`

## 2026-11-10 01:34 UTC

- **functions** alterado (1): `public.merge_brinde_state(p_session_id uuid, p_delta jsonb, p_version integer)`
- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_13`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_06`

## 2026-11-09 20:30 UTC

- **migrations** adicionado (4): `20261108201000_talkx_x074_analytics_rpcs`, `20261108202000_talkx_x086_template_metrics_rpcs`, `20261108203000_talkx_x058_campaign_queue_segment`, `20261108211000_talkx_campaign_resume_precheck`
- **migrations** removido (4): `20261108201000_`, `20261108202000_`, `20261108203000_`, `20261108211000_`

## 2026-11-09 16:17 UTC

- **functions** adicionado (1): `public.talkx_campaign_resume_precheck(p_campaign_id uuid)`
- **functions** alterado (1): `public.is_admin_or_supervisor(_user_id uuid)`
- **migrations** adicionado (4): `20261108201000_`, `20261108202000_`, `20261108203000_`, `20261108211000_`

## 2026-11-09 13:48 UTC

- **functions** alterado (1): `public.is_admin_or_supervisor(_user_id uuid)`

## 2026-11-09 10:54 UTC

- **migrations** alterado (3): `20261026160000_restore_rls_security_alerts_talkx_blacklist`, `20261026200000_contact_notes_pinned`, `20261026210000_dashboard_kpi_periodo_aditivo`

## 2026-11-09 04:09 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_12`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_05`

## 2026-11-08 23:22 UTC

- **functions** alterado (1): `public.is_admin_or_supervisor(_user_id uuid)`
- **migrations** alterado (2): `20261007010129_multiplix_drain_enum_cast`, `20261009011641_multiplix_drain_enum_cast`

## 2026-11-08 21:48 UTC

- **functions** adicionado (6): `public.talkx_campaign_heatmap(p_campaign_id uuid)`, `public.talkx_campaign_queue_by_segment(p_campaign_id uuid)`, `public.talkx_campaign_ranking(p_limit integer, p_metric text)`, `public.talkx_template_library_kpis()`, `public.talkx_template_metrics(p_template_id uuid)`, `public.talkx_top_segments(p_limit integer)`
- **functions** alterado (1): `public.is_admin_or_supervisor(_user_id uuid)`

## 2026-11-08 05:52 UTC

- **functions** alterado (1): `public.search_insights(p_days integer)`

## 2026-11-08 01:15 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_11`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_04`

## 2026-11-07 21:42 UTC

- **migrations** adicionado (1): `20261107143000_reconciliar_rls_department_policies`

## 2026-11-07 20:39 UTC

- **functions** alterado (3): `public.get_profile_id_for_user(_user_id uuid)`, `public.get_visible_agent_ids(_user_id uuid)`, `public.is_admin_or_supervisor(_user_id uuid)`

## 2026-11-07 19:47 UTC

- **functions** alterado (2): `public.current_profile_id()`, `public.is_admin(_user_id uuid)`

## 2026-11-07 17:18 UTC

- **migrations** adicionado (1): `20261107170000_fix_message_reactions_rls`
- **policies (RLS)** alterado (3): `public.message_reactions.message_reactions_delete_policy`, `public.message_reactions.message_reactions_insert_policy`, `public.message_reactions.message_reactions_update_policy`

## 2026-11-07 16:29 UTC

- **functions** alterado (2): `public.is_admin_or_supervisor(_user_id uuid)`, `public.register_agent_active_day(p_profile_id uuid, p_day date)`

## 2026-11-07 14:50 UTC

- **functions** alterado (2): `public.close_conversation_atomic(p_contact_id uuid, p_client_request_id uuid, p_close_reason text, p_outcome text, p_classification text, p_notes text)`, `public.is_admin_or_supervisor(_user_id uuid)`

## 2026-11-07 14:11 UTC

- **migrations** alterado (1): `20261103223000_ai_usage_outbox_drain_cron`

## 2026-11-07 13:55 UTC

- **functions** alterado (2): `public.increment_agent_resolutions(p_profile_id uuid)`, `public.update_agent_streak(p_profile_id uuid, p_increment boolean)`
- **lints** adicionado (15): `policy_auth_fn_not_wrapped:public.copilot_conversation_scores.copilot_conversation_scores_insert`, `policy_auth_fn_not_wrapped:public.copilot_conversation_scores.copilot_conversation_scores_select`, `policy_auth_fn_not_wrapped:public.copilot_conversation_scores.copilot_conversation_scores_update`, `policy_auth_fn_not_wrapped:public.copilot_help_requests.copilot_help_requests_insert`, `policy_auth_fn_not_wrapped:public.copilot_help_requests.copilot_help_requests_select`, `policy_auth_fn_not_wrapped:public.copilot_learning_moments.copilot_learning_moments_insert`, `policy_auth_fn_not_wrapped:public.copilot_learning_moments.copilot_learning_moments_select`, `policy_auth_fn_not_wrapped:public.copilot_objection_catalog.copilot_objection_catalog_insert`, `policy_auth_fn_not_wrapped:public.copilot_outcomes.copilot_outcomes_insert`, `policy_auth_fn_not_wrapped:public.copilot_outcomes.copilot_outcomes_select`, `policy_auth_fn_not_wrapped:public.copilot_seller_settings.copilot_seller_settings_insert`, `policy_auth_fn_not_wrapped:public.copilot_seller_settings.copilot_seller_settings_select`, `policy_auth_fn_not_wrapped:public.copilot_seller_settings.copilot_seller_settings_update`, `policy_auth_fn_not_wrapped:public.copilot_usage.copilot_usage_insert`, `policy_auth_fn_not_wrapped:public.copilot_usage.copilot_usage_select`
- **lints** removido (1): `rls_no_policies:public._rb_message_reactions_one_per_agent_20261107121000`
- **migrations** adicionado (4): `20261107123000_finalize_goal_notification_and_reaction_backup_policies`, `20261107133000_fix_copilot_rls_open_policies`, `20261107153000_fix_gamification_streak_resolutions_guard`, `20261107163000_fix_copilot_rls_wrong_join_column`
- **migrations** alterado (1): `20261010062941_talkx_campaign_recipients_page`
- **policies (RLS)** adicionado (1): `public._rb_message_reactions_one_per_agent_20261107121000.No client access to reaction rollback backup`
- **policies (RLS)** removido (1): `public.notifications.Block authenticated notification inserts`
- **policies (RLS)** alterado (15): `public.copilot_conversation_scores.copilot_conversation_scores_insert`, `public.copilot_conversation_scores.copilot_conversation_scores_select`, `public.copilot_conversation_scores.copilot_conversation_scores_update`, `public.copilot_help_requests.copilot_help_requests_insert`, `public.copilot_help_requests.copilot_help_requests_select`, `public.copilot_learning_moments.copilot_learning_moments_insert`, `public.copilot_learning_moments.copilot_learning_moments_select`, `public.copilot_objection_catalog.copilot_objection_catalog_insert`, `public.copilot_outcomes.copilot_outcomes_insert`, `public.copilot_outcomes.copilot_outcomes_select`, `public.copilot_seller_settings.copilot_seller_settings_insert`, `public.copilot_seller_settings.copilot_seller_settings_select`, `public.copilot_seller_settings.copilot_seller_settings_update`, `public.copilot_usage.copilot_usage_insert`, `public.copilot_usage.copilot_usage_select`

## 2026-11-07 13:42 UTC

- **colunas** adicionado (7): `public._rb_message_reactions_one_per_agent_20261107121000.contact_id`, `public._rb_message_reactions_one_per_agent_20261107121000.created_at`, `public._rb_message_reactions_one_per_agent_20261107121000.emoji`, `public._rb_message_reactions_one_per_agent_20261107121000.id`, `public._rb_message_reactions_one_per_agent_20261107121000.message_id`, `public._rb_message_reactions_one_per_agent_20261107121000.user_id`, `public.contacts.phone_search_digits`
- **constraints** adicionado (2): `public._rb_message_reactions_one_per_agent_20261107121000._rb_message_reactions_one_per_agent_20261107121000_pkey`, `public.message_reactions.message_reactions_one_per_agent`
- **indexes** adicionado (3): `public._rb_message_reactions_one_per_agent_20261107121000_pkey`, `public.idx_contacts_phone_search_digits_trgm`, `public.message_reactions_one_per_agent`
- **lints** adicionado (1): `rls_no_policies:public._rb_message_reactions_one_per_agent_20261107121000`
- **lints** removido (1): `policy_auth_fn_not_wrapped:public.notifications.Users can update own notifications`
- **migrations** adicionado (3): `20261107120000_goal_notifications_own_insert_policy`, `20261107121000_message_reactions_one_per_agent`, `20261107122000_contacts_phone_search_digits`
- **policies (RLS)** adicionado (2): `public.notifications.Users can insert own goal notifications`, `public.notifications.Users can mark own notifications as read`
- **policies (RLS)** removido (1): `public.notifications.Users can update own notifications`
- **tabelas** adicionado (1): `public._rb_message_reactions_one_per_agent_20261107121000`

## 2026-11-07 11:34 UTC

- **functions** adicionado (1): `public.get_ai_usage_outbox_drain_cron_secret()`
- **migrations** adicionado (1): `20261103223000_ai_usage_outbox_drain_cron`
- **vault secrets (nomes)** adicionado (1): `ai_usage_outbox_drain_cron_secret`

## 2026-11-07 02:02 UTC

- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_03`

## 2026-11-07 00:35 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_10`

## 2026-11-06 10:02 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_09`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_02`

## 2026-11-06 02:49 UTC

- **migrations** adicionado (3): `20261026240300_drop_bkp_261023`, `20261102012400_login_attempts_retencao_90d`, `20261102032200_revoga_execute_public_cron_schedule`
- **migrations** alterado (2): `20261102012200_department_invites_restringe_escrita`, `20261103201500_remove_pagamentos_e_special_agent`

## 2026-11-05 01:32 UTC

- **functions** alterado (1): `public.contacts_stats_series(p_include_legacy boolean)`
- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_08`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_01`

## 2026-11-04 21:15 UTC

- **functions** alterado (6): `public.claim_outbound_message(p_message_id uuid, p_agent_id uuid, p_worker text, p_lease_seconds integer)`, `public.complete_outbound_message(p_message_id uuid, p_claim_token uuid, p_external_id text, p_delivery_status text)`, `public.enqueue_ai_job(p_idempotency_key text, p_kind text, p_function_name text, p_user_id uuid, p_payload jsonb, p_priority integer, p_available_at timestamp with time zone, p_expires_at timestamp with time zone, p_max_attempts integer)`, `public.enqueue_outbound_message(p_contact_id uuid, p_client_message_id uuid, p_content text, p_message_type text, p_media_url text, p_reply_to_id uuid, p_whatsapp_connection_id uuid, p_caption text)`, `public.fail_outbound_message(p_message_id uuid, p_claim_token uuid, p_retryable boolean)`, `public.get_instance_token(p_instance_id text)`

## 2026-11-04 09:34 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_07`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_10_31`

## 2026-11-04 01:38 UTC

- **colunas** removido (31): `public.contact_purchases.amount`, `public.contact_purchases.contact_id`, `public.contact_purchases.created_at`, `public.contact_purchases.created_by`, `public.contact_purchases.currency`, `public.contact_purchases.deal_id`, `public.contact_purchases.description`, `public.contact_purchases.external_id`, `public.contact_purchases.id`, `public.contact_purchases.purchase_type`, `public.contact_purchases.purchased_at`, `public.contact_purchases.source`, `public.contact_purchases.status`, `public.contact_purchases.title`, `public.contact_purchases.updated_at`, `public.payment_links.amount`, `public.payment_links.contact_id`, `public.payment_links.created_at`, `public.payment_links.created_by`, `public.payment_links.currency`, `public.payment_links.deal_id`, `public.payment_links.description`, `public.payment_links.expires_at`, `public.payment_links.external_id`, `public.payment_links.id`, `public.payment_links.paid_at`, `public.payment_links.payment_method`, `public.payment_links.payment_url`, `public.payment_links.status`, `public.payment_links.title`, `public.payment_links.updated_at`
- **constraints** adicionado (1): `public.user_roles.user_roles_no_special_agent`
- **constraints** removido (8): `public.contact_purchases.contact_purchases_contact_id_fkey`, `public.contact_purchases.contact_purchases_created_by_fkey`, `public.contact_purchases.contact_purchases_deal_id_fkey`, `public.contact_purchases.contact_purchases_pkey`, `public.payment_links.payment_links_contact_id_fkey`, `public.payment_links.payment_links_created_by_fkey`, `public.payment_links.payment_links_deal_id_fkey`, `public.payment_links.payment_links_pkey`
- **constraints** alterado (1): `public.profiles.profiles_role_check`
- **functions** removido (3): `public.guard_contact_purchase_identity()`, `public.talkx_attribute_purchases(p_since timestamp with time zone)`, `public.talkx_recompute_purchase_metrics(p_limit integer)`
- **functions** alterado (478): `public.accept_department_invite(p_code text)`, `public.add_agent_xp(p_profile_id uuid, p_xp integer)`, `public.add_contact_tag(p_contact_id uuid, p_tag text)`, `public.add_wa_tag_if_not_exists(p_contact_id uuid, p_prefix text, p_tag text)`, `public.admin_cron_jobs_permitidos()`, `public.admin_inbox_silence()`, `public.admin_list_cron_jobs()`, `public.admin_set_role(_user_id uuid, _role app_role)`, `public.admin_toggle_cron_job(p_jobname text, p_ativo boolean)`, `public.admin_unlock_login(p_email text)`, `public.agent_workload()`, `public.ai_budget_reconcile()`, `public.ai_budget_release(p_id uuid, p_reason text)`, `public.ai_budget_reserve(p_idempotency_key text, p_user_id uuid, p_function_name text, p_estimated_tokens integer, p_limit_tokens integer, p_ttl_ms integer)`, `public.ai_budget_settle(p_id uuid, p_actual_tokens integer)`, `public.ai_is_canonical_churn_risk(p_value text)`, `public.ai_is_canonical_priority(p_value text)`, `public.ai_is_canonical_sentiment(p_value text)`, `public.ai_is_canonical_urgency(p_value text)`, `public.ai_rate_limit_hit(p_key text, p_window_start timestamp with time zone)`, `public.ai_rate_limit_purge(p_older_than timestamp with time zone)`, `public.ai_sentiment_summary(p_days integer)`, `public.ai_text_array(p_value jsonb)`, `public.ai_usage_cost_summary(p_since timestamp with time zone, p_until timestamp with time zone, p_top_functions integer)`, `public.ai_usage_summary(p_since timestamp with time zone, p_until timestamp with time zone, p_bucket_seconds integer, p_top_functions integer, p_top_users integer)`, `public.app_bootstrap()`, `public.apply_client_wallet(p_contact_id uuid)`, `public.apply_pg_cron_escalonamento(p_reverter boolean)`, `public.apply_zapp_cron_secrets_l5()`, `public.assume_conversation(p_contact_id uuid)`, `public.attribute_multiplix_item_reply(p_phone text, p_message_id text, p_quoted_external_id text)`, `public.attribute_talkx_reply(p_contact_id uuid, p_phone text, p_message_id uuid)`, `public.audit_contact_address_change()`, `public.audit_contact_block_change()`, `public.audit_contact_deletion_change()`, `public.audit_operational_config()`, `public.audit_role_changes()`, `public.audit_role_permissions_changes()`, `public.auto_assign_contact()`, `public.auto_assign_to_queue_agent()` … (+438)
- **indexes** removido (9): `public.contact_purchases_pkey`, `public.contact_purchases_source_external_id_key`, `public.idx_contact_purchases_contact_id`, `public.idx_contact_purchases_created_by`, `public.idx_contact_purchases_deal_id`, `public.idx_payment_links_contact_id`, `public.idx_payment_links_created_by`, `public.idx_payment_links_deal_id`, `public.payment_links_pkey`
- **lints** adicionado (1): `policy_auth_fn_not_wrapped:public.agent_visibility_grants.Agents can view own grants`
- **lints** removido (9): `policy_auth_fn_not_wrapped:public.agent_visibility_grants.Special agents can view own grants`, `policy_auth_fn_not_wrapped:public.contact_purchases.Agents can delete purchases for assigned contacts`, `policy_auth_fn_not_wrapped:public.contact_purchases.Agents can insert purchases for assigned contacts`, `policy_auth_fn_not_wrapped:public.contact_purchases.Agents can update purchases for assigned contacts`, `policy_auth_fn_not_wrapped:public.contact_purchases.Agents can view purchases for assigned contacts`, `policy_auth_fn_not_wrapped:public.payment_links.Admins can delete payment links`, `policy_auth_fn_not_wrapped:public.payment_links.Authenticated can insert payment links`, `policy_auth_fn_not_wrapped:public.payment_links.Users can update own payment links`, `policy_auth_fn_not_wrapped:public.payment_links.Users can view own payment links`
- **migrations** adicionado (3): `20261102042200_talkx_delivery_log_sem_prazo_fixo`, `20261102052200_talkx_retencao_guarda_e_test_sends_90`, `20261103201500_remove_pagamentos_e_special_agent`
- **policies (RLS)** adicionado (1): `public.agent_visibility_grants.Agents can view own grants`
- **policies (RLS)** removido (9): `public.agent_visibility_grants.Special agents can view own grants`, `public.contact_purchases.Agents can delete purchases for assigned contacts`, `public.contact_purchases.Agents can insert purchases for assigned contacts`, `public.contact_purchases.Agents can update purchases for assigned contacts`, `public.contact_purchases.Agents can view purchases for assigned contacts`, `public.payment_links.Admins can delete payment links`, `public.payment_links.Authenticated can insert payment links`, `public.payment_links.Users can update own payment links`, `public.payment_links.Users can view own payment links`
- **realtime** removido (1): `supabase_realtime:public.payment_links`
- **tabelas** removido (2): `public.contact_purchases`, `public.payment_links`
- **triggers** removido (4): `public.contact_purchases.guard_contact_purchase_identity_insert`, `public.contact_purchases.guard_contact_purchase_identity_update`, `public.contact_purchases.update_contact_purchases_updated_at`, `public.payment_links.update_payment_links_updated_at`

## 2026-11-03 12:26 UTC

- Snapshot inicial.

