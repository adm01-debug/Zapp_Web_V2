Task t_10b9b03e: Fundir auth-login, reset e validacao CRM/gmail do B02
  status:    running
  assignee:  workerauth
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_047c34fa
  max-retries: 2 (default)
  created:   2026-10-17 13:51 by auto-decomposer
  started:   2026-10-17 14:11
  parents:   t_1c207781
  children:  t_047c34fa, t_51d4ba8f

Body:
Objetivo: aplicar fusao manual hunk a hunk em auth-login, approve-password-reset, crm-integration/index.test.ts, _shared/validation.ts e _shared/gmail-helpers.ts conforme o mapa do pai. Trazer o comportamento novo do origin corrigindo incoerencias minimamente (nomes inexistentes, exports faltantes), SEM reverter o que a base dia tem verde. Nao fazer merge, push ou deploy. Provas obrigatorias: deno check = 0 e deno test das funcoes tocadas verde. O que nao fechar vira bloqueio documentado com mapa path->erro.

Events (31):
  [2026-10-17 14:18] [run 19949] heartbeat
  [2026-10-17 14:19] [run 19949] heartbeat
  [2026-10-17 14:20] [run 19949] heartbeat
  [2026-10-17 14:21] [run 19949] heartbeat
  [2026-10-17 14:22] [run 19949] heartbeat
  [2026-10-17 14:23] [run 19949] heartbeat
  [2026-10-17 14:24] [run 19949] heartbeat
  [2026-10-17 14:25] [run 19949] heartbeat
  [2026-10-17 14:26] [run 19949] heartbeat
  [2026-10-17 14:27] [run 19949] heartbeat
  [2026-10-17 14:28] [run 19949] heartbeat
  [2026-10-17 14:29] [run 19949] heartbeat
  [2026-10-17 14:30] [run 19949] heartbeat
  [2026-10-17 14:31] [run 19949] heartbeat
  [2026-10-17 14:32] [run 19949] heartbeat
  [2026-10-17 14:33] [run 19949] heartbeat
  [2026-10-17 14:34] [run 19949] heartbeat
  [2026-10-17 14:35] [run 19949] heartbeat
  [2026-10-17 14:36] [run 19949] heartbeat
  [2026-10-17 14:37] [run 19949] heartbeat

Runs (1):
  #19949 running      @workerauth  active  2026-10-17 14:11
