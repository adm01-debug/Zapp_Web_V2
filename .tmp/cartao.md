Task t_cc9ece04: Fundir ai-transcribe-audio e ai-feature-flags do B02
  status:    running
  assignee:  workeria
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_047c34fa
  max-retries: 2 (default)
  created:   2026-10-17 13:51 by auto-decomposer
  started:   2026-10-17 14:11
  parents:   t_1c207781
  children:  t_047c34fa, t_51d4ba8f

Body:
Objetivo: aplicar fusao manual hunk a hunk em ai-transcribe-audio e ai-feature-flags conforme o mapa do pai. Trazer o comportamento novo do origin corrigindo incoerencias minimamente (nomes inexistentes, exports faltantes), SEM reverter o que a base dia tem verde. Nao fazer merge, push ou deploy. Provas obrigatorias: deno check = 0 e deno test das funcoes tocadas verde. Se nao fechar, registrar bloqueio com mapa path->erro.

Latest summary:
Backend de terminal fora: SSH local→WSL:2222 dá timeout em toda chamada (`terminal` e `read_file` retornam "SSH connection timed out"). Sem SSH não consigo iniciar o workspace nem editar/provar o SL3. Reenfileirar quando o WSL voltar; plano e mapa dos 4 paths registrados no comentário 16517.

Comments (1):
  [2026-10-17 14:14] workeria: Bloqueio por ambiente (não por código): o backend de terminal (SSH local→WSL:2222) está fora — `terminal` e `read_file` retornam "SSH connection timed out" (mesmo sintoma que o senior teve no cartão pai). Não consegui iniciar o workspace nem tocar arquivo.

Plano assim que o SSH voltar (sub-lote SL3 = t_cc9ece04, 4 paths, conforme mapa do pai / comentário 16515):
1. `_shared/ai-feature-flags.ts` — aceitar origin (capacidade `copilot_live` + mapeamento `"copilot-live" -> copilot_live`, CV-010).
2. `_shared/__tests__/ai-feature-flags.test.ts` — NÃO substituir: manter a suíte SL-009/IA-009 da dia e SOMAR os 3 casos `copilot_live`; somar `"copilot_live"` a `CAPACIDADES_DO_DESENHO` (a dia asserta exatamente 10 → vira 11).
3. `ai-transcribe-audio/index.ts` — aceitar origin (aditivo, passa a exportar `decideAudioSizeRefusal`).
4. `ai-transcribe-audio/index.test.ts` — aceitar origin (importa `decideAudioSizeRefusal` de `./index.ts`) → aplicar junto com o 3.
Sem merge/push/deploy. Provas: `deno check` = 0 nos 4 paths e `deno test` de `_shared/__tests__/ai-feature-flags.test.ts` e `ai-transcribe-audio/index.test.ts` verde.

Events (19):
  [2026-10-17 13:51] created {'by': 'auto-decomposer', 'from_decompose_of': 't_047c34fa'}
  [2026-10-17 13:51] linked {'parent': 't_1c207781', 'child': 't_cc9ece04'}
  [2026-10-17 14:11] promoted
  [2026-10-17 14:11] [run 19950] claimed {'lock': 'Joaquim:25096', 'expires': 1792257983, 'run_id': 19950}
  [2026-10-17 14:11] [run 19950] spawned {'pid': 39692, 'started_at': '|179225708354'}
  [2026-10-17 14:11] [run 19950] heartbeat
  [2026-10-17 14:12] [run 19950] heartbeat
  [2026-10-17 14:12] [run 19950] heartbeat {'note': 'SSH do WSL caiu (connection reset/timeout), igual ao senior; vou retentar antes de iniciar o workspace'}
  [2026-10-17 14:13] [run 19950] heartbeat {'note': 'SSH segue fora (local-&gt;WSL:2222 timeout). read_file tambem falha. Retentativa 2.'}
  [2026-10-17 14:14] [run 19950] heartbeat
  [2026-10-17 14:14] commented {'author': 'workeria', 'len': 1130}
  [2026-10-17 14:14] [run 19950] blocked {'reason': 'Backend de terminal fora: SSH local→WSL:2222 dá timeout em toda chamada (`terminal` e `read_file` retornam "SSH connection timed out"). Sem SSH não consigo iniciar o workspace nem editar/provar o SL3. Reenfileirar quando o WSL voltar; plano e mapa dos 4 paths registrados no comentário 16517.', 'kind': 'transient', 'recurrences': 1, 'source_status': 'ready'}
  [2026-10-17 14:34] unblocked
  [2026-10-17 14:34] [run 19956] claimed {'lock': 'Joaquim:25096', 'expires': 1792259375, 'run_id': 19956}
  [2026-10-17 14:34] [run 19956] spawned {'pid': 25020, 'started_at': '|179225847580'}
  [2026-10-17 14:34] [run 19956] heartbeat
  [2026-10-17 14:35] [run 19956] heartbeat
  [2026-10-17 14:36] [run 19956] heartbeat
  [2026-10-17 14:37] [run 19956] heartbeat

Runs (2):
  #19950 blocked      @workeria  171s  2026-10-17 14:11
        → Backend de terminal fora: SSH local→WSL:2222 dá timeout em toda chamada (`terminal` e `read_file` retornam "SSH connection timed out"). Sem SSH não consigo inic
  #19956 running      @workeria  active  2026-10-17 14:34
