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
| 9 | `trigger_pending_multiplix_dispatches()` | 18.000 | 12,6 ms | 54,2 ms | 429,1 ms | 975 s | **não investigado** |
| 10 | `notify_due_tasks()` | 35.994 | 5,0 ms | 23,3 ms | 213,7 ms | 839 s | **não investigado** |
| 11 | `dispatch_scheduled_messages()` | 35.996 | 4,7 ms | 23,1 ms | 163,3 ms | 830 s | **não investigado** |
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

## O que é do dono, não do agente

- **`max_chats = 5` com agentes carregando 2.020 conversas.** Os 4 membros da única
  fila estão todos no teto e os agentes com folga não são membros de fila. No dia em
  que um agente com folga entrar nessa fila, o rebalanceamento reatribui **5.274
  conversas de uma vez** (medido em descartável).
- **`user_sessions` sem nenhuma sessão ativa desde 03/12.** Para a regra de "agente
  ausente", todo agente conta como ausente, permanentemente.
- **3.393 ciclos de SLA abertos excedentes** em `conversation_sla`, para 873
  contatos. Qualquer contagem de "SLA aberto" por linha está inflada em ~5x.
  Fechá-los é escrita de dado e exige decidir se o ciclo anterior se considera
  resolvido quando o cliente volta a perguntar.
