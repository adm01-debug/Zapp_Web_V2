> **Anexo E da auditoria técnica de 25/12/2026** — Integridade de dados, Logging, Observabilidade e Operacionalidade.
> Relatório detalhado da frente que leu o código (`main` @ `d85cd2f7`). Dimensões: 6, 9, 10 e 13.
> As notas deste anexo são as **propostas pela frente**; a nota final de cada dimensão está no [relatório principal](../AUDITORIA_TECNICA_20_DIMENSOES_2026-12-25.md) e prevalece onde houver diferença.
> Esta frente trabalhou sem rede e sem acesso ao banco. O que ela marcou como "NÃO VERIFICADO" e pôde ser conferido depois, ao vivo, está na lista abaixo.
>
> **Conferência ao vivo em 25/12/2026 (banco de produção por `SELECT`, GitHub e Vercel por API) — o que muda na leitura deste anexo:**
> - **I-1 (mensagem enfileirada pelo servidor sem entregador):** em dado é **latente** — 1 mensagem de agente presa em `sending` desde 14/11; `scheduled_messages` está vazia; `automation_executions` teve 0 linhas em 7 dias.
> - **I-3 (contato na lixeira que volta a escrever):** 0 ocorrências hoje (1.022 contatos na lixeira).
> - **I-4 (telefone sem forma canônica):** 1 grupo de 2 contatos em colisão.
> - **I-5 (duplicidade):** 0 `external_id` duplicado em 104.726 mensagens; os índices únicos existem.
> - **L-3 (endpoint de métricas):** confirmado — `webhook_rate_limits`, `rate_limit_logs` e `query_telemetry` têm 0 linhas.
> - **Cron (consulta da seção 5):** 54 jobs, todos ativos; 0 falhas nas últimas 40.000 execuções (23/12 09:14 → 25/12 06:38 UTC).
> - **Achados novos, só visíveis no dado:** (a) `crm_sync_outbox` tem **491 itens em `dead_letter` contra 190 concluídos** (463 por divergência de identidade entre 26/09 e 07/10; 28 em 15/12); (b) `email_attachments` tem **84.790 linhas para 3.427 e-mails** (24,7 por e-mail; 139 MB, 21% do banco) — anexo regravado a cada sincronização; as PRs #4470 e #4335 corrigem e estão abertas; (c) `messages.status` não tem `CHECK`: 82 linhas nulas e 7 valores distintos.
> - **Rollback do front:** o projeto está em time pago da Vercel; os deploys `READY` aparecem como candidatos a rollback. Segue sem ensaio registrado.
> - Notas finais: Logging 6,5, Observabilidade 5,5 e Operacionalidade 6,5 (iguais às propostas); **Integridade de dados 6** (a frente propôs 6,5) — os dois defeitos acima estão no dado de produção, conhecidos e sem correção mergeada.

---

# E — Integridade de dados · Logging/Monitoring · Observabilidade · Operacionalidade

Re-auditoria do **Zapp Web V2**, lado do código. Repositório `raiz do repositório`, `main` @ `d85cd2f` (25/12/2026).
Banco: só o snapshot de produção gerado em 25/12 05:15 UTC (`docs/contexto/ (branch `contexto`) → supabase/`). Nenhuma consulta ao vivo, nenhuma rede, nenhuma alteração.

## 0. Resumo

| Dimensão | 28/11 | Hoje | Movimento |
|---|---|---|---|
| 6. Integridade de dados (peso ×3) | 7 | **6,5** | caiu 0,5 |
| 9. Logging / Monitoring | 6 | **6,5** | subiu 0,5 |
| 10. Observabilidade | 5 | **5,5** | subiu 0,5 |
| 13. Operacionalidade | 6 | **6,5** | subiu 0,5 |

Os cinco achados mais graves:

1. **Mensagem enfileirada pelo servidor sem ninguém para entregar.** Agendadas são marcadas `sent` sem envio real; automações e follow-up gravam `status='pending'`, que nenhum worker lê (I-1).
2. **Contato na lixeira que volta a escrever fica em estado incoerente.** A ingestão anexa a mensagem ao contato excluído, o gatilho não reabre a conversa e as filas o ignoram; a exclusão lógica também não é respeitada pela inbox (I-3).
3. **Contato duplicado por formato de telefone.** A unicidade é sobre o texto cru; o front grava sem DDI e sem tratar o 9º dígito (I-4).
4. **Correlação de logs quebrada na borda.** O logger das edges sorteia o próprio id e ignora o `x-request-id` que o front manda; o webhook principal loga com `console.*` cru (L-1, L-2).
5. **Alerta que ninguém recebe e runbook que não bate com o banco.** Alertas operacionais só aparecem dentro do app; o runbook de incidentes cita colunas que não existem; a pausa de instância não vale para três caminhos de envio (L-4, P-1, P-2).

### Limites desta rodada

| Aspecto | Estado | O que faltaria |
|---|---|---|
| Jobs do pg_cron em produção | ⛔ NÃO AUDITÁVEL pelo snapshot — `supabase/cron.md` diz `_nenhum_` e `snapshot.json` traz `"cron": {"installed": true, "jobs": []}` | Leitura de `cron.job` e `cron.job_run_details` (a frente do banco ao vivo). A lista abaixo foi reconstruída das migrations e é aproximada |
| Contagens reais (mensagens presas, contatos duplicados, fila parada) | ⛔ NÃO AUDITÁVEL aqui | As consultas de conferência estão na seção 5 |
| Logs das edges em produção (formato real, volume, PII que de fato saiu) | ⛔ NÃO AUDITÁVEL | Acesso aos logs do Supabase |
| Histórico de deploys e rollback da Vercel | ⛔ NÃO AUDITÁVEL | API da Vercel |
| Encoding do banco | NÃO VERIFICADO — `snapshot.json` (`db.server`) não traz `server_encoding` | `SHOW server_encoding` |

Convenção de caminhos: `snap/` = `docs/contexto/ (branch `contexto`) → supabase/`. Os demais são relativos à raiz do repositório.

---

## 1. Dimensão 6 — Integridade de dados

### 1.1 Itens do roteiro

| Item | Estado | Evidência |
|---|---|---|
| Transações atômicas multi-tabela — entrada de mensagem | ✅ | `ingest_inbound_message` faz contato + mensagem numa transação, com `pg_advisory_xact_lock` por telefone canônico (`snap/functions/public/ingest_inbound_message__87d4d6d51ea1180b.sql:24`). Chamado em `supabase/functions/_shared/evolution-webhook-messages.ts:1243` e `supabase/functions/whatsapp-webhook/index.ts:254` |
| Transações atômicas — eventos secundários do webhook | ❌ | Recibo de status, edição, exclusão e eco de mensagem enviada pelo celular são escritas soltas, sem RPC e com o erro descartado. 29 escritas nesse caminho não capturam `error` (medição 1.2-c). Exemplo: `_shared/evolution-webhook-msg-handlers.ts:52`, `:90`, `:461`; `_shared/evolution-webhook-handlers.ts:238`, `:572`. O eco `fromMe` só faz `console.error` e devolve 200 (`_shared/evolution-webhook-messages.ts:1152`) |
| Transações atômicas — escritas do front | ⚠️ | 125 arquivos escrevem direto em tabela (283 escritas) contra 210 chamadas `.rpc(`. Dez casos de duas ou mais escritas encadeadas sem transação em 1.3 |
| Idempotência — entrada | ✅ | Índice único `ux_messages_dedup (whatsapp_connection_id, external_id, sender)` (`snap/indexes.md:487`) e `ON CONFLICT ... DO NOTHING` (`ingest_inbound_message…sql:82`). Falha transitória vira dead-letter + HTTP 503 para o provedor reenviar (`evolution-webhook/index.ts:344-353`, `_shared/webhook-dead-letter.ts:139-162`) |
| Idempotência — saída 1:1 | ✅ | `client_message_id` único por contato (`ux_messages_contact_client_message_id`), claim com lease e `FOR UPDATE ... SKIP LOCKED` (`snap/functions/public/claim_outbound_message__f95353c7fcd08fb9.sql:51`), carimbo antes do POST (`message-delivery/index.ts:771`) e varredura que nunca reenvia às cegas (`sweep_stuck_outbound_messages`) |
| Idempotência — campanhas e API externa | ✅ | `multiplix_delivery_items.idempotency_key` único, `talkx_recipients` com claim, `external_message_log (request_id, recipient_ref)` único (`external-send-message/index.ts:26-27`, `:585`) |
| Idempotência — e-mail | ❌ | `gmail-send` posta direto na API do Gmail sem chave de idempotência; se a gravação local falha depois do envio, responde sucesso com `warning` (`gmail-send/index.ts:93-111`). Clique duplo ou retry = e-mail duplicado |
| Idempotência — mensagens criadas pelo servidor | ❌ | Ver achado I-1: agendadas, automações e follow-up |
| Filas e outbox (retry, dead-letter) | ✅ | Todas têm tentativas, backoff e estado terminal: `crm_sync_outbox` (`dead_letter`), `outbox_entregas` (`morto`), `cliente_respondeu_outbox` (`esgotado`), `ai_jobs` (`outcome_unknown`, lease, heartbeat), `multiplix_delivery_items` (`next_attempt_at`, lease) — colunas e CHECKs em `snap/snapshot.json` |
| Validação server-side em todas as escritas | ⚠️ | 376 CHECKs em `public` e 0 constraint não validada (migration `20261221150000_valida_constraints_not_valid.sql`). Mas `messages.status` não tem CHECK nem `NOT NULL` — por isso `'pending'` entrou sem erro (`snap/snapshot.json`, CHECKs de `messages`: só `message_type`, `sender`, `delivery_*` e `single_outbound_destination`) |
| FK no banco | ⚠️ | 366 FKs em `public`. 98 colunas `*_id uuid` de tabela sem FK; parte é legítima (ids externos, trilhas), mas `copilot_*.conversation_id/contact_id/seller_id` (16 colunas) e `csat_surveys.conversation_id` não são |
| Soft × hard delete (política) | ⚠️ | Contatos: soft delete por RPC, lixeira com restauração, expurgo desligado por decisão do dono (`20261219120000_ct086_desliga_expurgo_lixeira_contatos.sql:3-4`) e runbook (`docs/runbooks/contatos-exclusao-e-legados.md`). Fora de contatos não há política escrita: 6 colunas de exclusão lógica em 271 tabelas e 161 FKs `ON DELETE CASCADE` (32 delas apontando para `contacts`) |
| Concorrência (optimistic locking) | ⚠️ | Existe onde foi desenhado: `p_expected_revision` e `p_expected_updated_at` no Talk X, `p_expected_agent_id` na transferência, `p_expected_current` no status da conversa (26 usos em `src`). Não existe em edição de contato, negócios, filas e configurações: `EditContactDialog.tsx:132`, `useContactsCRUD.ts:213` gravam por último-que-chega |
| Deduplicação (upsert + unique) | ⚠️ | `contacts_phone_key UNIQUE (phone)` e gatilho que deixa só dígitos (`snap/functions/public/normalize_contact_phone…`). Não há chave canônica: com e sem 9º dígito, com e sem DDI são linhas diferentes. Ver I-4 |
| Sanitização (XSS, injeção) | ✅ com 1 ressalva | HTML de e-mail passa por DOMPurify (`src/lib/emailHtml.ts`); texto de chat é escapado antes do `dangerouslySetInnerHTML` (`MarkdownPreview.tsx:7-14`, `LinkPreview.tsx:90`). Ressalva: `src/hooks/security/useContactAuditTrail.ts:165` interpola o termo de busca cru num `.or()` do PostgREST (injeção de filtro; a RLS continua valendo) |
| UTF-8 ponta a ponta | ⚠️ | `index.html:4` declara UTF-8; `_shared/gmail-mime.ts:21` codifica UTF-8 antes do base64. Não achei teste de ida e volta de emoji de 4 bytes no caminho de ingestão. Encoding do banco NÃO VERIFICADO |
| Regras de NULL | ⚠️ | 1.241 de 2.876 colunas de tabelas de `public` aceitam NULL. Em `messages`: `status`, `is_read`, `is_deleted` e `contact_id` são anuláveis, e o CHECK de destino aceita mensagem sem contato e sem grupo (`messages_single_outbound_destination_chk`) |
| Trilha de auditoria de dados críticos | ⚠️ | Há gatilhos em `contacts` (endereço, bloqueio, exclusão, atribuição), `queues`, `queue_members`, `rate_limit_configs`, `whatsapp_connection_queues`, `user_roles`, `role_permissions`, `talkx_blacklist`, `playbooks`, mais `contact_consent_history`. Sem gatilho de trilha: `feature_flags`, `global_settings`, `profiles`, `whatsapp_connections`, `external_project_keys`, `ai_providers`, `automations`, `business_hours`, `sla_configurations`, `message_templates`, `sales_deals` — e a troca de **telefone, nome e e-mail** do contato |

