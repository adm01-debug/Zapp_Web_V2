# TC-18 — Vocabulário único de auditoria de departamento

- **Estado**: ✅ IMPLEMENTADO (14/12/2026)
- **Prioridade**: P3
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Vocabulário único de auditoria de departamento.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: 8 verbos, código fora de details
- **Existe hoje** (evidência da auditoria): 20261006213734:70-76 só acrescentou whatsapp_updated aos 12 verbos antigos; create_department_invite grava o código em details (20260928520000:6)
- **Falta**: aplicar a migration `20261214120100_team_chat_membros_e_convite_rpc.sql` em produção (vai junto com a PR #4345, na próxima subida de migrations).
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Trilha de auditoria confusa

## Dependências

Nenhuma registrada.

## Critério de aceite

- 8 verbos, código fora de details
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Verificação — 14/12/2026

- **Vocabulário canônico entregue**: `supabase/migrations/20261007012808_department_invite_contract_audit_vocabulary.sql:59-70` define os 8 verbos (`invite_created`, `invite_revoked`, `invite_accepted`, `member_added`, `member_removed`, `whatsapp_updated`, `department_transferred`, `access_requested`).
- **Código do convite fora de `details`**: a mesma migration grava `invite_created` sem o `code` (`:168`, `:238`); `20261214120100_team_chat_membros_e_convite_rpc.sql` grava `invite_revoked`, `member_added` e `member_removed` só com ids e nomes.
- **Frontend**: `src/hooks/team-chat/teamChatTypes.ts:37-62` lista o conjunto aceito pelo CHECK e `src/components/team-chat/department-management/DepartmentAuditView.tsx:10-31` rotula os 22 verbos — nenhuma ação aparece crua na tela.
- **Produção**: a constraint ativa é a união compatível de 22 verbos, `NOT VALID`, da `20261030143745_team_chat_audit_actions_legacy_compat.sql` — nenhum verbo legado é rejeitado e nenhuma linha histórica se perde.
- **Provado em Postgres descartável**: `scripts/db-audit/department-invite-contract-audit-vocabulary.test.sh` blocos B e E (todos PASS).

- **RPC de membro/convite — entregue**: a versão ativa é `supabase/migrations/20261214120100_team_chat_membros_e_convite_rpc.sql` (`add_department_member`, `remove_department_member`, `revoke_department_invite`), autorizando por `public.is_admin_or_supervisor(auth.uid())` (`:31`, `:82`, `:135`). O número `20261214120000` nunca chegou à `main`: a migration de mesmo conteúdo subiu como `20261214120100` na PR #4345 (com a `20261212000100_tc005_membros_e_convites_por_rpc.sql`). Aplica-se junto com a #4345.

- **Correção de 22/12/2026**: o texto anterior deste bloco citava `useDepartmentManagement.members-rpc.test.tsx` 4/4. A versão que está de fato na PR #4345 é `src/hooks/team-chat/__tests__/useDepartmentManagement.auditoria-rpc.test.tsx`, que prova que as três mutações chamam RPC e não tocam `department_audit_logs`; é ele que passa com o hook da #4345.
