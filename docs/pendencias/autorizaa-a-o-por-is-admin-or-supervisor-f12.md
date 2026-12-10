# F12 — Autorização por is_admin_or_supervisor

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Autorização por is_admin_or_supervisor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Nada lê profiles.role
- **Reconferido em produção** (10/12/2026, MCP SELECT-only): `create_department_invite`
  já foi migrado em 20261102012200 (checa `is_admin(auth.uid())`; o
  `20261003272707:342` que a auditoria citava é a versão anterior, já substituída).
  Ainda restam, lendo `profiles.role` para autorizar em vez de
  `is_admin_or_supervisor()`/`user_roles`:
  `talkx_test_sends_owner_admin_read` (RLS; PR #3801 aberta corrige),
  `transfer_team_conversation_department` e a policy `dept_audit_select_own_dept`
  em `department_audit_logs` (corrigidos nesta mesma leva — ver migration
  `20261209073000_f12_r9_transfer_dept_dept_audit_is_admin.sql`), e
  `get_department_whatsapp_mode` (em correção em paralelo). `profiles.role` e
  `user_roles` **divergem de fato em produção hoje** (2 perfis admin só em cada
  lado) — confirma "Admin por user_roles pode ser negado" nos dois sentidos.
- **Falta**: `get_profile_role_for_check` (sem caller em `src/`, órfã) ainda expõe
  `profiles.role`; `crisis_room_snapshot`, `notify_searchbox_budget` e
  `request_department_access` também leem `profiles.role`, mas só para
  contagem/notificação (não para autorizar escrita) — decidir se "nada lê
  profiles.role" exige migrar esses também ou se ficam como exceção documentada.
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