### 1.2 Métricas medidas

| # | Medida | Valor | Como |
|---|---|---|---|
| a | Arquivos do front com escrita direta em tabela | 125 arquivos, 283 escritas; 77 com 2+ escritas; 11 escrevem em 2+ tabelas | script Python sobre `src/` (fora testes, `vendor`, `integrations/supabase`): regex `.from('x')` seguido de `.insert/.update/.delete/.upsert(` |
| b | Chamadas `.rpc(` no front | 210 chamadas, 166 nomes distintos | `rg -n "\.rpc\(" src` com os mesmos filtros |
| c | Escritas com erro descartado no caminho do webhook | 29 (handlers 12, msg-handlers 6, messages 5, helpers 4, index 2) | `grep -cE "^\s*(if \(.*\) )?await supabase\.(from\|rpc)\("` em cada arquivo |
| d | Colunas de versão | 0 `version`; 3 `revision` (só Talk X) | `jq` em `snap/snapshot.json` |
| e | Colunas de exclusão lógica | 6: `contacts.deleted_at`, `messages.is_deleted`, `talkx_blacklist.removed_at`, `talkx_segments.archived_at`, `talkx_templates.archived_at`, `team_conversation_members.is_archived` | idem |
| f | FKs por regra de exclusão | CASCADE 161 · SET NULL 118 · NO ACTION 79 · RESTRICT 8 | idem |
| g | Colunas `*_id uuid` de tabela sem FK | 98 (16 em `copilot_*`) | idem, só `kind = table` |
| h | CHECKs em `public` / constraints não validadas | 376 / 0 | idem |
| i | Leituras sem checar `error` no front | 82 ocorrências de `const { data } = await supabase.from/rpc(` | script Python, mesmos filtros |

### 1.3 Dez escritas encadeadas no front sem transação

| # | Arquivo:linha | O que acontece se a segunda escrita falhar |
|---|---|---|
| 1 | `src/components/settings/FollowUpSequences.tsx:47-63` | Sequência criada sem nenhum passo |
| 2 | `src/hooks/crm/useContactCrm360.ts:198-204` | Negócio muda de etapa sem registro de atividade; o erro do `insert` nem é lido |
| 3 | `src/hooks/business/useBusinessHours.ts:88-110` | Laço de 7 `upsert` + mensagem de ausência: horário salvo pela metade |
| 4 | `src/hooks/team-chat/useTeamChatMutations.ts:29-46` | Mensagem gravada e conversa sem `updated_at` novo (ordem da lista errada); erro não lido |
| 5 | `src/hooks/integrations/useEmailSignatures.ts:92-106` | Compensação feita no navegador: se a aba fecha no meio, nenhuma assinatura fica como padrão |
| 6 | `src/hooks/chat/useSavedFilters.ts:176-186` | O primeiro `update` (limpar padrão) não tem o erro lido; pode sobrar zero ou dois padrões |
| 7 | `src/hooks/groups/actions.ts:221-226` | Categoria do grupo muda e o espelho em `contacts` não; o segundo `update` usa `LIKE '%...%'` em `phone` e ignora erro |
| 8 | `src/hooks/business/useCrisisRoomAlerts.ts:245-258` | Fecha alertas e abre novos em laço: alerta fechado sem o substituto |
| 9 | `src/components/dashboard/GoalsConfigDialog.tsx:145-170` | Laço de `update`/`insert` por meta: metas salvas pela metade |
| 10 | `src/hooks/business/useQueueGoals.ts:199-213` | "Lê, depois decide entre update e insert": duas abas criam duas linhas se não houver único em `queue_id` |

### 1.4 Achados

**I-1 (P1) — Três produtores de mensagem no servidor, nenhum entregador.**
- Agendadas: o cron chama `dispatch_scheduled_messages`, que enfileira com `enqueue_outbound_message` e em seguida grava `scheduled_messages.status = 'sent'` (`snap/functions/public/dispatch_scheduled_messages__…sql:124`, `:165`). A entrega real só é disparada pelo navegador de quem envia (`src/services/outbound-message.service.ts:479`, único chamador de `message-delivery`). A própria migration admite: "o servidor as enfileira mas ainda não chama a entrega (TODO na PR #3037)" (`supabase/migrations/20261113171400_varredura_mensagens_presas_em_enviando.sql:43`, `:121`). A varredura exclui essas linhas de propósito (`snap/functions/public/sweep_stuck_outbound_messages__…sql:43`), então elas nem viram "falha".
- Automações e follow-up: os executores de 05/12 inserem em `messages` com `status = 'pending'`, sem `agent_id` (`supabase/migrations/20261205170000_l05_l06_executores_automacao_followup.sql:216-226`, `:628-640`; iguais em produção: `snap/functions/public/run_automations__…sql:66-77`, `run_followup_sequences__…sql:50-60`). O único claim existente exige `status = 'sending'` e `agent_id = p_agent_id` (`claim_outbound_message…sql:31-33`). Nenhuma função lê `'pending'` em `messages` (busca em `snap/functions/public/*.sql` e em `supabase/functions`).
- Efeito: o sistema registra a mensagem como parte da conversa e ela nunca sai. O cartão `docs/pendencias/sequa-ncias-de-follow-up-l06.md:3` está como "ENTREGUE — IMPLEMENTADO".
- É regressão posterior a 28/11 no caso das automações e do follow-up (05/12).

**I-2 (P2) — `messages.status` sem domínio.** Sem CHECK e anulável; foi isso que deixou o `'pending'` de I-1 entrar calado. Todas as filas vizinhas têm CHECK de status.

**I-3 (P1) — Contato na lixeira que volta a escrever fica em estado incoerente, e a exclusão lógica vale em umas telas e não em outras.**
- `ingest_inbound_message` procura o contato por telefone sem filtrar `deleted_at` (`…sql:28`, `:35`) e não restaura: a mensagem nova é gravada no contato excluído.
- O gatilho `handle_inbound_message_reopen` sai cedo quando `deleted_at` não é nulo (`snap/functions/public/handle_inbound_message_reopen__…sql:16`): conversa `resolved` ou `archived` não reabre.
- Filas e contagens filtram `deleted_at IS NULL` (`src/services/queue.service.ts:32`, `src/hooks/admin/useSupervisorQueue.ts:125`, `talk_me_eligible_waiting_contacts`, `search_contacts`): o contato não é distribuído a ninguém e não aparece em Contatos.
- A inbox, ao contrário, **não** filtra: `fetchInitialConversations` e `fetchContactsByIds` leem `contacts` sem `deleted_at` (`src/services/realtime.service.ts:131-136`, `:51-54`), e a policy de SELECT também não (`snap/tables/public/contacts.md`, `contacts_select_policy`). Resultado provável: contato excluído ainda aparece na inbox, mas a conversa dele fica presa em `resolved` e fora das filas. NÃO VERIFICADO na tela.
- A migration da lixeira cita 1.022 contatos excluídos (`20261213173000_ct086_lixeira_de_contatos.sql:8`). O runbook de exclusão não descreve o caso.

