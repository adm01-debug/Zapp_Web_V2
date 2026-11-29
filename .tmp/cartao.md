Task t_b070bc6d: [retomar] fix(db): completa rollback do outbox opt-out indeterminado
  status:    running
  assignee:  workersql
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_b070bc6d
  max-retries: 2 (default)
  created:   2026-10-11 17:25 by claude
  started:   2026-10-11 17:48

Body:
RETOMAR (entrega parada na fila do integrador, resgatada em 11/10). Esta entrega NÃO entrou e o trabalho não pode se perder.

SITUAÇÃO: estado 'falhou', junta limpo hoje com dia/2026-10-11.
MOTIVO REGISTRADO: migration NÃO passou no banco local do integrador: a migration 20261007095739_indeterminate_optout_outbox.sql FALHOU ao aplicar: 20261007095739_indeterminate_optout_outbox.sql psql:<stdin>:35: ERROR: relation "public.inbound_message_effects" does not exist;

O QUE FAZER: a entrega anterior falhou na verificação: reproduza com `zapp-verify full .`, corrija e feche de novo. Antes de mexer, confira no código ATUAL se o defeito do pedido ainda existe; se já foi corrigido, escreva isso em .tmp/relato.md com a prova e feche sem commit de código.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/indeterminate-optout-outbox-migration-re-26100709037ed9` (commit da120094e) no repositório; no workspace novo traga os commits com `git cherry-pick` e ajuste só o necessário.

PEDIDO ORIGINAL:
Objetivo: criar EXATAMENTE 1 migration nova em supabase/migrations/<timestamp>_indeterminate_optout_outbox.sql que dê suporte durável a resoluções de opt-out pendentes, gravadas no mesmo fluxo durável do ingest, junto da mensagem inbound.

Requisitos:
- O arquivo deve começar com uma linha `-- Rollback:` contendo o SQL de reversão completo (drop de tabelas/colunas/índices/constraints criados).
- Modelar o registro de pendência de resolução de opt-out com vínculo à mensagem/evento, permitindo reavaliação idempotente por redelivery (ex.: chave de idempotência/unique constraint sobre o id do evento ou da mensagem).
- Não quebrar dados existentes; usar IF NOT EXISTS / defaults seguros onde aplicável.
- RLS e constraints coerentes com o padrão do repositório.
- NÃO adicionar lista fixa de palavras-chave: `talkx_optout_keywords` continua sendo a única fonte autoritativa.
- Aplicar somente no banco local da tarefa via `hermes-db-migrar`.

Não tocar em nenhum arquivo fora de supabase/migrations/*.indeterminate_optout_outbox.sql. Achado em outro arquivo vira comentário no cartão.

Aceite: migration aplica limpo no banco local e o rollback reverte sem erro.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo como resolveu o motivo acima. REGRAS: nenhuma informação sai do sistema; só cores/tokens existentes; sem DDL/Edge/dependência nova salvo se o pedido original exigia.

Events (31):
  [2026-10-11 17:55] [run 10501] heartbeat
  [2026-10-11 17:56] [run 10501] heartbeat
  [2026-10-11 17:57] [run 10501] heartbeat
  [2026-10-11 17:58] [run 10501] heartbeat
  [2026-10-11 17:59] [run 10501] heartbeat
  [2026-10-11 18:00] [run 10501] heartbeat
  [2026-10-11 18:01] [run 10501] heartbeat
  [2026-10-11 18:02] [run 10501] heartbeat
  [2026-10-11 18:03] [run 10501] heartbeat
  [2026-10-11 18:04] [run 10501] heartbeat
  [2026-10-11 18:05] [run 10501] heartbeat
  [2026-10-11 18:06] [run 10501] heartbeat
  [2026-10-11 18:07] [run 10501] heartbeat
  [2026-10-11 18:08] [run 10501] heartbeat
  [2026-10-11 18:09] [run 10501] heartbeat
  [2026-10-11 18:10] [run 10501] heartbeat
  [2026-10-11 18:11] [run 10501] heartbeat
  [2026-10-11 18:12] [run 10501] heartbeat
  [2026-10-11 18:13] [run 10501] heartbeat
  [2026-10-11 18:14] [run 10501] heartbeat

Runs (1):
  #10501 running      @workersql  active  2026-10-11 17:48
