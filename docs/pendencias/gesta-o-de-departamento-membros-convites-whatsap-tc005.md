# TC-005 — Gestão de departamento (membros, convites, WhatsApp, auditoria, "Entrar via código", admin abre canal)

- **Estado**: PARCIAL (reverificado em 12/12/2026)
- **Prioridade**: P1
- **Reverificado (12/12/2026)**: a gestão de departamento já está ligada na UI — `src/components/team-chat/TeamChatView.tsx:35,137` passa `canManageDepartments={adminDepartamentos === true}` (PR #3777, conteúdo byte-a-byte na main) e `DepartmentManagementDialog` monta as quatro abas (membros, convites, WhatsApp, auditoria). Convite e entrada por código passam por RPC (`create_department_invite` / `accept_department_invite`, tela `EnterDepartmentByCode.tsx`) e o WhatsApp por `set_department_whatsapp_config`; as três assinaturas foram conferidas em produção e batem com o que o frontend chama. Furo remanescente: as mutations de membro e de revogação de convite ainda escreviam `department_audit_logs` pelo cliente, mas a policy de INSERT foi revogada em `20261107143000_reconciliar_rls_department_policies.sql:27` — o insert era recusado e o erro engolido, então a auditoria de `add_member`/`remove_member`/`delete_invite` nunca era gravada. Corrigido por `20261212000100_tc005_membros_e_convites_por_rpc.sql` (`add_department_member`, `remove_department_member`, `delete_department_invite`), com os verbos canônicos `member_added` / `member_removed` / `invite_revoked`. A migration aguarda autorização de DDL (regra 8).
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Gestão de departamento (membros, convites, WhatsApp, auditoria, "Entrar via código", admin abre canal).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Tudo por RPC segura; "Entrar via código"; admin acessa qualquer canal
- **Existe hoje** (evidência da auditoria): Inacessível: TeamChatView.tsx:33-38 não passa canManageDepartments (botão em TeamConversationList.tsx:191); salvar WhatsApp grava na tabela inexistente department_whatsapp_configs com @ts-expect-error (useDepartmentManagement.ts:243-246); auditoria inserida direto com user.id (:144,165,189,213,248); membros por UPDATE em profiles (:185,209); leitura do modo por get_department_whatsapp_mode (20261009170000) ok; bloqueio de canal sem saída (TeamChatPanel.tsx:27,77-95 só "Solicite um convite")
- **Falta**: Ligar UI à RPC get/set_department_whatsapp_config (F10 já no banco), convites, entrada por código, override de admin
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Ninguém administra canais de departamento; agente bloqueado não tem como entrar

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
