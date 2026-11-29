Task t_817e052d: [retomar] fix(banco): alerta mensal de custo nao repete email diario
  status:    running
  assignee:  workersql
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_817e052d
  max-retries: 2 (default)
  created:   2026-10-11 13:55 by claude
  started:   2026-10-11 14:05

Body:
RETOMAR (entrega parada na fila do integrador, resgatada em 11/10). Esta entrega NÃO entrou e o trabalho não pode se perder.

SITUAÇÃO: estado 'conflito', conflita hoje com dia/2026-10-11.
MOTIVO REGISTRADO: CONFLITO com dia/2026-10-11 em: .github/workflows/db-guard.yml 

O QUE FAZER: CONFLITA com a ponta atual de dia/2026-10-11: traga a ponta atual para o workspace (merge/rebase), resolva os conflitos PRESERVANDO o que já entrou nela. Antes de mexer, confira no código ATUAL se o defeito do pedido ainda existe; se já foi corrigido, escreva isso em .tmp/relato.md com a prova e feche sem commit de código.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/refazer-alerta-mensal-custo-email-cron-2-2610070101c2c0` (commit fa1347f0c) no repositório; no workspace novo traga os commits com `git cherry-pick` e ajuste só o necessário.

PEDIDO ORIGINAL:
Item 230 do BACKLOG_VERIFICADO (P2). IDs de origem: R2-API-058.
Severidade P2 · área migrations · tamanho M · estado DE_PE.

ESPECIALISTA DA ÁREA: worker (sql). Abra `area-sql-banco` com skill_view antes de editar qualquer arquivo (como provar nesta área e o que o revisor já recusou nela). Depois abra também `migration-sem-quebrar-o-existente` (os seus pontos fracos medidos). Comece o relato com a linha `Especialista: worker (sql) (area-sql-banco)`.

PROBLEMA: Alerta mensal de custo repete e-mail em cada execução diária do cron

PROVA NA AUDITORIA: re-pino R2: evidência intacta

ENTREGA: corrija só este problema, no workspace do cartão (hermes-tarefa-iniciar), com teste que prove o defeito (vermelho antes, verde depois). Antes de mexer, confira no código atual que o defeito ainda existe; se já estiver corrigido, escreva isso em .tmp/relato.md com a prova e feche sem commit de código. Confira `git diff --stat` contra o título antes do relato. Antes de fechar rode o juiz barato (jev-juiz pronto .tmp/relato.md). Migration só pelo hermes-db-migrar (banco LOCAL). Verificação: zapp-verify . --rapido. Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo como resolveu o motivo acima. REGRAS: nenhuma informação sai do sistema; só cores/tokens existentes; sem DDL/Edge/dependência nova salvo se o pedido original exigia.

Events (15):
  [2026-10-11 13:55] created {'assignee': 'workersql', 'status': 'ready', 'parents': [], 'creator_task_id': None, 'tenant': None, 'workspace_kind': 'scratch', 'workspace_path': None, 'branch_name': None, 'project_id': None, 'skills': None, 'goal_mode': None, 'model_override': None, 'provider_override': None}
  [2026-10-11 13:56] reprioritized {'priority': 9}
  [2026-10-11 14:05] [run 10355] claimed {'lock': 'Joaquim:13456', 'expires': 1791739259, 'run_id': 10355}
  [2026-10-11 14:05] [run 10355] spawned {'pid': 24148, 'started_at': '|179173835966'}
  [2026-10-11 14:06] [run 10355] heartbeat
  [2026-10-11 14:07] [run 10355] heartbeat
  [2026-10-11 14:08] [run 10355] heartbeat
  [2026-10-11 14:09] [run 10355] heartbeat
  [2026-10-11 14:10] [run 10355] heartbeat
  [2026-10-11 14:11] [run 10355] heartbeat
  [2026-10-11 14:12] [run 10355] heartbeat
  [2026-10-11 14:13] [run 10355] heartbeat
  [2026-10-11 14:14] [run 10355] heartbeat
  [2026-10-11 14:15] [run 10355] heartbeat
  [2026-10-11 14:16] [run 10355] heartbeat

Runs (1):
  #10355 running      @workersql  active  2026-10-11 14:05
