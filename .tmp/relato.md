Especialista: edgar (area-edge-api)

NÃO CONCLUÍ: cartão depende do GATE (tarefa 0, t_c305e5fa), que está BLOQUEADO. O arquivo-alvo
`supabase/functions/message-delivery/_shared/message-attempts.ts` (e o helper `logMessageAttempt`)
NÃO EXISTE na base do workspace, porque o cartão-pai que os introduz (t_3403a565, tabela
`message_attempts` + RPC `log_message_attempt`) nunca foi integrado em nenhuma branch do dia.
Sem o arquivo não há `code` a corrigir; inventar o arquivo seria escrever contra tabela/RPC ausentes.

## Estado do GATE e da dependência (medido agora, nesta base)

Base do workspace (hermes-tarefa-iniciar): `dia/2026-10-13` (branch `v2/telemetria-codigo-fixo-message-attempts-2610130044e96e`).

- GATE t_c305e5fa: status `blocked` (run 11625) — "o pai t_3403a565 NÃO está integrado em dia/2026-10-11".
- `git merge-base --is-ancestor <sha> <branch>` para o pai e seus commits gêmeos, contra as 3 branches do dia:

  7304dc1e0 NOT-in dia/2026-10-11 / dia/2026-10-12 / dia/2026-10-13
  6370d2607 NOT-in dia/2026-10-11 / dia/2026-10-12 / dia/2026-10-13
  db1f92f44 NOT-in dia/2026-10-11 / dia/2026-10-12 / dia/2026-10-13

- `git grep -l "log_message_attempt" <branch> -- supabase` → vazio em dia/2026-10-11, dia/2026-10-12 e dia/2026-10-13
  (só a branch `v2/message-attempts-log-2610110930194b` tem o pai).
- Arquivo-alvo ausente no workspace: `ls supabase/functions/message-delivery/_shared/` → "No such file or directory".
- `git grep -n "logMessageAttempt" -- supabase` → vazio.

## O que NÃO fiz e por quê

- Não editei nem commitei nada: `git status --short` no workspace está VAZIO (diff vazio, sem commit).
- O cartão manda literalmente "Depende do GATE (tarefa 0): só execute se o GATE liberar". O GATE não liberou.
- Nada foi tocado fora do meu escopo; nenhum push/merge/deploy; produção não acessada.

## Achado fora do escopo (não corrigido — outro cartão)

O defeito de "código fixo vs error.message" existe de fato em outro ponto já presente na base, mas NÃO é
o arquivo deste cartão (`_shared/message-attempts.ts`), então não mexi:

- `supabase/functions/message-delivery/index.ts:299` — `code: error instanceof Error ? error.message : 'unknown'`
  (catch de `enqueueDeliveryReconciliation`, telemetria engolida).
- `supabase/functions/message-delivery/index.ts:458` — mesmo padrão no catch de topo de `handleMessageDeliveryRequest`.

## Falta para reabrir

Integrar t_3403a565 (branch `v2/message-attempts-log-2610110930194b`, tip 6370d2607 — tabela
`message_attempts` + RPC `log_message_attempt`) na branch do dia. Quando o GATE liberar, este cartão
pode ser reaberto; a correção (trocar `error.message` por código fixo `log_attempt_failed`/`error.name`,
mantendo o try/catch que engole o erro de telemetria) é pequena e cabe no escopo.
