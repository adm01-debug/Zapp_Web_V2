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

## Edge functions sem consumidor (varredura de 27/12/2026)

As 102 edges de `supabase/functions/` foram varridas nos **quatro** caminhos possíveis de
chamada: citação em `src/`, chamada edge→edge, `cron.job` com `functions/v1/` no comando, e
`cron.job` → RPC → edge (o padrão que o `csat-dispatch-tick` usa e que uma varredura só por
`functions/v1/` perde). Três ficaram sem nenhum chamador. **Nenhuma é defeito**, e só uma
delas chegaria a ter tela:

| Edge | Por que não tem consumidor | Tela? |
|---|---|---|
| `send-rate-limit-alert` | Integração **interna** por desenho: escreve em `security_alerts`, `blocked_ips` e `notifications` com a service role, atrás do gate `INTERNAL_ALERT_SECRET` (R2-API-022 fechou o fail-open de quando o segredo estava ausente). Quem a chama é outra rotina do servidor, nunca o navegador. A única citação em `src/` é texto de documentação (`src/components/docs/featuresSectionsData.ts:379`). Falta o **acionador**, não a tela. | **Não** — server-to-server |
| `external-db-bridge` | Ponte de leitura para os outros sistemas da casa, com allowlist explícita de tabela e operação (`evolution_contacts`, `evolution_messages`, `evolution_chats`, `clientes`, `promogifts_catalog`, todas só `select`), porque a service role ignora RLS. O consumidor mora **fora deste repositório**. | **Não** — consumidor externo |
| `elevenlabs-agent-token` | Única das três que é de front: emite o token do agente de voz com rate limit persistente por usuário, porque a cota é paga. Medido em produção: **8.261 chamadas, 0 sucessos, 8.255 com HTTP 401** — sem credencial válida da ElevenLabs a tela só mostraria erro. | **Sim, quando houver credencial** |

| `elevenlabs-agent-token` | Única das três que é de front: emite o token do agente de voz com rate limit persistente por usuário, porque a cota é paga. Medido em produção: **8.261 chamadas, 0 sucessos, 8.255 com HTTP 401** — sem credencial válida da ElevenLabs a tela só mostraria erro. | **Sim, quando houver credencial** |

### `multiplix-voices` (F64 — lista de vozes e assinatura do ativo)

Achada pelo `scripts/ci/edges-sem-caller.unit.mjs` em 29/12/2026. Implementa `voices.list`
(vozes com grant vivo que alcançam o chamador) e `assets.sign` (URL do bucket privado
`multiplix-voice`), com a revogação cortando as duas pontas. A regra de negócio está pronta
(migration `20261003132707`, bucket `public = false`, funções puras testadas em
`index.test.ts`), mas **falta o consumidor**: nenhum hook de `src/hooks/integrations/` invoca
`multiplix-voices` — `useMultiplixDispatches` chama `multiplix-dispatch` e `multiplix-send`,
`useMultiplixAudience` chama `multiplix-audience`.

Falta o **seletor de voz** na tela do Multiplix (escolher voz via `voices.list`, ouvir a
amostra via `assets.sign`). Até lá a edge fica de pé e registrada aqui; quando o seletor
entrar, esta linha sai na mesma PR.

Mudou alguma dessas condições (acionador criado, consumidor externo trazido para cá,
credencial gravada) → edite esta tabela na mesma PR.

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

## Talk X — métricas de template superadas (varredura de 20/12/2026)

Varredura das 261 RPCs com `EXECUTE` para `authenticated`, cruzada com `src/`, `supabase/functions/`,
`pg_policies`, `cron.job` e o `prosrc` das demais funções de `public`.

| Objeto | Decisão | Por quê |
|---|---|---|
| `talkx_template_library_kpis` | sem tela, mantida | Superada por `talkx_template_library_stats`, que é a que `TalkXTemplates.tsx` usa nos 4 KPIs da tela 04 (X091) e que já traz a comparação com o período anterior. A `_kpis` devolve a lista por template numa janela fixa de 90 dias, sem recorte nem base mínima — ligar à UI duplicaria o cálculo e daria número divergente do ranking. |
| `talkx_template_metrics` | sem tela, mantida | Mesmo caso, por template: o painel lateral da tela 04 monta o ranking a partir da view `talkx_campaign_metrics` com base mínima (T04-039). Dois caminhos para a mesma taxa é como o número começa a divergir. |

