Task t_ed87a0ff: Fundir testes B02 (consumo-pago, evolution coverage)
  status:    running
  assignee:  workertestes
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_047c34fa
  max-retries: 2 (default)
  created:   2026-10-17 13:51 by auto-decomposer
  started:   2026-10-17 14:11
  parents:   t_1c207781
  children:  t_047c34fa, t_51d4ba8f

Body:
Objetivo: aplicar fusao manual hunk a hunk nos arquivos de teste do lote B02, incluindo consumo-pago-no-ledger.test, evolution-webhook-event-coverage.test e demais testes listados no mapa. Ajustar apenas o necessario para refletir o comportamento novo do origin sem mascarar falhas; corrigir imports/exports incoerentes minimamente, SEM reverter verde da dia. Nao fazer merge, push ou deploy. Provas obrigatorias: deno check = 0 e deno test dos testes tocados verde. Falhas viram bloqueio com mapa de falhas, nunca fechamento vermelho.

Latest summary:
Backend de terminal degradado: SSH para joaquim_ataides@localhost:2222 em timeout (4 tentativas, até `pwd`). Sem WSL não há como criar workspace, ler os arquivos do lote B02 SL4 nem rodar deno check/deno test. Reexecutar quando o SSH/WSL voltar.

Comments (1):
  [2026-10-17 14:13] workertestes: Não foi possível iniciar: o backend de terminal (SSH joaquim_ataides@localhost:2222) está fora. `hermes-tarefa-iniciar` e até `pwd` retornam "Terminal backend degraded: SSH connection ... timed out" (4 tentativas). Sem shell no WSL não consigo ler/criar workspace, rodar `deno check`/`deno test` nem medir a fusão hunk a hunk do lote B02. Bloqueio transiente; retomar quando o WSL/sshd voltar. Escopo permanece: fusão manual hunk a hunk nos testes do SL4 (consumo-pago-no-ledger.test.ts, evolution-webhook-event-coverage.test.ts) + provas deno check=0 e deno test verde.

Events (21):
  [2026-10-17 13:51] linked {'parent': 't_1c207781', 'child': 't_ed87a0ff'}
  [2026-10-17 14:11] promoted
  [2026-10-17 14:11] [run 19951] claimed {'lock': 'Joaquim:25096', 'expires': 1792257983, 'run_id': 19951}
  [2026-10-17 14:11] [run 19951] spawned {'pid': 31520, 'started_at': '|179225708358'}
  [2026-10-17 14:11] [run 19951] heartbeat
  [2026-10-17 14:13] [run 19951] heartbeat
  [2026-10-17 14:13] commented {'author': 'workertestes', 'len': 570}
  [2026-10-17 14:13] [run 19951] blocked {'reason': 'Backend de terminal degradado: SSH para joaquim_ataides@localhost:2222 em timeout (4 tentativas, até `pwd`). Sem WSL não há como criar workspace, ler os arquivos do lote B02 SL4 nem rodar deno check/deno test. Reexecutar quando o SSH/WSL voltar.', 'kind': 'transient', 'recurrences': 1, 'source_status': 'ready'}
  [2026-10-17 14:34] unblocked
  [2026-10-17 14:34] [run 19957] claimed {'lock': 'Joaquim:25096', 'expires': 1792259375, 'run_id': 19957}
  [2026-10-17 14:34] [run 19957] spawned {'pid': 48420, 'started_at': '|179225847582'}
  [2026-10-17 14:34] [run 19957] heartbeat
  [2026-10-17 14:35] [run 19957] heartbeat
  [2026-10-17 14:36] [run 19957] heartbeat
  [2026-10-17 14:37] [run 19957] heartbeat
  [2026-10-17 14:38] [run 19957] heartbeat
  [2026-10-17 14:39] [run 19957] heartbeat
  [2026-10-17 14:40] [run 19957] heartbeat
  [2026-10-17 14:41] [run 19957] heartbeat
  [2026-10-17 14:42] [run 19957] heartbeat

Runs (2):
  #19951 blocked      @workertestes  112s  2026-10-17 14:11
        → Backend de terminal degradado: SSH para joaquim_ataides@localhost:2222 em timeout (4 tentativas, até `pwd`). Sem WSL não há como criar workspace, ler os arquivo
  #19957 running      @workertestes  active  2026-10-17 14:34
