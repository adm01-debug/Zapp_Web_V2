# TC-005 — Gestão de departamento (membros, convites, WhatsApp, auditoria, "Entrar via código", admin abre canal)

- **Estado**: IMPLEMENTADO (reverificado 12/12/2026 — falso negativo da auditoria)
- **Estado**: PARCIAL (reverificado em 15/12/2026 — só falta o override de admin, que exige decisão do dono)
- **Prioridade**: P1
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Gestão de departamento (membros, convites, WhatsApp, auditoria, "Entrar via código", admin abre canal).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido (15/12/2026)

O que a auditoria de 12/10 dava como inexistente **já está na `main`** e conferido no código:

| Item planejado | Onde está | Evidência |
|---|---|---|
| Botão de gestão visível para quem gerencia | `src/components/team-chat/TeamChatView.tsx:35,137` | `canManageDepartments={adminDepartamentos === true}`, e `useCRMAdminAccess` lê `is_admin_or_supervisor` do banco (`src/hooks/crm/useCRMAdminAccess.ts`), não do front |
| Aba de membros/convites/WhatsApp/auditoria | `DepartmentManagementDialog` + `department-management/*` | as quatro abas montadas |
| WhatsApp do departamento por RPC | `useDepartmentWhatsAppCredentials` / `useSaveDepartmentWhatsApp` | RPCs `get_department_whatsapp_config` e `set_department_whatsapp_config`; a tabela inexistente `department_whatsapp_configs` saiu |
| "Entrar via código" | `src/components/team-chat/EnterDepartmentByCode.tsx` + `useRedeemDepartmentInvite` | RPC `accept_department_invite` |
| Convite criado no banco | `useCreateDepartmentInvite` | RPC `create_department_invite` |

### O furo que restava — auditoria apagada em silêncio (corrigido nesta PR)

As três mutations de membro e de revogação de convite ainda escreviam
`department_audit_logs` **pelo cliente** e faziam `UPDATE public.profiles` direto:

- `src/hooks/team-chat/useDepartmentManagement.ts:190,214,238` (versão da `main`)
- a policy de INSERT em `department_audit_logs` foi revogada em
  `20261107143000_reconciliar_rls_department_policies.sql` — só as policies de
  `SELECT` existem hoje (conferido em produção: `dept_audit_select_own_dept`) — logo o
  insert era **recusado** e o erro engolido (`await` sem checagem): a mudança de membro
  era aplicada e o registro de auditoria **sumia**;
- o ator era gravado como `user.id` (auth uid), mas `department_audit_logs.profile_id`
  tem FK para `profiles.id` — e em produção `profiles.id = user_id` em **0 de 11**
  perfis. Mesmo com policy, o insert violaria a FK;
- a revogação de convite fazia `DELETE` em `department_invitations`, cuja policy de
  escrita é `is_admin` **apenas**: supervisor via a lista de convites
  (`department_invitations_select_admin_supervisor`) mas **não conseguia revogar**.

Conferido em produção (projeto `tnnnlkbymytvtqngbbqh`, 15/12/2026): a tabela
`department_audit_logs` tem **zero linhas** — nenhuma ação de gestão de departamento foi
auditada até hoje.

### Correção (migration `20261212000100_tc005_membros_e_convites_por_rpc.sql`)

Três RPCs `SECURITY DEFINER` que fazem operação **e** auditoria na mesma transação, com o
ator resolvido no servidor por `current_profile_id()`:

| RPC | Auditoria gravada | Recusas devolvidas |
|---|---|---|
| `add_department_member(p_department_id, p_profile_id)` | `member_added` | `not_authenticated`, `not_authorized`, `department_not_found`, `profile_not_found` |
| `remove_department_member(p_department_id, p_profile_id)` | `member_removed` | + `cannot_remove_self`, `member_not_in_department` |
| `delete_department_invite(p_invite_id)` | `invite_revoked` | + `invite_not_found` |

Os verbos `member_added` / `member_removed` / `invite_revoked` já estão no CHECK de
`department_audit_logs`; o código do convite (credencial de entrada) **não** vai para os
`details`. O hook passou a chamar as RPCs e a transformar `{ok:false, error}` em erro de
tela (`useDepartmentManagement.ts`), sem `UPDATE profiles` nem insert de auditoria pelo
cliente.

**Já está aplicada em produção** desde 12/12/2026 — `supabase_migrations.schema_migrations`
registra `20261212000100` / `tc005_membros_e_convites_por_rpc`. O arquivo entra na `main`
por esta PR (regra 8: DDL).

