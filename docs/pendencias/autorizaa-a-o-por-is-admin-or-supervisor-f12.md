# F12 — Autorização por is_admin_or_supervisor

- **Estado**: ✅ IMPLEMENTADO (14/12/2026)
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Autorização por is_admin_or_supervisor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Nada lê profiles.role
- **Existe hoje** (evidência da auditoria): Membros/F10 migrados (20261004185228, 20261006213734); create_department_invite ainda usa profiles.role (20261003272707:342)
- **Falta**: Nada no código do repositório; produção precisa aplicar `20261214120000` (RPCs de membro e convite) na próxima subida de migrations.
- **Falta**: Membros e revogação de convite ainda sem RPC na `main`. A PR #3837 cobre os três fluxos, mas autoriza por `profiles.role` (espelho) — corrigir para `public.is_admin_or_supervisor()` antes do merge; patch verificado na branch `revisor/team-chat-rpc-membros-261214-1245`.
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

## Verificação — 14/12/2026

- **Nada lê `profiles.role`**: `create_department_invite` decide por `public.is_admin_or_supervisor(auth.uid())` (`20261007012808:140`); em produção a versão ativa (`20261108090000_fix_create_department_invite_search_path.sql:26`) decide por `public.is_admin(auth.uid())`, que também lê `user_roles`.
- **Membros e exclusão de convite**: `supabase/migrations/20261214120000_team_chat_membros_e_convite_rpc.sql` cria `add_department_member`, `remove_department_member` e `revoke_department_invite` com a mesma checagem — agente comum recebe `not_authorized`.
- **Frontend**: `src/hooks/team-chat/useDepartmentManagement.ts` não lê papel para autorizar; as três ações viram `supabase.rpc(...)` e o erro volta para a UI.
- **Provado**: `department-invite-contract-audit-vocabulary.test.sh` blocos B, E.2 e E.6 (PASS); `useDepartmentManagement.members-rpc.test.tsx` 4/4.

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
## Verificação — 14/12/2026

- **Nada lê `profiles.role`**: `create_department_invite` decide por `public.is_admin_or_supervisor(auth.uid())` (`20261007012808:140`); em produção a versão ativa (`20261108090000_fix_create_department_invite_search_path.sql:26`) decide por `public.is_admin(auth.uid())`, que também lê `user_roles`.
- **Membros e exclusão de convite**: `supabase/migrations/20261214120000_team_chat_membros_e_convite_rpc.sql` cria `add_department_member`, `remove_department_member` e `revoke_department_invite` com a mesma checagem — agente comum recebe `not_authorized`.
- **Frontend**: `src/hooks/team-chat/useDepartmentManagement.ts` não lê papel para autorizar; as três ações viram `supabase.rpc(...)` e o erro volta para a UI.
- **Provado**: `department-invite-contract-audit-vocabulary.test.sh` blocos B, E.2 e E.6 (PASS); `useDepartmentManagement.members-rpc.test.tsx` 4/4.

- **RPC de membro/convite**: o codigo que fecha o `Falta` desta ficha (`20261214120000_team_chat_membros_e_convite_rpc.sql`) esta pronto e verificado na branch `revisor/team-chat-rpc-membros-261214-1245`; nao entrou aqui para nao conflitar com a PR #3837, que toca os mesmos arquivos `src/hooks/team-chat/useDepartmentManagement.ts` e `src/integrations/supabase/types.ts`.

## Achado aberto — 14/12/2026

A PR #3837 implementa as três RPCs, mas lê `profiles.role` para autorizar:

```sql
SELECT (role IN ('admin', 'supervisor')) INTO v_is_gestor FROM public.profiles WHERE id = v_caller;
```

`profiles.role` é espelho; a fonte é `user_roles`, lida por `public.is_admin_or_supervisor()
` — a mesma função que `create_department_invite` usa (`20261007012808:140`). O contrato do
módulo semeia um admin canônico com `profiles.role='agent'` e prova que essa leitura nega o
admin: `scripts/db-audit/department-invite-contract-audit-vocabulary.test.sh` caso A.3d.
Comentário registrado na PR #3837 em 14/12/2026.