**I-4 (P1) — Sem chave canônica de telefone.** `useContactsCRUD.ts:143-149` e `useNewConversation.ts:143-146` só tiram os não-dígitos; `useNewConversation.ts:144` confere duplicata por igualdade exata. A ingestão só gera variantes do 9º dígito para número que já começa com `55` e tem 12 ou mais dígitos (`snap/functions/public/phone_variants__…sql`, bloco `IF v_clean LIKE '55%'`). Contato cadastrado à mão sem DDI gera segundo contato quando o cliente escreve; e o front aceita criar à mão as duas formas (com e sem o 9) do mesmo número, porque a unicidade é por texto. O CHECK de `phone` só proíbe vazio (`snap/tables/public/contacts.md:62`).

**I-5 (P2, latente) — Dois índices únicos brigando.** `messages_external_id_uq UNIQUE (external_id)` é global (`snap/tables/public/messages.md:189`), mas o código assume que o id do WhatsApp só é único por conexão (`_shared/evolution-webhook-messages.ts:1046-1049`) e o `ON CONFLICT` da ingestão mira só o índice composto. Com duas conexões próprias conversando entre si, o segundo insert estoura 23505, é classificado como permanente e vai para a dead-letter com resposta 200 (`_shared/webhook-dead-letter.ts:32`). Hoje há 1 conexão; o plano é multi-conexão.

**I-6 (P2) — Eventos secundários do webhook são "melhor esforço".** Só `messages.upsert` de entrada tem dead-letter e 503. Recibos, edições, exclusões e eco do celular perdem o evento em silêncio se o banco falhar (`_shared/evolution-webhook-messages.ts:1087`, `:1152`; item c de 1.2). Efeitos pós-ingestão (atribuição de resposta de campanha, ausência, chatbot) só rodam em `outcome = 'inserted'`; se a edge morre entre a ingestão e o efeito, a reentrega chega como `updated` e o efeito não roda (`evolution-webhook-messages.ts:1340`, `:1452`).

**I-7 (P2) — Trilha de auditoria não cobre configuração crítica.** As chaves que ligam e desligam IA e integrações (`feature_flags`), a janela de manutenção (`global_settings`) e as chaves de sistemas externos (`external_project_keys`) só guardam `updated_at`/`updated_by` da última alteração.

**I-8 (P3) — Caminho legado de envio direto.** `evolution-api` ainda aceita `send-text`, `send-media` e afins sem idempotência (`evolution-api/index.ts:1468-1510`); o front mantém os wrappers (`src/hooks/evolution/useEvolutionMessaging.ts:21-49`) sem chamador encontrado.

### 1.5 Re-verificação dos gaps de 28/11

| Gap de 28/11 | Hoje | Evidência |
|---|---|---|
| "Só 1 coluna de versão no banco inteiro" | Continua aberto no geral. 0 `version`, 3 `revision`, todas no Talk X | 1.2-d |
| "Só 1 coluna `deleted_at`, sem política de soft delete" | Parcial. Continua 1 `deleted_at`, mas contatos ganharam lixeira, restauração e decisão escrita do dono | `20261213173000…`, `20261219120000…` |
| "Validação de entrada no front quase sem schema" | Fora do meu escopo (dimensão 19) | — |

### 1.6 Gaps para 10/10

1. Entregador no servidor para toda mensagem enfileirada pelo servidor, e "enviado" só depois do recibo.
2. Domínio fechado em `messages.status`.
3. Regra para contato excluído que volta a escrever.
4. Chave canônica e única de telefone, usada por front e ingestão.
5. Todo evento do webhook com erro tratado e caminho de reentrega.
6. RPC atômica para as escritas encadeadas do front, e regra de lint que impeça novas.
7. Precondição de versão em contato, negócio e configuração.
8. Trilha de alteração nas tabelas de configuração e nos campos de identidade do contato.
9. Idempotência no envio de e-mail.
10. Política única, escrita, de exclusão lógica × física, com a exceção da LGPD.
11. FKs nas tabelas `copilot_*`; teste de emoji de 4 bytes ponta a ponta.

### 1.7 Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Arquivos | O que mudar | Critério de aceite |
|---|---|---|---|---|---|---|---|
| A6-1 | Entregador de servidor para mensagens do servidor | Alto | Médio | Código + Migration | `supabase/functions/message-delivery/index.ts`, nova migration, `dispatch_scheduled_messages`, `run_automations`, `run_followup_sequences`, `sweep_stuck_outbound_messages` | (a) executores passam a usar uma RPC `enqueue_system_outbound_message` que grava `status='sending'` com um remetente técnico; (b) `message-delivery` ganha modo `x-cron-secret` que reivindica em lote com `FOR UPDATE SKIP LOCKED`; cron de 1 min; (c) `scheduled_messages` ganha estado `queued` e só vira `sent` em `complete_outbound_message`; (d) a varredura deixa de excluir agendadas. Enquanto isso não entra: desligar os crons `automations-time-inactive-15min` e `followup-sequences-15min` e esconder o agendamento | `select count(*) from messages where sender='agent' and status in ('pending','sending') and external_id is null and created_at < now() - interval '15 min' and delivery_post_started_at is null` = 0 por 7 dias; E2E agenda mensagem com a aba fechada e ela chega |
| A6-2 | CHECK e NOT NULL em `messages.status` | Médio | Baixo | Migration | nova migration | `ALTER TABLE messages ADD CONSTRAINT messages_status_check CHECK (status IN ('sending','sent','delivered','read','played','failed','deleted','received')) NOT VALID;` corrigir linhas fora do domínio; `VALIDATE` | Insert com `'pending'` falha com 23514; DB Guard verde |
| A6-3 | Contato excluído que escreve é restaurado; inbox respeita a lixeira | Alto | Baixo | Migration + Código | nova migration de `ingest_inbound_message`; `src/services/realtime.service.ts:131-136` | Ao achar contato com `deleted_at` não nulo: `UPDATE contacts SET deleted_at = NULL` (o gatilho de trilha já registra) e devolver `contact_restored = true`; decisão do dono se prefere manter excluído e só alertar. Na inbox, `.is('deleted_at', null)` na carga inicial | Teste no DB Guard: excluir contato, ingerir mensagem, contato volta a Contatos e às filas, conversa reabre e há linha em `contact_deletion_audit`; contato excluído sem mensagem nova não aparece na inbox |
| A6-4 | Telefone canônico único | Alto | Médio | Migration + Código | nova migration; `useContactsCRUD.ts`, `useNewConversation.ts`, `deepLinkContato.ts`, `ContactCRMDialog.tsx` | Coluna gerada `phone_canonical` (mesma regra do `v_canonical` da ingestão, com DDI 55 presumido para 10–11 dígitos), relatório de colisões, `merge_contacts_atomic` nas colisões, depois `CREATE UNIQUE INDEX ... (phone_canonical) WHERE deleted_at IS NULL`; front cria contato por RPC `upsert_contact_by_phone` | Criar à mão `(DDD) 9xxxx-xxxx` e receber mensagem do mesmo número resulta em 1 contato |
| A6-5 | Um só índice de dedupe de mensagem | Médio | Baixo | Migration | nova migration | Conferir uso de `messages_external_id_uq` em `snap/stats.md`; remover o índice global ou trocar o `ON CONFLICT` da ingestão para sem alvo (`ON CONFLICT DO NOTHING`) e tratar `duplicate` | Teste: mesmo `external_id` em duas conexões entra duas vezes sem erro |
| A6-6 | Webhook: erro tratado em todo evento | Médio | Médio | Código | `_shared/evolution-webhook-msg-handlers.ts`, `_shared/evolution-webhook-handlers.ts`, `_shared/evolution-webhook-messages.ts` | Capturar `error` em toda escrita; erro transitório em recibo/edição/exclusão/eco marca `inboundRetryable` (503) e grava em `webhook_failures`; eco `fromMe` vira RPC atômica irmã da de entrada | Teste por handler com banco falhando: resposta 503 e 1 linha em `webhook_failures`; regra de lint `no-floating-supabase-write` em `supabase/functions` |
| A6-7 | RPC atômica nas 10 escritas de 1.3 | Médio | Médio | Código + Migration | os 10 arquivos de 1.3 | Uma RPC por caso (ex.: `create_followup_sequence(p_name, p_steps jsonb)`); regra de lint em catraca: função com 2+ `.from(...).insert/update/delete` falha | Os 10 casos passam a 1 chamada; catraca em 0 novos |
| A6-8 | Precondição de versão em contato | Médio | Baixo | Código | `EditContactDialog.tsx:132`, `useContactsCRUD.ts:213` | `.update(payload).eq('id', id).eq('updated_at', lido).select('id')`; 0 linhas = "outra pessoa alterou, recarregue" | Teste com duas abas: a segunda recebe o aviso e não sobrescreve |
| A6-9 | Trilha de alteração em configuração | Médio | Baixo | Migration | nova migration | Reusar `audit_operational_config()` (já existe para filas): `CREATE TRIGGER audit_feature_flags_config AFTER INSERT OR UPDATE OR DELETE ON feature_flags FOR EACH ROW EXECUTE FUNCTION audit_operational_config();` idem para `global_settings`, `external_project_keys`, `ai_providers`, `automations`, `business_hours`, `sla_configurations`, `whatsapp_connections`; gatilho de identidade em `contacts` (phone, name, email) | Alterar uma flag gera linha em `audit_logs` com antes e depois |
| A6-10 | Idempotência no envio de e-mail | Médio | Baixo | Código + Migration | `gmail-send/index.ts`, `src/hooks/integrations/useGmail.ts` | `client_request_id` obrigatório no `send`; tabela de claims com único `(gmail_account_id, client_request_id)`; segunda chamada devolve o resultado da primeira | Duas chamadas iguais = 1 e-mail |
| A6-11 | Política de exclusão escrita | Baixo | Baixo | Documentação | novo `docs/POLITICA-EXCLUSAO.md` | Por tabela: lógica ou física, quem pode, se cascateia, como restaurar; exceção para pedido do titular (LGPD art. 18) diante da regra "nada é apagado" | Documento citado em `AGENTS.md`; guard de CI recusa `DELETE FROM contacts` novo em migration |
| A6-12 | FKs do Copiloto e teste de emoji | Baixo | Baixo | Migration + Código | nova migration; `supabase/functions/_shared/evolution-webhook-messages.test.ts` | `ALTER TABLE copilot_* ADD CONSTRAINT ... FOREIGN KEY (contact_id) REFERENCES contacts(id) ... NOT VALID` e `VALIDATE` depois de limpar órfãos; teste que ingere e relê texto com emoji de 4 bytes e acento | 0 órfão nas 16 colunas; teste verde |
| A6-13 | Aposentar o envio direto legado | Baixo | Baixo | Código | `supabase/functions/evolution-api/index.ts:1468-1510`, `src/hooks/evolution/useEvolutionMessaging.ts` | Remover as ações `send-*` do proxy ou restringi-las a admin com motivo; apagar os wrappers sem chamador | `rg "'send-(text\|media\|audio)'" src` = 0; chamada direta devolve 410 |
| A6-14 | Escapar o filtro da trilha de contato | Baixo | Baixo | Código | `src/hooks/security/useContactAuditTrail.ts:165` | Usar o mesmo escape que a edge já usa (`escapeOrFilterValue`, `supabase/functions/voice-copilot-action/index.ts:144`) | Busca com vírgula ou parêntese não altera o filtro |

