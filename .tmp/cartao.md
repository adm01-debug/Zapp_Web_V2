Task t_dbe2acf3: [refazer] fix(sql): aplicar base original do outbox inbound #69 com rollback exe — quebra ESPELHO DO CI no empilhamento
  status:    running
  assignee:  senior
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_dbe2acf3
  max-retries: 2 (default)
  created:   2026-10-11 14:29 by claude
  started:   2026-10-11 19:26
  parents:   t_c72c5f84

Body:
· achado pelo limpador da fila (11/10) ·

PROBLEMA
A entrega de t_c72c5f84 (fid 26100705180667, commit 089267260) quebra o ESPELHO DO CI quando empilhada sobre dia/2026-10-11 junto com os outros cartões prontos. Foi o único culpado deste o ESPELHO DO CI na bissecção (posição 13 da pilha).
Arquivo de teste: node: docs/DB-INVENTORY.md cobre o catálogo do banco, sem mentir
Erro:
  node: docs/DB-INVENTORY.md cobre o catálogo do banco, sem mentir

O QUE FAZER
1. Partir do commit da entrega (089267260, branch da entrega) com git cherry-pick — não recomeçar.
2. Reproduzir sobre a ponta atual de dia/2026-10-11 (bash ~/arquitetura-v2/integrador/ci_espelho.sh . (item: node: docs/DB-INVENTORY.md cobre o catálogo do banco, sem mentir)), corrigir a causa (código ou teste que a própria entrega deixou desalinhado) sem afrouxar nenhuma asserção.
3. Provar: o mesmo comando VERDE e `zapp-verify . --rapido` verde. Fechar citando o sha.


Events (17):
  [2026-10-11 14:29] created {'assignee': 'senior', 'status': 'ready', 'parents': ['t_c72c5f84'], 'creator_task_id': None, 'tenant': None, 'workspace_kind': 'scratch', 'workspace_path': None, 'branch_name': None, 'project_id': None, 'skills': None, 'goal_mode': None, 'model_override': None, 'provider_override': None}
  [2026-10-11 14:31] reprioritized {'priority': 1}
  [2026-10-11 19:26] [run 10580] claimed {'lock': 'Joaquim:13456', 'expires': 1791758498, 'run_id': 10580}
  [2026-10-11 19:26] [run 10580] spawned {'pid': 25524, 'started_at': '|179175759822'}
  [2026-10-11 19:26] [run 10580] heartbeat
  [2026-10-11 19:27] [run 10580] heartbeat
  [2026-10-11 19:28] [run 10580] heartbeat
  [2026-10-11 19:29] [run 10580] heartbeat {'note': 'Cherry-pick resolvido e falha do DB-INVENTORY reproduzida; ajuste do inventário aplicado, rodando espelho/verify.'}
  [2026-10-11 19:29] [run 10580] heartbeat
  [2026-10-11 19:30] [run 10580] heartbeat
  [2026-10-11 19:31] [run 10580] heartbeat {'note': 'Deno do espelho passou (1686 passed). Rodando bloco node/contratos/guardas e depois zapp-verify.'}
  [2026-10-11 19:31] [run 10580] heartbeat
  [2026-10-11 19:32] [run 10580] heartbeat
  [2026-10-11 19:33] [run 10580] heartbeat
  [2026-10-11 19:34] [run 10580] heartbeat
  [2026-10-11 19:36] [run 10580] heartbeat
  [2026-10-11 19:37] [run 10580] heartbeat

Runs (1):
  #10580 running      @senior  active  2026-10-11 19:26
