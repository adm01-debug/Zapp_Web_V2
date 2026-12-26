# G — Banco de dados (dimensão 4) e conferência ao vivo — 25/12/2026

> **Anexo G da auditoria técnica de 25/12/2026.** Medições feitas no banco de **produção** (`tnnnlkbymytvtqngbbqh`, Postgres 17.6) só com `SELECT`, entre 06:30 e 07:00 UTC de 25/12/2026, mais as leituras de GitHub e Vercel por API. Nenhuma escrita. A nota final da dimensão está no [relatório principal](../AUDITORIA_TECNICA_20_DIMENSOES_2026-12-25.md).
>
> Regra desta auditoria: nenhum valor de segredo e nenhum dado pessoal aparecem aqui — só contagens, nomes de objetos e datas.

## 1. Inventário do schema `public`

| Item | Medido | Em 28/11 |
|---|---|---|
| Tabelas | 271 | 216 |
| Tabelas com RLS ligada | 271 de 271 (`FORCE` em 7, todas `multiplix_*`) | 216 de 216 |
| Policies | 583 (SELECT 240 · INSERT 119 · UPDATE 85 · DELETE 71 · ALL 68) | 524 |
| Tabelas com RLS e **sem** policy (só `service_role` alcança) | 32 | — |
| Funções | 730 | 520 |
| Funções `SECURITY DEFINER` | 603 (0 sem `search_path`; 0 executáveis por `anon`; 272 por `authenticated`) | 434 (199 por `authenticated`) |
| Funções sem `search_path` fixo | 3 (`ai_provider_endpoint_is_safe`, `ai_provider_secret_name_is_safe`, `ai_usage_capability_key`) | 2 |
| Views | 17, todas com `security_invoker` | — |
| Triggers | 191 | 178 |
| Índices | 950 (0 inválidos) | 799 |
| Chaves estrangeiras | 366 (CASCADE 161 · SET NULL 118 · NO ACTION 79 · RESTRICT 8) | 303 |
| `CHECK` | 376 (0 não validados) | 263 |
| `UNIQUE` | 91 | — |
| Jobs do `pg_cron` | 54, todos ativos | 30 |
| Buckets | 11 (3 públicos) e 44 policies de storage | 9 |
| Migrations no ledger | 1.317 (última `20261222030000`); 1.309 arquivos em `supabase/migrations/` | 1.169 |
| Tamanho | 648 MB | 518 MB |
| Extensões | `pg_cron` 1.6.4, `pg_net` 0.20.4, `pg_stat_statements`, `pg_trgm`, `pgcrypto`, `supabase_vault`, `uuid-ossp` | — |

Outros schemas com tabela: `_bkp_261023` (9 tabelas, 3,7 MB — cópia de segurança de 23/10 esquecida) e `ops` (1).

## 2. Itens do roteiro da dimensão 4

