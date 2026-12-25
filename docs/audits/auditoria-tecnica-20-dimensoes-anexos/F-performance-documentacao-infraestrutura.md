> **Anexo F da auditoria técnica de 25/12/2026** — Performance, Documentação e Infraestrutura/DevOps.
> Relatório detalhado da frente que leu o código (`main` @ `d85cd2f7`). Dimensões: 14, 7 e 8.
> As notas deste anexo são as **propostas pela frente**; a nota final de cada dimensão está no [relatório principal](../AUDITORIA_TECNICA_20_DIMENSOES_2026-12-25.md) e prevalece onde houver diferença.
> Esta frente trabalhou sem rede e sem acesso ao banco. O que ela marcou como "NÃO VERIFICADO" e pôde ser conferido depois, ao vivo, está na lista abaixo.
>
> **Conferência ao vivo em 25/12/2026 (banco de produção por `SELECT`, GitHub e Vercel por API) — o que muda na leitura deste anexo:**
> - **CORREÇÃO — Vercel (seções 8.1, 8.2, 8.6 e ação I1):** "plano Hobby", "sem domínio próprio" e "alias em 503" vêm de `docs/agentes/vercel-deploy.md`, que está desatualizado. Ao vivo: projeto `zapp-web-v2` em time **pago**; domínios `app.zappweb.app.br` e `login.zappweb.app.br` verificados (criados em 16/12) e `zapp-web-v2-rosy.vercel.app`; deploy `READY` no `HEAD`. O que sobra do achado: esses domínios não estão nas origens aceitas pelas edges, e a documentação para agentes descreve um projeto que não é mais o vivo.
> - **Segredos de servidor na Vercel:** confirmados ao vivo — 7 nas variáveis de **produção** do projeto vivo (lista no Anexo C). A pendência de 14/11 não foi fechada; mudou de projeto.
> - **Banco:** FK sem índice = 21 (confirmado, lista no Anexo G); policies com `auth.uid()` sem `(select …)` = 49 em `public`; `log_min_duration_statement = -1` (confirmado); `max_connections` 60, 24 conexões no instante da medição.
> - **"Índices nunca usados":** não é conclusivo. As estatísticas do Postgres foram zeradas no reinício de 22/12 19:13 UTC; qualquer contagem de uso cobre menos de 3 dias.
> - **Cron (era "não auditável"):** 54 jobs ativos, 9 rodando a cada minuto; 0 falhas em 40.000 execuções. As chamadas mais caras: `run_queue_rebalance_tick()` com 2,1 s de média, `sla_monitor_check()` 530 ms, `check_sla_violations()` 424 ms.
> - **Buckets (era "não auditável"):** 11, 3 públicos, todos com limite de tamanho.
> - **Continua não auditável:** PITR e backups, plano e compute, restrição de rede, configuração do Auth e do pooler (Management API fora de alcance); VPS do Evolution GO (conector com acesso expirado).
> - Notas finais: Performance 6,5 (igual); **Infraestrutura 5,5** (a frente propôs 5; sobe meio ponto porque o front está em time pago, com domínio e publicando); **Documentação 6** (a frente propôs 6,5; cai meio ponto porque o documento que os agentes leem antes de mexer em deploy descreve projeto, plano e domínio errados).

---

# F — Performance (14) · Documentação (7) · Infraestrutura/DevOps (8)

Re-auditoria de 25/12/2026 — repositório `raiz do repositório` (`main` @ `d85cd2f7`), lado do repositório.
Snapshot do banco: `docs/contexto/ (branch `contexto`) → supabase/` (`manifest.json` → `gerado_em: 2026-12-25T05:15:51Z`).

**Método:** somente leitura; sem rede, sem build, sem suíte de testes, sem MCP. Contagens por `rg`/`grep`/`jq`/`python3 -I`
(scripts em `/tmp/audit-f/`, fora do repo). Em métricas de produto foram excluídos testes, `src/vendor/`, `src/integrations/supabase/types.ts`.

**Limites desta frente (valem para as 3 dimensões):**

| O que não deu para auditar | Por quê | O que faltaria |
|---|---|---|
| Bundle real de hoje (JS inicial, composição dos chunks) | build proibido nesta frente | log do job `🏗️ Build` do CI no SHA `d85cd2f7` (saída de `scripts/ci/bundle-budget.mjs`) |
| Web Vitals de campo de hoje | sem rede | `vercel metrics vercel.speed_insights.*` (última leitura registrada no repo: 08/10/2026) |
| Top 20 queries / EXPLAIN | `stats.md:367-385` só lista consultas do próprio `snapshot_reader` | role com `pg_read_all_stats` no coletor do snapshot |
| Cron ao vivo (frequência real, falhas) | `cron.md` = `_nenhum_`, `cron-runs.md` vazio, README do snapshot "cron jobs \| 0" | `USAGE` em `cron` para o `snapshot_reader` |
| PITR, backups, plano/compute, restrição de rede, SSL obrigatório, `max_rows`, pooler | `project-config.md:3` = `_Management API desabilitada._`; `auth.md` idem; `storage.md` = `_nenhum_` | token de leitura da Management API no workflow `contexto` |
| Estado atual da Vercel (alias no ar, plano, env vars) | sem rede; é escopo de outra frente | — (usei o que o repo registra, com data) |

---

## Resumo das notas

| # | Dimensão | 28/11 | 25/12 | Movimento |
|---|---|---|---|---|
| 14 | Performance | 7 | **6,5** | caiu 0,5 |
| 7 | Documentação | 7 | **6,5** | caiu 0,5 |
| 8 | Infraestrutura / DevOps | 6 | **5** | caiu 1 |

---

# 14. Performance — nota proposta 6,5 (28/11: 7)

## 14.1 Itens do roteiro

| Item | Estado | Evidência |
|---|---|---|
| LCP < 3 s | ⚠️ parcial | Meta 2.500 ms em `performance-budget.json` (seção `web-vitals`, lida por `src/lib/web-vitals.ts:17,48`). Última medição de campo registrada: p75 **2.328 ms**, 48 amostras, em 08/10/2026 (`docs/audits/web-vitals-e36-2026-10-03.md`, tabela "Comparação com o campo — E34"). Nenhuma leitura posterior no repo; hoje ⛔ |
| N+1 | ❌ falta | 20 laços sequenciais com `await supabase` em `src/` e 50 em `supabase/functions/` (heurística, §14.4). Exemplos lidos: `src/services/contact-bulk.service.ts:97-108`, `src/hooks/groups/actions.ts:118-129`, `supabase/functions/ai-churn-analysis/churn-risk.ts:149-160`, `supabase/functions/_shared/evolution-webhook-handlers.ts:601-615` |
| Paginação server-side | ⚠️ parcial | Mensagens paginadas (`src/hooks/chat/useMessages.ts:30,123` — 100 por página) e helper `src/lib/fetchAllRows.ts:35-37`. Mas 183 leituras sem `.range/.limit/.single` (§14.2) e 8 casos lidos que truncam em silêncio (§14.3). Inbox não pagina: teto fixo de 500 contatos + 1.000 mensagens (`src/services/realtime.service.ts:22-23,131-148`) |
| Cache | ⚠️ parcial | react-query: `staleTime` 5 min, `gcTime` 30 min, `refetchOnWindowFocus: false`, `refetchOnMount: false` (`src/lib/queryClient.ts:13-22`). `/assets/*` imutável por 1 ano (`vercel.json:16-19`). **Mas** tudo fora de `/assets/` sai `no-store` (`vercel.json:22-25`): pega `/patterns/chat-brindes-640.webp` (35,9 KB, fundo de todo chat — `src/styles/tokens.css:367`) e `/vendor/lamejs-1.2.1.min.js` (156 KB — `src/utils/audioToMp3.ts:11`). Sem service worker (`vite.config.ts:27`) |
| Lazy loading | ✅ ok | 171 pontos: 80 `lazy(() =>` + 91 `lazyWithRetry(` (`src/pages/lazyViews.ts` 56, `src/routes/AppRoutes.tsx` 20). Libs pesadas só por `import()`: mapbox (`src/lib/mapboxLoader.ts:13`), pdfjs (`src/lib/pdfThumbnail.ts:60-61`), jspdf (`src/lib/talkxReportPdf.ts:30-31`), sip.js (`src/hooks/sip/useSipConnection.ts:100`), framer-motion config (`src/App.tsx:85-86`). 28/11 contava 34 pontos |
| Imagens otimizadas | ⚠️ parcial | 82 `<img>`; 32 com `loading="lazy"` (39%), 27 com `decoding`. Transformação do Storage em 1 lugar só (`src/components/settings/media-library/useMediaLibrary.ts:74`). `src/components/inbox/LinkPreview.tsx` tem 5 `<img>` sem lazy. Avatares em lote de 5 para o bucket (`supabase/functions/batch-fetch-avatars/index.ts:87-118`) |
| Bundle ≤ 250 KB gzip JS inicial | ❌ falta | Teto do gate = **325 KB** (`performance-budget.json` → `initial-js.maxKB`; `scripts/ci/bundle-budget.unit.mjs:254`). Medido registrado: ~292 KB (26/10) e 294,1 KB (18/11), nas descrições do próprio JSON. Hoje ⛔ (sem build). Meta do roteiro é 250 |
| Pooling | ⚠️ parcial | Front e edges via PostgREST (pool da plataforma); CI pelo pooler porta 6543 (`docs/runbooks/secret-rotation.md:28`). `max_connections` = 60 (snapshot `README.md:61`); 18 conexões no instante da coleta (`stats.md:387-394`). Configuração do pooler ⛔ |
| Rate limiting em endpoints públicos | ⚠️ parcial | 22 edges com `verify_jwt = false` (`supabase/config.toml`; `awk` por seção); 12 referenciam rate limit, 10 não (`gmail-cron-sync`, `public-api`, `searchbox-budget-alert`, `send-scheduled-report`, `ai-usage-outbox-drain`, `eventos-despachante`, `eventos-inbox`, `cliente-respondeu-despachar`, `tarefas-inbox`, `tarefas-api`). Dessas, 9 exigem HMAC ou `x-cron-secret` (ex.: `supabase/config.toml:136-148`) e a `public-api` só responde 410 (`supabase/config.toml:35-39`; `supabase/functions/public-api/index.ts:7`). Falta limite por IP antes da conferência de assinatura |
| Debounce | ✅ ok | Buscas principais com debounce: time (`src/components/team-chat/useTeamChatPanel.ts:294`, 400 ms), arquivos (`src/components/team-chat/TeamFilesPanel.tsx:33,87`), contatos (`src/components/contacts/ContactsView.tsx:84`), busca global (`src/components/inbox/useGlobalSearchData.ts:376-387`), chat (`src/hooks/chat/useChatSearch.ts`) |
| Web Vitals monitorados | ⚠️ parcial | Coleta: `PerformanceObserver` próprio (`src/lib/web-vitals.ts:81-309`, só loga) + Speed Insights da Vercel por import dinâmico (`src/main.tsx:39-41`, `src/lib/speed-insights.ts:23-36`). Metas com contrato de teste (`tests/contracts/web-vitals-alvos.contract.test.ts`). Sem alerta e sem leitura periódica: a única comparação é de 08/10 |
| Índices nas top 20 queries | ⛔ não auditável | `stats.md:367-385` (ver limites). O que dá para ver: 40 índices nunca usados, 21 FKs sem índice, 1 par duplicado (§14.5) |

