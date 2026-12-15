# F12 — Autorização por is_admin_or_supervisor

- **Estado**: IMPLEMENTADO (reverificado em 15/12/2026)
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Autorização por is_admin_or_supervisor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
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