### 1.8 Nota — 6,5 (28/11: 7 — caiu 0,5)

O núcleo melhorou e é forte: ingestão atômica e idempotente com dead-letter, envio 1:1 com lease e carimbo, todas as filas com retry e estado terminal, 0 constraint pendente. A nota cai porque a leitura do código achou estado mentiroso em três recursos (agendadas, automações, follow-up — dois deles criados depois de 28/11), contato excluído em estado incoerente quando volta a escrever e duplicação de contato por formato. São falhas de integridade, não de acabamento.

Caminho: **6,5 → 7,5** com A6-1 (ou desligar os produtores), A6-2 e A6-3 (dias). **7,5 → 8,5** com A6-4, A6-6, A6-9. **8,5 → 10** com A6-7, A6-8, A6-10, A6-11 e teste de carga de concorrência.

---

## 2. Dimensão 9 — Logging / Monitoring

### 2.1 Itens do roteiro

| Item | Estado | Evidência |
|---|---|---|
| Logs estruturados (JSON, requestId, userId) | ⚠️ | 75 de 101 edges usam a classe `Logger` (JSON com `fn`, `rid`, `ms`); 3 usam `withRequestId`; 4 emitem JSON na mão; 8 usam `console.*` cru; 11 não têm nenhuma linha de log própria (2.2-a). O caminho mais crítico é dos crus: `evolution-webhook` e seus módulos somam 153 `console.*` sem `rid` (2.2-b). `userId` não é campo padrão |
| Correlação entre serviços | ❌ | O `Logger` sorteia o próprio id: `this.requestId = crypto.randomUUID().slice(0, 8)` (`_shared/validation.ts:51`). O `x-request-id` do cliente só é devolvido no cabeçalho (`validation.ts:127`). Só `health`, `metrics` e `status` leem o cabeçalho para o log. No front, 22 arquivos usam o wrapper que manda o id (`src/lib/invokeEdge.ts:96-112`) contra 71 arquivos com `supabase.functions.invoke` direto (101 chamadas) e 16 com `fetch` direto a `/functions/v1/` |
| Níveis de log | ⚠️ | Front: `debug` e `info` somem em produção por `import.meta.env.DEV` (`src/lib/logger.ts:5`, `:56-60`); `VITE_LOG_LEVEL` não é lida em lugar nenhum de `src` (só consta em listas de limpeza: `scripts/ci/vercel-env-cleanup.mjs:29`). Edge: `Logger` tem 4 níveis, sem filtro por ambiente |
| Retenção | ⚠️ | As migrations definem limpeza para `cron.job_run_details` (7 dias), `login_attempts` (90), `reconnection_logs` (30), `search_events`, `qr_attempts`, `edge_rate_limits` (15 min), logs de voz e rate limit de IA — pelos nomes dos jobs; se estão ativos hoje é NÃO AUDITÁVEL aqui. Sem prazo: `audit_logs` (~89 mil linhas, 38,8 MB — `snap/stats.md:22`), onde também caem os erros do front; `ai_usage_logs` (~48 mil); `connection_health_logs`; `webhook_failures` (guarda `replay_payload` com telefone e conteúdo) |
| Dashboards | ✅ | Telas no app: saúde do sistema (`src/hooks/admin/useSaudeSistema.ts`), tarefas agendadas com falhas de 24 h e 7 dias (`src/components/admin/CronJobsTab.tsx`, migration `20261204230000`), monitor do WhatsApp (`src/components/monitoring/*`, 17 componentes), replay da dead-letter, saúde do CRM, War Room |
| `/health` e `/ready` | ⚠️ | `health` só faz um `count` em `whatsapp_connections` (`health/index.ts:47-51`); não olha conexão do WhatsApp, filas nem cron. `status` não checa nada por desenho (`status/index.ts`). Não há `/ready`. As duas exigem JWT no gateway (não constam como `verify_jwt = false` em `supabase/config.toml`), o que impede monitor simples |
| Uptime externo | ❌ | Só `front-release-targets.yml`, de hora em hora, e só o front (`.github/workflows/front-release-targets.yml:12-13`). `docs/runbooks/slo.md:49-50` confirma: sem monitor de 1 minuto e sem página de status. Nada de fora olha banco, edges ou Evolution |
| Alertas | ⚠️ | WhatsApp caído: cron de 5 min, aviso no app + e-mail a admin/supervisor, com dedupe e escalonamento (`connection-health-check/index.ts:367-393`, `:412-441`). Disco, conexões do banco, WAL e WhatsApp: `ops_alert_check()` a cada 10 min (`20261205200000_ce35_alertas_operacionais_servidor.sql:53-58`) — mas só grava em `warroom_alerts`, que é tela. Workflow vermelho na `main` vira issue (`notifica-falha-main.yml`). **Sem alerta ativo** para: cron falhando, fila parada, dead-letter com item, 5xx de edge |
| Stack trace + contexto | ⚠️ | Front: mensagem + stack + rota + build + sessão vão para `audit_logs` (`src/lib/errorReporter.ts:73-83`), no máximo 10 por sessão, só usuário logado, e sem source map (`vite.config.ts:49`), então o stack é minificado. Edge: o 500 genérico loga só `{level, source, status, msg}` — sem função, sem `rid`, sem stack (`_shared/validation.ts:167-170`) |
| Sem PII ou token nos logs | ⚠️ | Telefone é mascarado no webhook (`maskJidForLog`, `substring(0,6)`), token é removido do corpo antes dos handlers (`evolution-webhook/index.ts:198`), e o `Logger` redige CPF, CNPJ, cartão, bearer e JWT (`_shared/redact-pii.ts`). Mas o `Logger` da edge **não** redige e-mail nem telefone, e quatro pontos logam e-mail completo (2.3) |

### 2.2 Métricas medidas

| # | Medida | Valor | Como |
|---|---|---|---|
| a | Estilo de log por edge (101 com `index.ts`) | `Logger` 75 · `withRequestId` 3 · JSON na mão 4 (`crm-integration`, `message-delivery`, `multiplix-audience`, `multiplix-dispatch`) · `console` cru 8 (`copilot-live`, `evolution-sync`, `evolution-webhook`, `external-send-message`, `fetch-link-preview`, `integration-messages`, `talkx-link`, `webhook-replay`) · nenhum log próprio 11 | script Python por pasta: procura `Logger`/`bootEdge`, `withRequestId(`, `console.*(JSON.stringify`, `console.*(` |
| b | `console.*` nas edges, fora testes | 310; 50 já em JSON. Maiores: `_shared/evolution-webhook-messages.ts` 82, `_shared/evolution-webhook-msg-handlers.ts` 24, `external-send-message/index.ts` 21, `_shared/hmac-validation.ts` 19, `_shared/evolution-webhook-handlers.ts` 14, `evolution-webhook/index.ts` 11, `_shared/evolution-media.ts` 11, `_shared/evolution-helpers.ts` 11 | `rg -c "console\.(log\|warn\|error\|info\|debug)\(" supabase/functions` sem `*.test.ts` |
| c | Edges que leem `x-request-id` para o log | 3 de 101 | mesmo script; `rg "x-request-id" supabase/functions` |
| d | `console.*` no front de produto | 38, dos quais 1 `console.log`; 237 arquivos usam o logger | `rg` em `src` fora testes, `vendor` e `types.ts` |
| e | `traceparent` lido na edge | 0 — só aparece na lista de CORS (`_shared/validation.ts:133`) | `rg -n traceparent supabase/functions` |

Observação de inventário: `ls supabase/functions` devolve 103 entradas porque conta `_shared` e `deno.json`; edges com `index.ts` são 101.

O número de 28/11 ("505 `console.log` no código") incluía scripts. Hoje: `src` + `supabase/functions` + `scripts` somam 381 `console.log`; o produto (`src`) tem 1.

