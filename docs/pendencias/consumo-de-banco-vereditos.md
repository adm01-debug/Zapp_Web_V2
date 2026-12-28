# Consumo de CPU do banco oficial — o que foi medido e o veredito de cada item

Medido em `tnnnlkbymytvtqngbbqh` (só leitura) em 21/12/2026, por
`extensions.pg_stat_statements`, `pg_stat_user_tables` e `pg_stat_user_indexes`.
Este arquivo existe para que o diagnóstico **não seja refeito do zero**: cada linha
abaixo já foi investigada até a causa, e o veredito diz se há correção a fazer, se
ela já foi feita, ou se o item é decisão do dono.

Atenção para ler os números: `pg_stat_statements.track` está em **`top`** nesta
instância, então as consultas internas das funções PL/pgSQL **não** aparecem como
linhas próprias. O tempo de uma função é sempre o do bloco inteiro, e para decompor
é preciso cronometrar as partes à mão ou usar `min_exec_time` como piso.

## Os maiores consumos, com mínimo e máximo

| # | consulta | chamadas | mínimo | média | máximo | total | veredito |
|---|---|---|---|---|---|---|---|
| 1 | decodificação de WAL do Realtime | 2.518.762 | 3,5 ms | 17,5 ms | 14.861,8 ms | **44.147 s** | infraestrutura do Supabase, não é código nosso |
| 2 | `run_queue_rebalance_tick()` | 4.071 | **2.384,1 ms** | 3.535,7 ms | 7.977,3 ms | **14.394 s** | corrigido — PR da guarda de substituto |
| 3 | `check_sla_violations()` | 6.376 | **721,2 ms** | 1.333,2 ms | 3.807,8 ms | **8.500 s** | corrigido — PR do ciclo vigente |
| 4 | `inbox_unread_total()` via PostgREST | 8.886 | 651,7 ms | 793,7 ms | 6.529,3 ms | **7.053 s** | corrigido — PR do contexto único |
| 5 | `trigger_talkx_engine_tick()` | 35.998 | 18,4 ms | 76,9 ms | 869,5 ms | **2.769 s** | **sem correção a fazer** — ver abaixo |
| 6 | `run_queue_rebalance()` | 773 | 2.393,8 ms | 2.968,0 ms | 6.941,3 ms | 2.294 s | mesmo caso do #2, corrigido junto |
| 7 | `sweep_stuck_outbound_messages()` | 36.004 | 9,3 ms | 42,7 ms | 549,6 ms | 1.536 s | **sem correção a fazer** |
| 8 | `check_sla_alert_events_tick()` | 9.022 | 21,6 ms | 121,8 ms | 428,0 ms | 1.099 s | **causa é o passivo de ciclos** |
| 9 | `trigger_pending_multiplix_dispatches()` | 18.009 | 12,6 ms | 54,2 ms | 429,1 ms | 975 s | **roda sem dado; decisão do dono** |
| 10 | `notify_due_tasks()` | 36.012 | 5,0 ms | 23,3 ms | 213,7 ms | 839 s | **sem correção a fazer** |
| 11 | `dispatch_scheduled_messages()` | 36.014 | 4,7 ms | 23,1 ms | 163,3 ms | 830 s | **roda sem dado; decisão do dono** |
| 12 | `claim_ai_jobs()` via PostgREST | 35.390 | 1,0 ms | 20,8 ms | 489,4 ms | 734 s | corrigido — ver `ai_jobs` abaixo |

O mínimo é o que mais informa nos itens 2, 3, 4 e 6: a chamada mais rápida em
milhares de execuções já custava 2,4 s, 721 ms, 652 ms e 2,4 s. Era **piso**, não
pico: nenhuma execução escapava do laço.

## `ai_jobs`: a varredura que parou

`reap_ai_jobs()` e o reaper embutido em `claim_ai_jobs()` têm o mesmo predicado,
`status in ('running','partial') and lease_expires_at is not null and
lease_expires_at < now()`. O índice que existia, `idx_ai_jobs_running_lease`, é
parcial em `WHERE status = 'running'` e por isso **não** cobre esse predicado: o
planner não pode usá-lo quando a consulta aceita também `'partial'`.

Com `claim_ai_jobs()` rodando uma vez por tick, a tabela acumulou:

```
seq_scan      35.569
seq_tup_read  1.021.860.862      (~28.700 linhas por tick, para sempre)
```

`idx_ai_jobs_lease_reaper (lease_expires_at) WHERE status IN ('running','partial')
AND lease_expires_at IS NOT NULL` foi aplicado em 21/12/2026 e medido logo depois,
com 3 min 11 s de intervalo:

| | 12:05 | 12:09 |
|---|---|---|
| ticks do worker | 35.392 | 35.395 (+3) |
| usos do índice novo | 7 | 10 (+3) |
| `seq_scan` | 35.569 | 35.569 (**+0**) |
| `seq_tup_read` | 1.021.860.862 | igual (**+0**) |

Três ticks, três usos do índice, zero varreduras novas.

## `trigger_talkx_engine_tick()`: por que não há o que corrigir

Diferente dos itens 2, 3 e 4, aqui **não existe laço rodando para nada**. Cada parte
foi medida:

| parte do tick | medida | observação |
|---|---|---|
| as 9 consultas de leitura do corpo | **18 ms somadas** | bate com o `min_exec_time` de 18,4 ms |
| `vault.decrypted_secrets` (2 leituras) | < 0,1 ms | 23 segredos; a decriptação não é gargalo |
| `purge_talkx_expired_data(1000)` | sai no gate diário | 1 SELECT em `talkx_settings` |
| expurgo real, 1x/dia às 03:00 | nada a percorrer | `talkx-media` com 0 objetos, `talkx_delivery_log` e `talkx_link_clicks` com 0 linhas, retenção em 36.500 dias |
| fan-out de campanhas | não itera | 0 campanhas em `sending` (10 campanhas: 9 `draft`, 1 `cancelled`) |
| fila do `pg_net` | 0 na fila, 56 kB | `_http_response` com 2.388 linhas, autovacuum recente |

O piso de 18,4 ms é exatamente o custo das leituras. O restante da média (76,9 ms,
desvio 42,9 ms) fica nas **duas chamadas `net.http_post`** que o tick faz — acordar o
`talkx-scheduler` e o `talkx-storage-purge` — e em `talkx_engine_alerts()`, que roda
em 1 de cada 5 ticks. Essas três são o propósito do tick, não desperdício: cortar
qualquer uma tira função.

Um detalhe que parece defeito e não é: `last_purge_attempt_at` fica `NULL` para
sempre enquanto o expurgo nunca falha (a chave só é gravada no `EXCEPTION`), então a
condição `IS NULL` é sempre verdadeira e `purge_talkx_expired_data` é **invocada a
cada tick**. O custo disso é um `SELECT` em `talkx_settings`, porque o gate diário da
própria função responde em seguida.

**NÃO VERIFICADO:** a separação exata entre os dois `net.http_post` e
`talkx_engine_alerts()` dentro dos 58,5 ms restantes. Com `track = top` as consultas
internas não são contabilizadas, e as duas funções escrevem, então não podem ser
cronometradas em produção (diagnóstico é só leitura). Fechar isso exigiria
`track = all`, que é configuração de instância.

## `sweep_stuck_outbound_messages()`: sem correção a fazer

As duas consultas do corpo foram cronometradas em produção com `EXPLAIN (ANALYZE,
BUFFERS)`:

| parte | medida |
|---|---|
| laço `FOR v_row IN SELECT ... FOR UPDATE SKIP LOCKED` | **0,17 ms**, 4 buffers, `Index Scan using idx_messages_delivery_claimable` |
| `SELECT count(*)` final (`awaiting_manual`) | **0,11 ms**, 2 buffers, mesmo índice |

Somadas, **0,27 ms**. O piso de 9,3 ms é planejamento: o `pg_cron` abre um backend
novo a cada minuto, então o plano é refeito toda vez (1,3 ms + 0,4 ms de planning,
154 e 13 buffers só para planejar), mais o compile do plpgsql. Não há laço rodando
à toa: hoje passa **1 linha** pelo índice e **0** sobrevivem ao filtro. Os índices
já são os certos. **Veredito: não mexer.**

Risco latente registrado, hoje inofensivo: `scheduled_messages.message_id` **não tem
índice** e o `NOT EXISTS` do laço faz `Seq Scan` nessa tabela. Com 0 linhas é de
graça; se as mensagens agendadas passarem a ser usadas, vira varredura por minuto.

## `check_sla_alert_events_tick()`: a causa é o passivo de ciclos, não a função

Medido parte a parte:

| parte | medida |
|---|---|
| laço (a), primeira resposta | **0 iterações** — a janela de 24 h protege |
| laço (b), resolução | **13 iterações para 9 contatos**; 2 geram severidade |
| `resolve_applicable_resolution_minutes` + `sla_alert_severity`, 26 chamadas | dentro de 12 ms no total |
| `UPDATE` final que fecha alerta órfão | **8,25 ms**, 357 buffers |

Os 8,25 ms do `UPDATE` são dois `Seq Scan` corretos: `conversation_sla` (4.415 de
4.445 linhas passam o filtro) e `contacts` (5.597 de 5.794). Com 99% de
seletividade nenhum índice ajuda — o plano já é o melhor possível.