| Item | Estado | Evidência (medida ao vivo, salvo indicação) |
|---|---|---|
| Normalização | ⚠️ parcial | Modelo relacional com 366 FKs. Exceção de desenho: o estado da conversa mora em `contacts.conversation_status` (contato e conversa na mesma linha). 271 tabelas para 11 usuários: 239 aparecem com 0 linhas vivas nas estatísticas (contagem aproximada — ver §6). |
| Migrations versionadas e reproduzíveis | ⚠️ parcial | Ledger de 1.317 versões; *replay* das migrations em Postgres descartável é check obrigatório de merge. Mas o DDL de produção é aplicado por agente via MCP, fora do pipeline com aprovação (`docs/agentes/banco.md:56-66`; `.github/workflows/db-migrate.yml:18-27`), e o detector de divergência roda uma vez por semana (`.github/workflows/db-live-guard.yml:21`). O ledger tem 8 versões a mais que arquivos no repositório. |
| Índices (com EXPLAIN nas consultas mais caras) | ⚠️ parcial | 950 índices, 0 inválidos. **21 FKs sem índice** (lista em §3), contra 2 em 28/11. 3 índices duplicados. `messages`: 25 índices, 72 MB de índice para 26 MB de dado. EXPLAIN das consultas mais caras: não feito nesta rodada; o log de consulta lenta está desligado (`log_min_duration_statement = -1`). |
| FKs com `ON DELETE`/`ON UPDATE` explícitos | ⚠️ parcial | 287 de 366 têm ação declarada; 79 ficam em `NO ACTION` (padrão), sem registro de que foi escolha. |
| `NOT NULL` / `CHECK` / `UNIQUE` | ⚠️ parcial | 376 `CHECK` (263 em 28/11), 91 `UNIQUE`, todos validados. Lacunas: `messages.status` **sem `CHECK`** (82 linhas nulas e 7 valores distintos); `contacts.phone` só com "não vazio"; texto livre sem teto em `messages`, `contact_notes`, `team_messages`, `conversation_tasks` (Anexo B, 19.3-F). |
| Tipos corretos | ✅ ok | 0 colunas `timestamp` sem fuso; dinheiro em `numeric`; as únicas 2 colunas de ponto flutuante são latitude e longitude. |
| Particionamento planejado | ⚠️ parcial | 0 tabelas particionadas. `messages` tem 104.726 linhas (desde 27/08/2024) — ainda não precisa; não há plano escrito do gatilho de volume. |
| Backup com teste de restore | ❌ falta | Restore nunca ensaiado (`docs/BACKUP-RECOVERY-STRATEGY.md:315-321`: 0 de 7 itens). PITR e política de backup: **NÃO AUDITÁVEL** nesta rodada (Management API fora de alcance); em 28/11 e 05/12 o PITR estava desligado. |
| Connection pooling | ✅ ok | Front e edges falam por PostgREST; CI pelo pooler. `max_connections` = 60, 24 conexões no instante da medição (3 ativas). Configuração do pooler: não auditável. |
| Seed de desenvolvimento e teste | ✅ ok | Banco descartável no CI e sementes da suíte E2E isolada (`scripts/e2e-isolated/seed-*.mjs`). |
| Nomes consistentes | ⚠️ parcial | 0 tabelas com maiúscula; `snake_case` em tudo. Mistura de português e inglês na mesma camada (`tarefas_*`, `evento_*` ao lado de `contacts`, `queues`). 4 tabelas com prefixo `_` são resíduo (§5). |
| Views e funções comentadas | ⚠️ parcial | 28 de 271 tabelas e 491 de 730 funções sem `COMMENT`. |
| Cadeias de trigger auditadas | ⚠️ parcial | 191 triggers; não há documento que descreva as cadeias. 74 tabelas sem `created_at`, 175 sem `updated_at`; 33 têm `updated_at` e nenhum trigger de `UPDATE` (o valor depende de quem grava). |
| Tabelas e colunas mortas | ❌ falta | Resíduos listados em §5; nenhum inventário de tabela sem uso. |

## 3. As 21 chaves estrangeiras sem índice

`ai_alert_thresholds.updated_by` · `ai_capability_blocks` (3 colunas) · `ai_suggestion_outcomes.created_by` · `ai_usage_incidents.reconhecido_por` · `chatbot_executions.whatsapp_connection_id` · `city_whitelist.created_by` · `contact_consent_history.changed_by` · `contact_notes.promise_owner_id` · `conversation_ownership.owner_user_id` · `conversation_tasks.message_id` · `goals_configuration_history.changed_by` · `outbox_entregas.destino` · `queue_alert_dismissals.profile_id` · `sla_violations` (2 colunas) · `talkx_compra_evento` (2 colunas) · `talkx_templates.approved_by` · `team_message_mentions.conversation_id`.

As duas de 28/11 (`city_whitelist.created_by`, `conversation_tasks.message_id`) continuam na lista. As outras dezenove são novas desde 28/11 — falta um guarda no CI que reprove FK nova sem índice.

## 4. Segurança do banco (apoio às dimensões 2, 3 e 16)

**27 policies `SELECT ... USING (true)` para `authenticated`** — qualquer conta autenticada lê a tabela inteira:

`agent_presence`, `ai_model_prices`, `audio_memes`, `auto_close_config`, `away_messages`, `business_hours`, `channel_routing_rules`, `chatbot_flows`, `csat_auto_config`, `custom_emojis`, `departments`, `number_reputation`, `playbooks`, `products`, `queue_goals`, `queue_skill_requirements`, `queues`, `sales_pipeline_stages`, `sla_configurations`, `stickers`, `talkx_segment_fields`, `talkx_settings`, `talkx_suppression_reasons`, `whatsapp_connection_queues`, `whatsapp_flows`, `whatsapp_groups`, `whatsapp_templates`.

Há outras 14 policies `true` restritas a `service_role` e nenhuma para `anon`.

**Privilégios:** `anon` tem `INSERT` em 1 tabela e nada mais; `authenticated` tem `SELECT` em 246 tabelas, `INSERT` em 192, `UPDATE` em 177 e `DELETE` em 185 (a RLS decide a linha).

**Limites de tempo por papel:** `anon` 3 s · `authenticated` 8 s · `service_role` 120 s · `authenticator` 8 s com `lock_timeout` de 8 s. SSL ligado.