### 2.3 Os piores casos de dado pessoal em log

| Arquivo:linha | O que sai |
|---|---|
| `supabase/functions/gmail-webhook/index.ts:115`, `:126`, `:220` | endereço de e-mail da conta Gmail, a cada notificação |
| `supabase/functions/send-email/index.ts:106` | e-mail do convidado |
| `supabase/functions/talkx-report/index.ts:222` | e-mail do destinatário do relatório |
| `supabase/functions/send-scheduled-report/index.ts:777` | e-mail do destinatário + corpo cru da resposta do provedor |
| `supabase/functions/evolution-webhook/index.ts:321` | primeiros 30 caracteres do nome do grupo |
| `supabase/functions/whatsapp-webhook/index.ts:265` | `rpcError.message` sem máscara; a exceção da ingestão embute o telefone (`ingest_inbound_message…sql:54`). O webhook Evolution mascara o mesmo texto (`_shared/webhook-dead-letter.ts:42-44`) |

Não achei token, senha ou cabeçalho `Authorization` impresso.

### 2.4 Achados

**L-1 (P1) — O id de correlação morre na borda.** O front já gera e manda o id (PE-16), mas 75 edges logam com um id sorteado na hora. `docs/runbooks/deploy.md:99-100` manda procurar "o `rid` de correlação do Logger estruturado" — esse `rid` não casa com nada do cliente.

**L-2 (P1) — O caminho de maior volume é o menos estruturado.** A entrada de mensagens (≈10 mil por semana, segundo `docs/PRONTO_PRODUCAO.md:23`) loga em texto livre, sem `rid`, sem nível consistente (usa `console.warn` para linha informativa em `evolution-webhook/index.ts:290`).

**L-3 (P1) — Métricas de enfeite.** `metrics` expõe 3 contadores de tabelas vazias: `webhook_rate_limits` (nenhum código escreve nela — só `metrics/index.ts:67` a lê), `rate_limit_logs` e `query_telemetry` (0 linhas em `snap/stats.md:164-165`, `:272`). A tela de saúde mostra esses zeros como se fossem medida.

**L-4 (P1) — Alerta sem destinatário.** Os alertas operacionais vão para `warroom_alerts`. `docs/PRONTO_PRODUCAO.md:14-19` mede que ninguém faz login há semanas. Dois casos reais já passaram em branco: a fila do CRM parada cerca de 60 dias com o cron dizendo "succeeded" (`20261204170000_crm_sync_health_motor.sql:11-24`) e um cron com 1.534 falhas numa semana que a tela mostrava como "Sucesso" (`20261204230000_admin_list_cron_jobs_falhas.sql:8-16`). As duas telas foram corrigidas; o aviso continua dependendo de alguém abrir a tela.

**L-5 (P2) — Snapshot cego para cron.** `snap/cron.md` afirma `_nenhum_` sem registrar erro em `manifest.json`. Agente que confiar nele conclui que não há jobs.

**L-6 (P3) — Documento promete o que não existe.** `docs/DEPLOYMENT.md:198-199` e `:304-307` listam Sentry como monitoramento; não há `@sentry` em `package.json`, e a tela `SentryIntegrationView.tsx:42` avisa que é demonstração.

### 2.5 Re-verificação dos gaps de 28/11

| Gap de 28/11 | Hoje | Evidência |
|---|---|---|
| Sem monitor externo de disponibilidade | Aberto | `docs/runbooks/slo.md:49-50`; só o workflow horário |
| Sem error tracking centralizado | Aberto | `package.json:90` tem só `@vercel/speed-insights`; busca por `sentry`, `bugsnag`, `rollbar`, `logrocket` e `opentelemetry` em `src` e `supabase/functions` não acha SDK |
| 505 `console.log` no código | Fechado no produto (1 em `src`); os 310 `console.*` das edges mudam de natureza: o problema agora é falta de estrutura no webhook | 2.2-b, 2.2-d |

`replay-erros.tsv` na raiz **não** é replay de sessão: são 25 linhas de erros de replay de migrations (`replay-erros.tsv:1-3`).

### 2.6 Gaps para 10/10

1. Um id por requisição, do navegador ao banco, em toda linha de log.
2. Webhook e módulos compartilhados no logger estruturado; lint que barre `console.*` novo.
3. Redação de e-mail e telefone no logger da edge.
4. Monitor externo de 1 minuto com histórico (front, uma edge, "última mensagem recebida").
5. Alerta empurrado (e-mail ou WhatsApp) para cron falhando, fila parada, dead-letter, 5xx.
6. `metrics` com números de verdade; `health` que olhe o que importa; `/ready`.
7. Prazo de retenção por tabela de log, com job.
8. Stack legível (source maps privados) e contexto no erro 500 das edges.
9. Nível de log ajustável sem deploy.

### 2.7 Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Arquivos | O que mudar | Critério de aceite |
|---|---|---|---|---|---|---|---|
| A9-1 | `Logger` herda o `x-request-id` | Alto | Baixo | Código | `_shared/validation.ts:43-52`, `_shared/edge-boot.ts:38`, `_shared/observability.ts` | `constructor(fn, bound = {}, req?: Request) { this.requestId = req ? resolveRequestId(req) : crypto.randomUUID(); }`; `bootEdge` passa `req`; `logServerError(err, fn, rid)` inclui `fn`, `rid` e `stack` | Teste: requisição com `x-request-id: abc12345` produz linha com `"rid":"abc12345"` e resposta com o mesmo cabeçalho, nas 75 edges |
| A9-2 | Todo `invoke` pelo wrapper | Alto | Médio | Código | 71 arquivos de `src` com `supabase.functions.invoke`; remover o homônimo `src/lib/supabaseHelpers.ts:24` | Codemod para `invokeEdge`; regra ESLint `no-restricted-properties` em `supabase.functions.invoke` fora de `src/lib/invokeEdge.ts` | `rg "functions\s*\.invoke" src` fora do wrapper = 0 |
| A9-3 | Webhook no logger estruturado | Alto | Médio | Código | `evolution-webhook/index.ts`, `_shared/evolution-webhook-*.ts`, `_shared/evolution-helpers.ts`, `_shared/evolution-media.ts` | `const log = new Logger('evolution-webhook', { instance, event }, req)` e `log.child({ externalId })` passado aos handlers; lint `no-console` em `supabase/functions` com catraca | `console.*` nesses arquivos = 0; toda linha tem `rid` e `externalId` |
| A9-4 | Redigir e-mail e telefone na edge | Médio | Baixo | Código | `_shared/redact-pii.ts`, os 6 pontos de 2.3 | Portar `EMAIL`/`PHONE` de `src/lib/redactPII.ts` para `redactDocumentos`; nos pontos de 2.3 logar `account_id` ou hash | Teste: `log.info('x', { email })` sai `[EMAIL_REDACTED]` |
| A9-5 | Monitor externo de 1 minuto | Alto | Baixo | Config + Processo | `supabase/config.toml` (`[functions.status] verify_jwt = false`), `docs/runbooks/slo.md` | Serviço externo (escolha e custo são do dono) checando `version.json`, `functions/v1/status` e uma edge nova `heartbeat` que devolve 503 se a última mensagem recebida em horário comercial tem mais de N minutos; aviso por e-mail e WhatsApp | Derrubar a edge em ensaio gera aviso em menos de 3 min; URL do painel registrada no runbook |
| A9-6 | Alertas empurrados | Alto | Médio | Migration + Código | `ops_alert_check()`, `ops_alert_thresholds`, `connection-health-check` (reuso do envio de e-mail) | Novos sinais: `cron_falhas` (falhas em `cron.job_run_details` na última hora), `fila_parada` (item elegível mais velho que N min em `crm_sync_outbox`, `outbox_entregas`, `cliente_respondeu_outbox`, `ai_jobs`, `multiplix_delivery_items`), `dead_letter` (`webhook_failures` não resolvidas), `mensagem_presa` (I-1). Alerta crítico também sai por e-mail | Ensaio: pausar um cron dispara e-mail em até 20 min e fecha sozinho ao voltar |
| A9-7 | `metrics` e `health` com conteúdo | Médio | Baixo | Código | `metrics/index.ts`, `health/index.ts` | Tirar os 3 contadores vazios; expor: mensagens recebidas na última hora, idade da última recebida, mensagens `sending` há mais de 10 min, pendentes por fila, dead-letters, falhas de cron em 24 h, conexões por status. `health` acrescenta WhatsApp e filas; `?ready=1` para prontidão | `curl` devolve os 7 números; tela de saúde mostra valores diferentes de zero |
| A9-8 | Retenção por tabela de log | Médio | Baixo | Migration + Documentação | nova migration, `docs/LGPD-RETENTION-POLICY.md` | Tabela "log × prazo × job". Sugestão: `client_error` 90 dias, `connection_health_logs` 90, `webhook_failures` resolvidas 30 (zerar `replay_payload` ao resolver), `ai_usage_logs` agregado e podado em 12 meses. `audit_logs` de negócio fica, por decisão do dono | Jobs listados na aba de tarefas; `replay_payload` nulo em linha resolvida |
| A9-9 | Snapshot enxerga o cron | Baixo | Baixo | Código | coletor do contexto (branch `contexto`) | Ler via função `SECURITY DEFINER` (a `admin_list_cron_jobs` já existe) ou registrar erro em `manifest.json` em vez de `_nenhum_` | `snap/cron.md` lista os jobs ou declara "sem permissão" |
| A9-10 | Documentos alinhados | Baixo | Baixo | Documentação | `docs/DEPLOYMENT.md:198-199`, `:304-307`; `docs/runbooks/slo.md` | Tirar Sentry; atualizar a tabela de SLO (o cron de `connection-health-check` existe desde `20260924100800`) | Revisão registrada com data |

### 2.8 Nota — 6,5 (28/11: 6 — subiu 0,5)