O achado real não é custo, é **comportamento**: há **984 alertas de SLA ativos para
os mesmos 873 contatos, 817 deles com mais de 7 dias**. O `UPDATE` de fechamento só
fecha alerta de contato **sem ciclo aberto**; como os ciclos nunca fecham (só 30
linhas fechadas em toda a história), esses 817 **não têm como fechar nunca**. O
painel de alertas carrega 984 itens permanentes.

A causa raiz foi encontrada e corrigida: `register_first_response_internal` termina
com `ON CONFLICT (contact_id) WHERE first_response_at IS NULL`, cujo árbitro é o
índice parcial `ux_conversation_sla_open_per_contact` — que indexa **apenas** linhas
com `first_response_at` nulo. O `INSERT` sempre grava `first_response_at` não nulo,
a linha nova nunca entra no índice, nunca conflita, e o `DO UPDATE` é código morto:
**cada resposta insere um ciclo novo**. Confirmado em produção: **0 linhas com
`first_response_at IS NULL`** (índice árbitro vazio) e **1 única função** inserindo
na tabela. Correção em `supabase/migrations/20261219316000_sla_ciclo_unico_por_conversa.sql`.

Isso para o vazamento; não limpa as 4.266 linhas que já existem (abaixo).

## Os três ticks que rodam sem dado nenhum

As consultas do corpo das três funções foram cronometradas em produção:

| função | o que o laço percorre hoje | custo medido das consultas |
|---|---|---|
| `trigger_pending_multiplix_dispatches()` | `multiplix_dispatches` **vazia** · 0 agendados, 0 pausados, 0 enviando | janela 0,15 ms · 3 leituras de Vault 0,13 ms cada |
| `dispatch_scheduled_messages()` | `scheduled_messages` **vazia** | índice `idx_scheduled_messages_pending` existe |
| `notify_due_tasks()` | `conversation_tasks` com **3 linhas**, **0 vencidas** | 36.108 `Seq Scan` lendo 3 tuplas cada |

Os dois varredores que `trigger_pending_multiplix_dispatches` chama em toda
execução — `sweep_multiplix_stuck_recipients(500)` e
`sweep_multiplix_stuck_items(500)` — varrem `multiplix_recipients` e
`multiplix_delivery_items`, as duas **vazias** (80 kB e 72 kB). O primeiro é a
fila legada F32, marcada `DEPRECATED` em
`docs/agentes/funcoes-orfas-superadas.md`.

Nenhuma das três tem laço desperdiçado nem índice faltando: elas simplesmente
não têm o que fazer. Somadas, **2.644 s de CPU** em funcionalidade sem dado.

Risco latente, hoje de graça: `multiplix_recipients` leva `Seq Scan` a cada tick
(47.062 varreduras) porque não há índice para o predicado do varredor
(`status='sending' AND delivery_claim_expires_at < now() AND
provider_dispatch_started_at IS NOT NULL`). O mesmo vale para
`scheduled_messages.message_id`, sem índice, usado pelo `NOT EXISTS` de
`sweep_stuck_outbound_messages`. Com 0 linhas não custa nada; se as filas
passarem a receber dado, viram varredura por minuto.

**Janela dos contadores:** `pg_stat_database.stats_reset` é nulo, então
`n_tup_ins`/`seq_scan` contam desde o último start do servidor — cerca de 25
dias, pelos ~36 mil ticks de um job de 1 minuto. `conversation_tasks` mostra
`n_tup_ins = 0` com 3 linhas na tabela, o que confirma que as linhas antigas
estão fora da janela. Nada aqui afirma "nunca recebeu linha na história".

## O custo não vem das consultas: vem do backend novo a cada disparo

Medido para os cinco ticks de `pg_cron`, do mais caro ao mais barato:

| função | buffers por chamada | exec médio |
|---|---|---|
| `trigger_talkx_engine_tick()` | 2.472 | 76,9 ms |
| `trigger_pending_multiplix_dispatches()` | 1.850 | 54,2 ms |
| `sweep_stuck_outbound_messages()` | 1.553 | 42,7 ms |
| `notify_due_tasks()` | 902 | 23,3 ms |
| `dispatch_scheduled_messages()` | 778 | 23,1 ms |

A relação é linear, ~33 buffers por milissegundo — e as consultas de dado que
medi em cada uma somam menos de 10 buffers. O tráfego de buffers da instância é
dominado pelo catálogo, não pelos dados:

```
pg_attribute   2.123.768.390        pg_type      423.156.614
pg_class       1.903.170.989        pg_attrdef   392.894.383
pg_trigger       730.213.713        pg_proc      392.622.800
pg_constraint    544.035.904        pg_index     376.570.193
pg_policy        439.386.948        pg_opclass   347.913.071
```

`cron.use_background_workers = off`: o `pg_cron` abre **conexão nova a cada
disparo**, então todo tick monta relcache e syscache do zero, num schema com 597
funções `SECURITY DEFINER`, 582 policies e centenas de tabelas com gatilho. Os
próprios `EXPLAIN` mostram esse peso na linha `Planning: Buffers: shared
hit=154 / 76 / 224` — catálogo, não dado.

**NÃO VERIFICADO:** a divisão por chamada entre aquecimento de catálogo e o
trabalho próprio de cada tick. Com `track = top` as consultas internas não viram
linha, e `track_planning = off` zera `mean_plan_time` — o `0,00` que aparece
nessa coluna **não prova nada**, é só a instrumentação desligada. Separar exigiria
`track = all` e `track_planning = on`, ambos configuração de instância.

## O que é do dono, não do agente

- **`max_chats = 5` com agentes carregando 2.020 conversas.** Os 4 membros da única
  fila estão todos no teto e os agentes com folga não são membros de fila. No dia em
  que um agente com folga entrar nessa fila, o rebalanceamento reatribui **5.274
  conversas de uma vez** (medido em descartável).
- **`user_sessions` sem nenhuma sessão ativa desde 03/12.** Para a regra de "agente
  ausente", todo agente conta como ausente, permanentemente.
- **Dois jobs de `pg_cron` rodando para funcionalidade sem dado:**
  `multiplix-send-trigger` (a cada 2 min, 975 s) e `dispatch-scheduled-messages`
  (a cada 1 min, 830 s). Desligá-los é decidir que a funcionalidade não está no ar
  — não é correção de código.
- **3.393 ciclos de SLA abertos excedentes** em `conversation_sla`, para 873
  contatos. Qualquer contagem de "SLA aberto" por linha está inflada em ~5x.
  Fechá-los é escrita de dado e exige decidir se o ciclo anterior se considera
  resolvido quando o cliente volta a perguntar.

## `inbox_unread_total()` — corrigida e provada em produção (21/12/2026)

Entrou pela PR #4311 (`main` em `39f3762bd`), migration
`20261219276000_inbox_unread_total_contexto_unico.sql`, aplicada em produção
(`tnnnlkbymytvtqngbbqh`) com o DDL e o registro no ledger na mesma transação.

**O acumulado do `pg_stat_statements` não serve de prova aqui.** Baseline gravado
às 12:55:34 — 8.886 chamadas, 793,7 ms de média, 7.052.697 ms acumulados. Às
13:27:15 o contador estava **idêntico**: `calls_delta = 0`. Ninguém abriu a
inbox nos 32 minutos entre o apply e a medição (domingo), então não existe delta
de produção a apresentar, e a média acumulada só vai diluir ao longo de milhares
de chamadas futuras.

**Prova obtida por leitura direta**, no mesmo instante e sobre os mesmos dados:
o corpo antigo foi reconstruído dentro da consulta e comparado com
`public.inbox_unread_total()` já corrigida, com o JWT de um usuário real
simulado por `set_config('request.jwt.claims', …, true)` — que é como o
PostgREST chama a função.

| perfil | antigo | novo | ms antigo | ms novo | fator |
| --- | --- | --- | --- | --- | --- |
| ti Promo (agent, 1 fila, 2.023 contatos) | 2.549 | 2.549 | 48.450,8 | 98,5 | 492x |
| Admin 01 (admin, 1 fila) | 2.549 | 2.549 | 16.300,7 | 205,6 | 79x |
| QA Hermes (agent, 0 filas, 2 contatos) | 0 | 0 | 57.675,9 | 128,6 | 448x |

Os três ramos da regra de visibilidade (admin/supervisor, agente com fila,
agente sem fila) devolvem **o mesmo número** nas duas versões. Nenhuma regra de
visibilidade mudou.

**ERRO DECLARADO.** A primeira tentativa de medição passou o `user_id` como
argumento literal usando o service_role. `is_contact_visible_to_user` testa
`_user_id = auth.uid()`, e `auth.uid()` é NULO nesse contexto, então a versão
antiga devolveu `0` para os 11 perfis — divergência que era do método, não do
código. Aquela medição **não vale** e foi refeita com o JWT simulado, acima.

**A média histórica de 793,7 ms subestima o problema de hoje.** Ela é de quando
havia menos mensagens não lidas; com os 2.549 contatos candidatos de hoje a
versão antiga leva de 16 a 58 segundos por chamada. A tela da inbox estava a
caminho de ficar inutilizável, não apenas lenta.

