Task t_2504549b: Merge integracoes evolution (useEvolutionApi/useEvolutionMessaging + services)
  status:    running
  assignee:  complexo
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_ff59553a
  max-retries: 2 (default)
  created:   2026-10-17 13:32 by auto-decomposer
  started:   2026-10-17 13:32
  parents:   t_c648ae3a
  children:  t_80784e0c, t_bef4bc5b, t_ff59553a

Body:
Objetivo: trazer o fecho de integracao evolution que consome invokeEdge: hooks useEvolutionApi e useEvolutionMessaging e os services que os consomem.

Dependencia: depende do merge de src/lib/invokeEdge (task pai). Nao iniciar antes dele concluir.

Abordagem:
- Localizar na origin os arquivos de useEvolutionApi, useEvolutionMessaging e os services/consumidores diretos que importam invokeEdge.
- Fusao manual hunk a hunk contra a dia, producao+teste juntos.
- Preservar contratos ja existentes na dia; onde houver divergencia de assinatura, alinhar ao invokeEdge trazido no passo anterior.
- Nao fazer merge/push.

Criterios de aceitacao:
- useEvolutionApi/useEvolutionMessaging e services compilam sem erro de import.
- tsc sem erro novo.
- Specs desses arquivos passam isoladamente.
- Relatar arquivos tocados, hunks conflitantes e decisoes de assinatura.

Latest summary:
Infra: sshd do WSL (localhost:2222) recusando conexão (kex_exchange_identification) — nenhum comando/arquivo/teste executa. Diagnóstico pronto para retomada: workspace /home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/merge-evolution-hooks-services-26101713557ee0 (branch v2/merge-evolution-hooks-services-26101713557ee0, base dia/2026-10-17; reentrar com hermes-tarefa-iniciar → REUSADO=1). Escopo: 4 prod + 5 specs (ver comentário anterior). Pendências ao retomar: gravar .tmp/cartao.md (conteúdo instruído no comentário de diagnóstico + dependências: cherry-pick 0e3703796 do pai para invokeEdge; trazer só drainOfflineQueueOnOpen puro; checar whatsapp_connections_safe no types.ts da base), rodar Claude Code, tsc+vitest, commit único, fechar.

Comments (1):
  [2026-10-17 14:05] complexo: Diagnóstico parcial (complexo): workspace criado em /home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/merge-evolution-hooks-services-26101713557ee0, branch v2/merge-evolution-hooks-services-26101713557ee0, base dia/2026-10-17. Escopo confirmado — 4 arquivos de produção com diff dia→origin: src/hooks/evolution/useEvolutionApiCore.ts, src/hooks/evolution/useEvolutionMessaging.ts, src/services/outbound-message.service.ts, src/services/evolution.service.ts (+ 5 specs, sendo 2 novos de useEvolutionApiCore). Dependência detectada: o service da origin importa drainOfflineQueueOnOpen de @/lib/offlineQueue, símbolo que NÃO existe na base dia (os tipos OfflineQueueDrainResult/OfflineQueueErrorHandler já existem; só falta a função, que na origin veio junto de outra história PK-28/item 025 com crossTabDrainLock novo). SSH do WSL (:2222) está recusando conexão (kex_exchange_identification), então git/Claude/testes estão pausados; retomo assim que o terminal voltar. Hipótese de trabalho: trazer só o hunk drainOfflineQueueOnOpen (puro, sem a trava PK-28) como dependência mínima documentada, ou pedir cartão separado do offlineQueue.

Events (47):
  [2026-10-17 14:09] [run 19943] heartbeat
  [2026-10-17 14:10] [run 19943] heartbeat
  [2026-10-17 14:11] [run 19943] heartbeat
  [2026-10-17 14:11] [run 19943] blocked {'reason': 'Infra: sshd do WSL (localhost:2222) recusando conexão (kex_exchange_identification) — nenhum comando/arquivo/teste executa. Diagnóstico pronto para retomada: workspace /home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/merge-evolution-hooks-services-26101713557ee0 (branch v2/merge-evolution-hooks-services-26101713557ee0, base dia/2026-10-17; reentrar com hermes-tarefa-iniciar → REUSADO=1). Escopo: 4 prod + 5 specs (ver comentário anterior). Pendências ao retomar: gravar .tmp/cartao.md (conteúdo instruído no comentário de diagnóstico + dependências: cherry-pick 0e3703796 do pai para invokeEdge; trazer só drainOfflineQueueOnOpen puro; checar whatsapp_connections_safe no types.ts da base), rodar Claude Code, tsc+vitest, commit único, fechar.', 'kind': 'transient', 'recurrences': 1, 'source_status': 'ready'}
  [2026-10-17 14:34] unblocked
  [2026-10-17 14:34] [run 19955] claimed {'lock': 'Joaquim:25096', 'expires': 1792259375, 'run_id': 19955}
  [2026-10-17 14:34] [run 19955] spawned {'pid': 25136, 'started_at': '|179225847578'}
  [2026-10-17 14:34] [run 19955] heartbeat
  [2026-10-17 14:35] [run 19955] heartbeat
  [2026-10-17 14:36] [run 19955] heartbeat
  [2026-10-17 14:37] [run 19955] heartbeat
  [2026-10-17 14:38] [run 19955] heartbeat
  [2026-10-17 14:39] [run 19955] heartbeat
  [2026-10-17 14:40] [run 19955] heartbeat
  [2026-10-17 14:42] [run 19955] heartbeat
  [2026-10-17 14:43] [run 19955] heartbeat
  [2026-10-17 14:44] [run 19955] heartbeat
  [2026-10-17 14:45] [run 19955] heartbeat
  [2026-10-17 14:46] [run 19955] heartbeat
  [2026-10-17 14:47] [run 19955] heartbeat

Runs (3):
  #19938 blocked      @complexo  132s  2026-10-17 13:32
        → Aguardando t_c648ae3a (merge src/lib/invokeEdge, no raiz do fecho) concluir — este cartao alinha assinaturas ao invokeEdge trazido la; iniciar antes geraria ret
  #19943 blocked      @complexo  1036s  2026-10-17 13:54
        → Infra: sshd do WSL (localhost:2222) recusando conexão (kex_exchange_identification) — nenhum comando/arquivo/teste executa. Diagnóstico pronto para retomada: wo
  #19955 running      @complexo  active  2026-10-17 14:34