Subiu por trabalho real: logger estruturado em três quartos das edges, front praticamente sem `console`, monitor de disco/conexões/WAL no servidor, aba de cron que mostra falha, alerta de WhatsApp por e-mail e 17 componentes de monitor. Não sobe mais porque a correlação não funciona, o caminho de entrada loga cru, `metrics` devolve zeros estruturais, não há olho de fora e os alertas param numa tela que ninguém abre.

Caminho: **6,5 → 7,5** com A9-1, A9-4, A9-7 (dias). **7,5 → 8,5** com A9-3, A9-5, A9-6. **8,5 → 10** com A9-2, A9-8 e error tracking (dimensão 10).

---

## 3. Dimensão 10 — Observabilidade

### 3.1 Itens do roteiro

| Item | Estado | Evidência |
|---|---|---|
| Logs + métricas + traces | ⚠️ | Logs: parciais (seção 2). Métricas técnicas: praticamente nenhuma (L-3). Traces: nenhum |
| Tracing distribuído | ❌ | O front monta `traceparent` W3C (`src/lib/invokeEdge.ts:82-84`) e a edge só o libera no CORS (`_shared/validation.ts:133`); nada lê, loga ou repassa. Sem OpenTelemetry em `package.json` nem nas edges. O id não chega ao banco nem ao Evolution; `docs/runbooks/slo.md` (seção Multiplix) admite que cada edge gera o seu |
| Métricas RED por endpoint | ❌ | Não há taxa, erro e duração por edge em tabela nem tela. Existe a duração por requisição só nas 3 edges com `withRequestId` (`observability.ts:117-123`) e na linha `done()` do `Logger`. O pós-deploy mede 5xx pela API de logs por 5 min (`scripts/edge-deploy/health-check.mjs:11-14`) e descarta |
| Métricas USE | ⚠️ | Disco, conexões e WAL medidos a cada 10 min (`ops_health_snapshot()`, `20261205200000…sql:67-125`). Sem CPU e memória (dependem do painel do Supabase). Teto de disco "assumido" em 10 GB no código (`:86`) |
| Métricas de negócio | ✅ | View `slo_inbound_latency_daily` com p50/p90/p95 de 1ª resposta (`20261204130000_obs2_slo_inbound_latency_daily.sql`), cartão `SLOLatencyCard.tsx`, agregados de SLA, NPS e mapa de calor no banco (migrations `dash0xx` de 29/11 a 09/12), gráfico de mensagens no monitor |
| Profiling / consultas lentas | ⚠️ | `pg_stat_statements` instalado (`snap/extensions.md`) e listado em `snap/stats.md:367`. `log_min_duration_statement = -1` (`snap/snapshot.json`, `db.server`): consulta lenta não vai para log. `query_telemetry` existe e está vazia |
| Error tracking centralizado | ❌ | Sem SDK. O substituto caseiro grava em `audit_logs` (`src/lib/errorReporter.ts`), sem agrupamento, sem alerta, sem source map, e não cobre usuário deslogado (`:1-5`). As edges não têm equivalente |
| SLIs / SLOs | ⚠️ | 7 SLOs escritos (`docs/runbooks/slo.md:62-70`); 1 marcado REAL (drift de schema). O de WhatsApp conectado passou a ter amostra de 5 min, mas a tabela ainda diz "o cron não existe". Nenhum cálculo de error budget |
| Runbook ligado a alerta | ❌ | `warroom_alerts` não tem campo de runbook; os alertas de `ops_alert_check` não citam documento. Só o Multiplix tem tabela "métrica → dono → ação" (`docs/runbooks/slo.md`, seção Multiplix) |
| Feature flags / remote config | ✅ com ressalva | Tabela `feature_flags` com `enabled`, `rollout_percentage` e RPC `evaluate_feature_flags`; 21 chaves semeadas em migrations mais as dinâmicas `ai.provider.*` e `ai.bot.<conexão>`. Lidas no servidor sem cache para IA (`_shared/ai-feature-flags.ts`) e no front a cada 5 min (`src/hooks/system/useFeatureFlag.ts:31-33`). Liga e desliga sem deploy. Ressalva: tela só para as chaves de IA (`AiKillSwitchTab.tsx`); as demais são por SQL; sem histórico de alteração (I-7) |

### 3.2 Achados

**O-1 (P1) — O SLO de ingestão continua sem medida, e a view com esse nome mede outra coisa.** `docs/runbooks/slo.md:67` define "mensagem inbound visível, p95 < 5 s" e diz que a view `slo_inbound_latency_daily` "não existe". A view existe desde 04/12, mas calcula tempo de **primeira resposta do atendente** a partir de `conversation_sla` (`20261204130000…sql:6-15`). O atraso webhook → banco não é medido em lugar nenhum: `messages` não guarda o instante da gravação separado do `created_at` do provedor.

**O-2 (P1) — Erro de produção não tem dono automático.** Front: no máximo 10 erros por aba, só logado, stack minificado. Edge: 500 sem função nem id (`_shared/validation.ts:167-170`). Não há contagem, agrupamento nem aviso.

**O-3 (P2) — O `traceparent` é cabeçalho morto.** Custa bytes em toda chamada correlacionada e não alimenta nada.

**O-4 (P2) — Três classes de silêncio já foram tapadas, caso a caso.** Depois de 28/11 entraram diagnósticos "por que não anda" para a fila do CRM (`20261204170000`), para jobs de IA (`20261204210000_ai_jobs_health_rpc.sql`) e para o cron (`20261204230000`, `20261207010000`). É avanço real, mas cada um foi feito depois do incidente; não há padrão que cubra a próxima fila (I-1 é a prova).

### 3.3 Re-verificação dos gaps de 28/11

| Gap de 28/11 | Hoje | Evidência |
|---|---|---|
| Sem tracing ponta a ponta | Aberto. Só o cabeçalho nasce no front | 3.1 |
| Sem métricas por endpoint | Aberto | 3.1 |
| SLOs sem medição real | Parcial: 1ª resposta medida; WhatsApp com amostra; ingestão e disponibilidade sem medida | O-1 |
| "16 feature flags" | 21 semeadas + dinâmicas | script sobre `INSERT INTO feature_flags` nas migrations |

### 3.4 Gaps para 10/10

1. Error tracking de verdade, front e edges, com source maps e alerta.
2. Um id que atravesse front → edge → RPC → Evolution e fique gravado na tentativa de entrega.
3. RED por edge em série histórica.
4. Cada SLO com fonte, consulta versionada, painel e orçamento de erro.
5. Cada alerta com link de runbook.
6. Tela única de flags com histórico.
7. Consulta lenta registrada (`log_min_duration_statement`) e revisão periódica de `pg_stat_statements`.
8. Padrão "toda fila nova nasce com saúde e alerta".

### 3.5 Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Arquivos | O que mudar | Critério de aceite |
|---|---|---|---|---|---|---|---|
| A10-1 | Error tracking central | Alto | Médio | Config + Código | `package.json`, `src/main.tsx`, `_shared/validation.ts`, `vite.config.ts:49` | Decisão do dono entre serviço pago e auto-hospedado. Front: SDK + `sourcemap: 'hidden'` com upload no build. Edges: envio no `logServerError`. Enquanto não decide: tela admin que agrupa `client_error` por `message`+`buildId` e sinal `erros_cliente` no `ops_alert_check` | Erro forçado em produção aparece agrupado, com arquivo e linha originais, em menos de 5 min |
| A10-2 | Medir a ingestão | Alto | Baixo | Migration | nova migration | `ALTER TABLE messages ADD COLUMN ingested_at timestamptz DEFAULT now()`; view `slo_ingest_latency_daily` com p50/p95 de `ingested_at - created_at` para `sender='contact'`; renomear o cartão atual para "1ª resposta" | Painel mostra p95 diário; `slo.md` marca REAL |
| A10-3 | RED por edge sem ferramenta nova | Médio | Médio | Código + Config | novo workflow agendado, reuso de `scripts/edge-deploy/health-check.mjs` | A cada hora, ler a API de logs por função e gravar `(fn, hora, total, 5xx, p95)` numa tabela `edge_red_hourly`; sinal de alerta quando 5xx > 2% | Tabela com 7 dias; gráfico na tela de saúde |
| A10-4 | Id de ponta a ponta | Médio | Médio | Código + Migration | `message-delivery/index.ts`, `log_message_attempt`, `_shared/evolution-send.ts` | Gravar o `rid` na tentativa de entrega e mandar como cabeçalho ao Evolution; `SELECT set_config('app.request_id', ...)` nas RPCs de envio. Remover `traceparent` até existir coletor, ou ligá-lo a um | Dado um id do navegador, uma consulta devolve a tentativa e o `external_id` |
| A10-5 | Alerta com runbook | Médio | Baixo | Migration + Documentação | `warroom_alerts`, `ops_alert_check()`, `docs/runbooks/` | Coluna `runbook` no alerta e um arquivo por sinal | Todo alerta aberto mostra o link |
| A10-6 | Flags: tela e histórico | Médio | Baixo | Código + Migration | `src/components/admin/`, A6-9 | Aba "Chaves do sistema" listando todas as flags com quem mudou e quando | Mudança aparece no histórico |
| A10-7 | Consulta lenta em log | Baixo | Baixo | Config | parâmetro do Postgres | `log_min_duration_statement = 2000`; revisão mensal de `pg_stat_statements` registrada | Consulta de 3 s aparece no log |
| A10-8 | Regra "fila nasce observável" | Médio | Baixo | Processo | `AGENTS.md`, `docs/agentes/banco.md` | Checklist de PR: toda tabela-fila nova entra no sinal `fila_parada` (A9-6) e tem consumidor testado | Guard de CI lista tabelas com coluna `status` + `attempt*` fora do sinal |

