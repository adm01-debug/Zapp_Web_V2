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
- **Falta**: Nada no código do repositório; produção precisa aplicar `20261214120000` (RPCs de membro e convite) na próxima subida de migrations.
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
- **Código do convite fora de `details`**: a mesma migration grava `invite_created` sem o `code` (`:168`, `:238`); `20261214120000_team_chat_membros_e_convite_rpc.sql` grava `invite_revoked`, `member_added` e `member_removed` só com ids e nomes.
- **Frontend**: `src/hooks/team-chat/teamChatTypes.ts:37-62` lista o conjunto aceito pelo CHECK e `src/components/team-chat/department-management/DepartmentAuditView.tsx:10-31` rotula os 22 verbos — nenhuma ação aparece crua na tela.
- **Produção**: a constraint ativa é a união compatível de 22 verbos, `NOT VALID`, da `20261030143745_team_chat_audit_actions_legacy_compat.sql` — nenhum verbo legado é rejeitado e nenhuma linha histórica se perde.
- **Provado em Postgres descartável**: `scripts/db-audit/department-invite-contract-audit-vocabulary.test.sh` blocos B e E (todos PASS).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem main --> - **Estado**: PARCIAL
<!-- origem main --> - **Falta**: Unificar vocabulário
- **RPC de membro/convite**: o codigo que fecha o `Falta` desta ficha (`20261214120000_team_chat_membros_e_convite_rpc.sql`) esta pronto e verificado na branch `revisor/team-chat-rpc-membros-261214-1245`; nao entrou aqui para nao conflitar com a PR #3837, que toca os mesmos arquivos `src/hooks/team-chat/useDepartmentManagement.ts` e `src/integrations/supabase/types.ts`.