**Contas:** 11 usuários (10 confirmados; 9 no domínio da empresa, 2 fora); provedor e-mail 10, Google 1; 2 entraram nos últimos 7 dias; papéis: 2 admin, 3 supervisor, 6 agent, **1 sem papel**; **0 fatores de 2FA, 0 passkeys**; 701 sessões guardadas para 5 usuários, a mais antiga de 28/09. `profiles.is_active` nasce `true` e `role` nasce `agent`. Gatilhos em `auth.users`: `handle_new_user` (cria o perfil sem olhar o domínio) e `handle_new_user_role` (só dá papel `agent` a domínio confiável). Em `audit_logs`: 2 recusas de papel automático (a última em 05/12) e 15 concessões (a última em 15/10).

**Buckets:** 11, todos com limite de tamanho; públicos: `audio-memes`, `custom-emojis`, `stickers`; sem restrição de tipo de arquivo: `multiplix-voice`, `tarefas-anexos`.

**Cofre:** 23 segredos no `supabase_vault` (só a contagem foi lida).

## 5. Resíduos encontrados

| Resíduo | Onde | O que fazer |
|---|---|---|
| Schema `_bkp_261023` | 9 tabelas, 3,7 MB | Exportar e apagar (destrutivo — aprovação do dono). |
| `_rb_message_reactions_contato_20261007001008` | `public` | Idem. |
| `_zapp_fn_before` | `public`, **única tabela sem chave primária** | Idem. |
| `_zapp_mig133_log` | `public` | Idem. |
| `team_chat_media_acl_r2_db_020_rb` | `public` | Idem. |
| 3 índices duplicados | — | Remover o par redundante (ex.: `idx_dept_invites_code` = `department_invites_code_key`). |
| 1 mensagem presa em `sending` desde 14/11 | `messages` | Resolver pela varredura de mensagens presas. |

## 6. Volume e saúde em produção

| Medida | Valor |
|---|---|
| Mensagens | 104.726 no total (a mais antiga de 27/08/2024); 4.469 em 7 dias; 135 em 24 h; última em 25/12 00:18 UTC |
| Mensagens dos últimos 7 dias por origem/estado | cliente/lida 3.481 · agente/lida 472 · agente/enviada 248 · cliente/recebida 155 · agente/entregue 99 · agente/apagada 14 |
| `external_id` duplicado | 0 |
| Contatos | 5.836 (1.022 na lixeira, a mais antiga de 30/09; 0 bloqueados; 0 anonimizados) |
| Estado das conversas | aberta 4.608 · aguardando 12 · resolvida 194 |
| Consentimento (LGPD) | `unknown` em 4.814 contatos ativos; `contact_consent_history` com 0 linhas; `contact_deletion_audit` com 1.020 |
| `audit_logs` | 89.536 linhas (26/08 → 24/12); 1 erro de front registrado em 7 dias |
| Fila do CRM (`crm_sync_outbox`) | 190 concluídos × **491 em `dead_letter`** (463 por divergência de identidade, 26/09–07/10; 28 em 15/12); último sucesso em 21/12 |
| E-mail | `email_attachments` com **84.790 linhas para 3.427 e-mails** (139 MB) |
| Filas de saída | `webhook_failures` 0 · `outbox_events` 0 · `ai_usage_outbox` 4 · `scheduled_messages` 0 |
| IA | 3.287 registros de uso em 7 dias |
| Flags | 30 (`feature_flags`), 21 ligadas |
| Conexões de WhatsApp | 1 conectada, 1 desconectada |
| Cron | 54 jobs; 9 rodam a cada minuto; **0 falhas nas últimas 40.000 execuções** (23/12 09:14 → 25/12 06:38 UTC) |
| Chamadas mais caras (`pg_stat_statements`) | `run_queue_rebalance_tick()` 2,1 s de média em 714 chamadas · `sla_monitor_check()` 530 ms · `check_sla_violations()` 424 ms |
| Configuração | `max_connections` 60 · `shared_buffers` 256 MB · `max_worker_processes` 6 · `log_min_duration_statement` −1 (desligado) · `track_io_timing` off |

**Limite das estatísticas:** o Postgres reiniciou em 22/12/2026 19:13 UTC e os contadores de uso recomeçaram dali. Por isso "índice nunca usado" e "tabela com 0 linhas" medidos por estatística não são conclusivos; onde importava, a contagem foi direta (`count(*)`).

## 7. Gaps para 10/10

