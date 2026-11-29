Task t_809aa2f9: [SYNC20-49] Merge execucao: components (lote seguinte ao B10)
  status:    running
  assignee:  hugo
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_809aa2f9
  max-retries: 2 (default)
  created:   2026-10-17 14:11 by senior
  started:   2026-10-17 14:11

Body:
Plano-sync F04 execucao do merge, lote seguinte de COMPONENTS apos o B10 na matriz aprovada (694e68327b: docs/plans/sync/dados/lotes.json; chave = a proxima de components depois do B10, provavel B11). Base dia atualizada. Direcao SYNC20-22: components = DIA base com fusao manual provada (padrao B09). INBOX continua POR ULTIMO: se o lote for o do inbox, NAO execute - bloqueie avisando o coordenador. Producao e testes juntos; aceite = suíte do lote verde + typecheck 0. SEM git merge real/push; parar no gate.

Latest summary:
Backend SSH (WSL joaquim_ataides@localhost:2222) fora do ar: todas as chamadas de terminal/read_file falham com "SSH connection ... timed out" (5 tentativas, incluindo um probe simples `uname -a`). Sem terminal não consigo rodar `hermes-tarefa-iniciar`, ler docs/plans/sync/dados/lotes.json nem tocar no repo — nenhum trabalho é possível. Não é falha do cartão (SYNC20-49 é o merge de components pós-B10, base dia + fusão manual padrão B09). Ação: religar o sshd/WSL e reenviar o cartão; nada foi alterado.

Events (24):
  [2026-10-17 14:13] [run 19946] heartbeat
  [2026-10-17 14:13] [run 19946] blocked {'reason': 'Backend SSH (WSL joaquim_ataides@localhost:2222) fora do ar: todas as chamadas de terminal/read_file falham com "SSH connection ... timed out" (5 tentativas, incluindo um probe simples `uname -a`). Sem terminal não consigo rodar `hermes-tarefa-iniciar`, ler docs/plans/sync/dados/lotes.json nem tocar no repo — nenhum trabalho é possível. Não é falha do cartão (SYNC20-49 é o merge de components pós-B10, base dia + fusão manual padrão B09). Ação: religar o sshd/WSL e reenviar o cartão; nada foi alterado.', 'kind': 'transient', 'recurrences': 1, 'source_status': 'ready'}
  [2026-10-17 14:34] unblocked
  [2026-10-17 14:34] [run 19953] claimed {'lock': 'Joaquim:25096', 'expires': 1792259375, 'run_id': 19953}
  [2026-10-17 14:34] [run 19953] spawned {'pid': 1964, 'started_at': '|179225847576'}
  [2026-10-17 14:34] [run 19953] heartbeat
  [2026-10-17 14:35] [run 19953] heartbeat
  [2026-10-17 14:36] [run 19953] heartbeat
  [2026-10-17 14:37] [run 19953] heartbeat
  [2026-10-17 14:38] [run 19953] heartbeat
  [2026-10-17 14:39] [run 19953] heartbeat
  [2026-10-17 14:40] [run 19953] heartbeat
  [2026-10-17 14:41] [run 19953] heartbeat
  [2026-10-17 14:42] [run 19953] heartbeat
  [2026-10-17 14:43] [run 19953] heartbeat
  [2026-10-17 14:44] [run 19953] heartbeat
  [2026-10-17 14:45] [run 19953] heartbeat
  [2026-10-17 14:46] [run 19953] heartbeat
  [2026-10-17 14:48] [run 19953] heartbeat
  [2026-10-17 14:49] [run 19953] heartbeat

Runs (2):
  #19946 blocked      @hugo  122s  2026-10-17 14:11
        → Backend SSH (WSL joaquim_ataides@localhost:2222) fora do ar: todas as chamadas de terminal/read_file falham com "SSH connection ... timed out" (5 tentativas, in
  #19953 running      @hugo  active  2026-10-17 14:34