## 14.2 Métricas medidas

| Métrica | Valor | Comando |
|---|---|---|
| Cadeias `supabase.from('x')` em código de produto | 885 | `python3 -I /tmp/audit-f/sbq.py` (parser de cadeia `.from().método()...`) |
| Leituras (`select` sem insert/update/upsert/delete) | 579 | idem |
| Leituras sem `.range/.limit/.single/.maybeSingle` na cadeia | 306 (56 são `count` com `head: true`) → **250** de dados | idem |
| … sem limite nem paginador nas 28 linhas seguintes | **183** | `python3 -I /tmp/audit-f/unb2.py` |
| … das 183, com filtro por id/FK (`.eq/.in`) | 65 | idem |
| … das 183, sem filtro por id | **118** (profiles 15, whatsapp_connections 14, queues 7, contacts 6, user_roles 4, …) | idem |
| `select('*')` em `src/` (produto) | 120 ocorrências; 116 em leituras (messages 7, contacts 6) | `rgx.sh -c "\.select\(\s*['\"\`]\*"` |
| `select('*')` nas edges | 18 | `rg -c` em `supabase/functions` |
| Lazy loading | 80 + 91 = 171 | `rgx.sh -c '\blazy\(\s*\(\)\s*=>'` e `'\blazyWithRetry\('` |
| `useVirtualizer` | 6 arquivos (conversas: `src/components/inbox/VirtualizedRealtimeList.tsx:173`; mensagens: `src/components/inbox/chat/ChatMessagesArea.tsx:153`) | `rgx.sh -l useVirtualizer` |
| `refetchInterval` | 85 ocorrências; < 10 s em 4 pontos (abaixo) | `rgx.sh -c refetchInterval` |
| `setInterval` | 41 (7 de 1 s para relógio/contador de tela; 1 de 5 s em `src/hooks/performance/useMonitoring.ts:51`) | `rgx.sh -c 'setInterval\('` |
| `.channel(` | 50 ocorrências em 44 arquivos (≈6 são comentários); `removeChannel` 48 | `rgx.sh -c '\.channel\('` |
| Laços com `await supabase` | `src/` 20 sequenciais + 5 `map(async)`; edges 50 + 1 | `python3 -I /tmp/audit-f/nplus1.py` |
| Jobs pg_cron (estático, pelas migrations) | **56** com agenda final; 8 a cada minuto, 5 a cada 2 min; nenhum em segundos | `python3 -I /tmp/audit-f/cron.py` |
| Lints de performance | `policy_auth_fn_not_wrapped` **80** (49 em `public`, 31 em `storage`); `fk_without_index` **21** | `awk -F'\|' … lints.md \| sort \| uniq -c` |
| Índices nunca usados | 40, somando 67,3 MB | `stats.md:302-345` + soma em python |
| Índices duplicados | 1 par (`department_invites_code_key` = `idx_dept_invites_code`) | python sobre `snapshot.json` → `.db.indexes` |
| Banco | 648,3 MB; `messages` ~103 mil linhas, 98 MB (heap 25,6 MB, índices 72,3 MB, 25 índices) | `stats.md:9-20`; `jq` em `snapshot.json` |

**`refetchInterval` abaixo de 10 s:** `src/hooks/integrations/useMultiplixDispatches.ts:243` e `:287` (5 s), `src/components/multiplix/MultiplixMonitor.tsx:295` (5 s), `src/hooks/integrations/useExternalEvolution.ts:22,35,57` (`POLL_INTERVAL = 5000`). Todos em telas específicas; nenhum no shell.

**Realtime:** núcleo compartilhado com um canal por tabela+filtro e limpeza com carência (`docs/REALTIME-CHANNELS-INVENTORY.md:21-36`). Não achei canal sem limpeza: os 6 arquivos com mais `.channel(` que `removeChannel` são menções em comentário (ex.: `src/hooks/inbox/useConnectionsRealtime.ts:6,83,106-107`). Canais globais sem filtro de linha no shell: `global-messages-realtime`, `global-contacts-realtime`, `sla-breaches`, `agent-presence-changes`, `queues-changes`, `transcription-notifications` (`docs/REALTIME-CHANNELS-INVENTORY.md:42-60`) — a RLS é avaliada por assinante a cada mudança; com ~10 usuários cabe.

**Pontos de config que pesam:** `sourcemap` desligado em produção, com comentário que ainda fala em `'hidden'` e Sentry (`vite.config.ts:46-49`); `optimizeDeps.force: true` reotimiza a cada subida do dev server (`vite.config.ts:40`); `reportCompressedSize: false` (`vite.config.ts:51`) — o tamanho gzip só aparece no gate.

## 14.3 Os 15 casos mais arriscados de leitura sem limite

Premissa: o próprio código trata o teto do PostgREST como 1.000 linhas (`src/hooks/crm/useContactsKpi.ts:81-82`, `src/lib/fetchAllRows.ts:25`). O valor real de `max_rows` é ⛔. Volume de hoje: `contacts` ~5,8 mil, `messages` ~103 mil (`stats.md:20,27`).

