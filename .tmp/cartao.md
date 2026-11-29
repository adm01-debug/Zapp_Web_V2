Task t_f6e230c4: [refazer] feat(chat): hooks de favoritar, fixar, reportar e lembrar mensagem — quebra ESPELHO DO CI no empilhamento
  status:    running
  assignee:  hugo
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_f6e230c4
  max-retries: 2 (default)
  created:   2026-10-11 12:17 by claude
  started:   2026-10-11 12:24
  parents:   t_1847bb77

Body:
· achado pelo limpador da fila (11/10) ·

PROBLEMA
A entrega de t_1847bb77 (fid 2610111059cfdf, commit 8b8905df7) quebra o ESPELHO DO CI quando empilhada sobre dia/2026-10-11 junto com os outros cartões prontos. Foi o único culpado deste o ESPELHO DO CI na bissecção (posição 66 da pilha).
Arquivo de teste: guarda: scripts/db-audit/supabase-usage-guard.mjs
Erro:
  guarda: scripts/db-audit/supabase-usage-guard.mjs

O QUE FAZER
1. Partir do commit da entrega (8b8905df7, branch da entrega) com git cherry-pick — não recomeçar.
2. Reproduzir sobre a ponta atual de dia/2026-10-11 (bash ~/arquitetura-v2/integrador/ci_espelho.sh . (item: guarda: scripts/db-audit/supabase-usage-guard.mjs)), corrigir a causa (código ou teste que a própria entrega deixou desalinhado) sem afrouxar nenhuma asserção.
3. Provar: o mesmo comando VERDE e `zapp-verify . --rapido` verde. Fechar citando o sha.


Events (12):
  [2026-10-11 12:17] created {'assignee': 'hugo', 'status': 'ready', 'parents': ['t_1847bb77'], 'creator_task_id': None, 'tenant': None, 'workspace_kind': 'scratch', 'workspace_path': None, 'branch_name': None, 'project_id': None, 'skills': None, 'goal_mode': None, 'model_override': None, 'provider_override': None}
  [2026-10-11 12:18] reprioritized {'priority': 9}
  [2026-10-11 12:24] [run 10292] claimed {'lock': 'Joaquim:15012', 'expires': 1791733156, 'run_id': 10292}
  [2026-10-11 12:24] [run 10292] spawned {'pid': 23420, 'started_at': '|179173225680'}
  [2026-10-11 12:24] [run 10292] heartbeat
  [2026-10-11 12:25] [run 10292] heartbeat
  [2026-10-11 12:26] [run 10292] heartbeat
  [2026-10-11 12:27] [run 10292] heartbeat
  [2026-10-11 12:28] [run 10292] heartbeat
  [2026-10-11 12:29] [run 10292] heartbeat
  [2026-10-11 12:30] [run 10292] heartbeat
  [2026-10-11 12:31] [run 10292] heartbeat

Runs (1):
  #10292 running      @hugo  active  2026-10-11 12:24