## `profiles`: os 151 milhões de varreduras não vêm de defeito (21/12/2026)

`pg_stat_user_tables` mostra **151.821.511** `seq_scan` acumulados em
`public.profiles` — o maior número da instância. Medido ocioso, com nenhuma
varredura de diagnóstico rodando:

| | |
| --- | --- |
| janela | 14:21:52 → 14:23:24 (92 s) |
| `seq_scan` | **+13** |
| `seq_tup_read` | +61 |
| `idx_scan` | +0 |

**0,14 varredura por segundo.** São 4,7 tuplas por varredura numa tabela de 11
perfis: `Seq Scan` é o plano certo aqui, e o planner tem razão em escolhê-lo.

**ERRO DECLARADO.** Enquanto a varredura de defeitos rodava, eu atribuí
**+613.750 varreduras em 14 minutos** (≈730/s) às funções de visibilidade da
inbox. Aquela medição estava contaminada pelos cinco agentes que eu tinha
rodando SQL contra produção ao mesmo tempo: sem eles, o mesmo contador sobe
**cinco mil vezes mais devagar**. A conclusão que tirei dali não se sustenta e
não foi usada em nenhuma correção.

**NÃO VERIFICADO:** o perfil em horário de trabalho. A média de toda a janela
dos contadores (~25 dias desde o último start) dá ~70 varreduras por segundo,
contra 0,14/s neste domingo ocioso — a diferença é carga de atendimento, não
defeito, mas falta uma amostra em dia útil para afirmar isso com número.

## Varredura de RLS, triggers, matviews e SECURITY DEFINER: nenhum defeito novo (21/12/2026)

Cinco dimensões citadas na autorização do dono, varridas em produção
(`tnnnlkbymytvtqngbbqh`, só leitura). Todas se refutaram. Fica registrado para
não repetir a varredura.

| Dimensão | Medido | Veredito |
|---|---|---|
| Views materializadas sem refresh agendado | 0 matviews em `public` | não existe a classe de defeito |
| Triggers desabilitados (`tgenabled <> 'O'`) | 0 de todos os triggers de `public` | nenhum silenciosamente inativo |
| Tabelas com `updated_at` sem trigger de touch | 33 tabelas | o código preenche a coluna no upsert — ver abaixo |
| Estado da RLS | 269 de 269 tabelas de `public` com RLS ligada e ao menos uma policy | nenhuma sem RLS com grant de leitura, nenhuma com RLS ligada e zero policies |
| `SECURITY DEFINER` escritora aberta a `authenticated` sem guarda | 597 SECURITY DEFINER, 326 escritoras, 132 abertas a `authenticated`, **0 a `anon`** | 14 suspeitas, 14 refutadas |

### Por que as 33 sem trigger de touch não são defeito

Amostra de maior impacto operacional: `agent_presence` (presença do agente
alimenta War Room, Dashboard, Leaderboard, Team Chat e `useOnlineCapacity`).
`src/hooks/crm/useAgentPresence.ts:76-80` grava `updated_at` explicitamente no
upsert, com batimento de 25 s e expiração de 75 s (`STALE_MS`). A coluna não
depende de trigger. A RLS da tabela está correta: INSERT e UPDATE restritos a
`user_id = auth.uid()`, SELECT aberta a `authenticated` de propósito (a equipe
vê quem está on-line).

As 6 linhas, todas `offline` com a mais recente em 08/12, são **ausência de
uso**, não falha de escrita — bate com `user_sessions` sem atividade desde
03/12.

### Por que as 14 SECURITY DEFINER se refutaram

- **8 têm guarda** que a primeira regex não reconhecia: as 7 funções
  `tarefas_*` usam `tarefas_pode_configurar(time_id)` ou
  `tarefas_pode_aprovar_aviso()`; `request_department_access` usa
  `current_profile_id()` e devolve `not_authenticated`.
- **2 são funções de trigger** (`cliente_respondeu_outbox_enfileirar`,
  `trg_sla_desfecho_resolucao`): o Postgres recusa chamá-las fora de um
  trigger, então o EXECUTE aberto não é explorável. É ruído, não risco; mexer
  seria churn.
- **2 já estão corrigidas** na PR #4329 (`sla_violation_upsert`,
  `record_sla_resolution_outcome`), essas sim exploráveis porque recebem
  `p_assigned_to` e `p_resolved_at` do chamador.
- **2 são abertas de propósito:** `check_sla_violations()` é chamada pelo front
  em `src/hooks/sla/useSlaViolations.ts:152` (a varredura manual do
  `SLAEscalationPanel`), então revogar quebraria a tela;
  `notify_sla_violations()` já colapsa alerta duplicado, logo chamada em laço é
  idempotente.

**ERRO DECLARADO:** a primeira passada classificou as 7 funções `tarefas_*` e
`request_department_access` como "sem guarda de autorização". Eram falsos
positivos da regex, que não cobria os nomes de guarda deste projeto. O corpo das
funções foi lido antes de qualquer proposta de `REVOKE`; nenhuma migration foi
escrita com base na leitura errada.

## ERRO DECLARADO: os crons 15 e 34 NÃO devem ser desligados (21/12/2026)

Uma passada anterior desta sessão listou como pendência "desligar
`multiplix-send-trigger` (jobid 15) e `dispatch-scheduled-messages` (jobid 34)
— 1.805 s de CPU sem dado". **O veredito estava errado nos dois casos.** Os dois
são o motor de funcionalidade entregue e com tela; as tabelas estão vazias por
falta de uso, não por defeito. Desligá-los quebraria a funcionalidade no dia em
que alguém a usasse.

| Job | Agenda | Alimentado por | Lido por | Veredito |
|---|---|---|---|---|
| 15 `multiplix-send-trigger` | `0-58/2 * * * *` | disparo do Multiplix | `src/components/multiplix/MultiplixMonitor.tsx`, `src/hooks/integrations/useMultiplixDispatches.ts` | **manter** |
| 34 `dispatch-scheduled-messages` | `* * * * *` | `src/components/inbox/ChatPanel.tsx:222`, `src/hooks/chat/useScheduledMessages.ts` | `ScheduleCalendarView.tsx:62` | **manter** |

`docs/pendencias/envio-de-mensagem-agendada-l01.md` registra o item L-01 como
**ENTREGUE em 28/11/2026**, com o cron `dispatch-scheduled-messages` citado como
a peça que faz o despacho. O cron é a entrega, não sobra dela.

Custo medido em 21/12: 379,7 s (jobid 15, 5.395 execuções, 0 falhas) e 458,2 s
(jobid 34, 10.787 execuções, 1 falha com `server restarted`). Somados, 838 s em
cerca de 25 dias — **0,04% de um núcleo**. Não há caso de custo a defender.

## FKs sem índice: 18 existem, nenhuma pesa (21/12/2026)

362 chaves estrangeiras em `public`, 18 sem índice no lado filho. Só duas estão
em tabela com mais de 500 linhas, ambas em `sla_violations` apontando para
`profiles` (`assigned_to` e `resolved_by`, as duas `ON DELETE NO ACTION`), e
`profiles` tem **1 linha**. Varrer 1.307 linhas custa cerca de 1 ms, então criar
os 18 índices seria churn sem ganho medível. Reavaliar se `sla_violations`
passar de algumas dezenas de milhares de linhas.

## Duas "lacunas de tela" não são lacunas (21/12/2026)

`campaign_ab_variants` e `sicoob_contact_mapping` vinham sendo listadas como
objeto de banco à espera de tela. Nenhuma das duas precisa de tela: uma é
resíduo de módulo removido de propósito, a outra foi desligada por decisão
registrada. Ambas estão vazias e sem escritor, com 0 inserções desde o último
start do servidor.

### `sicoob_contact_mapping` — desligada por decisão do dono

O comentário da própria tabela em produção registra o motivo:

> `[Inativa: integração Sicoob desligada pela decisão D2 de 29/09/2026 (20260929380000). Vazia, sem consumidor; mantida sem drop. RLS admin/supervisor.]`

Não há o que construir. A tabela é mantida sem `DROP` de propósito.

### `campaign_ab_variants` — tela proibida por contrato de CI

É tabela filha de `campaigns` (`FOREIGN KEY (campaign_id) REFERENCES
campaigns(id) ON DELETE CASCADE`), e `campaigns` também está vazia. As duas são
do módulo "Campanhas Clássicas", **removido de propósito**: o Talk X é o sistema
de campanhas ativo.

`tests/contracts/no-campaigns-classicas.contract.test.ts` existe exatamente para
impedir que o módulo volte — verifica que não há entrada de menu, nem rota, nem
`CampaignsView`, nem `src/components/campaigns`, nem
`src/hooks/communication/useCampaigns.ts`. O cabeçalho do arquivo diz: *"é a
prova de que o módulo não voltou por acidente"*.

Construir tela de variante A/B para esse módulo **faria o contrato reprovar**.
Se um dia o Talk X ganhar teste A/B, a tabela certa é a dele, não esta.

### O que de fato continua sem tela

