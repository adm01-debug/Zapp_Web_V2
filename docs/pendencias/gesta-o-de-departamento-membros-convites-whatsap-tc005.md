# TC-005 — Gestão de departamento (membros, convites, WhatsApp, auditoria, "Entrar via código", admin abre canal)

- **Estado**: IMPLEMENTADO (reverificado 12/12/2026 — falso negativo da auditoria)
- **Prioridade**: P1
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Gestão de departamento (membros, convites, WhatsApp, auditoria, "Entrar via código", admin abre canal).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Tudo por RPC segura; "Entrar via código"; admin acessa qualquer canal
- **Existe hoje** (evidência da auditoria): Inacessível: TeamChatView.tsx:33-38 não passa canManageDepartments (botão em TeamConversationList.tsx:191); salvar WhatsApp grava na tabela inexistente department_whatsapp_configs com @ts-expect-error (useDepartmentManagement.ts:243-246); auditoria inserida direto com user.id (:144,165,189,213,248); membros por UPDATE em profiles (:185,209); leitura do modo por get_department_whatsapp_mode (20261009170000) ok; bloqueio de canal sem saída (TeamChatPanel.tsx:27,77-95 só "Solicite um convite")
- **Falta**: nada — os cinco sub-itens (RPC de WhatsApp, convites, entrada por código, override de admin, auditoria por RPC) estão entregues. Ver "Reverificado (12/12/2026)".
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Reverificado (12/12/2026) — entrega dos sub-itens que faltavam

Conferência contra o código da `main` e contra o banco de produção (`tnnnlkbymytvtqngbbqh`).

**Já estava entregue** (o texto de "Existe hoje" é da auditoria de 12/10 e ficou velho):

- Botão de gestão ligado: `TeamChatView.tsx:137` passa `canManageDepartments={adminDepartamentos === true}`,
  vindo de `useCRMAdminAccess()` (`src/hooks/crm/useCRMAdminAccess.ts:5`, RPC `is_admin_or_supervisor`).
- WhatsApp pela RPC: `useDepartmentManagement.ts:122` lê `get_department_whatsapp_config` e `:258` grava por
  `set_department_whatsapp_config`; a tabela `department_whatsapp_configs` não é mais tocada.
- Convites: `DepartmentInvitesView.tsx` (criar/copiar/apagar por `create_department_invite` +
  `delete_department_invite`) e `DepartmentMembersView.tsx` (`add_department_member`/`remove_department_member`).
- Auditoria por RPC: `DepartmentAuditView.tsx` + as RPCs de departamento gravam o log.
- Entrar via código: `EnterDepartmentByCode.tsx` → `useRedeemDepartmentInvite` → `accept_department_invite`.
- Quem não tem código: `RequestDepartmentAccess.tsx` → `request_department_access`.

**O gap real que sobrou** — "admin acessa qualquer canal":

- A lista mostrava o canal de departamento para admin (policy SELECT de `team_conversations` aceita
  `is_admin_or_supervisor(auth.uid())`), mas abrir o canal caía em "Conteúdo Protegido"
  (`TeamChatPanel.tsx:35`, gate só por `profile.department_id`) e a policy SELECT de `team_messages` só
  reconhecia membro, então o admin veria a conversa aberta e sem nenhuma mensagem.
- Entregue: `TeamChatPanel` considera `useCRMAdminAccess() === true` como acesso de leitura, e a migration
  `20261213090000_tc005_admin_le_canais_de_departamento.sql` alinha a policy de leitura de `team_messages`
  (`... OR is_admin_or_supervisor(auth.uid())`). **O INSERT continua exigindo vínculo**: o admin lê para
  auditar, não escreve no canal alheio.
- Teste: `TeamChatPanel.nao-membro.test.tsx` → "TC-005: admin/supervisor abre o canal de outro departamento".

**Pendência externa (não é código)**: decidir se o admin deve ver esses canais também na aba de busca e nos
relatórios de TMA por departamento; hoje o acesso é ao canal aberto.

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
<!-- origem 3881 --> - **Estado**: IMPLEMENTADO