### 3.6 Nota — 5,5 (28/11: 5 — subiu 0,5)

Subiu porque surgiram métrica de negócio no banco, diagnóstico de fila e de cron, e o encanamento do id no front. Continua baixa porque faltam os dois pilares que respondem "o que quebrou e onde": error tracking e métricas por endpoint. Tracing é só um cabeçalho. SLOs seguem no papel, e o único com nome de ingestão mede outra coisa.

Caminho: **5,5 → 6,5** com A10-2, A10-5, A10-6 (dias). **6,5 → 8** com A10-1 e A10-3. **8 → 10** com A10-4, orçamento de erro acompanhado e A10-8.

---

## 4. Dimensão 13 — Operacionalidade

### 4.1 Itens do roteiro

| Item | Estado | Evidência |
|---|---|---|
| Deploy reproduzível e documentado | ✅ com ressalva | Front: merge na `main` → Vercel. Edges: automático em push que toque `supabase/functions/**` (`.github/workflows/deploy-functions.yml:35-43`), com manifesto por hash, `deno check`, diferença local × remoto, smoke positivo e negativo por função e checagem de 5xx por 5 min (`:225-229`, `:491`, `:586-612`). Ressalva: `docs/runbooks/deploy.md:36-38` ainda diz que o deploy de edge é **manual** e "não é automático em push", contradizendo `docs/DEPLOYMENT.md:56` e o workflow |
| Rollback < 5 min testado | ⚠️ | Front: Instant Rollback descrito (`docs/runbooks/deploy.md:29-34`). Edge: `workflow_dispatch` com `source_ref` e `rollback_to_last_success` (`deploy-functions.yml:50-52`, `:65`, `:143-144`). **Nenhum registro de ensaio**: busca por "ensaio de rollback", "drill", "game day" só acha pendências (`docs/BACKUP-RECOVERY-STRATEGY.md:321`, `docs/pendencias/game-day-exerca-cio-de-dr-restore-provado-e05.md`). NÃO VERIFICADO: `docs/agentes/vercel-deploy.md:8` diz que o projeto está num time do plano Hobby desde 09/12; conferir se esse plano limita o rollback instantâneo |
| Feature flags | ✅ | Ver 3.1 |
| Migrations reversíveis | ⚠️ | Só para frente, sem arquivo `down` (`docs/runbooks/deploy.md:62-65`, `docs/DEPLOYMENT.md:291-293`). Convenção de bloco "Rollback" no cabeçalho: 545 de 1.309 arquivos; 96 de 139 desde 28/11 (69%). Nenhum teste aplica o rollback |
| Zero-downtime | ⚠️ | Front estático com aviso de versão nova e recarga quando a aba está oculta (`src/lib/deployment-update.ts:16-30`). Migrations: há cuidado caso a caso com a janela entre banco e front (`20261204230000…sql:31-34`), sem regra escrita de expandir-depois-contrair |
| Procedimento de incidente | ⚠️ | `docs/INCIDENT-RUNBOOK.md` existe, mas é de 11/04, com revisão prevista para 11/07 (`:346-348`) e erros objetivos — ver P-1 |
| On-call | ⚠️ | Uma pessoa, 24/7, por "WhatsApp / Slack" (`docs/INCIDENT-RUNBOOK.md:23`, `:315`). Sem substituto, sem canal que acorde (seção 2) |
| Desligar integrações individualmente | ⚠️ | IA e voz: por capacidade, por provedor e por conexão, lidas no servidor sem cache (`_shared/ai-feature-flags.ts`, `useAiKillSwitch.ts:10-21`). CRM: flag `crm.integration` conferida na edge (`crm-integration/index.ts:569`); `VITE_CRM_INTEGRATION_ENABLED` é de build (`src/integrations/supabase/externalClient.ts:13`). WhatsApp: pausa por instância e janela de manutenção. **Furos:** a pausa não é consultada por `external-send-message`, `integration-messages` nem pelas respostas automáticas do webhook (ver P-2); Gmail, Multiplix e Talk X não têm chave global |
| Circuit breaker, timeout, retry | ⚠️ | Evolution: timeout de 15 s, 2 retentativas com backoff só em método idempotente, breaker por instância em memória do isolate (`_shared/evolution-api-proxy.ts:75-99`, `:192-193`). IA: breaker por provedor derivado do banco (`_shared/ai-circuit.ts:52-58`). **Sem timeout nenhum** em 21 arquivos (4.2-b) |
| Degradação graciosa | ⚠️ | Há estados de erro e aviso de desconexão; `jsonResponse` marca `x-degraded` (`_shared/validation.ts:184-197`). Mas 82 leituras no front ignoram `error` e mostram lista vazia (4.2-c) |
| Runbooks para cenários comuns | ⚠️ | 15 arquivos em `docs/runbooks/` (4.3). Cobrem banco saturado, bloqueio da Meta, Evolution, Multiplix, rotação de segredos. Faltam: cron parado, fila parada (fora Multiplix), API de terceiro fora, dead-letter do webhook |

### 4.2 Métricas medidas

| # | Medida | Valor | Como |
|---|---|---|---|
| a | Edges que consultam a pausa de instância | 5 caminhos (`message-delivery`, `talkx-send`, `talkx-scheduler`, `multiplix-send`, `csat-dispatch`) + bloqueio de ações em `evolution-api` | `rg -l "isInstancePaused\|is_instance_paused" supabase/functions` |
| b | Arquivos de edge com `fetch` e nenhuma referência a `AbortSignal`/`AbortController`/`signal:` | 21: `gmail-send` (12 chamadas), `cliente-respondeu-despachar` (7), `_shared/ai-usage.ts` (5), `gmail-oauth` (3), `gmail-sync` (2), `_shared/gmail-helpers.ts` (2), `_shared/evolution-sync-actions.ts` (2), `elevenlabs-voice-design` (2), `elevenlabs-tts-stream`, `elevenlabs-sfx`, `elevenlabs-scribe-token`, `elevenlabs-agent-token`, `send-email`, `sentiment-alert`, `talkx-report`, `send-scheduled-report`, `detect-new-device`, `assistant-gateway`, `talkx-ai`, `get-call-recording`, `ai-usage-outbox-drain` | laço `grep -c` por arquivo |
| c | Leituras do front sem checar `error` | 82 | 1.2-i. Exemplos lidos: `src/components/settings/FollowUpSequences.tsx:36-41`, `src/components/admin/VisibilityGrantsManager.tsx:39-58`, `src/components/settings/sla/SLARuleFormDialog.tsx:82-92` |
| d | Migrations com bloco de rollback | 545 / 1.309 no total; 96 / 139 desde 28/11 | `grep -li "rollback\|reversão\|reversao"` |
| e | Jobs de cron pela leitura das migrations | cerca de 55 nomes com último evento "agendar" | script Python sobre `cron.schedule`/`cron.unschedule`; aproximado (há desagendamento por `jobid` dentro de bloco `DO` que a regex não segue) |

### 4.3 Runbooks × cenários

| Cenário | Coberto? | Onde |
|---|---|---|
| Banco lento ou saturado | ✅ | `docs/runbooks/auth-pendurado-saturacao-postgres.md` |
| WhatsApp banido | ✅ | `docs/runbooks/bloqueio-meta.md` |
| WhatsApp desconectado / VPS | ✅ | `docs/runbooks/evolution-go.md`, `docs/CONEXOES_WHATSAPP_RUNBOOK.md`, `docs/INCIDENT-RUNBOOK.md:80-116` |
| Fila do Multiplix | ✅ | `docs/runbooks/multiplix-incidentes.md` |
| Fila do CRM | ⚠️ | `docs/runbooks/CRM_INTEGRATION_ROLLOUT.md` (rollout, não incidente) |
| Outras filas (IA, eventos, "cliente respondeu", agendadas) | ❌ | — |
| Cron parado ou falhando | ❌ | Só menções em `slo.md` e `revisao-7-dias-pos-go-live.md` |
| API de terceiro fora (IA, ElevenLabs, Resend, Gmail) | ❌ | — |
| Dead-letter do webhook e replay | ❌ | Nenhum runbook cita `webhook_failures` nem `webhook-replay`, embora a tela exista (`DeadLetterReplayPanel.tsx`) |
| Rotação de segredo | ✅ | `secret-rotation.md`, `cron-secret-rotation.md` |

Datas dos runbooks: o mais novo é de 15/10; `deploy.md` é de 03/09 e `slo.md` tem o corpo de 05/09 com remendos.

### 4.4 Achados

**P-1 (P1) — O runbook de incidentes não roda contra o banco de hoje.**
- `docs/INCIDENT-RUNBOOK.md:97` consulta `instance_name` e `last_seen_at` em `whatsapp_connections`; as colunas são `instance_id`, `last_health_check`, `health_status` (`snap/snapshot.json`).
- `:130-132` filtra `messages.direction = 'incoming'`; a coluna é `sender = 'contact'`.
- `:341-342` aponta para dois documentos que não existem (`ZAPP-ESPECIFICACAO-TECNICA-COMPLETA-V2.md`, `API-REFERENCE-COMPLETA.md`).
- `:70` manda "Reiniciar Edge Functions", ação que não existe no Supabase.
- `:335` e `docs/runbooks/deploy.md:14-15` apontam o time antigo da Vercel; `docs/agentes/vercel-deploy.md:8` diz que o projeto mudou em 09/12.
- Não cita dead-letter, varredura de mensagens presas, aba de cron nem War Room.

**P-2 (P1) — A pausa de instância tem três portas abertas.** Durante um bloqueio da Meta, o runbook manda parar tudo (`docs/runbooks/bloqueio-meta.md:16-31`). Não consultam a pausa: a API para sistemas externos (`external-send-message/index.ts`, sem nenhuma ocorrência de pausa ou manutenção), `integration-messages` (só olha `connection.status`, `:353`) e as respostas automáticas dentro do webhook — ausência, chatbot e confirmação de opt-out (`_shared/evolution-webhook-messages.ts:1409`, `:524`, `:787`). Além disso a leitura da pausa falha aberta por desenho (`_shared/instance_pause.ts:5-6`).

