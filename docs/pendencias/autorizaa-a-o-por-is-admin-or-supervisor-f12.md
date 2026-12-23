# F12 — Autorização por is_admin_or_supervisor
- **Estado**: PARCIAL
- **Em andamento**: PR #3817 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação
## Descrição e origem
Autorização por is_admin_or_supervisor.
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).
## Estado real conferido
- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Nada lê profiles.role
- **Existe hoje** (evidência da auditoria): Membros/F10 migrados (20261004185228, 20261006213734); create_department_invite ainda usa profiles.role (20261003272707:342)
- **Falta**: Migrar o restante
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Camadas afetadas
RLS/permissões
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
Admin por user_roles pode ser negado
## Dependências
Nenhuma registrada.
## Critério de aceite
- Nada lê profiles.role
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Reverificação 12/12/2026
- **`create_department_invite` já não lê `profiles.role`**: `supabase/migrations/20261108090000_fix_create_department_invite_search_path.sql:29` autoriza por `public.is_admin(auth.uid())` (antes, `20261003272707_reconcile_local_replay_with_canonical.sql:342`).
- **Ainda leem `profiles.role`** — critério "Nada lê profiles.role" não cumprido:
  - `20261010024534_request_department_access_rpc.sql:52`
  - `20261011131142_request_department_access_rpc.sql:48`
  - `20261013140359_crisis_room_snapshot.sql:78` e `:88`
  - `20261107143000_reconciliar_rls_department_policies.sql:38`
- **Em execução por outro agente**: PR #3817 (`fix(rls): migra transfer_dept, dept_audit e whatsapp_mode para is_admin…`) — cobre 3 consumidores, não os 4 acima.
- Continua **PARCIAL**: os leitores restantes são os listados. Não reabrir como "não implementado".
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3970 --> - **Em andamento**: PR #3817 (trata deste item; conferir o estado antes de refazer)
- **Estado**: IMPLEMENTADO (reverificado em 15/12/2026)
- **Planejado**: Nada lê profiles.role (como fonte de autorização).
- **Existe hoje** (evidência da auditoria): Membros/F10 migrados (20261004185228, 20261006213734); `create_department_invite` ainda usava `profiles.role` no snapshot `20261003272707:342` — superado por `20261108090000_fix_create_department_invite_search_path.sql:29`.
- **Falta**: — (nada).
## Conferência de 15/12/2026 (banco de produção, project ref `tnnnlkbymytvtqngbbqh`)
Consultas read-only via Management API (`POST /v1/projects/{ref}/database/query`):
1. **Funções** — `select proname from pg_proc p join pg_namespace n ... where n.nspname='public' and p.prosrc ~* 'profiles\s*\.\s*role'` → **0 linhas**.
2. **Policies** — `pg_policies` com `qual`/`with_check` contendo `profiles.role` → **0 linhas**.
3. **Views** — `information_schema.views` com definição contendo `profiles.role` → **0 linhas**.
4. **Helpers de autorização existem**: `public.is_admin(uuid)` e `public.is_admin_or_supervisor(uuid)` presentes em `pg_proc`.
5. **`create_department_invite` em produção** (`pg_get_functiondef`) → guarda `if not public.is_admin(auth.uid()) then return jsonb_build_object('ok', false, 'error', 'not_authorized')`. Não lê `profiles.role`; o ponto citado pela auditoria (`20261003272707:342`) já foi substituído pela migration `20261108090000`.
## Como a autorização funciona hoje
- Fonte de verdade dos papéis: tabela `user_roles` — documentado em `src/hooks/admin/useMatrizDeIdentidades.ts:25` ("`profiles.role` — cache; a verdade são os papéis de `user_roles`") e `:63`.
- `profiles.role` permanece apenas como rótulo/cache de tela (ex.: `AgentsView.tsx:232`, `useRolesPageState.ts:108`), nunca como decisão de permissão no banco.
**Conclusão**: o critério do card ("nada lê `profiles.role` para autorizar") está satisfeito no banco de produção e no código da `main`. Nenhum trabalho pendente.
<!-- origem main --> - **Estado**: PARCIAL
<!-- origem main --> - **Falta**: Migrar o restante
<!-- origem 3963 --> - **Estado**: PARCIAL
<!-- origem 3963 --> - **Planejado**: Nada lê profiles.role
<!-- origem 3963 --> - **Existe hoje** (evidência da auditoria): Membros/F10 migrados (20261004185228, 20261006213734); create_department_invite ainda usa profiles.role (20261003272707:342)
<!-- origem 3963 --> - **Falta**: Migrar o restante
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3963 --> ## Camadas afetadas
<!-- origem 3963 --> RLS/permissões
<!-- origem 3963 --> ## Regras de negócio aplicáveis
<!-- origem 3963 --> Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
<!-- origem 3963 --> ## Raio de impacto
<!-- origem 3963 --> Admin por user_roles pode ser negado
<!-- origem 3963 --> ## Dependências
<!-- origem 3963 --> Nenhuma registrada.
<!-- origem 3963 --> ## Critério de aceite
<!-- origem 3963 --> - Nada lê profiles.role
<!-- origem 3963 --> - Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
<!-- origem 4013 --> ## Reverificação 12/12/2026
<!-- origem 4013 --> - **`create_department_invite` já não lê `profiles.role`**: `supabase/migrations/20261108090000_fix_create_department_invite_search_path.sql:29` autoriza por `public.is_admin(auth.uid())` (antes, `20261003272707_reconcile_local_replay_with_canonical.sql:342`).
<!-- origem 4013 --> - **Ainda leem `profiles.role`** — critério "Nada lê profiles.role" não cumprido:
<!-- origem 4013 -->   - `20261010024534_request_department_access_rpc.sql:52`
<!-- origem 4013 -->   - `20261011131142_request_department_access_rpc.sql:48`
<!-- origem 4013 -->   - `20261013140359_crisis_room_snapshot.sql:78` e `:88`
<!-- origem 4013 -->   - `20261107143000_reconciliar_rls_department_policies.sql:38`
<!-- origem 4013 --> - **Em execução por outro agente**: PR #3817 (`fix(rls): migra transfer_dept, dept_audit e whatsapp_mode para is_admin…`) — cobre 3 consumidores, não os 4 acima.
<!-- origem 4013 --> - Continua **PARCIAL**: os leitores restantes são os listados. Não reabrir como "não implementado".
