Task t_5c07715d: [SYNC20-47] Merge execucao B10: components dia-base
  status:    running
  assignee:  iris
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_5c07715d
  max-retries: 2 (default)
  created:   2026-10-17 14:11 by senior
  started:   2026-10-17 14:11

Body:
Plano-sync F04 execucao do merge, proximo lote de COMPONENTS da matriz aprovada (commit 694e68327b: docs/plans/sync/dados/lotes.json + matriz-578.csv; chave do lote = a que comeca com B10). Base dia atualizada. Direcao SYNC20-22: components = DIA base com fusao manual provada arquivo a arquivo (padrao B09: hunk da origin so entra com teste verde; import/dependencia ausente = fica dia e mapeia). Producao e testes juntos. Aceite: suíte do lote verde + typecheck 0. Subconjunto que nao fechar: fecha o verde e mapeia o resto. SEM git merge real/push; parar no gate.

Latest summary:
Backend de terminal (SSH/WSL localhost:2222) caiu: 4 tentativas com 'kex_exchange_identification: Connection reset by peer'. Sem terminal não dá para criar workspace, ler/patchar src/components/**, rodar a suíte do lote B10 nem commitar. Falta religar o sshd do WSL Ubuntu-24.04; depois é só re-despachar (nenhum worktree foi criado).

Comments (1):
  [2026-10-17 14:14] iris: **Bloqueio de infraestrutura — backend de terminal (SSH/WSL) fora do ar.**

Não foi possível iniciar o cartão. `hermes-tarefa-iniciar` e comandos triviais de diagnóstico falharam 4x com erro idêntico:

```
kex_exchange_identification: read: Connection reset by peer
Connection reset by ::1 port 2222
```

O erro é do transporte SSH (`joaquim_ataides@localhost:2222`), não de `workdir` esquecido: até `echo ok` sem `workdir` falha. Sem terminal não consigo: (1) criar o WORKSPACE via `hermes-tarefa-iniciar`, (2) ler/patchar os arquivos de `src/components/**`, (3) rodar a suíte do lote B10 e o `zapp-verify --rapido`, (4) commitar. Nenhum passo do cartão é executável neste estado.

Ação humana necessária: religar/verificar o sshd do WSL Ubuntu-24.04 em `localhost:2222`. Assim que voltar, o cartão pode ser re-despachado (o worktree/branch ainda não foi criado, então começa limpo).

Events (25):
  [2026-10-17 14:13] [run 19945] heartbeat
  [2026-10-17 14:14] commented {'author': 'iris', 'len': 884}
  [2026-10-17 14:14] [run 19945] blocked {'reason': "Backend de terminal (SSH/WSL localhost:2222) caiu: 4 tentativas com 'kex_exchange_identification: Connection reset by peer'. Sem terminal não dá para criar workspace, ler/patchar src/components/**, rodar a suíte do lote B10 nem commitar. Falta religar o sshd do WSL Ubuntu-24.04; depois é só re-despachar (nenhum worktree foi criado).", 'kind': 'transient', 'recurrences': 1, 'source_status': 'ready'}
  [2026-10-17 14:34] unblocked
  [2026-10-17 14:34] [run 19952] claimed {'lock': 'Joaquim:25096', 'expires': 1792259375, 'run_id': 19952}
  [2026-10-17 14:34] [run 19952] spawned {'pid': 47392, 'started_at': '|179225847574'}
  [2026-10-17 14:34] [run 19952] heartbeat
  [2026-10-17 14:35] [run 19952] heartbeat
  [2026-10-17 14:36] [run 19952] heartbeat
  [2026-10-17 14:37] [run 19952] heartbeat
  [2026-10-17 14:38] [run 19952] heartbeat
  [2026-10-17 14:39] [run 19952] heartbeat
  [2026-10-17 14:40] [run 19952] heartbeat
  [2026-10-17 14:41] [run 19952] heartbeat
  [2026-10-17 14:42] [run 19952] heartbeat
  [2026-10-17 14:44] [run 19952] heartbeat
  [2026-10-17 14:45] [run 19952] heartbeat
  [2026-10-17 14:46] [run 19952] heartbeat
  [2026-10-17 14:47] [run 19952] heartbeat
  [2026-10-17 14:48] [run 19952] heartbeat

Runs (2):
  #19945 blocked      @iris  191s  2026-10-17 14:11
        → Backend de terminal (SSH/WSL localhost:2222) caiu: 4 tentativas com 'kex_exchange_identification: Connection reset by peer'. Sem terminal não dá para criar work
  #19952 running      @iris  active  2026-10-17 14:34