Das lacunas que restam, as duas vivas estão bloqueadas por colisão de PR, não
por falta de trabalho: FILA-PER (`queue_alert_dismissals`, colide com #4055,
#3893 e #4102) e o renderizador de TTS do Multiplix (colide com #4301). Pela
regra de `AGENTS.md`, PR aberta nos mesmos arquivos para e chama o dono.

## `tarefas-api`: não são três caminhos, é um defeito de classificação (21/12/2026)

Passadas anteriores desta sessão trataram a falha do smoke em `tarefas-api` como
uma escolha do dono entre três caminhos excludentes (pôr `verify_jwt = false`,
escrever tela e tirar do grupo servidor-a-servidor, ou remover a edge).
**Não há escolha a fazer.** É um defeito objetivo, com causa raiz e um conserto só.

### Causa raiz

`scripts/edge-deploy/smoke-functions.mjs:49-56` monta o conjunto
servidor-a-servidor **por origem**, não por autenticação:

```js
export function serverToServerFunctions(lock) {
  const nomes = new Set();
  for (const pasta of Object.values(lock?.pastas ?? {})) {
    const casado = /^supabase\/functions\/([a-z0-9][a-z0-9-]*)$/u.exec(pasta?.destino ?? '');
    if (casado) nomes.add(casado[1]);
  }
  return nomes;
}
```

Toda pasta vendorizada do kit promo-tarefas que caia em
`supabase/functions/<nome>` entra no conjunto. São quatro:
`eventos-despachante`, `eventos-inbox`, `tarefas-inbox` e `tarefas-api`.

### Por que três estão certas e uma está errada

| Edge | Bloco em `supabase/config.toml` | Quem chama | No conjunto? |
|---|---|---|---|
| `eventos-despachante` | `verify_jwt = false` | outro sistema | correto |
| `eventos-inbox` | `verify_jwt = false` | outro sistema | correto |
| `tarefas-inbox` | `verify_jwt = false` | despachante do DP V3, por HMAC | correto |
| `tarefas-api` | **nenhum bloco** → JWT por padrão | **o usuário logado** | **errado** |

O próprio `config.toml` diz, no comentário acima de `[functions.tarefas-inbox]`:
*"tarefas-api continua com JWT (quem chama e o usuario logado)."* E
`scripts/edge-deploy/smoke-functions.unit.mjs:239` já a registra com
`verify_jwt: true`. O smoke, mesmo assim, cobra dela a resposta de uma edge sem
JWT, e por isso reprova 1 de 103 no passo 22 do deploy.

### Conserto

Filtrar o conjunto pelo `config.toml`: entra apenas a edge vendorizada que
declare `verify_jwt = false`. O teste de
`smoke-functions.unit.mjs:162-167` passa a esperar três nomes em vez de quatro.

**Não aplicado ainda, por duas razões declaradas:** mexe em CI, então a PR fica
aberta e chama o dono; e abrir PR agora a põe "em voo" e, por
`scripts/ci/fila-merge.mjs:101-107`, trava a atualização das 10 PRs que já estão
`behind` com os checks verdes.

### O que o vermelho do deploy NÃO significa

Medido em 21/12: no workflow `Deploy Edge Functions (all)`, o passo 19 `Deploy`
e o 21 `Capturar e validar manifesto remoto pos-deploy` são **success**; só o
passo 22 (smoke) falha, e o 23 (verificação de saúde) é pulado. **As 103 edges
são publicadas apesar do vermelho.** O prejuízo é perder a verificação de saúde
pós-deploy, não deixar de publicar.

## `conversation_sla`: o passivo é de 3.423 linhas e ainda cresce (medido 21/12/2026, 15:2x)

Estado em produção no momento da medição, antes do merge da #4322:

| Medida | Valor |
|---|---|
| Linhas em `conversation_sla` | 4.469 |
| Ciclos abertos (`resolved_at IS NULL`) | 4.439 |
| Contatos distintos com ciclo aberto | **1.016** |
| **Ciclos excedentes abertos** | **3.423** |
| Abertos com `first_response_at` preenchido | 4.439 (todos) |
| Linha mais recente | 2026-12-21 14:52 |

O defeito está **ativo**: a linha mais nova tem minutos de idade. O comentário
da função na #4322 nomeia a causa: *"Antes de 20261219316000 o ON CONFLICT nunca
casava e cada resposta inseria um ciclo."* Cada resposta de agente cria um ciclo
novo em vez de atualizar o que está aberto.

**ERRO DECLARADO:** passadas anteriores desta sessão falaram em "3.393 ciclos de
SLA excedentes" sem dizer a tabela, misturando `sla_violations` e
`conversation_sla`. O número certo é **3.423, em `conversation_sla`**. Em
`sla_violations` os excedentes são **zero** desde a migration 20261219296000
(#4314, aplicada nesta sessão), que levou 4.273 ciclos a 877 — hoje 877 ciclos
abertos para 877 contatos distintos, sem nenhuma duplicata.

### As três peças do mesmo problema

1. **Causa** — `register_first_response_internal` criava ciclo a cada resposta.
   Corrigida na #4322 (`20261219316000`), que serializa por contato com
   `pg_advisory_xact_lock` e só insere quando não há ciclo aberto.
2. **Tela** — o War Room contava linhas, não conversas, e por isso exibia o
   número inflado. Corrigida na #4323.
3. **Passivo** — as 3.423 linhas excedentes que já existem. A #4322 impede
   novas, mas **não limpa as antigas**: isso é escrita/deleção de dado em
   produção e **depende de decisão do dono**, fora da autorização dada, que
   cobre objetos de banco.

## O gargalo real: 45 PRs prontas estão fora da fila (21/12/2026)

Varredura de todas as PRs abertas não-rascunho: **45 de 130 têm os quatro checks
obrigatórios verdes, não têm conflito, e não entram na fila de merge** porque
`scripts/ci/fila-merge.mjs:81` exige `autoMergeRequest` e nenhuma delas o tem:

```js
if (pr.isDraft || !pr.autoMergeRequest || (pr.baseRefName && pr.baseRefName !== 'main')) return 'fora';
```

Não é uma PR esquecida: é o estado normal de quase todas. Quem não liga o
auto-merge fica invisível para a fila para sempre, por mais verde que esteja.

### As que entregam o que está sendo cobrado como "sem tela"

| PR | Entrega |
|---|---|
| #4301 | a tela das vozes do Multiplix — *"a edge existia e ninguém a chamava"* |
| #4246 | `queue_alert_dismissals` volta a aceitar insert; FK e RLS se contradiziam (FILA-PER) |
| #4139 | SLA de 1ª resposta por fila chega ao painel (DASH-022) |
| #4064 | LGPD: direitos do titular — fila, portabilidade e eliminação |
| #4248 | arquivar grupo em vez de apagar (ZAPP-03) |
| #4135, #4114, #4136, #3956, #3991 | lixeira e exclusão de contato |
| #4274, #4273, #4242, #4093, #4030 | funções que só existiam em produção, reconciliadas no repo |
| #4247 | o conserto do retry 500/502/503 da própria fila |

### Correção de duas linhas desta lista de pendências

- **"Tela do TTS/vozes do Multiplix faltando"** — errado. A tela está escrita na
  #4301 (`MultiplixVoicesPanel.tsx` novo, `MultiplixView.tsx` alterada, nove
  arquivos de teste), com os 4 checks verdes e sem conflito. Falta ligar o
  auto-merge. As PRs que colidiam com ela (#4119, #4250) estão as duas `dirty`.
- **"FILA-PER sem tela"** — errado. A tela está na #4055
  (`QueuesView.tsx`, `useQueueAlertDismissals.ts` e testes) e o conserto do
  banco na #4246. A #4055 está `dirty` por conflito com a #3893 na migration
  `20261213150000`, e `fila-merge.mjs:82` é explícito: *"conflito: só o autor
  resolve"*.

### O que isto não afirma

Que as 32 devam ser mergeadas. Algumas estão paradas por motivo legítimo já
registrado nesta sessão — #4142 e #4297 são atestação de hash do Vault, #3968
desliga crons, #4064 mexe em dado de titular. O fato objetivo é só este: estão
prontas e a fila não as enxerga. Ligar o auto-merge de cada uma é decisão do
dono, porque merge é produção.

### ERRO DECLARADO: eram 45, não 32

A primeira contagem desta seção disse 32. Estava incompleta: `gh api
'repos/.../pulls?state=open&per_page=100'` devolve **uma página**, e o
repositório tem **132 PRs abertas** (130 não-rascunho). Refeita com as duas
páginas, a conta é **45 prontas e fora da fila — 35% de tudo que está aberto**.

As que a primeira passada perdeu incluem:

| PR | Entrega | Arquivos |
|---|---|---|
| **#3893** | `profile_id` da dispensa de alerta de fila aponta para `profiles` (FILA-PER) | **1** (só a migration) |
| #3880 | traz para a `main` as 2 migrations aplicadas em produção sem arquivo | — |
| #3871 | LGPD: portabilidade e exclusão a pedido do titular | — |
| #3799 | LGPD: wrappers `service_role` para os crons de expurgo | — |
| #3908 | justificativa do RADAR abre a mensagem citada (CV-040) | — |
| #3923 | índice keyset com desempate por id na busca do team-chat | — |
| #3911, #3872, #3820, #3813, #3878, #3932, #3903, #3989 | CI, e2e, QA e Vercel | — |

### O caminho mais curto para o FILA-PER

A #3893 muda **um arquivo só** — a migration
`20261213150000_filaper_profile_id_aponta_para_profiles.sql` — e hoje está com
os quatro checks verdes. `docs/pendencias/objetos-de-banco-sem-tela.md` a
registrava com CI vermelha; **isso mudou**.

Mergeá-la conserta o banco (`profile_id` deixa de ter `default auth.uid()`
apontando para uma FK que nenhum dos 11 perfis satisfaz) e **não muda nada que o
usuário veja**, porque `src/hooks/queues/useQueueAlertDismissals.ts` não existe
na `main`. A tela vem depois, pela #4055, que segue `dirty` e só o autor resolve.

### A fila também morre por 504 na própria consulta — e a #4247 não cobre esse caso

Tick das 15:25 de 21/12 (run
[50831209805](https://github.com/adm01-debug/Zapp_Web_V2/actions/runs/50831209805)):
`fila-merge.mjs` abortou com `HTTP 504: Gateway Timeout
(https://api.github.com/graphql)` em `decisaoAtual` (`scripts/ci/fila-merge.mjs:164`),
49 s depois de começar. O `504` **casa** a regex de transitório de
`execComRetry` (`scripts/ci/fila-merge.mjs:38`), então o script usou as três
tentativas com as esperas de 5 s e 10 s e as três voltaram 504 — propagou por
esgotamento, não por classificação errada.

A consulta que estoura é uma só:

```
gh pr list --repo adm01-debug/Zapp_Web_V2 --state open --base main --limit 300 \
  --json number,isDraft,isCrossRepository,baseRefName,headRefOid,autoMergeRequest,mergeStateStatus,statusCheckRollup
```

Com **132 PRs abertas**, `statusCheckRollup` traz a lista inteira de checks de
cada uma — da ordem de milhares de nós num único GraphQL. O volume de PRs
abertas passou a derrubar a consulta que serve para escoá-las.

**Correção do veredito anterior desta sessão:** eu registrei que a #4247 "é
exatamente esse fix". Ela conserta o **outro** modo de falha — o `502 Bad
Gateway`, que a regex não cobre porque a frase é "Bad Gateway" (foi o que matou
o tick das 14:41, run 50824892545). O tick das 15:25 morreu por 504 com as três
tentativas esgotadas: **mergear a #4247 não evita esse**. As duas coisas
precisam de remédios diferentes — a #4247 para o 502, e reduzir o peso ou o
alcance da consulta (ou aumentar tentativas/espera) para o 504.

Nenhuma das duas sai daqui: três PRs abertas tocam `scripts/ci/fila-merge.mjs`
ou o smoke de edges (#4235, #4237, #4320 e a própria #4247), e a regra do dono
manda parar e avisar quando há PR aberta nos mesmos arquivos.

## Talk X: links, cliques, conversões e RFM — por que está tudo em zero

Medido no banco oficial em 21/12/2026, depois de aplicar a migration
`20261221130000` da [#4321](https://github.com/adm01-debug/Zapp_Web_V2/pull/4321),
que havia mergeado sem apply (o job seguia `enabled = false` desde 08/12).

### ERRO DECLARADO: ninguém recebeu campanha nenhuma

Eu afirmei nesta sessão que "8.175 destinatários receberam campanha e o ROI
nunca foi medido". **É falso.** Os 8.175 estão **todos em `pending`**:

| Objeto | Estado em produção |
|---|---|
| `talkx_campaigns` | 10 — **9 `draft`**, 1 `cancelled`; mais recente 02/11/2026 |
| `talkx_recipients` | 8.175 — **100% `pending`**, nenhum `sent_at`; mais recente 02/11/2026 |
| `talkx_links` | 0 |
| `talkx_link_clicks` | 0 |
| `talkx_conversions` | 0 |
| `talkx_contact_attributes` | 4.782 linhas, todas com `orders_count = 0` e `rfm_segment` nulo |

**O Talk X de campanhas nunca disparou em produção.** Link, clique, conversão e
RFM vazios são consequência disso, não defeito de implementação. Nada foi
enviado desde 02/11.

### O apply funcionou, e o efeito foi verificado

O despachante é o cron **jobid 58** — `SELECT public.talkx_run_data_jobs(false)`
em `8,23,38,53 * * * *`, ativo. Religado o job às **16:09:07**, ele **executou às
16:23:00** (`talkx_data_jobs.last_started_at = last_finished_at`). Os três jobs
estão ativos e executando: `sync_contact_attributes` (15:15), `attribute_purchases`
(10:23) e `recompute_purchase_metrics` (16:23).

Isso **refuta** o diagnóstico de que "ninguém chama o despachante", que se apoiava
em `docs/contexto/supabase/cron.md` dizendo `_nenhum_`. O snapshot está
desatualizado: há **54 crons ativos** no banco ao vivo.

### O backend está completo e as permissões estão certas

| Função | SECURITY DEFINER | EXECUTE |
|---|---|---|
| `talkx_upsert_link(uuid, text, text, uuid, utm_*)` | sim | `authenticated`, service_role |
| `talkx_delete_link(uuid)` | sim | `authenticated`, service_role |
| `talkx_campaign_revenue(uuid)` | não | `authenticated`, service_role |
| `talkx_contact_attributes_batch(uuid[])` | não | `authenticated`, service_role |
| `record_talkx_link_click(text, uuid, text, text)` | sim | só service_role |
| `record_talkx_conversion(uuid, text, numeric, text, …)` | sim | só service_role |
| `talkx_attribute_purchases(timestamptz, integer)` | sim | só service_role |
| `talkx_recompute_purchase_metrics(integer)` | sim | só service_role |

As quatro tabelas têm **apenas policy de SELECT** para `authenticated` — coerente,
porque toda escrita passa por essas RPCs. O desenho está correto: criar/apagar
link e ler receita são do usuário logado; registrar clique e conversão são de
edge/cron, pois vêm de redirect público e de webhook.

A edge `talkx-link` está **viva em produção** (ping 403 ms), com
`verify_jwt = false` e no `deployment-manifest.json`.

### A tela de link existe e nada a bloqueia hoje

`ViewRouter.tsx:99` → `TalkXView` → `TalkXCampaignWizard.tsx:236` (passo 2) →
`:755` `TalkXLinksManager` → `useTalkXLinks.ts:172` → RPC `talkx_upsert_link`.
Os dois gates são papel admin/supervisor (`TalkXCampaignWizard.tsx:556`, e a RPC
levanta `talkx_link_not_authorized`) e status da campanha em `draft|scheduled`
(a RPC levanta `talkx_link_campaign_not_editable`). **Nove das 10 campanhas estão
em `draft`** — o gate de status não bloqueia. Nada é automático: o operador
precisa inserir `{{link:rótulo}}` no template, porque `talkx-send` só substitui
placeholder que já existe (`supabase/functions/_shared/messaging/personalize.ts:140`).

### O que de fato falta (e resistiu à verificação adversarial)

1. **A primeira conversão não pode nascer de dentro.** O único produtor próprio,
   `talkx_attribute_purchases` (`source = 'deal'`, job ativo de 6 em 6 h, rodou
   às 10:23), é **circular**: lê `talkx_conversions WHERE source <> 'deal'` como
   fonte, então com a tabela em zero nunca gera a primeira linha
   (`supabase/migrations/20261205183000...:88`). As origens `manual`, `import`,
   `api` e `checkout` existem só como valor aceito no CHECK — **não há
   importador, webhook de checkout nem tela manual** no repositório.
2. **Relatório de campanha sem ROI.** `TalkXCampaignReport.tsx` não chama
   `talkx_campaign_revenue`: o degrau "Converteram" fica sempre nulo
   (`:243`, `:254`), some do funil (`talkxReportCharts.ts:123`) e conversões,
   receita e ROI ficam fora do CSV (`:261`). O ROI em percentual só aparece no
   card de detalhe da aba Analytics (`TalkXCampaignRevenueCard.tsx:22`).
3. **Degrau "Clicaram" desonesto.** Com as tabelas vazias toda campanha mostra
   `0 · 0% · Clicaram` como se medisse clique (`TalkXCampaignReport.tsx:253`),
   sem o caso "campanha sem link rastreável" que o próprio comentário em
   `TalkXReportFunnel.tsx:19` promete.
4. **Sem agregação da projeção local de RFM.** A "Distribuição RFM" de
   `AdminCRMDashboard.tsx:266-295` existe e tem entrada de menu, mas lê a tabela
   **externa** `company_rfm_scores`. A projeção local (`talkx_contact_attributes.
   rfm_segment`) só é lida contato a contato em `ContactCrmAttributesCard.tsx:118`.

### NÃO VERIFICADO

- Se o rewrite `/l/:slug` do `vercel.json:57-59` repassa o parâmetro `r` ao
  destino, que já leva `?s=:slug`. A edge exige `r` e responde 401 sem ele
  (`talkx-link/index.ts:103`), e o envio monta `<base>/l/<slug>?r=<token>`
  (`talkx-send/index.ts:127`). A rede desta sessão recusa tanto
  `zapp-web-v2.vercel.app` quanto o host do Supabase por HTTP (403 do proxy),
  então não deu para provar por request real. Só morde se
  `TALKX_LINK_BASE_URL` estiver configurado; sem ele o link vai pela URL crua do
  Supabase, que não passa por rewrite.
- Se `TALKX_CONVERT_SECRET` e `TALKX_LINK_BASE_URL` estão setados nas edges —
  são segredos, não se leem daqui. Sem o primeiro, o destinatário com
  placeholder de link vira `skipped` com `missing_variable`
  (`talkx-send/index.ts:864`), isto é, a mensagem não sai.

## A fila de merge morreu por volume, não por rede — e a #4247 não cobre isso

**Medido em 21/12/2026, 16:50.** Os ticks das 16:05 (run 50841627130) e das 16:15
(run 50843655023) falharam os dois no passo `🚦 Escolher a proxima PR da fila`,
com a mesma linha:

```
Error: Command failed: gh pr list --repo adm01-debug/Zapp_Web_V2 --state open
  --base main --limit 300
  --json number,isDraft,isCrossRepository,baseRefName,headRefOid,autoMergeRequest,mergeStateStatus,statusCheckRollup
unexpected end of JSON input
    at execComRetry (scripts/ci/fila-merge.mjs:35:14)
    at decisaoAtual (scripts/ci/fila-merge.mjs:164:16)
```

### Por que retry não resolve

`unexpected end of JSON input` **já está** na regex de `execComRetry`
(`fila-merge.mjs:31-39`). Ou seja: as três tentativas (esperas de 5 s, 10 s e
20 s) foram gastas e as três falharam. Isso descarta rede intermitente.

A causa é volume. São **136 PRs abertas** agora, e `statusCheckRollup` traz os
check-runs de cada uma delas; a consulta GraphQL por trás do `gh pr list`
devolve resposta truncada de forma determinística. Esperar e repetir não muda o
tamanho do payload, então o próximo tick falha igual — e falhou: dois seguidos.

### Consequência medida

Com a fila parada desde ~16:05, **todas as 10 PRs minhas que dependem dela
estão `behind`** e nenhuma mergeia, porque `strict=true` exige a branch
atualizada e é a fila quem atualiza: #4313, #4316, #4318, #4322, #4323, #4329,
#4331, #4332, #4334 e #4335.

### O deadlock

São **quatro** as PRs abertas que mexem neste arquivo — #4247, #4237, #4235 e
#4228 —, e por isso eu não toco nele. (Correção: num registro anterior desta
mesma sessão eu disse que era só a #4247; conferi PR a PR depois e são quatro.)
A **#4247** ("retenta também 500, 502 e 503, não só 504") é a que chega mais
perto do problema. Mas ela **não conserta este caso**: o
escopo dela é ampliar a regex de retry, e este erro já casa com a regex. Além
disso ela própria está `behind` — ou seja, está presa pela fila que ela
conserta.

### O que conserta de verdade

Tirar `statusCheckRollup` do `gh pr list` de `decisaoAtual` (`:164`) e buscar o
rollup só da PR candidata, depois de escolhida pela ordem FIFO — hoje ele é
pedido para as 136 de uma vez e usado para uma. Alternativa, se o rollup for
mesmo necessário para todas: paginar com `--limit 50` em páginas, em vez de
`--limit 300` numa tirada.

Nenhuma das duas cabe em mim enquanto a #4247 estiver aberta no mesmo arquivo.
Isto aqui é o registro para o dono decidir: fechar ou mergear a #4247 libera o
arquivo, e aí o fix cabe numa PR de três linhas.

## Dimensões de banco varridas com zero defeito — não refaça

Tudo medido em produção (`tnnnlkbymytvtqngbbqh`, só leitura, 21/12/2026). O
ponto desta seção é poupar o próximo agente: cada linha abaixo custou queries, e
o resultado foi "está certo".

| dimensão | medida | resultado |
|---|---|---|
| RPCs chamadas pelo front × `EXECUTE` | 166 RPCs (`.rpc()` em 138 arquivos) × `has_function_privilege('authenticated', …)` | **0 faltando** |
| escritas do front × grant e policy | 199 pares (tabela, operação) em 102 tabelas | 11 suspeitas, **11 refutadas** |
| funções `SECURITY DEFINER` × `search_path` | 597 funções | **0 sem `search_path` fixado** |
| funções `SECURITY DEFINER` × `anon` | 597 funções | **0 executáveis por `anon`** |
| views × `security_invoker` | 17 views | **0 defeitos** (ver ressalva abaixo) |
| tabelas × RLS | 269 tabelas, todas com RLS | 31 deny-all, **todas corretas** |
| constraints `NOT VALID` | 11 | zero violações, PR #4341 |
| FK sem índice na coluna filha | 362 FKs | 18 sem índice, **nenhuma custa nada** (abaixo) |
| índices inválidos / triggers desabilitados | todos | **0 / 0** |
| sequences perto do teto | 3 com valor atribuído | **0 em risco** (todas `bigint`, 0,00% do teto, nenhuma `int4`) |
| índices duplicados | todos os índices válidos de `public` | **0 duplicados** (1 falso positivo, abaixo) |

### As 11 suspeitas de escrita-sem-policy, e por que nenhuma era defeito

Dez eram `UPDATE` com policy presente mas `has_table_privilege(…, 'UPDATE')`
falso. Causa: **o grant é por coluna**, e `has_table_privilege` responde falso
nesse caso — `information_schema.column_privileges` mostra o grant real. É
menor privilégio deliberado (`copilot_help_requests`, `copilot_objection_catalog`,
`notifications`, `passkey_credentials`, `tarefa_checklist`, `tarefas`,
`team_conversation_members`, `team_conversations`, `team_messages`,
`whisper_messages`).

A décima primeira era `messages` com `DELETE`, RLS e zero policy. Não é defeito
porque o código já trata: `useMonitoringActions.ts:51-57` faz `.select('id')`
depois do delete e avisa na UI que a mensagem de teste não pôde ser apagada.

### As 18 FKs sem índice: medidas, nenhuma justifica índice

FK sem índice na coluna filha faz todo `DELETE`/`UPDATE` da chave no pai varrer
a filha segurando lock. Só que:

- `n_tup_del` no pai é **0 em 17 das 18**; na restante é 1, e a filha tem 0 linhas;
- as duas maiores filhas são `sla_violations.resolved_by` e
  `sla_violations.assigned_to` (1.314 linhas) e apontam para `profiles`, que tem
  **1 linha e nunca sofreu DELETE**;
- as duas com `ON DELETE CASCADE` (`team_message_mentions.conversation_id`,
  `queue_alert_dismissals.profile_id`) têm pai e filha vazios.

Criar 18 índices seria custo de escrita e espaço contra um evento que não
acontece. **Decisão: não criar.** Se algum dia houver expurgo de `profiles`,
reavaliar antes as duas de `sla_violations`.

### Ressalva das views: `security_invoker` nas duas sem grant público

`evento_fila_saude` e `pode_fechar_sinais_pendentes` estão sem
`security_invoker`, enquanto as 15 views legíveis por `authenticated` o têm. Sem
ele a view roda com o privilégio do dono (`postgres`, que tem `bypassrls`), o
que contornaria a RLS das tabelas base.

Medi quem tem `SELECT` nelas: só `postgres`, `service_role` e
`zapp_agente_leitura` — e **os três têm `rolbypassrls = true`**. Portanto não há
exposição hoje, e ligar `security_invoker` também não protegeria ninguém: não
existe leitor sem bypass. Seria mudança sem efeito, feita por hipótese de um
`GRANT` futuro. **Não mexi, de propósito.** Se um dia alguém der `GRANT SELECT`
dessas views a `authenticated`, aí sim `security_invoker` vira obrigatório —
e é esse o gatilho para rever.

### O falso positivo de índice duplicado em `ai_jobs` — e por que o da #4308 está certo

Uma varredura de índices duplicados aponta `idx_ai_jobs_lease_reaper` e
`idx_ai_jobs_running_lease` como par, porque ambos são parciais, sobre a mesma
coluna (`lease_expires_at`) e não-únicos. **Não são duplicados**: o que difere é
o predicado, e uma varredura que agrupa por "é parcial" como booleano não
enxerga isso.

```
idx_ai_jobs_running_lease  ... WHERE status = 'running'
idx_ai_jobs_lease_reaper   ... WHERE status IN ('running','partial')
                                 AND lease_expires_at IS NOT NULL
```

O segundo (criado na PR #4308) cobre `partial`, que o primeiro não cobre, e é
exatamente disso que o reaper de lease precisa. Em uso: 301 scans, 1.655 tuplas
lidas, 16 kB. O primeiro tem 15.559 scans e serve a outro caminho (o claim de
jobs `running`). **Nenhum dos dois é redundante — não derrube nenhum.**

Quem for repetir essa varredura: compare `pg_get_indexdef` inteiro, ou
`indpred` normalizado, nunca só `indpred IS NOT NULL`.

## O gargalo real não é a fila de merge: é a concorrência de Actions

**Medido em 21/12/2026, ~17:30.** O repositório tinha **43 runs `queued` e 1
`in_progress`**. O run mais antigo da fila era de **16:07**, esperando há mais de
50 minutos.

Composição da fila, por dono da branch:

| runs | dono |
|---|---|
| 17 | `claude/` — **minhas** |
| 16 | `copilot/` — outro agente |
| 8 | `main` |
| 1 | `automation/types-sync` |

### Por que isso muda o diagnóstico

Antes eu tratei "fila de merge morta" como o gargalo. Está errado, ou melhor:
é consequência, não causa. Com vazão de **1 run por vez**:

- o CI das PRs não termina — fica `queued`, não "rodando devagar";
- o próprio `auto-update-pr-branch.yml` é um workflow e entra na mesma fila (o
  tick das 16:41 só executou às 16:52);
- **toda atualização de branch cria mais runs na fila** e empurra as demais para
  trás, inclusive as da própria PR que se quis destravar.

A serialização não vem do workflow: o `concurrency` de `.github/workflows/ci.yml:33-35`
é por PR (`ci-${{ github.event.pull_request.number || github.ref }}`), logo PRs
diferentes não competem entre si por grupo. O teto é da conta.

### Erro meu, declarado

Eu atualizei quatro branches (#4331, #4335, #4341, #4342) para tirá-las de
`behind`, o que é a regra correta em condições normais. Só que, com a conta
saturada, isso rendeu ~17 runs enfileirados e **zero merges** — eu virei o maior
contribuinte individual do congestionamento que estava tentando contornar.

**Conduta correta enquanto a fila estiver assim: não atualizar mais branch.**
Deixar drenar. Reavaliar quando `queued` estiver perto de zero.

## Cobertura backend → UI: 701 objetos varridos, zero lacuna real

Varredura de 21/12/2026 sobre `ee14dea66`, em quatro dimensões, cada suspeita passando por um
refutador independente antes de contar. Quem repetir isto vai gastar o mesmo e chegar no mesmo lugar.

| dimensão | examinados | suspeitas | confirmadas |
|---|---|---|---|
| edge functions (`supabase/functions/`) | 103 | 1 | 0 |
| funções com `EXECUTE` para `authenticated` | 346 | 114 | 0 |
| tabelas com `SELECT` para `authenticated`/`anon` | 231 | 2 | 0 |
| rotas de `src/routes/AppRoutes.tsx` | 21 | 2 | 0 |

As 119 suspeitas caíram por quatro motivos recorrentes, e todos valem como regra para a próxima vez:

1. **`COMMENT ON` do banco já declara a órfã.** `get_connection_qr_code`, `get_connection_instance`,
   `get_channel_credentials_safe`, `get_profile_role_for_check` trazem "ORFA em 2026-08-27 … Nao
   remover sem aprovacao" no próprio objeto. Antes de chamar algo de lacuna, leia o comentário.
2. **Há sucessora em uso.** `get_team_conversation_previews` e `get_team_unread_counts` têm
   `COMMENT ON` = "deprecated: usar get_team_inbox()"; `get_department_whatsapp_mode` → `get_department_whatsapp_config`;
   `sla_first_response_by_actor` → `sla_first_response_metrics`; `talkx_template_library_kpis` →
   `talkx_template_library_stats`. Dar tela à antiga é divergência, não entrega.
3. **Ligar a tela pioraria o número do dono.** `increment_agent_resolutions` já é somada pelo gatilho
   `handle_conversation_closure_gamification`; chamá-la da UI contaria em dobro. Mesma decisão que já
   estava escrita para `increment_agent_messages`.
4. **A tela existiria vazia.** `delete_department` (tabela `departments` com zero linhas),
   `resolve_talkx_outcome_unknown` (zero destinatários em `outcome_unknown` entre 8.175),
   `multiplix-voices` (as duas tabelas-fonte com zero linhas e nada no repositório as grava).

Dois achados a mais, que não são lacuna e não devem virar uma:

- **`?view=public-api` não entra no menu de propósito.** Existe teste que exige a ausência:
  `src/components/admin/__tests__/PublicApiDashboard.disabled.test.tsx:8-10` afirma que
  `NavigationService.getAdvancedNav()` não contém `public-api`. Acrescentar o item quebra esse teste
  de propósito — a API pública está suspensa por decisão do dono até haver credencial server-side
  (`docs/prod-readiness.md:437`).
- **`/verify-email` não tem link de propósito.** Nenhum `navigate`/`Link` aponta para lá, e não
  deveria: a rota é destino de link de e-mail. `grep -rn 'verify-email' supabase/ .github/ vercel.json`
  = 0 resultados; `docs/prod-readiness.md:388` e `:491` já auditaram e deram OK.

Correção de um veredito do primeiro varredor, que vale guardar: `talkx_segment_fields` **é** lida pela
tela. `useTalkXSegments.ts:1156` e `:1169` chamam `save_talkx_segment_draft` e `publish_talkx_segment`,
e as duas chamam `talkx_compile_segment_rules`, que lê a tabela (`20261011003001:177`). A tabela é lida
a cada salvar-rascunho e a cada publicar segmento. `acesso_usuario` idem: os adapters vendorizados
(`src/vendor/promo-tarefas/adapters/supabaseRobosTarefa.ts:304` e `supabaseModelosAviso.ts:145`)
chamam `tarefas_pode_configurar` / `tarefas_pode_configurar_algum`, que leem
`acesso_usuario.chefe_id`/`departamento_id` (`20261219226000_promo_tarefas_rpcs_de_tela.sql:61` e `:434`).

## As 8 migrations em voo são compatíveis entre si — medido, não suposto

Integrei localmente as oito branches de migration sobre `ee14dea66` (branch local `local/integra-8`,
nunca empurrada) para responder a uma pergunta que ninguém tinha respondido: **a ordem de merge
importa?** Não importa.

| o que | resultado |
|---|---|
| merge das 8 branches sobre `ee14dea66` | **0 conflito** |
| `supabase/schema-catalog.json` | **auto-merge limpo** entre #4335 (`email_attachments.gmail_part_id`) e #4341 (os 11 sufixos `NOT VALID`) |
| `node scripts/db-audit/supabase-usage-guard.mjs` | exit 0 — `Violacoes totais: 0 \| no baseline: 0 \| novas: 0` |
| `node --test scripts/db-audit/check-catalog-fresh.test.mjs` | 54 pass, 0 fail |
| `npx tsc --noEmit -p tsconfig.app.json` | exit 0 |
| `npx vitest run --config vitest.contracts.config.ts` | 101 arquivos, **1692 testes, 0 falhas** |
| `node scripts/check-promo-tarefas.mjs` | exit 0 (vendor 0.19.26, commit 38349c15a) |
| `node --test scripts/ci/*.unit.mjs` | 7388 pass, **3 fail** — herdadas, ver abaixo |

As oito migrations envolvidas: `20261219286000`, `20261219306000`, `20261219316000`,
`20261219326000`, `20261219336000`, `20261219346000`, `20261221150000`, `20261221160000`.

### As 3 falhas de guard são da `main`, não das migrations

`scripts/ci/edge-http-harness.unit.mjs` reprova três testes que dependem de "Bash real":

- `x034: Bash real confirma guardas, JWTs locais, contagem e cleanup`
- `gmail: Bash real confirma guardas, JWTs locais, contagem e cleanup`
- `gmail: duas invocações Bash simultâneas mantêm recursos e IPs próprios`

Prova de herança: rodei o mesmo arquivo com a árvore em `origin/main` limpa (`git checkout --detach
origin/main`) e deu **187 pass / 3 fail, os mesmos três nomes**. Nenhuma das oito migrations toca
edge nem harness. Quem for atrás disso não procure nas migrations.

### O que continua sem validação, e por quê

O replay oficial (`scripts/db-audit/replay-local.sh`) exige a imagem fixada por digest
`ghcr.io/supabase/postgres:17.6.1.159@sha256:86a2e078…` e **esta sessão de nuvem não tem daemon do
Docker** (`/var/run/docker.sock` não existe). Subir um PostgreSQL 16 avulso não substitui: faltam as
extensões, os papéis (`anon`, `authenticated`, `service_role`) e os schemas (`auth`, `storage`,
`supabase_migrations`) que a imagem do Supabase traz prontos. Quem quiser esse replay fora do CI
precisa de uma máquina com Docker; dentro do CI quem faz é o check `Replay local das migrations`.

## As 3 falhas de `edge-http-harness.unit.mjs` são da caixa de areia, não do projeto

Fecha a dúvida da seção anterior. O job que roda `node --test scripts/ci/*.unit.mjs` é
`🧩 Node CI Scripts` (`.github/workflows/ci.yml:169`), e no próprio head da `main` (`ee14dea66`) ele
está **`completed/success`**. Os três testes (`x034: Bash real…`, `gmail: Bash real…`,
`gmail: duas invocações Bash simultâneas…`) dependem de "Bash real" e reprovam em sessão de nuvem
sem as portas/rede que eles usam — reprovam igual com a árvore em `origin/main` limpa (187 pass,
3 fail). **Não é defeito do repositório e não há o que consertar.** Quem rodar esses guards numa
sessão de nuvem vai ver as mesmas três e não deve abrir PR por causa delas.

## O `CI Gate` da própria `main` está `queued` — a fome de runner é do repositório inteiro

Evidência que fecha o diagnóstico do bloqueio de merge, e que vale mais que qualquer medição de PR:
nos check-runs do head da `main` (`ee14dea66`), `✅ CI Gate (required check)` aparece como
**`queued/null`**. Não é característica das PRs deste agente nem do `fila-merge.mjs`: o gate não é
agendado nem para o commit que já está na `main`. Enquanto isso durar, **nenhuma PR do repositório
fica mergeável**, porque o gate é check obrigatório com `strict=true`.

O que de fato concluiu nesse mesmo head: `🏗️ Build`, `🔎 TypeCheck`, `Replay local das migrations`,
`Contrato DB offline`, `🧩 Node CI Scripts`, `🧪 Unit Tests (1-3/3)`, `🦕 Edge contracts`,
`🛡️ Workflow lint`, `🧵 Lint ratchet`, `🔒 Security Audit`, `🎭 E2E Tests (Playwright)` — todos
`success`. Só o agregador ficou para trás. Não tente diagnosticar isso pelo `gh api
repos/.../actions/runners`: o proxy desta sessão bloqueia esse caminho (403).

## O que a #4322 conserta, o que ela NÃO conserta, e o efeito colateral medido

Correção de um veredito meu desta sessão: eu afirmei, depois de reler só o cabeçalho da #4316, que a
causa raiz do passivo de ciclos de SLA seguia sem conserto. **Errado.** Quem a conserta é a #4322
(`20261219316000_sla_ciclo_unico_por_conversa.sql`), que redefine
`register_first_response_internal` trocando o `ON CONFLICT` inoperante por UPDATE-depois-INSERT
dentro do `pg_advisory_xact_lock` que a função já segurava. A #4316 de fato não a conserta — ela
cuida da simetria da reabertura, e diz isso no próprio cabeçalho.

### Boa notícia para o apply: a #4322 não cria índice

Chequei por causa de um risco concreto: há **21 pares `(contact_id, first_message_at)` duplicados**
em produção, então qualquer `UNIQUE` nesse par falharia no apply e exigiria apagar dado. A #4322 não
cria índice nenhum — resolve por lógica dentro do lock. **O apply não tem esse risco.**

### A perna de resolução está quebrada HOJE, e a #4322 depende dela

Medido em 21/12 (produção, só leitura):

| medida | valor |
|---|---|
| ciclos de SLA | 4.503 |
| **resolvidos em toda a história** | **30** |
| abertos há mais de 7 dias | 4.220 |
| abertos há mais de 30 dias | 2.651 (mais antigo 27/08) |
| linhas sem primeira resposta | 0 |
| pares (contato, config) com ciclo aberto duplicado | 549 |
| contatos resolvidos nos últimos 7 dias | 192 (o mais recente hoje) |
| **destes, com o ciclo fechado** | **54** |
| **destes, ainda com ciclo aberto** | **138** |

O gatilho `trg_sla_desfecho_resolucao` existe e está habilitado (`AFTER UPDATE OF
conversation_status ON public.contacts`), e chama `record_sla_resolution_outcome`, que fecha
**apenas o ciclo mais recente** (`ORDER BY created_at DESC, id DESC LIMIT 1`). Quem tem vários
ciclos abertos fecha um por resolução e mantém o resto. Por isso 138 de 192.

**Efeito colateral a saber antes de mergear a #4322:** depois dela, a primeira resposta só é gravada
(a) no ciclo aberto que ainda não tem resposta, ou (b) num ciclo novo, quando não há nenhum aberto.
Como hoje há 872 contatos com ciclo aberto e **nenhum** ciclo sem resposta (`first_response_at IS
NULL` = 0 linhas), para esses contatos a função vira no-op até o ciclo aberto ser fechado. Ou seja: a
#4322 **para de inflar** o passivo, mas, enquanto o passivo existir, a medição de primeira resposta
desses contatos fica cega. Isso é estritamente melhor que inserir uma linha por resposta (o número de
hoje já não mede nada: 30 resolvidos em 4.503), mas não é "o SLA volta a medir".

Para o SLA voltar a medir de fato faltam duas coisas, as duas de decisão do dono porque mexem em
dado: zerar o passivo de ciclos abertos, e fechar os 138 ciclos dos contatos já resolvidos. Enquanto
não houver decisão, não gere tela nem alerta em cima de `conversation_sla`: o denominador é falso.

## Replay das 8 migrations em voo: o oficial não roda aqui, o substituto roda e passa

**NÃO VERIFICADO pelo replay oficial.** `scripts/db-audit/replay-local.sh` exige daemon do Docker para
subir `ghcr.io/supabase/postgres:17.6.1.159@sha256:86a2e078…`; nesta sessão `/var/run/docker.sock` não
existe (o binário `docker` está no PATH, o daemon não). O check obrigatório `Replay local das
migrations` só roda no runner, e o runner está na fila (21/12 20:40: 49 `queued` + 11 `pending`
contra 2 `in_progress`; o `CI/CD Pipeline` da #4322 ficou `pending` por mais de 30 min sem iniciar, e
um `POST /cancel` de run obsoleto continuou `queued` por mais de duas horas sem ser processado).

O que foi feito no lugar, em **PostgreSQL 16.15 descartável** (`initdb` próprio, porta 55432, usuário
não-root, derrubado ao fim), com os roles `anon`, `authenticated`, `service_role`, `authenticator` e
`supabase_admin` criados: cada migration aplicada no seu próprio banco, com `ON_ERROR_STOP=0`, para
separar **erro de sintaxe** (defeito meu) de **objeto inexistente** (esperado num banco vazio).

| migration | PR | erros | dos quais sintaxe |
|---|---|---|---|
| `20261219286000_rebalance_fila_guarda_sem_substituto` | #4313 | 0 | **0** |
| `20261219306000_sla_reabertura_simetrica` | #4316 | 0 | **0** |
| `20261219316000_sla_ciclo_unico_por_conversa` | #4322 | 1 | **0** |
| `20261219326000_rpc_sla_sem_execute_para_authenticated` | #4329 | 4 | **0** |
| `20261219336000_record_sla_alert_fecha_warning_obsoleto` | #4332 | 1 | **0** |
| `20261219346000_email_attachments_part_id_estavel` | #4335 | 3 | **0** |
| `20261221150000_valida_constraints_not_valid` | #4341 | 0 | **0** |
| `20261221160000_declara_deny_all_intencional` | #4342 | 10 | **0** |

Os 19 erros são todos `does not exist` de objetos que existem em produção e não no banco vazio
(`public.resolve_applicable_first_response_minutes(uuid)`, `public.sla_violation_upsert(...)`,
`public.record_sla_resolution_outcome(...)`, `public.sla_alert_events`, `public.email_attachments` e
as 10 tabelas da #4342). **Zero erro de sintaxe nas oito.**

### Teste positivo: quatro migrations exercitadas com o cenário montado

Erro de sintaxe ausente não prova efeito. Para as quatro em que o efeito cabe num banco pequeno, o
cenário foi montado e o antes/depois medido:

| migration | montagem | antes | depois | 2ª passada |
|---|---|---|---|---|
| #4341 | as 11 constraints CHECK recriadas `NOT VALID` | `convalidated=false`: **11** | **0**, as 11 nomeadas uma a uma no `RAISE NOTICE` | 0 erro |
| #4342 | as 10 tabelas criadas com RLS ligada e sem policy | com RLS, 0 policy e sem `COMMENT`: **10** | **0**; 10 com comentário | 0 erro |
| #4329 | as 2 funções criadas com `GRANT EXECUTE` a `authenticated` e `service_role` | `authenticated` executa: **t / t** | **f / f**; `service_role` segue **t** | — |
| #4335 | `email_attachments` sem a coluna nem o índice | coluna **0**, índice **0** | coluna **1**, índice **1** e `indisunique=t`; 2ª inserção do mesmo par barrada por `duplicate key` | 0 erro |

### #4332: comportamento da função, não só o DDL

Com `contacts`, `sla_alert_events` (mais o índice único parcial em
`contact_id, alert_type, severity WHERE resolved_at IS NULL`) e stubs de `auth.uid()`, `auth.role()`,
`is_admin_or_supervisor` e `is_contact_visible_to_user`:

- **passivo**: 1 warning ativo com breached ativo no mesmo par → **0** depois do `UPDATE` de fechamento;
- **idempotência**: duas chamadas seguidas de `record_sla_alert(..., 'first_response', 'warning')`
  devolveram **o mesmo id** (`2303fef0-f1dc-4e07-b2d1-7f92f62667bb`);
- **escada de severidade**: ativos passaram de `warning=1` para `breached=1`, e o warning ficou com
  `resolved_at` não-nulo — que é exatamente o defeito que a migration conserta (dois alertas ativos
  para o mesmo problema contavam o contato duas vezes no painel);
- **guardas**: `alert_type_invalido`, `severity_invalida`, `sessao_nao_autenticada` e
  `contato_inexistente` dispararam cada uma no seu caso.

Para a #4313, a #4316 e a #4322 o teste funcional já estava registrado no cabeçalho do próprio
arquivo e no corpo da PR; aqui só se acrescenta que nenhuma das três tem erro de sintaxe.

**O que isto não substitui:** o replay oficial aplica o histórico inteiro na imagem do Supabase e é o
único que detecta drift entre o disco e o ledger. Este substituto mede as oito isoladamente. Enquanto
o check obrigatório não rodar no runner, nenhuma das oito pode ser aplicada em produção — a ordem de
`docs/agentes/banco.md` é arquivo → PR → merge → deploy → apply, e o merge depende dele.
