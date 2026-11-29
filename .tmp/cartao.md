Task t_014dac7e: SL-069 testes: atualizar pinos dos convites de departamento para department_invitations/RPC
  status:    running
  assignee:  workertestes
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_014dac7e
  max-retries: 2 (default)
  created:   2026-10-08 23:49 by hugo
  started:   2026-10-08 23:55
  parents:   t_aafdba3e

Body:
· área testes · (ROTEAMENTO: o dono natural é o perfil `workertestes` — a guarda de `kanban_create` só aceita worker/complexo/designer/coordenador, então este cartão nasce como `worker`; trocar o assignee antes de disparar, como foi feito em `t_aafdba3e`.)

CONTEXTO
`t_aafdba3e` (hooks, perfil hugo) migrou `src/hooks/team-chat/useDepartmentManagement.ts` do contrato aposentado `department_invites` + `get_department_whatsapp_credentials` para o contrato atual: tabela `department_invitations`, RPCs `create_department_invite` / `accept_department_invite` e `get/set_department_whatsapp_config`. Dois arquivos de teste pinavam o contrato antigo e ficaram FORA da lista de arquivos autorizados naquele cartão; agora estão VERMELHOS (4 testes):

1. `src/hooks/team-chat/__tests__/departmentInviteCode.random.test.tsx` — 3 testes (`supabase.rpc is not a function` no mock + `ultimaAresta('department_invites','insert')` undefined). Exigem código de convite de 8 caracteres base36 gerado no CLIENTE e `INSERT` em `department_invites`.
2. `src/hooks/team-chat/__tests__/rls-contract.test.ts` — teste `useCreateDepartmentInvite grava so colunas que existem em department_invites` (linha ~149), mesma causa.

O CONTRATO ATUAL (fonte: `supabase/migrations/20260928500000_team_chat_e14_department_invitations_schema.sql`, `20260928510000_team_chat_e15_accept_department_invite_rpc.sql`, `20260928520000_team_chat_e16_create_department_invite_rpc.sql`, `20261006213734_team_chat_f10_department_whatsapp_safe_config.sql`)
- `create_department_invite(p_department_id uuid, p_max_uses int DEFAULT 1, p_expires_hours int DEFAULT 72)` RETURNS jsonb `{ok, invite_id, code}` — o código é gerado no SERVIDOR (`gen_random_bytes`); a geração client-side deixou de existir. O hook chama com `p_max_uses: 1` e `p_expires_hours: 168`.
- `accept_department_invite(p_code text)` RETURNS jsonb `{ok, error?, department_id?}`; erros tipados `invalid_or_expired_code`, `invite_exhausted`, `not_authenticated`.
- Tabela `department_invitations`: `code text NOT NULL UNIQUE` com CHECK `length(code) BETWEEN 6 AND 64`, `status`, `use_count`, `max_uses`, `expires_at`. A auditoria (`create_invite`/`accept_invite`) é gravada pela própria RPC; o INSERT direto em `department_audit_logs` é REVOGADO para `authenticated` (20260928530000).

CRITÉRIO DE PRONTO
1. Os 4 testes vermelhos passam a provar o contrato ATUAL, sem reintroduzir `department_invites` nem geração de código no cliente: (a) `useCreateDepartmentInvite` chama a RPC `create_department_invite` com `p_department_id`/`p_max_uses`/`p_expires_hours` e NÃO escreve em tabela nenhuma; (b) a auditoria de `create_invite` é da RPC (o cliente não faz INSERT em `department_audit_logs`); (c) em `rls-contract.test.ts`, a asserção de contrato de schema mira `department_invitations` (o snapshot `supabase/schema-manifest.json` tem as duas tabelas).
2. Nenhum teste existente apagado sem substituto — o `rls-contract.test.ts` continua provando contrato de schema real, com o esperado vindo do manifesto, não de fixture própria.
3. `npx vitest run src/hooks/team-chat/__tests__` verde e `zapp-verify . --rapido` verde.

NÃO TOCAR: `src/hooks/team-chat/useDepartmentManagement.ts` — o contrato que ele usa está certo; se algum teste exigir mudança nele, comente no cartão em vez de alterar.

Events (19):
  [2026-10-08 23:49] created {'assignee': 'worker', 'status': 'todo', 'parents': ['t_aafdba3e'], 'creator_task_id': 't_aafdba3e', 'tenant': None, 'workspace_kind': 'scratch', 'workspace_path': None, 'branch_name': None, 'project_id': None, 'skills': None, 'goal_mode': None, 'model_override': None, 'provider_override': None}
  [2026-10-08 23:49] dependency_wait {'reason': 'parent_not_done', 'parent': 't_aafdba3e'}
  [2026-10-08 23:53] promoted
  [2026-10-08 23:53] reprioritized {'priority': 1}
  [2026-10-08 23:53] assigned {'assignee': 'workertestes', 'from': 'worker'}
  [2026-10-08 23:54] reprioritized {'priority': 9}
  [2026-10-08 23:55] [run 3661] claimed {'lock': 'Joaquim:26104', 'expires': 1791515435, 'run_id': 3661}
  [2026-10-08 23:55] [run 3661] spawned {'pid': 38968, 'started_at': '|179151453527'}
  [2026-10-08 23:55] [run 3661] heartbeat
  [2026-10-08 23:56] [run 3661] heartbeat
  [2026-10-08 23:57] [run 3661] heartbeat
  [2026-10-08 23:58] [run 3661] heartbeat
  [2026-10-09 00:00] [run 3661] heartbeat
  [2026-10-09 00:01] [run 3661] heartbeat
  [2026-10-09 00:02] [run 3661] heartbeat
  [2026-10-09 00:02] [run 3661] heartbeat {'note': '2 arquivos de teste reescritos no contrato atual; prova por mutação feita (4 vermelhos com o hook antigo, 47 verdes depois); rodando zapp-verify --rapido'}
  [2026-10-09 00:03] [run 3661] heartbeat
  [2026-10-09 00:04] [run 3661] heartbeat
  [2026-10-09 00:05] [run 3661] heartbeat

Runs (1):
  #3661 running      @workertestes  active  2026-10-08 23:55