Provas executadas em 15/12/2026:

- definição das três funções em produção = corpo da migration (conferido por
  `pg_get_functiondef`), incluindo `SET search_path` e as guards;
- grants em produção = `authenticated`, `service_role`, `postgres` — **sem `anon`** e
  **sem `PUBLIC`** (`proacl` conferido: `postgres=X/postgres | authenticated=X/postgres |
  service_role=X/postgres`);
- `npx tsc --noEmit -p tsconfig.app.json` → exit 0;
- `npx vitest run src/hooks/team-chat src/components/team-chat` → **72 arquivos, 588
  testes verdes** (1 todo), incluindo os 4 testes novos de TC-005 (RPC no lugar da
  tabela, e `cannot_remove_self` chegando como erro).

## O que continua faltando — override de admin (BLOQUEADO no dono)

Critério de aceite da auditoria: "admin acessa qualquer canal". Hoje **não** acontece, e
não é bug de front:

- `src/components/team-chat/TeamChatPanel.tsx:27-30` bloqueia quem não é do departamento
  (`profileDeptId === convAny.department_id`);
- o banco bloqueia antes: `team_conversations` SELECT =
  `is_team_conversation_member(auth.uid(), id) OR created_by = <meu perfil>`;
  `team_messages` SELECT = `is_team_conversation_member(...)`; `team_conversation_members`
  SELECT = `is_team_conversation_member(...)` — **nenhuma** tem bypass de
  admin/supervisor (conferido em `pg_policies`, 15/12/2026).

Abrir isso é **duas decisões do dono**, não código:

1. **Produto/privacidade**: admin e supervisor passam a ler conversas privativas de
   qualquer departamento (RH, financeiro)? A auditoria de 12/10 planejava que sim; o
   desenho atual do banco escolheu que não.
2. Se sim: **DDL** (regra 8) mudando as três policies para incluir
   `is_admin_or_supervisor(auth.uid())`, mais um aviso visível na tela de que o acesso é
   de auditoria (para a leitura não ser silenciosa).

Até a decisão, o comportamento atual fica como está — não abri a porta por conta própria.

## Camadas afetadas

banco, functions, integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0).

## Raio de impacto

Sem a correção, toda ação de gestão de departamento (entrar, sair, revogar convite) ficava
**sem rastro de auditoria** e supervisor não conseguia revogar convite. Com ela, a
operação e o registro acontecem juntos no servidor.

## Dependências

F15–F17, F47

## Critério de aceite

- Tudo por RPC segura; "Entrar via código"; admin acessa qualquer canal
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

Falso negativo: a cadeia inteira está no `src/`.

- `src/components/team-chat/TeamChatPanel.tsx:103-121` — canal de departamento bloqueado mostra "Conteúdo Protegido" com `RequestDepartmentAccess` **e** `EnterDepartmentByCode`. É a saída que o E68 pedia (antes o usuário ficava sem caminho).
- `src/components/team-chat/RequestDepartmentAccess.tsx:24` + `src/hooks/team-chat/useRequestDepartmentAccess.ts:36` → RPC `request_department_access`.
- `src/components/team-chat/EnterDepartmentByCode.tsx:11` + `src/hooks/team-chat/useRedeemDepartmentInvite.ts:8` — o agente de fora digita o código do convite e entra no departamento.
- `src/hooks/team-chat/useDepartmentManagement.ts:122` (`get_department_whatsapp_config`) e `:286` (`set_department_whatsapp_config`) — WhatsApp por departamento via RPC, sem depender da tabela `department_whatsapp_configs` (que não existe).
- `src/components/team-chat/TeamChatView.tsx:11` — quem vê a gestão é decidido no banco por `is_admin_or_supervisor`.

Nada a implementar. O `@ts-expect-error` citado pela auditoria foi removido em rodada anterior.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: NÃO IMPLEMENTADO
<!-- origem 3970 --> - **Em andamento**: PR #3837 + PR #3881 (trata deste item; conferir o estado antes de refazer)
- [x] Membros, convites e WhatsApp por RPC segura, com auditoria gravada no servidor
- [x] "Entrar via código" (`EnterDepartmentByCode` + `accept_department_invite`)
- [ ] Admin acessa qualquer canal — **bloqueado** em decisão do dono (ver seção acima)
- [x] Integração de ponta a ponta sem regressão (588 testes verdes, tsc 0)
