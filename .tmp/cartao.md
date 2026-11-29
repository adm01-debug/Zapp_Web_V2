Task t_0e0bb9ef: [SYNC20-48] Merge execucao B05: misc (20 arq)
  status:    running
  assignee:  worker
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_0e0bb9ef
  max-retries: 2 (default)
  created:   2026-10-17 14:11 by senior
  started:   2026-10-17 14:11

Body:
Plano-sync F04 execucao do merge, lote B05-misc-20 da matriz aprovada (694e68327b: docs/plans/sync/dados/lotes.json + matriz-578.csv). Base dia atualizada. Direcao por area da matriz arquivo a arquivo. EXCLUIDO .env.production (decisao manual) e migrations. Producao e testes juntos. Aceite: lote fecha verde sozinho; subconjunto que nao fechar, fecha o verde e mapeia o resto com motivo. SEM git merge real/push; parar no gate.

Latest summary:
Backend SSH para o WSL (joaquim_ataides@localhost:2222) fora do ar: 3 tentativas de `hermes-tarefa-iniciar` e um `uname -a` puro falharam com "SSH connection timed out". Sem workspace não há como editar arquivos nem provar. Nada foi tocado. Retentar quando o sshd do WSL voltar.

Events (35):
  [2026-10-17 14:41] [run 19954] heartbeat
  [2026-10-17 14:42] [run 19954] heartbeat
  [2026-10-17 14:43] [run 19954] heartbeat
  [2026-10-17 14:44] [run 19954] heartbeat
  [2026-10-17 14:45] [run 19954] heartbeat
  [2026-10-17 14:46] [run 19954] heartbeat
  [2026-10-17 14:47] [run 19954] heartbeat
  [2026-10-17 14:48] [run 19954] heartbeat
  [2026-10-17 14:49] [run 19954] heartbeat
  [2026-10-17 14:50] [run 19954] heartbeat
  [2026-10-17 14:51] [run 19954] heartbeat
  [2026-10-17 14:53] [run 19954] heartbeat
  [2026-10-17 14:54] [run 19954] heartbeat
  [2026-10-17 14:55] [run 19954] heartbeat
  [2026-10-17 14:56] [run 19954] heartbeat
  [2026-10-17 14:57] [run 19954] heartbeat
  [2026-10-17 14:58] [run 19954] heartbeat
  [2026-10-17 14:59] [run 19954] heartbeat
  [2026-10-17 15:00] [run 19954] heartbeat
  [2026-10-17 15:01] [run 19954] heartbeat

Runs (2):
  #19947 blocked      @worker  83s  2026-10-17 14:11
        → Backend SSH para o WSL (joaquim_ataides@localhost:2222) fora do ar: 3 tentativas de `hermes-tarefa-iniciar` e um `uname -a` puro falharam com "SSH connection ti
  #19954 running      @worker  active  2026-10-17 14:34