| # | Arquivo:linha | Tabela | O que acontece | Lido |
|---|---|---|---|---|
| 1 | `src/hooks/business/useQueuesComparison.ts:65-68` | contacts | Traz todos os contatos com fila, sem limite: acima de 1.000 o comparativo de filas fica errado sem aviso | sim |
| 2 | `src/hooks/business/useQueuesComparison.ts:86-90` | messages | `.in('contact_id', contactIds)` com milhares de UUIDs na URL + período sem limite: trunca e pode estourar o tamanho da URL | sim |
| 3 | `src/components/monitoring/hooks/useMonitoringData.ts:146` | messages | Mensagens do período (até 7 dias — `…/hooks/types.ts:3-9`) sem limite. Em 28/11 eram 11.691 mensagens em 7 dias: o gráfico mostra só as 1.000 primeiras | sim |
| 4 | `src/components/monitoring/hooks/useMonitoringData.ts:145` | connection_health_logs | `.limit(2000)` (`…/hooks/types.ts:22`) acima do teto de 1.000: o aviso de "truncado" (`logs.length >= HEALTH_LOGS_LIMIT`) nunca dispara | sim |
| 5 | `src/components/inbox/useGlobalSearchData.ts:158` | contacts | A cada abertura da busca global lê `tags` de **todos** os contatos para montar a lista de etiquetas: 5,8 mil linhas pedidas, 1.000 recebidas | sim |
| 6 | `src/hooks/chat/useForwardMessage.ts:107-110` | contacts | "Encaminhar" carrega todos os contatos por nome: quem está depois do milésimo em ordem alfabética não aparece | sim |
| 7 | `src/components/settings/sla/SLARuleFormDialog.tsx:82` | contacts | Empresas distintas calculadas no navegador a partir de todas as linhas | sim |
| 8 | `src/components/settings/sla/SLARuleFormDialog.tsx:91` | contacts | Idem para cargos | sim |
| 9 | `src/hooks/chat/useMessageStatus.ts:26-31` | messages | Todas as mensagens do agente para o contato, sem limite; cresce com a conversa | sim |
| 10 | `src/hooks/business/useCSAT.ts:58-64` | csat_surveys | `select('*')` do período sem limite | sim |
| 11 | `src/hooks/communication/useCalls.ts:93-97` | calls | `select('*')` por contato sem limite | sim |
| 12 | `src/components/contacts/ContactActivityTimeline.tsx:158-162` | conversation_events | "sem teto" de propósito (comentário `:156-157`); trunca em 1.000 | sim |
| 13 | `src/hooks/reactions/useBatchReactions.ts:244-247` | message_reactions | `select('*')` com `.in('message_id', …)` sem fatiar (a outra leitura, `:146-149`, fatia) | sim |
| 14 | `src/hooks/chat/useGroupsManager.ts:27` | whatsapp_groups | `select('*')` de todos os grupos (hoje ~190) | não |
| 15 | `src/services/realtime.service.ts:131-148` | contacts + messages | Carga da inbox: `select('*')` de 500 contatos (48 colunas + SLA) e `select('*')` de 1.000 mensagens (43 colunas, com `content` e `transcription`) a cada abertura. Tem limite, mas é o maior payload do app e não tem "carregar mais" além dos 500 | sim |

Já tratados corretamente (não são achado): `src/components/reports/useReportsData.ts:54-119` e `src/hooks/security/useAuditLogDashboard.ts:128-140` usam `fetchAllRows` com `.order('id').range()`; `src/hooks/crm/useContactsKpi.ts:84-97` pagina de 1.000 em 1.000.

A conferir (limite pedido acima de 1.000): `src/components/talkx/TalkXCampaignPaused.tsx:169` (`.limit(2000)`), `src/hooks/integrations/useTalkXInsights.ts:70,84` (2.000 e 5.000), `src/components/talkx/report/talkxReportData.ts:26` (20.000), `src/components/talkx/useCampaignEditor.ts:303` (5.000).

## 14.4 N+1 — exemplos lidos

| Onde | Padrão |
|---|---|
| `src/services/contact-bulk.service.ts:97-108` | um `update` por contato ao editar etiquetas em lote |
| `src/hooks/groups/actions.ts:118-129` | um `upsert` por grupo ao sincronizar (~190 grupos = ~190 idas ao banco) |
| `src/services/queue.service.ts:25-34` | um `count` por fila (em paralelo) |
| `src/components/dashboard/GoalsConfigDialog.tsx:145-148`, `src/hooks/business/useBusinessHours.ts:88-89` | um `upsert` por linha (volume pequeno) |
| `supabase/functions/ai-churn-analysis/churn-risk.ts:149-160` | 2 consultas a `messages` por contato analisado |
| `supabase/functions/_shared/evolution-webhook-handlers.ts:601-615` | por contato do evento: 1 `select` (`getContactByPhone`) + 1 `insert`; evento de sincronização de agenda traz centenas |
| `supabase/functions/_shared/evolution-webhook-handlers.ts:207-238`, `:362-375`, `:561-572`, `:626-635` | `update` por contato/chat dentro do webhook |
| `supabase/functions/auto-close-conversations/index.ts:189-195` | uma RPC por conversa parada |
| `supabase/functions/_shared/gmail-helpers.ts:283-284`, `:355-368`, `:384-385` | uma consulta/`upsert` por thread, mensagem e anexo |
| `supabase/functions/connection-health-check/index.ts:1061-1062`, `:1082-1087`, `:1109-1117` | `insert`/`update` por evento em vez de lote |

## 14.5 Banco (snapshot de 25/12)

| Ponto | Medida | Evidência |
|---|---|---|
| Policies com `auth.uid()` sem `(select …)` | **80** (49 `public` + 31 `storage`); em 28/11 eram ~45 | `lints.md:61-140` |
| FK sem índice | **21**; em 28/11 eram 2 (as 2 continuam: `city_whitelist.created_by` em `lints.md:47`, `conversation_tasks.message_id` em `lints.md:51`) | `lints.md:40-60` |
| Índices nunca usados | 40 (67,3 MB). Só os de trigrama somam ~54 MB: `email_messages_body_text_trgm_idx` 17,0 MB, `idx_messages_content_trgm` 13,6 MB, `idx_messages_media_url_trgm` 12,1 MB, `email_attachments_filename_trgm_idx` 11,4 MB | `stats.md:302-345` (janela desde o último reset de estatísticas: data ⛔) |
| `messages`: índice 2,8× o heap | 72,3 MB de índice para 25,6 MB de dado, 25 índices; cada mensagem recebida atualiza todos | `stats.md:20`; `jq` em `snapshot.json` |
| `email_attachments` | maior tabela (138,6 MB, ~71,5 mil linhas), 0 leituras por índice e 1 seq scan no período | `stats.md:19` |
| Limites por role | `anon` 3 s, `authenticated` 8 s, `service_role` 120 s; global 90 s | `roles.md:7-14`; snapshot `README.md:62` |
| Log de consulta lenta | desligado (`log_min_duration_statement = -1`) | `snapshot.json` → `.db.server` |
| Cron | 56 jobs (estático); 8 por minuto: `talkx-scheduler-1min`, `notify-due-reminders`, `dispatch-scheduled-messages`, `outbound-sending-sweeper`, `csat-dispatch-tick`, `promo-tarefas-robos`, `promo-eventos-despachante-1min` e `one-time-vacuum-bloated-tables` (este último a confirmar se ainda existe em produção) | `supabase/migrations/20260909000000_…`, `20260928140100_…`, `20261011133612_…`, `20261113171400_…`, `20261209031000_…`, `20261219150000_…`, `20261219160100_…`, `20260827130500_…` |
| Capacidade | Em 02/10 o banco saturou com 2–3 jobs por minuto (684 falhas `job startup timeout` em 24 h); a decisão de capacidade ficou "pendente de decisão do dono". `max_connections` 60 e `max_worker_processes` 6 seguem iguais; os jobs por minuto passaram para 8 | `docs/ops/runbook-pg-cron-capacidade.md:50,73,123`; `snapshot.json` → `.db.server` |

## 14.6 Gaps de 28/11 — situação hoje

| Gap de 28/11 | Hoje | Evidência |
|---|---|---|
| JS inicial ~294 KB (meta 250) | **aberto** — teto do gate ainda 325; sem medição nova registrada | `performance-budget.json` → `initial-js` |
| `total-assets` saturado (4.240 KB, ~1% de folga) | **aberto, mais apertado** — teto subiu para 4.280 em 11/12; medido 4.267,6 KB em 21/12; folga 12,4 KB (0,29%) | `performance-budget.json` → `total-assets.description` (trecho "CORTE REAL em 2026-12-21") |
| Policies RLS lentas | **piorou** — ~45 → 80 (49 só em `public`) | `lints.md` |
| (do §4) 2 FKs sem índice | **piorou** — 21 | `lints.md:40-60` |

## 14.7 Gaps para 10/10