**P-3 (P2) — Chamadas externas sem prazo.** Um provedor lento segura a edge até o limite da plataforma. O pior caso é `gmail-send`, com 12 chamadas ao Gmail sem `signal`. As chamadas ao Resend para alertas também não têm (`sentiment-alert/index.ts:173`, `send-email/index.ts:108`).

**P-4 (P2) — Rollback nunca ensaiado.** O mecanismo de edge é bom e o de front é nativo, mas não há uma linha de evidência de que alguém já executou um dos três (front, edge, migration) e mediu o tempo.

**P-5 (P2) — "Vazio" ainda esconde erro.** As PRs #3282 e #3283 corrigiram a classe em parte do app; restam 82 leituras que devolvem `data || []` sem olhar `error`.

**P-6 (P3) — `PRONTO_PRODUCAO.md` foi atualizado, com resto velho.** Tem reverificação de 18/12 com prova (`docs/PRONTO_PRODUCAO.md:44-58`). A seção "Guardas de banco" ainda é de 09/11 e fala em ledger de 68 linhas (`:152-164`), contra 1.317 migrations no snapshot (`snap/README.md`).

### 4.5 Re-verificação dos gaps de 28/11

| Gap de 28/11 | Hoje | Evidência |
|---|---|---|
| Migrations só para frente | Parcial: 69% das novas trazem rollback escrito; nada executável ou testado | 4.2-d |
| Sem "chave de desligar" documentada por integração | Parcial: IA e voz resolvidas no servidor; WhatsApp com pausa incompleta; Gmail, Multiplix, Talk X e API externa sem chave global; não há documento único listando as chaves | 4.1, P-2 |
| `PRONTO_PRODUCAO.md` desatualizado (ação 6 do top 10) | Fechado no essencial | P-6 |

### 4.6 Gaps para 10/10

1. Runbook de incidentes reescrito sobre o schema atual, com data de revisão e dono.
2. Pausa e chave de desligar valendo para **todo** caminho de envio, com documento único.
3. Prazo em toda chamada externa, garantido por lint.
4. Ensaio trimestral de rollback (front, edge, migration) com tempo medido.
5. Rollback de migration executável e testado no Postgres descartável do CI.
6. Runbooks dos quatro cenários faltantes.
7. Estado de erro distinto de vazio em todas as leituras.
8. Substituto de plantão e canal que acorde.
9. Regra escrita de migração em duas fases.

### 4.7 Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Arquivos | O que mudar | Critério de aceite |
|---|---|---|---|---|---|---|---|
| A13-1 | Reescrever o runbook de incidentes | Alto | Baixo | Documentação | `docs/INCIDENT-RUNBOOK.md`, `docs/runbooks/deploy.md:14-15`, `:36-38` | Consultas com as colunas reais; seções novas: dead-letter (`webhook-replay`), mensagem presa (varredura e resolução manual), cron (aba de tarefas), fila parada; links válidos; time atual da Vercel; deploy de edge automático | Guard de CI executa cada bloco SQL do runbook com `EXPLAIN` no banco descartável e falha se a coluna não existir |
| A13-2 | Pausa vale para todo envio | Alto | Baixo | Código | `external-send-message/index.ts`, `integration-messages/index.ts`, `_shared/evolution-webhook-messages.ts` (ausência, chatbot, opt-out), `_shared/evolution-send.ts` | Colocar `isInstancePaused` dentro de `evoFetch` para rotas `/message/send*`, de modo que nenhum chamador escape; resposta 423 com motivo. Durante janela de manutenção, falhar fechado | Teste: com a pausa ligada, todos os caminhos de envio (`message-delivery`, `talkx-send`, `multiplix-send`, `csat-dispatch`, `external-send-message`, `integration-messages`, `evolution-api` e as três respostas automáticas do webhook) devolvem recusa e nenhum POST sai |
| A13-3 | Prazo padrão em chamada externa | Médio | Baixo | Código | os 21 arquivos de 4.2-b; novo `_shared/fetch-timeout.ts` | `export const fetchT = (u, i = {}, ms = 15000) => fetch(u, { ...i, signal: i.signal ?? AbortSignal.timeout(ms) });` e lint proibindo `fetch(` cru em `supabase/functions` (catraca) | Catraca em 0; teste com servidor lento devolve erro em 15 s |
| A13-4 | Ensaio de rollback | Alto | Baixo | Processo | novo `docs/runbooks/ensaio-rollback.md` | Trimestral: (1) rollback do front e conferir `version.json`; (2) `rollback_to_last_success` em uma edge de baixo risco; (3) aplicar e reverter uma migration aditiva no banco descartável. Registrar tempo e print | Primeiro registro com os três tempos, cada um abaixo de 5 min |
| A13-5 | Rollback de migration verificável | Médio | Médio | Processo + Código | `scripts/db-audit/`, `db-guard.yml` | Convenção: bloco `-- rollback:` com SQL executável obrigatório em migration nova (ou `-- rollback: irreversivel` com justificativa). O DB Guard aplica, reverte e reaplica as marcadas | Migration nova sem o bloco reprova o CI |
| A13-6 | Runbooks faltantes | Médio | Baixo | Documentação | `docs/runbooks/cron-parado.md`, `fila-parada.md`, `terceiro-fora.md`, `dead-letter-webhook.md` | Sintoma → primeira consulta → ação → quando escalar; um por alerta de A9-6 | Cada alerta aponta para um deles (A10-5) |
| A13-7 | Chaves de desligar em um lugar | Médio | Médio | Código + Documentação | `feature_flags`, edges de envio, `docs/runbooks/chaves-de-desligar.md` | Flags `integration.gmail`, `integration.multiplix`, `integration.talkx`, `integration.external_api` lidas no servidor (mesmo padrão de `ai-feature-flags.ts`); tabela "integração → chave → onde é lida → como testar" | Desligar cada chave bloqueia o envio em até 1 requisição, sem deploy |
| A13-8 | Erro não é vazio | Médio | Médio | Código | 82 pontos de 4.2-c | Codemod `const { data, error } = ...; if (error) throw error;` e regra de lint em catraca | Catraca em 0; desligar a rede numa tela mostra estado de erro |
| A13-9 | Plantão com substituto | Médio | Baixo | Processo | `docs/INCIDENT-RUNBOOK.md` | Nomear substituto, canal de aviso (A9-5/A9-6) e o que um agente de IA pode fazer sozinho num incidente | Tabela de contatos preenchida e testada com um aviso de ensaio |
| A13-10 | Conferir plano e time da Vercel | Médio | Baixo | Config | painel da Vercel, `docs/agentes/vercel-deploy.md:8` | Concluir a transferência do projeto e confirmar o alcance do Instant Rollback no plano atual | Documento atualizado com o plano e o resultado do ensaio |

### 4.8 Nota — 6,5 (28/11: 6 — subiu 0,5)

Subiu porque o deploy de edges é reproduzível e tem rollback automatizado, as chaves de IA são de servidor e imediatas, há pausa por instância, varredura de mensagens presas e o documento de prontidão voltou a refletir a produção. Não sobe mais porque o procedimento de incidente está errado no detalhe que importa (as consultas), a pausa tem três furos, nenhum rollback foi ensaiado, 21 arquivos chamam terceiros sem prazo e o plantão é uma pessoa sem canal que a acorde.

Caminho: **6,5 → 7,5** com A13-1, A13-2, A13-3 (dias). **7,5 → 8,5** com A13-4, A13-6, A13-7. **8,5 → 10** com A13-5, A13-8, A13-9 e ensaios recorrentes registrados.

---

## 5. Consultas de conferência para a frente do banco ao vivo

Somente leitura. Servem para transformar os achados de código em números.

```sql
-- I-1: mensagens do servidor que nunca saíram
select status, (agent_id is null) as sem_agente, count(*), min(created_at), max(created_at)
  from public.messages
 where sender = 'agent' and external_id is null
   and status in ('pending','sending') and created_at < now() - interval '15 minutes'
 group by 1, 2;

-- I-1: agendadas marcadas como enviadas cuja mensagem não tem recibo
select count(*) from public.scheduled_messages s
  join public.messages m on m.id = s.message_id
 where s.status = 'sent' and m.external_id is null;

-- I-3: mensagens recebidas depois da exclusão do contato
select count(*), count(distinct c.id) from public.messages m
  join public.contacts c on c.id = m.contact_id
 where c.deleted_at is not null and m.sender = 'contact' and m.created_at > c.deleted_at;

-- I-4: contatos que colidem na forma canônica do telefone
with k as (
  select id, case when phone ~ '^55\d{11}$' and substr(phone,5,1) = '9'
                  then substr(phone,1,4) || substr(phone,6)
                  when phone ~ '^\d{10,11}$' then '55' || phone
                  else phone end as canon
    from public.contacts where deleted_at is null)
select canon, count(*) from k group by 1 having count(*) > 1 order by 2 desc limit 50;

-- L-3: as três fontes do endpoint de métricas
select (select count(*) from public.webhook_rate_limits) as webhook_rate_limits,
       (select count(*) from public.rate_limit_logs)     as rate_limit_logs,
       (select count(*) from public.query_telemetry)     as query_telemetry;

-- L-4 / 4.2-e: estado real do cron
select jobname, schedule, active from cron.job order by 1;
select j.jobname, count(*) filter (where d.status = 'failed') as falhas_24h
  from cron.job j join cron.job_run_details d using (jobid)
 where d.start_time > now() - interval '24 hours' group by 1 having count(*) filter (where d.status = 'failed') > 0;
```