`talkx_campaign_reply_stats` **saiu desta lista**: era órfã de verdade (o relatório lia `replied_at` só na
amostra e não media tempo nenhum) e ganhou tela no card "Tempo até a resposta" do relatório da campanha.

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

## Funções com `EXECUTE` para `authenticated` e nenhum caller — varredura de 20/12/2026

Das 346 funções de `public` com `EXECUTE` para `authenticated`, 261 têm nome chamável; dessas, 26 não
aparecem em `src/`, `supabase/functions/`, `pg_policies`, `cron.job` nem no `prosrc` de outra função.
Dez das 26 **têm** consumidor dentro do próprio banco (policy, job ou outra função) e não são lacuna:
`notify_due_tasks` e `notify_sla_violations` (1 job de `pg_cron` cada), `can_access_realtime_topic`
(2 policies), `tarefas_pode_ver_quadro` (4 policies), `record_sla_resolution_outcome` e
`sla_violation_upsert` (1 função), `release_conversation`, `resolve_talkx_outcome_unknown`,
`talkx_compile_segment_rules` e `talkx_segment_library_month` (2 funções).

Das 16 restantes, **só três eram lacuna de verdade** — e as três já têm PR aberta (ver abaixo). As outras
13 estão aqui para que a próxima varredura não gaste sessão tentando dar tela a elas.

### Falso-positivo: é trigger, não função chamável

A varredura filtrou `prokind='f'`, mas uma função de trigger também é `'f'`. Estas duas estão **ligadas e
habilitadas** (`tgenabled='O'`), e quem as dispara é o `INSERT`/`UPDATE`, não uma tela:

| Função | Trigger | Tabela |
|---|---|---|
| `goals_configurations_historico` | `goals_configurations_historico` | `goals_configurations` |
| `cliente_respondeu_outbox_enfileirar` | `trg_cliente_respondeu_outbox` | `messages` |

O histórico que a primeira alimenta (`goals_configuration_history`, 33 linhas em produção) **já tem tela**:
`GoalsHistoryCard`, dentro do `GoalsConfigDialog`.

### Superadas por uma função que faz mais, numa chamada só

| Função sem caller | Sucessora em uso | Evidência |
|---|---|---|
| `get_team_conversation_previews` | `get_team_inbox` | `src/hooks/team-chat/useTeamConversations.ts:15-32` — SL-016 (F53) trocou três consultas por uma; o comentário cita as duas pelo nome |
| `get_team_unread_counts` | `get_team_inbox` | idem |
| `get_department_whatsapp_mode` | `get_department_whatsapp_config` | já registrado em `docs/agentes/evolution-go.md:47` ("mantida, sem uso"); a sucessora devolve `mode`, `instance_id` e `has_api_key`, não só o modo |
| `register_conversation_ownership` | `hold_conversation` | mesma gravação em `conversation_ownership` (posse de agente por N minutos); `hold_conversation` tem caller no front, esta não. Outras seis funções mexem na mesma tabela (`transfer_conversation`, `release_conversation_ownership`, `return_conversation_to_queue`, `conversation_owner`, `hold_conversation_from_device`, `release_conversation`) |
| `talkx_template_library_kpis`, `talkx_template_metrics` | `talkx_template_library_stats`, view `talkx_campaign_metrics` | documentadas na seção "Talk X — métricas de template superadas" acima |

### Não dar tela de propósito

