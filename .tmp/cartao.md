Task t_46887e39: Fundir webhooks/evolution, messages e api-proxy do B02
  status:    running
  assignee:  workermensageria
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_047c34fa
  max-retries: 2 (default)
  created:   2026-10-17 13:51 by auto-decomposer
  started:   2026-10-17 14:11
  parents:   t_1c207781
  children:  t_047c34fa, t_51d4ba8f

Body:
Objetivo: aplicar fusao manual hunk a hunk nos paths _shared/evolution-webhook-handlers, _shared/evolution-webhook-messages, _shared/evolution-webhook-api-proxy e connection-health-check, usando o mapa do pai. Trazer o comportamento novo do origin corrigindo minimamente incoerencias como nomes inexistentes e exports faltantes, SEM reverter o que a base dia tem verde. Nao fazer merge, push ou deploy. Provas obrigatorias: deno check = 0 e deno test das funcoes tocadas verde. Se algo nao fechar, registrar bloqueio com mapa path->erro em vez de deixar vermelho.

Comments (1):
  [2026-10-17 14:40] workermensageria: Fusão entregue (commit 642a425ee5). Três pendências que ficam para outros lotes, por não caberem neste escopo:

1. `evolution-webhook-messages.ts` — a reimplementação de ausência do origin depende das RPCs `should_send_away_message` e `record_away_message`, que NÃO existem no schema-catalog do dia. Mantida a implementação da dia (`is_within_business_hours` + UNIQUE `ux_messages_contact_client_message_id`), que é a coberta pelo `away-message-webhook.test.ts`. Quando as RPCs do lote PL-04 entrarem, trocar.
2. O bloco da carteira (`apply_client_wallet`) foi deixado de fora: a RPC não existe no catálogo e a chamada criava violação NOVA no `scripts/db-audit/supabase-usage-guard.mjs` (reprovaria o zapp-verify). O gatilho volta junto com a migration da carteira (20261015213324, outro lote).
3. `_shared/evolution-api-proxy.ts` — o endurecimento SSRF do `resolvePrivateBucketUrl` (origin passa a lançar erro quando o host não está na política, em vez de devolver a URL crua) quebra 5 testes verdes da dia em `talkx-send/index.test.ts` e `multiplix-send/index.test.ts`. Trazidos só os helpers novos de egress; o endurecimento fica para o cartão de mídia/talkx, que pode ajustar os testes no mesmo pacote.

Prova: deno check RC=0; suíte das functions `1911 passed (16 steps) | 0 failed | 3 ignored`; guard de catálogo `novas: 0`.

Events (37):
  [2026-10-17 14:24] [run 19948] heartbeat
  [2026-10-17 14:25] [run 19948] heartbeat
  [2026-10-17 14:26] [run 19948] heartbeat
  [2026-10-17 14:27] [run 19948] heartbeat
  [2026-10-17 14:28] [run 19948] heartbeat
  [2026-10-17 14:29] [run 19948] heartbeat
  [2026-10-17 14:30] [run 19948] heartbeat
  [2026-10-17 14:31] [run 19948] heartbeat
  [2026-10-17 14:32] [run 19948] heartbeat
  [2026-10-17 14:33] [run 19948] heartbeat
  [2026-10-17 14:34] [run 19948] heartbeat
  [2026-10-17 14:35] [run 19948] heartbeat
  [2026-10-17 14:36] [run 19948] heartbeat
  [2026-10-17 14:38] [run 19948] heartbeat
  [2026-10-17 14:39] [run 19948] heartbeat
  [2026-10-17 14:40] [run 19948] heartbeat
  [2026-10-17 14:40] commented {'author': 'workermensageria', 'len': 1330}
  [2026-10-17 14:41] [run 19948] heartbeat
  [2026-10-17 14:42] [run 19948] heartbeat
  [2026-10-17 14:43] [run 19948] heartbeat

Runs (1):
  #19948 running      @workermensageria  active  2026-10-17 14:11
