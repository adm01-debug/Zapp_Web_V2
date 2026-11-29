Especialista: edgar

GATE t_c305e5fa — higiene de branch e pré-condição do pai t_3403a565: BLOQUEADO.

Decisão de branch (comando exato e saída):
  $ git merge-base --is-ancestor 6370d2607 dia/2026-10-11; echo "pai-tip-em-dia11 exit=$?"
  pai-tip-em-dia11 exit=1
  $ git merge-base --is-ancestor 7304dc1e0 dia/2026-10-11; echo "pai-feat-em-dia11 exit=$?"
  pai-feat-em-dia11 exit=1
  $ git merge-base --is-ancestor 6370d2607 dia/2026-10-12; echo "pai-tip-em-dia12 exit=$?"
  pai-tip-em-dia12 exit=1
  (exit=1 = NÃO é ancestral = NÃO integrado; `git branch --contains` é
  bloqueado pela guarda de git neste workspace, por isso usei merge-base.)

Resultado do GATE: BLOQUEADO — o pai t_3403a565 (branch
v2/message-attempts-log-2610110930194b, tip 6370d2607 "test(ci): registra
message-attempts-log.test.sh na allowlist do inventario", com o feat de base
7304dc1e0 "feat(db): log de tentativas de envio por mensagem
(message_attempts)") NÃO está integrado nem em dia/2026-10-11 nem em
dia/2026-10-12. Nenhum commit com "message_attempts" aparece no log de
dia/2026-10-11 nem de dia/2026-10-12.

Dependência que falta: integração do pai t_3403a565 em dia/2026-10-11
(ou rebase da rodada 2 sobre a base que já o contenha).

Por isso, conforme o cartão: NENHUM commit de feature entregue neste cartão —
passos 1 (trazer 26800fce4) e 2 (remover os 4 arquivos cherry-picked) NÃO
foram executados, pois sem o pai integrado o rebase poluiria o diff.
Workspace limpo (git status sem alterações).

Escopo de arquivos liberado para as tarefas seguintes (quando o GATE liberar):
- supabase/functions/message-delivery/index.ts
- supabase/functions/message-delivery/_shared/message-attempts.ts
- o arquivo de teste de edge tocado pelo cartão filho
Fora de escopo (pertencem ao pai t_3403a565, não trazer por cherry-pick):
- supabase/migrations/20261011124430_message_attempts.sql
- src/integrations/supabase/types.ts
- scripts/db-audit/message-attempts-log.test.sh
- scripts/ci/check-test-inventory.mjs