| Função | Por quê |
|---|---|
| `get_channel_credentials_safe(p_channel_id)` | Devolve o `credentials` cru de `channel_connections`. O gate é admin, mas **credencial não vai para tela** — o padrão do repo é devolver `has_api_key` (como faz `get_department_whatsapp_config`), nunca a chave |
| `get_connection_qr_code(_connection_id)` | Lê `whatsapp_connections.qr_code`, mas o QR real **não passa por essa coluna**: `docs/agentes/evolution-go.md:37` diz que no fluxo de pareamento "`whatsapp_connections` não é tocado". Uma tela ligada nela mostraria QR vencido ou nulo |
| `get_connection_instance(_connection_id)` | Mesma coluna-fonte e mesmo problema; o front já lê `whatsapp_connections` direto onde precisa do `instance_id` |
| `talkx_campaign_send_payload(p_campaign_id, p_recipient_id)` | Monta o corpo da mensagem personalizada para **um destinatário**: é contrato de disparo, não de leitura. Nenhuma edge a usa hoje (`talkx-send` monta o próprio payload) — se um dia for adotada, o caller é a edge, nunca a tela |

### Lacuna real — já coberta por PR aberta, não duplicar

`add_department_member`, `remove_department_member` e `delete_department_invite` são as três RPCs
canônicas da gestão de departamento, e a UI **não as usa**: `useDepartmentManagement.ts` escreve direto em
`profiles` / `department_invitations` e depois insere na auditoria em chamada separada.

Esse caminho está quebrado, e dá para provar sem rodar nada: o insert grava `auth.getUser().id` em
`department_audit_logs.profile_id`, coluna com `FOREIGN KEY ... REFERENCES profiles(id)`. Em produção,
os **11** perfis têm `id <> user_id` — logo o insert viola a FK **sempre**. Como o retorno do insert não
é conferido, o erro é descartado e a tela diz "sucesso": `department_audit_logs` está com **0 linhas**.

As RPCs resolvem na raiz — uma transação, gate `role IN ('admin','supervisor')` explícito, autor pelo
`current_profile_id()` — e ainda recusam dois casos que o update cru aceitava: remover a si mesmo
(`cannot_remove_self`) e remover quem já está em outro departamento (`member_not_in_department`, que
antes zerava o departamento alheio).

**Já há duas PRs abertas fazendo exatamente essa troca** (ambas `behind`, sem conflito):

| PR | Escopo |
|---|---|
| #4097 `copilot/fix-team-chat-rpc-membros-e-convite-261219-0900` | A troca + `types.ts` + teste de contrato + **o vocabulário novo no `DepartmentAuditView`** |
| #4138 `copilot/fix-rpc-departamento-hook-e-revoke-261215-2100` | A mesma troca + `types.ts` + guard de reconstrução |

A #4097 é a mais completa, e esse detalhe importa: as RPCs gravam `member_added` / `member_removed` /
`invite_revoked`, enquanto `DepartmentAuditView.tsx:10-14` só conhece `add_member` / `remove_member` /
`delete_invite`. Trocar as chamadas **sem** atualizar esse dicionário faz a aba Auditoria exibir o
identificador cru do banco. Quem for mexer nisso: atualize e mergeie a #4097, não abra PR nova.

## Tabelas criadas depois do catálogo — varredura de 20/12/2026

As varreduras de tabelas e views acima são de **10/12/2026**, quando `public` tinha 230 tabelas e 499
funções. Hoje o banco tem **269 tabelas e 594 funções** — `supabase/schema-catalog.json` é de 08/12 e
está atrás (a PR aberta #3847, `chore(db): sincronizar artefatos derivados do banco`, é quem fecha esse
drift; está `behind`, sem conflito). Logo havia um bloco de tabelas **nunca varrido**. Este é o resultado.

Fonte: o ledger. `supabase_migrations.schema_migrations` tem **30 migrations com versão acima de
`20261208000000`**, e os `create table` dentro delas somam **32 tabelas novas**. Veredito das 32:

| Grupo | Tabelas | Situação |
|---|---|---|
| Módulo Tarefas — superfície de uso | `regras_tarefa`, `tarefa_robos`, `tarefa_robo_passos`, `tarefa_robo_versoes`, `tarefa_robo_execucoes`, `tarefa_modelos_aviso`, `tarefa_quadros`, `tarefa_colunas`, `tarefas`, `tarefa_checklist`, `tarefa_comentarios`, `tarefa_anexos`, `tarefa_eventos`, `tarefa_inbox`, `tarefa_motivos_cancelamento`, `tarefa_papeis_vagos`, `tarefa_config`, `tarefa_times_dp`, `acesso_usuario`, `acesso_papeis` | Coberto pelas PRs #4277 (regras, robôs, avisos) e #4281 (configuração) |
| Módulo Tarefas — estado interno do motor | `tarefa_carteira`, `tarefa_rodizio_posicao` | **Não é tela.** `authenticated` não tem `select`, `insert` nem `update`, e 0 policies. Só `service_role`. Lidas por `tarefas_aplicar_carteira` / `tarefas_resolver_responsavel` e `tarefas_rodizio_escolher` |
| Malha de eventos | `outbox`, `outbox_entregas`, `evento_inbox`, `evento_destinos`, `evento_publicacao_falha`, `cliente_respondeu_outbox`, `cliente_respondeu_endpoints`, `pode_fechar_sinais` | **Não é tela.** Nenhuma delas dá `select` a `authenticated` — são filas e trilhas internas, mesmo padrão seguro das 21 tabelas "RLS sem policy" citadas acima |
| Talk X | `talkx_segment_count_history` | **Já tem tela**: `SegmentCountTrendBlock`, montado em `TalkXSegments.tsx:1028`, via `useTalkXSegmentCountHistory` → RPC `talkx_segment_count_history`. 13 linhas em produção. É também a única série histórica real de contagem de contato que existe, então é a fonte autorizada pela regra de `regras-dominio.md` ("só mostre % de variação quando a janela anterior vier de query real") |

### `tarefa_feriados` — lacuna de dado, não de tela

É a única das 32 que dá `select` a `authenticated` sem ter tela. Mas **não é lacuna de UI**:

- `authenticated` tem `select` e **não tem `insert` nem `update`** — não é cadastro, é leitura.
- A policy é `tarefa_feriados_ler (SELECT) USING (removido_em IS NULL)`.
- As colunas `dp_feriado_id` e `origem`, mais a função `tarefas_feriados_do_espelho`, dizem de onde vem: do **espelho do Departamento Pessoal**, não de digitação na tela.
- Cinco funções de cálculo de prazo a consomem: `tarefas_eh_dia_util`, `tarefas_horas_uteis_entre`, `tarefas_prazo_horas_uteis`, `tarefas_processar_evento`, `tarefas_feriados_do_espelho`.
- Em produção está **vazia (0 linhas)** — como `acesso_usuario` (0) e `tarefa_times_dp` (0), o espelho inteiro.

Ou seja: uma tela de feriados hoje mostraria lista vazia. O que falta é o **provisionamento do espelho do DP**
(evento `acesso.provisionar`), que é decisão de negócio do dono e já está registrado como pendência — não
código de tela. Enquanto o espelho não vier, o SLA em horas úteis trata todo dia como dia útil.

**Resultado da varredura: nenhuma lacuna nova de tela entre as 32 tabelas.**

### `ai-briefing-comercial` — resgatada do Bitrix24 em 30/12/2026 (PR #4705)

Veio na junção de 12 funções pendentes e ainda **não tem chamador**: nenhuma tela em `src/`, nenhuma
chamada edge→edge, nenhum `cron.job`. Não é defeito e não é edge morta — o trabalho foi interrompido
antes da tela. Ela está registrada aqui para o `edges-sem-caller` não a confundir com descarte e para
ninguém apagá-la achando que sobrou.

- **O que faz:** recebe um pedido autenticado, passa pelos guardas de IA (`enforceAiGuards`), chama
  `generateWithRouting` e devolve o informe comercial no envelope `BriefingComercialEnvelope`.
- **O que falta:** a tela que a chama (informe comercial do dia do atendente). É a próxima etapa,
  não um conserto de banco.
- **Não apagar:** sem o registro, a regra do dono manda terminar e ligar, não descartar.
