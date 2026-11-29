Task t_80784e0c: Merge hooks lote B08 (producao+teste, hunk a hunk)
  status:    running
  assignee:  complexo
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_ff59553a
  max-retries: 2 (default)
  created:   2026-10-17 13:32 by auto-decomposer
  started:   2026-10-17 13:32
  parents:   t_2504549b, t_c648ae3a
  children:  t_6eb16b30, t_ff59553a

Body:
Objetivo: trazer os arquivos de hooks do lote B08 que dependem de invokeEdge e das integracoes evolution.

Dependencia: depende de invokeEdge (task 0) e das integracoes evolution (task 1). Nao iniciar antes de ambos concluirem. Roda em paralelo com o lote B07.

Abordagem:
- Listar os arquivos de hooks do lote B08 na origin que importam invokeEdge/evolution.
- Fusao manual hunk a hunk contra a dia, producao+teste juntos.
- Nao sobrescrever hooks da dia fora do escopo B08.
- Nao fazer merge/push.

Criterios de aceitacao:
- Arquivos B08 compilam sem erro de import.
- Specs do lote B08 passam.
- tsc sem erro novo.
- Relatar arquivos tocados, hunks conflitantes e qualquer arquivo que nao fechou (candidato a sub-lote nomeado).

Latest summary:
Aguardando t_c648ae3a (invokeEdge) e t_2504549b (evolution) concluirem; SSH WSL ::1:2222 fora (connection reset, 2 tentativas). Nenhum arquivo tocado.

Comments (1):
  [2026-10-17 13:34] complexo: B08 nao iniciado: depende de t_c648ae3a (invokeEdge) e t_2504549b (evolution), ambos ainda running — dependencias agora ligadas via kanban_link. Infra tambem trava: SSH WSL ::1:2222 com connection reset em 2 tentativas (echo ok, 30s). Nenhum arquivo tocado, nenhum teste rodado. Retomar quando os dois pais concluirem e o terminal voltar.

Events (18):
  [2026-10-17 13:32] created {'by': 'auto-decomposer', 'from_decompose_of': 't_ff59553a'}
  [2026-10-17 13:32] promoted
  [2026-10-17 13:32] [run 19940] claimed {'lock': 'Joaquim:25096', 'expires': 1792255625, 'run_id': 19940}
  [2026-10-17 13:32] [run 19940] spawned {'pid': 28256, 'started_at': '|179225472601'}
  [2026-10-17 13:32] [run 19940] heartbeat
  [2026-10-17 13:33] [run 19940] heartbeat
  [2026-10-17 13:34] linked {'parent': 't_c648ae3a', 'child': 't_80784e0c'}
  [2026-10-17 13:34] linked {'parent': 't_2504549b', 'child': 't_80784e0c'}
  [2026-10-17 13:34] commented {'author': 'complexo', 'len': 338}
  [2026-10-17 13:34] [run 19940] dependency_wait {'reason': 'Aguardando t_c648ae3a (invokeEdge) e t_2504549b (evolution) concluirem; SSH WSL ::1:2222 fora (connection reset, 2 tentativas). Nenhum arquivo tocado.', 'kind': 'dependency', 'source_status': 'ready'}
  [2026-10-17 14:47] promoted
  [2026-10-17 14:47] [run 19960] claimed {'lock': 'Joaquim:25096', 'expires': 1792260161, 'run_id': 19960}
  [2026-10-17 14:47] [run 19960] spawned {'pid': 23952, 'started_at': '|179225926181'}
  [2026-10-17 14:47] [run 19960] heartbeat
  [2026-10-17 14:48] [run 19960] heartbeat
  [2026-10-17 14:49] [run 19960] heartbeat
  [2026-10-17 14:50] [run 19960] heartbeat
  [2026-10-17 14:51] [run 19960] heartbeat

Runs (2):
  #19940 blocked      @complexo  124s  2026-10-17 13:32
        → Aguardando t_c648ae3a (invokeEdge) e t_2504549b (evolution) concluirem; SSH WSL ::1:2222 fora (connection reset, 2 tentativas). Nenhum arquivo tocado.
  #19960 running      @complexo  active  2026-10-17 14:47