1. JS inicial acima de 250 KB e sem medição de hoje registrada fora do log do CI.
2. Oito leituras que truncam em silêncio (§14.3, #1–#8) e 183 leituras sem limite sem guarda no CI.
3. N+1 em caminho quente do webhook e em ações em lote.
4. Estáticos de `public/` servidos com `no-store`.
5. Lints de performance do banco em alta (FK sem índice, policies por linha), 67 MB de índices sem uso, índice de `messages` 2,8× o dado.
6. Inbox sem paginação além de 500 contatos e com `select('*')`.
7. Web Vitals sem leitura periódica nem alerta; top queries não auditáveis.
8. Capacidade do banco sem decisão desde outubro, com o dobro de jobs por minuto.

## 14.8 Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Arquivos | Critério de aceite |
|---|---|---|---|---|---|---|
| P1 | Fechar os 8 truncamentos silenciosos | Alto | Médio | Código + Migration | os 8 arquivos de §14.3 #1–#8 | cada leitura passa a usar RPC de agregação, `fetchAllRows` ou busca no servidor; teste com 1.001 linhas prova o total |
| P2 | Guarda de leitura sem limite (catraca) | Alto | Baixo | Código (CI) | novo `scripts/ci/select-sem-limite.unit.mjs` + baseline | baseline nasce em 183 e só pode descer; PR que acrescenta leitura sem limite reprova |
| P3 | Cache dos estáticos de `public/` | Médio | Baixo | Config | `vercel.json` | `/patterns/*`, `/vendor/*`, `/icons/*` respondem `max-age=31536000, immutable`; `vercel-config.unit.mjs` cobre |
| P4 | Migration de índices e policies | Médio | Baixo | Migration (dono aprova) | `supabase/migrations/` | `lints.md` com 0 `fk_without_index` e 0 `policy_auth_fn_not_wrapped` em `public`; par duplicado removido |
| P5 | Podar índices sem uso | Médio | Médio | Migration (dono aprova) | `supabase/migrations/` | cada um dos 40 conferido contra as buscas do app; os de trigrama sem leitura saem; índice de `messages` abaixo de 1,5× o heap |
| P6 | Tirar N+1 do webhook e dos lotes | Médio | Médio | Código | `supabase/functions/_shared/evolution-webhook-handlers.ts`, `src/services/contact-bulk.service.ts`, `src/hooks/groups/actions.ts`, `supabase/functions/ai-churn-analysis/churn-risk.ts` | 1 ida ao banco por lote (upsert em massa ou RPC); teste conta as chamadas |
| P7 | Inbox: colunas explícitas e "carregar mais" | Médio | Médio | Código | `src/services/realtime.service.ts`, `src/components/inbox/VirtualizedRealtimeList.tsx` | sem `select('*')` na carga; conversa nº 501 alcançável por rolagem |
| P8 | Catraca do JS inicial rumo a 250 | Médio | Alto | Código | `vite.config.ts`, `performance-budget.json`, `scripts/ci/bundle-budget.unit.mjs:254` | teto desce a cada rodada (325 → 300 → 275 → 250) sem relaxar |
| P9 | Leitura mensal dos Web Vitals de campo | Baixo | Baixo | Processo + Código | novo workflow agendado; `docs/audits/` | p75 de LCP/INP/CLS comparado com `performance-budget.json` todo mês; issue se passar da meta |
| P10 | Tornar o banco auditável | Médio | Baixo | Config | `scripts/supabase_snapshot/`, grants do `snapshot_reader` | `stats.md` lista as 20 consultas mais caras de todos os roles; `cron.md` lista os jobs |
| P11 | Decidir a capacidade do banco | Alto | Baixo (decisão) | Processo | `docs/ops/runbook-pg-cron-capacidade.md` | decisão registrada: subir compute ou fundir os 8 jobs de 1 min num despachante único |

**P1 — exemplo (etiquetas da busca global).** Em vez de `supabase.from('contacts').select('tags').not('tags','is',null)`:

```sql
create or replace function public.listar_etiquetas_de_contatos()
returns table (tag text) language sql stable security invoker set search_path = public as $$
  select distinct t from public.contacts c, unnest(c.tags) as t
  where c.deleted_at is null order by 1;
$$;
```

**P3 — trecho para `vercel.json`** (depois da regra `/((?!assets/).*)`):

```json
{ "source": "/(patterns|vendor|icons)/(.*)",
  "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }] }
```

(os três caminhos têm nome versionado ou estável: `lamejs-1.2.1.min.js`, `chat-brindes-640.webp`; se um arquivo mudar sem mudar de nome, troque o nome.)

**P4 — forma da migration:**

```sql
create index concurrently if not exists idx_sla_violations_assigned_to on public.sla_violations (assigned_to);
-- … uma linha por FK de lints.md:40-60
alter policy "acesso_usuario_ler_proprio" on public.acesso_usuario using (user_id = (select auth.uid()));
drop index if exists public.idx_dept_invites_code; -- igual a department_invites_code_key
```

**Caminho:** 6,5 → 7,5 com P1, P2, P3, P4 (uma semana); 7,5 → 8,5 com P6, P7, P9, P10, P11; 8,5 → 10 com P5 e P8 e EXPLAIN das top 20.

## 14.9 Nota

**6,5.** A base é boa e tem gate: 171 pontos de lazy loading, listas virtualizadas, mensagens paginadas, padrões sensatos de react-query, canais com limpeza, limite de tempo por role. A nota cai 0,5 porque nenhum gap de 28/11 fechou, dois pioraram (FK sem índice 2 → 21; policies por linha ~45 → 80) e a leitura do código achou 8 telas que mostram número truncado sem avisar. O JS inicial segue ~17% acima da meta do roteiro.

---

# 7. Documentação — nota proposta 6,5 (28/11: 7)

## 7.1 Itens do roteiro

| Item | Estado | Evidência |
|---|---|---|
| README | ❌ falta (desatualizado) | Versões erradas: React 18.3 (`README.md:9,64`; real `^19.3.1` em `package.json:106`), Vite 5 (`README.md:64`; real `^8.4.0` em `package.json:150`), "Evolution API v2.3.7+" (`README.md:69`; real Evolution GO — `docs/agentes/evolution-go.md:9`). Números de outra era: "Edge Functions (20)" (`README.md:124,169`; real 101), "55 Migrations" (`README.md:175`; real 1.309), "181+ políticas RLS" (`README.md:236,292`; snapshot 630), "~72 arquivos de teste" (`README.md:323`; real 2.841). Setup: clone de `adm01-debug/zapp-web.git` (`README.md:82`; repo é `Zapp_Web_V2` — `AGENTS.md:60`), variáveis "obrigatórias" que o app não lê (`README.md:98-100`; `.env.example:13-14`; URL fixa em `src/config/supabase.ts:3`), `bun test` (`README.md:310`; o script é `vitest run` — `package.json:21`). Deploy de edges "manual" (`README.md:332`; é automático no push — `.github/workflows/deploy-functions.yml:34-43`). Links relativos: 12, 0 quebrados |
| Doc de API (OpenAPI) | ⚠️ parcial | OpenAPI 3.1 só da API de mensageria externa (`docs/integracoes/zapp-messaging-api.yaml`, 3 rotas). `docs/architecture/edge-functions.md:3` se declara "DESATUALIZADO — 42 das 74 funções" (hoje 101). Fontes vivas: `ESTADO.md` (quem chama cada edge, 101, com guarda `scripts/ci/docs-estado-registry-convention.unit.mjs`) e o contexto gerado `codigo/edge-functions.json` (métodos, tabelas, env, chamadores por edge). Contrato de erro em `docs/contracts.md`. Falta entrada/saída por edge |
| ADRs | ⚠️ parcial | Duas séries com os mesmos números: `docs/decisions/` (ADR-001…007, com ADR-003 em dobro) e `docs/adr/` (ADR-001…011, com ADR-007 em três arquivos e ADR-009 em três). Índice `docs/adr/README.md:18-29` lista 10 e omite `ADR-007-MULTIPLIX`, os três ADR-009 e o ADR-010. Último ADR: 20/10/2026 (`docs/decisions/ADR-007-talk-me-decisoes-de-produto.md`). Sem ADR: saída do Bitrix (21/12), barramento de eventos/outbox (dez), vendorização do promo-tarefas (19/12), fim dos previews (21/12), troca de team da Vercel. ADR-006 consta "Proposed" e já está em produção (`supabase/config.toml:41`) |
| Comentários no código complexo | ✅ ok | 7 arquivos críticos amostrados: 11% a 23% de linhas de comentário, explicando o porquê com id do achado (ex.: `supabase/functions/_shared/evolution-webhook-msg-handlers.ts:110-128`). `connection-health-check/index.ts` 21%, `message-delivery/index.ts` 16%, `useMessages.ts` 19%, `useSupabaseRealtime.ts` 11% |
| Schema / ER | ⚠️ parcial | `relationships.md` do snapshot é só a tabela de FKs; o README do snapshot promete "diagrama ER (Mermaid)" que não existe no arquivo (`grep -i mermaid relationships.md` = 0). `supabase/schema-catalog.json` (`generated_at: 2026-12-22`) e `docs/DB-INVENTORY.md` (274 linhas de tabela, guarda `scripts/ci/db-inventory-doc.unit.mjs`) cobrem o resto |
| Runbook operacional | ⚠️ parcial | 15 em `docs/runbooks/` + 1 em `docs/ops/`. Os de base estão velhos: `docs/INCIDENT-RUNBOOK.md:4` (11/04/2026) manda chamar `/instance/fetchInstances` (`:102`, rota da v2; na GO é `/instance/all` — `docs/runbooks/evolution-go.md:55,71`), aponta `vercel.com/juca1/zapp_web_v2` (`:335`; o projeto está em outro team — `docs/agentes/vercel-deploy.md:8`) e tem 2 links quebrados (`./ZAPP-ESPECIFICACAO-TECNICA-COMPLETA-V2.md`, `./API-REFERENCE-COMPLETA.md`). `docs/runbooks/slo.md:29,70` diz que o `db-live-guard` roda todo dia; roda só segunda (`.github/workflows/db-live-guard.yml:19-21`). Nenhum runbook cita banco desativado; a Evolution v2 aparece como legado declarado |
| Onboarding | ⚠️ parcial | Para agente: bom — `AGENTS.md` (120 linhas), 7 arquivos em `docs/agentes/`, contexto gerado com índice único (`00-INDEX.md`). Para pessoa: `README.md` e `CONTRIBUTING.md` levam ao erro (abaixo). `inventario/estado/banco.json`, que `AGENTS.md:112` manda ler antes de buscar, é de 09/11 (`medido_em`), com 210 tabelas e 27 jobs; o snapshot de hoje tem 271 tabelas |
| CHANGELOG | ❌ falta | Continua em `[Unreleased]` (`CHANGELOG.md:8`); última entrada datada de 08/10 (`:33`); cita `.nvmrc (v20 LTS)` (`:16`; hoje `24`) e migration de abril "Pending application" (`:39`). `package.json:4` em `0.2.0`, sem tags. Sem notas de versão |
| Doc de integrações | ⚠️ parcial | Evolution: referência v2 marcada como histórica (`docs/EVOLUTION_API_REFERENCE.md:3-8`) + `docs/migration/GO_GAPS.md` + `docs/agentes/evolution-go.md`. Catálogo: `docs/catalogo/` (15 arquivos). CRM: `docs/runbooks/CRM_INTEGRATION_ROLLOUT.md`, `docs/crm-integration/`. Eventos: `docs/integracoes/` (6 arquivos). Telefonia: `docs/telefonia/`. **Sem documento próprio:** ElevenLabs e Gmail (só menções) |
| Dicionário de dados | ⚠️ parcial | COMMENT em 243 de 271 tabelas de `public` (89,7%); em 201 de 3.031 colunas (6,6%); em 239 de 730 funções (32,7%). 28 tabelas sem descrição (ex.: `acesso_papeis`, `automation_executions`, `external_message_log`, `knowledge_base_chunks`, `regras_tarefa`) |

## 7.2 Métricas medidas

| Métrica | Valor | Comando |
|---|---|---|
| `.md` versionados | **4.063** | `git ls-files '*.md' \| wc -l` |
| Por pasta | `analise-prs` 1.257 · `docs/pendencias` 1.108 · `docs/_arquivo` 593 · `docs/contexto` 265 · `docs/audits` 202 · `docs/reconciliation` 135 · raiz 16 | `git ls-files '*.md' \| awk -F/ …` |
| Tamanho | `docs/` 256 MB (`_arquivo` 81 MB, `reconciliation` 71 MB, `contexto` 42 MB, `audits` 16 MB); `analise-prs/` 45 MB; maior arquivo: `docs/_arquivo/docs/consolidacao/_levantamento/B-arquivos.tsv` com 61 MB | `du -sh`, `find docs -size +500k` |
| Raiz | 16 `.md`; `UX-NAVEGACAO-AUDITORIA-261206.md` com 766 KB e 6.991 linhas | `ls -la *.md`, `wc -l` |
| Links relativos conferidos | 55 em 13 documentos; 4 quebrados (`docs/README.md:51,52`; 2 em `docs/INCIDENT-RUNBOOK.md`) | `python3 -I /tmp/audit-f/links.py …` |
| Citações `arquivo:linha` do inventário de Realtime | 47; **26 não caem mais na linha do canal** (janela de ±3 linhas) e 1 aponta arquivo que não existe (`src/hooks/tasks/useMyWorkItems.ts`) | `python3 -I /tmp/audit-f/rtdoc.py` |
| COMMENT no banco | tabelas 243/271 · colunas 201/3.031 · funções 239/730 | `jq` em `snapshot.json` (`.db.tables`, `.db.columns`, `.db.functions`) |
| Edges com `index.ts` | 101 (igual a `ESTADO.md` e ao manifesto) | `ls supabase/functions/*/index.ts \| wc -l` |
| `.env.example` × variáveis declaradas | 7 de 53 variáveis de edge presentes; 4 `VITE_*` lidas em `src/` ausentes | laço `jq -r '.declared[]' scripts/ci/edge-env-baseline.json` + `grep` no `.env.example`; `rg -o 'import\.meta\.env\.(VITE_…)'` |

## 7.3 Documentos que se contradizem

| A | B | Ponto |
|---|---|---|
| `CONTRIBUTING.md:35-36` (branch `dia/AAAA-MM-DD`; "o agente … nunca mergeia por conta própria") | `AGENTS.md:65,69` (branch `claude/<tipo>-<slug>-<AAMMDD-HHMM>`; "Mergeie sem aprovação … PR sua pronta") | fluxo de branch e merge |
| `CONTRIBUTING.md:58-69` (6 checks obrigatórios) | `scripts/ci/github-settings-baseline.json` → `branch_protection_main.required_status_checks` (4: CI Gate, Build, TypeCheck, Replay das migrations) | checks obrigatórios |
| `CONTRIBUTING.md:53` ("testes unitários (node:test)") e `:25` (React 18) | `package.json:21` (`vitest run`) e `:106` (React 19) | stack e comandos |
| `CONTRIBUTING.md:13,34,115`, `.env.example:16`, `docs/DEPLOYMENT.md:29` ("seção 0 do CLAUDE.md") | `CLAUDE.md` tem só `@AGENTS.md`; `AGENTS.md` não tem seção 0 | referência que não existe mais |
| `docs/DEPLOYMENT.md:25` (preview por PR) | `scripts/vercel/ignore-build.sh:6-13` (desde 21/12 só a `main` monta) | ambientes |
| `docs/DEPLOYMENT.md:26,36,42,51` (porta 5173, Node 20+, repo privado, team `juca1`) | `vite.config.ts:13` (8080), `package.json:157` (Node ≥ 24), `AGENTS.md:60` (público), `docs/agentes/vercel-deploy.md:8` (team `tipromos-projects`) | fatos básicos |
| `AGENTS.md:99` e o próprio cabeçalho `.github/workflows/contexto.yml:2,11` ("a cada 10 min") | `.github/workflows/contexto.yml:45` (`cron: '3 * * * *'` = de hora em hora) | cadência do contexto |
| `.gitignore:138-139` ("gerado … na branch contexto (nunca em main)") | `git ls-files docs/contexto \| wc -l` = 1.945 arquivos versionados neste checkout, snapshot de 21/12 (`docs/contexto/supabase/manifest.json`) | onde mora o contexto |
| `.github/dependabot.yml:87-88` ("roda `go test ./...` no job Lint & TypeCheck do ci.yml") | `grep -rn "go test" .github/workflows scripts` = 0 | o teste do proxy não roda no CI |
| `docs/runbooks/preview-egress-proxy.md` ("Acionar o workflow manual `deploy-functions.yml`"; `golang:1.24-alpine`) | deploy automático no push; `infrastructure/preview-egress-proxy/Dockerfile:1` (`golang:1.27-alpine`) | procedimento |
| `docs/DB-INVENTORY.md:3-4` (catálogo "`generated_at`: 2026-11-14") | `supabase/schema-catalog.json` → `generated_at: 2026-12-22` | data da fonte |
| `docs/security/secret-surface-inventory.md:135-136,159` (F-01/F-02 pendentes, etapa "IN_PROGRESS") | valores já trocados por marcador em `docs/TROUBLESHOOTING.md:74,91` e `docs/EVOLUTION_WEBHOOKS_DOCUMENTATION.md:75` | estado do achado (rotação: ⛔) |

`docs/PRONTO_PRODUCAO.md` × `ESTADO.md`: **não se contradizem** — tratam de coisas diferentes (fluxos em produção × quem chama cada edge). `docs/PRONTO_PRODUCAO.md:44-60` foi reverificado em 18/12 e corrige o levantamento de 02/12; a tabela antiga ainda marca "QUEBRADO" nos fluxos 5 e 8 logo abaixo (`:82,85`), o que confunde quem lê só a tabela. `ESTADO.md` tem base em `dia/2026-12-21` e guarda de CI.

`docs/_arquivo/HANDOFF_MISSION_10-10.md` ("Score atual: 10/10", jun/2026) traz aviso de documento histórico no topo (`:3-8`): está rotulado.

## 7.4 Existe índice do que é vivo × histórico?

Em parte. `AGENTS.md:3` diz que as regras do dono "vencem `docs/` (histórico)" e `docs/agentes/mapa-repo.md:14,29-30` classifica `docs/`, `docs/_arquivo/`, `analise-prs/` e `qa/` como contexto, não fonte de verdade. Falta o inverso: uma lista curta do que **é** vivo dentro de `docs/` (runbooks, `PRONTO_PRODUCAO.md`, `DB-INVENTORY.md`, ADRs). O índice oficial `docs/README.md` é de 08/10 (`:97`), tem 2 links quebrados (`:51,52`), não cita `docs/agentes/`, `docs/adr/`, `docs/contexto/` e fecha com métricas de outra era (`:87-93`: 608 arquivos, 20 edges, 56 tabelas). `docs/pendencias/` (1.108 arquivos), `docs/audits/` e `docs/_arquivo/` não têm README.

A guarda do inventário de Realtime não segura: `scripts/docs/verificar-docs-realtime.unit.mjs` aceita saída 0 **ou 1** ("exit code e 0 (ok) ou 1 (erros de doc)"), então o CI passa com o documento errado.

## 7.5 Gaps de 28/11 — situação hoje

| Gap de 28/11 | Hoje | Evidência |
|---|---|---|
| `docs/PRONTO_PRODUCAO.md` desatualizado (01/11) | **fechado** — levantamentos de 02/12 e 18/12 com prova | `docs/PRONTO_PRODUCAO.md:9,44` |
| 3.989 `.md` (1.093 em `docs/pendencias`) | **aberto, maior** — 4.063 (1.108) | `git ls-files` |
| `CHANGELOG.md` parado em `[Unreleased]` | **aberto** | `CHANGELOG.md:8` |

## 7.6 Gaps para 10/10

1. README, `docs/README.md`, `CONTRIBUTING.md` e `docs/DEPLOYMENT.md` descrevem um sistema que não existe mais.
2. Sem contrato de entrada/saída das edges (OpenAPI em 1 de 101).
3. ADRs com numeração repetida, índice incompleto e nenhuma decisão registrada desde 20/10.
4. Runbooks de incidente e de backup de abril, com comando que não funciona na Evolution GO.
5. Dicionário de dados só no nível de tabela (colunas 6,6%); sem diagrama ER.
6. CHANGELOG sem uso; sem notas de versão.
7. 4 mil `.md` e 256 MB em `docs/` sem mapa do que é vivo; guardas de documentação que não reprovam.
8. Integrações ElevenLabs e Gmail sem documento.

## 7.7 Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Arquivos | Critério de aceite |
|---|---|---|---|---|---|---|
| D1 | Reescrever o README a partir dos fatos | Alto | Baixo | Documentação + Código (CI) | `README.md`; novo `scripts/ci/readme-fatos.unit.mjs` | versões lidas de `package.json`; contagens de edges/migrations conferidas pelo teste; setup igual ao de `AGENTS.md:107-111` |
| D2 | Alinhar `CONTRIBUTING.md` e `docs/DEPLOYMENT.md` ao `AGENTS.md` | Alto | Baixo | Documentação | os dois arquivos; `.env.example:16` | nenhuma linha contradiz `AGENTS.md`; some a "seção 0 do CLAUDE.md" |
| D3 | Mapa do que é vivo | Alto | Baixo | Documentação | `docs/README.md`; README em `docs/pendencias/`, `docs/audits/`, `docs/_arquivo/` | `docs/README.md` lista só documentos vivos, com dono e data; 0 link quebrado |
| D4 | Verificador de links e de citações no CI, reprovando | Médio | Baixo | Código (CI) | `scripts/docs/verificar-docs-realtime.unit.mjs`; novo verificador de links | o teste exige saída 0; link relativo quebrado em doc vivo reprova a PR |
| D5 | Regenerar o inventário de Realtime | Médio | Baixo | Documentação | `docs/REALTIME-CHANNELS-INVENTORY.md` | 47/47 citações na linha certa; nenhuma aponta arquivo inexistente |
| D6 | Unificar e renumerar os ADRs | Médio | Baixo | Documentação | `docs/adr/`, `docs/decisions/` | uma pasta, número único por ADR, índice completo; ADRs novos para Bitrix, eventos/outbox, promo-tarefas, fim dos previews, Vercel |
| D7 | Atualizar runbook de incidente e de backup | Alto | Médio | Documentação | `docs/INCIDENT-RUNBOOK.md`, `docs/BACKUP-RECOVERY-STRATEGY.md`, `docs/runbooks/slo.md` | comandos testados contra a Evolution GO; `pg_dump` com a senha do banco (não a service role — `docs/BACKUP-RECOVERY-STRATEGY.md:60,179`); cadências iguais às dos workflows |
| D8 | Gerar a referência das edges | Médio | Médio | Código + Documentação | `docs/architecture/edge-functions.md` gerado de `codigo/edge-functions.json`; OpenAPI das edges públicas | 101/101 listadas com método, autenticação e chamador; schemas Zod exportados para as 22 públicas |
| D9 | Dicionário de dados | Médio | Médio | Migration + Código | migration de `COMMENT ON`; `scripts/supabase_snapshot/` | 271/271 tabelas e as colunas de `contacts`, `messages`, `whatsapp_connections`, `profiles` comentadas; `relationships.md` com bloco Mermaid |
| D10 | Notas de versão automáticas | Baixo | Baixo | Código (CI) | `CHANGELOG.md`; workflow semanal | toda segunda o arquivo ganha a seção da semana a partir dos títulos das PRs mergeadas |
| D11 | Tirar o histórico pesado da `main` | Médio | Médio | Processo (destrutivo — dono aprova) | `docs/_arquivo/`, `docs/reconciliation/`, `analise-prs/`, `docs/pendencias/`, relatórios da raiz | histórico em branch/tag de arquivo; `main` sem os ~200 MB; guardas de CI que leem esses arquivos ajustadas na mesma PR |
| D12 | Corrigir `inventario/estado/` | Médio | Baixo | Código (CI) | `.github/workflows/inventario-estado-semanal.yml`, `AGENTS.md:112` | `medido_em` com menos de 8 dias, ou `AGENTS.md` passa a apontar só o contexto gerado |
| D13 | Documentos de ElevenLabs e Gmail | Baixo | Baixo | Documentação | `docs/integracoes/elevenlabs.md`, `docs/integracoes/gmail.md` | edges, segredos (só nomes), limites e como desligar cada integração |

**Caminho:** 6,5 → 7,5 com D1, D2, D3, D4, D5 (dois dias); 7,5 → 8,5 com D6, D7, D8, D12; 8,5 → 10 com D9, D10, D11, D13.

## 7.8 Nota

**6,5.** O que serve aos agentes é forte e mantido: `AGENTS.md`, `docs/agentes/`, contexto gerado das três fontes, `ESTADO.md` e `DB-INVENTORY.md` com guarda de CI, comentários que explicam o porquê. O gap principal de 28/11 (`PRONTO_PRODUCAO.md`) fechou. A nota cai 0,5 porque as portas de entrada (README, índice de `docs/`, CONTRIBUTING, DEPLOYMENT, runbook de incidente e de backup) estão erradas em fatos básicos e contradizem o `AGENTS.md`, 26 das 47 citações do inventário de Realtime derivaram e a guarda dele não reprova.

---

# 8. Infraestrutura / DevOps — nota proposta 5 (28/11: 6)

## 8.1 Itens do roteiro

| Item | Estado | Evidência |
|---|---|---|
| IaC | ❌ falta | Nenhum terraform/pulumi (`find` por `*.tf`, `Pulumi*` = 0). `supabase/config.toml` (148 linhas) cobre só `project_id` e `verify_jwt` de 27 funções (22 `false`, 5 `true`); sem seções `[auth]`, `[api]`, `[db]`, `[storage]`. `vercel.json` versiona headers e rewrites. O resto é "IaC por guarda": `scripts/ci/github-settings-baseline.json` (`medido_em: 2026-11-24`; proteção de branch declarada como não verificável pelo token — `nao_verificavel_automaticamente`), `scripts/ci/vercel-env-baseline.json`, `scripts/ci/edge-env-baseline.json`, `supabase/deployment-manifest.json` (101 edges com hash). A VPS da Evolution GO não tem compose versionado no repo |
| Ambientes isolados | ❌ falta | Só produção. Sem staging (`docs/DEPLOYMENT.md:28`). Previews desligados desde 21/12 (`scripts/vercel/ignore-build.sh:6-13`). A URL do banco é fixa no código (`src/config/supabase.ts:3`) e todo build aponta para produção (`:30` — `env.PROD` anula o banco local); dev server sem `VITE_ZAPP_LOCAL_SUPABASE_*` também (`AGENTS.md:82-83`). Isolamento existe só para teste: Postgres descartável (`docs/runbooks/recriar-banco-local.md`) e pilha E2E com imagens fixadas (`scripts/e2e-isolated/README.md`, `images.lock.json`). Branching do Supabase: nenhuma menção |
| Gestão de segredos | ⚠️ parcial | Runbooks de rotação (`docs/runbooks/secret-rotation.md`, `cron-secret-rotation.md`, `evolution-go.md:8-48`) e inventário de superfícies (`docs/security/secret-surface-inventory.md`, 30/08). **Sem registro de última rotação nem calendário** — só a pergunta do checklist (`docs/runbooks/secret-rotation.md:175-184`). Em 15/10 havia 14 segredos no nível do repositório, incluindo `SUPABASE_SERVICE_ROLE_KEY`, `DESTINO_URL` e `SUPABASE_ACCESS_TOKEN`, e os environments estavam vazios (`docs/runbooks/migracao-segredos-environments.md:30-43`); a migração depende do dono (`:6-9`). Environments com revisor: `producao-ddl`, `db-ledger-evidence` (`docs/agentes/github-ci.md:39`). **Segredos de servidor nas env vars da Vercel** (7 no alvo `preview`, medidos em 14/11): `PENDENCIAS.md:203-232`; a remoção ainda consta pendente em `docs/agentes/vercel-deploy.md:54`. `.env.example` só tem marcadores, mas **não é completo**: das 53 variáveis de edge declaradas em `scripts/ci/edge-env-baseline.json`, 46 não aparecem nele (ex.: `CRON_SECRET`, `RESEND_API_KEY`, `EVOLUTION_WEBHOOK_SECRET`, `PREVIEW_EGRESS_SHARED_SECRET`, `PROMO_EVENTOS_WEBHOOK_SECRETS`), e 4 `VITE_*` lidas pelo app também não (`VITE_APP_VERSION`, `VITE_SEARCHBOX_MONTHLY_SESSION_LIMIT`, `VITE_A11Y_AUDIT_CONTINUO`, `VITE_RADAR_MOCK`); em troca lista `VITE_SENTRY_DSN` (`.env.example:45`), proibida no baseline da Vercel. `.env.production` versionado só com `VITE_*` públicos |
| DNS / SSL | ❌ falta | A V2 não tem domínio próprio: atende só em `zapp-web-v2.vercel.app`; `zappweb.app.br` serve a V3 (`AGENTS.md:91`; `docs/agentes/vercel-deploy.md:9-10`; `scripts/vercel/verify-release-targets.mjs:14,20`). SSL é o da plataforma. Pendências de domínio em `docs/agentes/vercel-deploy.md:53,56` |
| CDN | ⚠️ parcial | CDN da Vercel (região `iad1` — `docs/agentes/vercel-deploy.md:12`); `/assets/*` imutável (`vercel.json:16-19`); estáticos de `public/` com `no-store` (`vercel.json:22-25`, ver §14) |
| Sizing / auto-scaling | ⚠️ parcial | `max_connections` 60, `shared_buffers` 32768 páginas (256 MB), `max_worker_processes` 6, `work_mem` 3,5 MB (`snapshot.json` → `.db.server`); plano e compute ⛔. Saturação registrada em 02/10 e decisão de capacidade pendente (`docs/ops/runbook-pg-cron-capacidade.md:73,123`); desde então os jobs por minuto foram de 2–3 para 8 (§14.5). Front em team **Hobby** da Vercel (`docs/agentes/vercel-deploy.md:8`) |
| DR documentado e testado | ❌ falta | `docs/BACKUP-RECOVERY-STRATEGY.md` existe, é de 11/04/2026 (`:4`), descreve 3 buckets e 20 funções (`:20-21`), promete "failover para região secundária" que não existe (`:223`) e tem o checklist com **0 de 7 itens marcados** (`:315-321`), incluindo ligar PITR e testar restore. RTO por cenário (`:219-225`); RPO do arranjo real (backup diário = até 24 h) não está escrito. Reverificação de 05/12: nada de backup, drill ou restore no repo (`docs/audits/backlog-reverificado-2026-12-05.md:1266-1271`). Hoje: nenhum workflow de backup (`ls .github/workflows` — 26 arquivos, nenhum de backup/restore) |
| Health checks | ⚠️ parcial | Edge `health` (banco) e `status`, fechadas por segredo ou JWT de admin (`supabase/functions/health/index.ts:1-12`). `connection-health-check` a cada 5 min. Checagem externa do front de hora em hora (`.github/workflows/front-release-targets.yml:12-13`) com aviso de falha (`notifica-falha-main.yml`). Sem monitor de 1 min (`docs/runbooks/slo.md:6-9`); sem checagem externa da VPS da Evolution |
| Imagens base sem CVE | ⚠️ parcial | `infrastructure/preview-egress-proxy/Dockerfile:1,7,9`: build e runtime fixados por digest, `distroless … :nonroot`, `USER nonroot`. Dependabot cobre `docker` e `gomod` do diretório (`.github/dependabot.yml:93,111-112`). **Sem scan de imagem e sem teste do proxy no CI** (`grep -rn -E "go test\|trivy\|grype\|docker build" .github/workflows` = 0). Go divergente: Dockerfile 1.27, `go.mod` 1.24.0, `.github/toolchain.json` 1.24.x. Imagem da Evolution GO na VPS: ⛔ |
| Segmentação de rede (DB não público) | ⛔ não auditável | `project-config.md:3`. Em 28/11: "Restrição de rede do banco não configurada" e SSL obrigatório (`docs/audits/AUDITORIA_TECNICA_20_DIMENSOES_2026-11-28.md:50,56`). Nenhuma evidência no repo de mudança |
| Backup off-site | ❌ falta | Nenhum script ou workflow de `pg_dump`; o script semanal do documento é só exemplo (`docs/BACKUP-RECOVERY-STRATEGY.md:75-114`). Storage/mídia: só o exemplo de listar arquivos (`:128-158`). Evolution GO: existe o contêiner `…-pg-backup-1` (`docs/runbooks/evolution-go.md:62,67-68`), sem documento dizendo para onde o backup vai nem como restaurar |

## 8.2 Front em produção na Vercel — registro do repo (estado atual é de outra frente)

`docs/agentes/vercel-deploy.md` registra, em ordem:

| Data | Fato | Linha |
|---|---|---|
| 08/12 | Team com fatura em atraso: `vercel deploy --prod` falha; merge em `main` não gera deploy | `:42-49` |
| 09/12 | Projeto "preso" no team `tipromos-projects` (plano Hobby), com transferência pendente | `:8` |
| 14/12 | Alias de produção responde **HTTP 503** `DEPLOYMENT_PAUSED` | `:58-84` |
| 20/12 | Build do projeto no Hobby limitado ("retry in 24 hours"); o alias continua 503; "merge em `main` **não** está colocando front no ar" | `:86-119` |
| 21/12 | Previews desligados para poupar minutos de build | `scripts/vercel/ignore-build.sh:6-8` |

Leitura: de 08/12 a pelo menos 20/12 o front oficial ficou sem receber deploy e, em parte do período, fora do ar, por motivo de conta (fatura, pausa, limite do plano) — não de código. A saída depende de ação do dono no painel; "não há token Vercel nas credenciais do projeto" (`:82,116`).

## 8.3 `infrastructure/preview-egress-proxy/`

Serve à edge `fetch-link-preview`: resolve o DNS uma vez e abre o socket no IP validado, para a prévia de link não alcançar rede interna (`docs/runbooks/preview-egress-proxy.md`, seção "Objetivo"). Roda na VPS, atrás do Traefik, ouvindo só em `127.0.0.1:18080` (`docker-compose.yml:8-12`). Segredo por variável obrigatória (`docker-compose.yml:7`). Faltam no compose: `healthcheck` (o binário tem `/healthz` — `main.go:301`), `read_only`, `cap_drop`, limite de memória. Se está implantado: ⛔.

## 8.4 Evolution GO na VPS

Documentado: onde fica, contêineres, instância, autenticação (`docs/agentes/evolution-go.md:7-16`); rotação de chave, reinício e checklist (`docs/runbooks/evolution-go.md`); recuperação de sessão órfã feita pela própria edge (`docs/agentes/evolution-go.md:22-38`). Não documentado: como a pilha foi provisionada (compose/versão da imagem), como se atualiza, destino e teste do backup do Postgres dela, o que fazer se a VPS for perdida (o pareamento do WhatsApp precisa ser refeito), monitor de disco/memória. É ponto único de falha do canal.

## 8.5 Gaps de 28/11 — situação hoje

| Gap de 28/11 | Hoje | Evidência |
|---|---|---|
| Sem IaC para Supabase/Vercel/VPS | **aberto** | `supabase/config.toml`; ausência de `*.tf` |
| Sem staging de banco | **aberto; piorou** — os previews também saíram | `scripts/vercel/ignore-build.sh:6-13` |
| Backup só diário, PITR desligado | **aberto em 05/12**; hoje ⛔ | `docs/audits/backlog-reverificado-2026-12-05.md:1266-1271` |
| DR sem restore testado | **aberto** | `docs/BACKUP-RECOVERY-STRATEGY.md:315-321` |
| (do §4) Restrição de rede do banco não configurada | ⛔ | `project-config.md:3` |

## 8.6 Gaps para 10/10

1. Front de produção em plano Hobby, sem domínio próprio, com histórico de 12+ dias sem deploy por motivo de conta.
2. Sem PITR, sem backup fora da plataforma, sem restore testado, sem backup de mídia; RPO real (24 h) não escrito.
3. Segredos de servidor nas env vars da Vercel (pendente desde 14/11) e 14 segredos no nível do repositório; sem registro de rotação.
4. Um ambiente só: toda mudança de front e de banco estreia em produção.
5. Configuração do Supabase (auth, API, rede) e da VPS fora do versionamento.
6. Capacidade do banco sem decisão; snapshot cego para cron, config do projeto, storage e auth.
7. Código de infraestrutura (proxy em Go) sem teste nem scan no CI.
8. Evolution GO: ponto único, sem plano de perda da VPS.

## 8.7 Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Arquivos | Critério de aceite |
|---|---|---|---|---|---|---|
| I1 | Tirar o front do plano Hobby e dar domínio à V2 | Alto | Baixo (dono) | Config + Processo | painel da Vercel; `docs/agentes/vercel-deploy.md`; `supabase/functions/_shared/cors-origins.ts:14-20` | projeto em team pago; `version.json` responde 200 com `buildId` = SHA da `main`; domínio próprio no ar e em `ALLOWED_ORIGINS` |
| I2 | Remover e rotacionar os segredos de servidor da Vercel | Alto | Baixo (dono) | Config | painel da Vercel; `PENDENCIAS.md:203-232` | `vercel-env-baseline.unit.mjs` sem variável proibida; service role, JWT secret e senha do Postgres rotacionados e datados |
| I3 | Backup de verdade: PITR ou dump diário fora da plataforma | Alto | Médio | Config + Código (CI) | novo `.github/workflows/backup-banco.yml`; `docs/BACKUP-RECOVERY-STRATEGY.md` | RPO escrito e cumprido (PITR ligado, ou dump cifrado diário em bucket externo com retenção de 30 dias); mídia incluída |
| I4 | Ensaio de restore trimestral | Alto | Médio | Processo + Código | `scripts/db-audit/replay-local.sh` como base; novo `docs/runbooks/restore-drill.md` | dump restaurado em Postgres descartável, contagens conferidas, tempo medido (RTO real) e ata no repo |
| I5 | Segredos nos environments + livro de rotação | Alto | Baixo (dono) | Config + Documentação | `docs/runbooks/migracao-segredos-environments.md`; novo `docs/security/rotacoes.md` | 0 segredo de produção no nível do repo; cada segredo com data da última rotação e próxima prevista; issue rotativa (`scripts/ci/issue-rotativa.mjs`) cobra o prazo |
| I6 | Ambiente de homologação | Alto | Alto | Config + Código | segundo projeto Supabase (ou branching); `src/config/supabase.ts`; `scripts/vercel/ignore-build.sh` | previews voltam, apontando para homologação por variável validada no build; produção continua fixa |
| I7 | Versionar a configuração do Supabase | Médio | Médio | Config + Código (CI) | `supabase/config.toml` (`[auth]`, `[api]`, `[db]`); novo guard de diferença | senha mínima, sessão, `max_rows`, schemas expostos e SSL no arquivo; guard reprova quando produção diverge |
| I8 | Abrir os olhos do snapshot | Médio | Baixo | Config | `scripts/supabase_snapshot/`; segredo de leitura da Management API; grants do `snapshot_reader` | `project-config.md`, `cron.md`, `storage.md`, `auth.md` preenchidos; `errors.md` vazio |
| I9 | CI do proxy de saída | Médio | Baixo | Código (CI) | `.github/workflows/ci.yml`; `infrastructure/preview-egress-proxy/` | job roda `go vet`, `go test ./...`, `docker build` e scan da imagem; Go igual nos três lugares |
| I10 | Endurecer o compose do proxy | Baixo | Baixo | Config | `infrastructure/preview-egress-proxy/docker-compose.yml` | `healthcheck` em `/healthz`, `read_only: true`, `cap_drop: [ALL]`, `mem_limit` |
| I11 | Runbook e versionamento da Evolution GO | Alto | Médio | Documentação + Config | novo `infrastructure/evolution-go/docker-compose.yml` (sem segredo); `docs/runbooks/evolution-go.md` | imagem com versão fixa; destino e teste do backup escritos; passo a passo de perda da VPS; checagem externa de saúde |
| I12 | Decidir a capacidade do banco e restringir a rede | Alto | Baixo (dono) | Config | painel do Supabase; `docs/ops/runbook-pg-cron-capacidade.md` | compute decidido e registrado; restrição de rede ligada com a lista de IPs do CI e da VPS |
| I13 | Monitor externo de 1 minuto | Médio | Baixo | Config | serviço de uptime; `docs/runbooks/slo.md` | front, REST do Supabase e Evolution GO checados a cada minuto, com alerta para o dono |
| I14 | `.env.example` gerado do baseline | Baixo | Baixo | Código (CI) | `.env.example`; `scripts/ci/check-edge-envs.mjs` | toda variável de `edge-env-baseline.json` e toda `VITE_*` lida em `src/` aparece no arquivo; guard reprova a falta |

**I10 — trecho:**

```yaml
    healthcheck:
      test: ["CMD", "/preview-egress-proxy", "-healthcheck"]   # flag a implementar no main.go (GET local em /healthz)
      interval: 30s
      timeout: 3s
      retries: 3
    read_only: true
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    mem_limit: 128m
```

(a imagem distroless não tem shell nem `curl`; por isso a sonda precisa ser uma flag nova do próprio binário — hoje ela não existe — ou a checagem do Traefik em `/healthz`, que já responde em `infrastructure/preview-egress-proxy/main.go:301`.)

**I3 — esqueleto do workflow** (segredos só em environment protegido; nada impresso):

```yaml
on:
  schedule: [{ cron: '37 5 * * *' }]
jobs:
  dump:
    environment: backup-banco
    steps:
      - run: pg_dump "$BACKUP_DB_URL" -Fc --no-owner | age -r "$BACKUP_AGE_RECIPIENT" > "zapp-$(date +%F).dump.age"
      - run: aws s3 cp "zapp-$(date +%F).dump.age" "s3://$BACKUP_BUCKET/zapp/" --endpoint-url "$BACKUP_S3_ENDPOINT"
```

**Caminho:** 5 → 6,5 com I1, I2, I3, I5 (ações do dono + um workflow); 6,5 → 8 com I4, I8, I9, I11, I12, I13; 8 → 10 com I6 e I7 e dois ensaios de restore registrados.

## 8.8 Nota

**5.** Há disciplina no que o repositório controla: manifesto de 101 edges com hash, environments com revisor para DDL, guardas diárias de configuração, imagem do proxy fixada por digest e sem root, pilha E2E isolada. A nota cai 1 ponto porque nenhum gap de 28/11 fechou (PITR, restore testado, staging, IaC) e dezembro mostrou a parte frágil: o front oficial ficou 12+ dias sem deploy e chegou a responder 503 por fatura, pausa e limite de um plano Hobby; os previews foram desligados; segredos de servidor seguem listados como pendentes nas env vars da Vercel. Se a frente que confere a Vercel ao vivo achar o alias saudável em team pago e os segredos removidos, a nota sobe para 5,5.

---

## Apêndice — scripts usados (todos em `/tmp/audit-f/`, fora do repositório)

| Script | O que mede |
|---|---|
| `rgx.sh` | `rg` com as exclusões de produto (testes, `src/vendor/`, `types.ts`) |
| `sbq.py` | percorre cada cadeia `.from('tabela').método()…` e classifica leitura × limite |
| `unb2.py` | reclassifica as leituras sem limite olhando 28 linhas de contexto (paginador, `.range`, `.limit`) |
| `nplus1.py` | laços `for`/`while`/`.map(async` com `await <cliente>.from/.rpc/.functions/.storage` dentro |
| `cron.py` | última agenda de cada `cron.schedule` nas migrations, na ordem dos arquivos |
| `links.py` | links relativos e caminhos entre crases que não existem |
| `rtdoc.py` | citações `arquivo:linha` do inventário de Realtime contra o código |

As contagens por heurística (leituras sem limite, N+1) são piso de triagem, não contagem exata: cada caso citado nas tabelas foi aberto e lido; os demais ficam como lista a conferir.