1. Backup comprovado: PITR ligado (ou dump diário fora da plataforma) e um restore ensaiado com tempo medido.
2. DDL de produção só pelo pipeline, com detector de divergência diário.
3. Zero FK sem índice e zero policy reavaliada por linha, com guarda no CI para não voltar.
4. `CHECK` de estado em `messages.status` e de formato em `contacts.phone`; teto de tamanho nos textos digitados.
5. Resíduos removidos (schema de backup, tabelas `_…`, índices duplicados).
6. Log de consulta lenta ligado e EXPLAIN das 20 consultas mais caras revisto a cada trimestre.
7. Decisão de capacidade registrada (9 jobs por minuto num banco de 60 conexões).
8. Dicionário de dados: `COMMENT` nas 28 tabelas e nas colunas das tabelas centrais.
9. Convenção de `created_at`/`updated_at` com trigger, aplicada por guarda.

## 8. Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Onde | O que mudar | Critério de aceite |
|---|---|---|---|---|---|---|---|
| B1 | Índice nas 21 FKs e `(select auth.uid())` nas 49 policies | Médio | Baixo | Migration (dono aprova) | `supabase/migrations/` | `create index concurrently if not exists …` por FK da §3; `alter policy … using (… (select auth.uid()))` | Consulta da §9 devolve 0 e 0 |
| B2 | Guarda de FK sem índice no CI | Médio | Baixo | Código (CI) | `scripts/db-audit/`, `.github/workflows/db-guard.yml` | Depois do *replay*, rodar a consulta da §9 e falhar se devolver linha fora do baseline | PR que cria FK sem índice reprova |
| B3 | `CHECK` em `messages.status` | Alto | Baixo | Migration (dono aprova) | `supabase/migrations/` | Normalizar os 82 nulos; `add constraint … check (status in (…)) not valid`; depois `validate` | Insert com estado fora da lista devolve 23514 |
| B4 | Limpar resíduos | Baixo | Baixo | Migration destrutiva (dono aprova) | banco | Exportar e remover `_bkp_261023`, as 4 tabelas `_…`/`…_rb` e os 3 índices duplicados | Consulta de resíduos devolve 0 |
| B5 | Backup provado | Alto | Médio | Config + CI + Processo | painel do Supabase; workflow novo; `docs/BACKUP-RECOVERY-STRATEGY.md` | Ver ação R6 do relatório principal | Ata do primeiro restore com tempo e contagens |
| B6 | Log de consulta lenta e revisão trimestral | Médio | Baixo | Config | painel do Supabase | `log_min_duration_statement = 1000` | Relatório trimestral das 20 consultas mais caras com EXPLAIN |
| B7 | Fundir os jobs de 1 minuto ou decidir o compute | Alto | Baixo (decisão) | Processo + Migration | `docs/ops/runbook-pg-cron-capacidade.md` | Um despachante único por minuto, ou compute maior; otimizar `run_queue_rebalance_tick()` (2,1 s) | Decisão registrada; nenhuma chamada de cron acima de 500 ms de média |
| B8 | Corrigir o anexo de e-mail regravado | Alto | Baixo | Código + Migration | PRs #4470 e #4335 (abertas) | `UNIQUE` natural do anexo + `upsert`; deduplicar as 84.790 linhas | `email_attachments` ≈ anexos reais; tabela abaixo de 10 MB |
| B9 | Tratar a fila morta do CRM | Médio | Médio | Processo + Código | `crm_sync_outbox`, edge `crm-integration` | Decidir: reprocessar, descartar com registro ou corrigir a identidade; alerta quando `dead_letter` crescer | 0 item em `dead_letter` sem decisão; alerta testado |

## 9. Consultas de conferência (somente leitura)

```sql
-- FKs sem índice que cubra as colunas da chave
select c.conrelid::regclass as tabela, c.conname
  from pg_constraint c
 where c.contype = 'f' and c.connamespace = 'public'::regnamespace
   and not exists (
     select 1 from pg_index i
      where i.indrelid = c.conrelid
        and (i.indkey::int2[])[0:cardinality(c.conkey)-1] @> c.conkey);

-- policies que chamam auth.uid() sem (select ...)
select count(*) from pg_policies
 where schemaname = 'public'
   and (coalesce(qual,'') || coalesce(with_check,'')) ~ 'auth\.uid\(\)'
   and (coalesce(qual,'') || coalesce(with_check,'')) !~* 'select auth\.uid\(\)';

-- tabelas sem chave primária
select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind = 'r'
   and not exists (select 1 from pg_constraint k where k.conrelid = c.oid and k.contype = 'p');

-- estado das mensagens
select status, count(*) from public.messages group by 1 order by 2 desc;

-- anexos por e-mail
select (select count(*) from public.email_attachments) as anexos,
       (select count(*) from public.email_messages)    as emails;

-- fila do CRM
select status, count(*), min(created_at), max(created_at) from public.crm_sync_outbox group by 1;
```

As contagens deste anexo são do instante da medição. A segunda consulta é uma heurística (texto da policy), boa para triagem; o número oficial é o do *lint* do Supabase.
