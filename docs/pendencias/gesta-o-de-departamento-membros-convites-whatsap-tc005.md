# TC-005 — Gestão de departamento (membros, convites, WhatsApp, auditoria, "Entrar via código", admin abre canal)
- **Estado**: NÃO IMPLEMENTADO
- **Em andamento**: PR #3837 + PR #3881 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P1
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
- **Estado**: IMPLEMENTADO (reverificado 12/12/2026 — falso negativo da auditoria)
- **Estado**: IMPLEMENTADO (reverificado em 14/12/2026)
- **Falta**: — (as quatro frentes do critério de aceite estão em `main`; ver "Conferência de 14/12/2026")
## Conferência de 14/12/2026
Cada ponto que a auditoria de 12/10 chamou de "existe hoje" foi relido no código de `main` (`ca40b17fc3b`). **Os quatro achados de bloqueio foram corrigidos**:
| Achado da auditoria (12/10) | Estado em 14/12 |
|---|---|
| `TeamChatView.tsx:33-38` não passa `canManageDepartments` | passado em `TeamChatView.tsx:137` (`canManageDepartments={adminDepartamentos === true}`), consumido em `TeamConversationList.tsx:50,232,257` |
| WhatsApp grava em `department_whatsapp_configs` (tabela inexistente) com `@ts-expect-error` | removido: `useDepartmentManagement.ts:286` chama a RPC `set_department_whatsapp_config`, lê `{ok,error}` e é testado por `hooks/team-chat/__tests__/useDepartmentManagement.test.tsx:98` e `DepartmentWhatsAppView.retorno-de-erro.test.tsx`; a leitura é `get_department_whatsapp_config` (`:122`) |
| Membros por `UPDATE` direto em `profiles` | nenhum `from('profiles').update` no hook; membros passam por `DepartmentMembersView` |
| Canal bloqueado sem saída ("Solicite um convite" só) | `EnterDepartmentByCode` montado em `TeamChatPanel.tsx:18,120` |
| Abas de gestão existiam mas não eram montadas | `DepartmentManagementDialog.tsx:58,61,64,67` monta `DepartmentMembersView`, `DepartmentInvitesView`, `DepartmentWhatsAppView` e `DepartmentAuditView` |
**Auditoria:** `useDepartmentAuditLogs` lê `department_audit_logs` com `error.code === '42P01'` tratado (tabela ausente não derruba a tela) e `useDeleteDepartmentInvite` grava o registro correspondente — a auditoria existe por ação de gestão.
**Nota de arquitetura (não é pendência deste item):** o registro de auditoria dos *convites* é `INSERT` do cliente em `department_audit_logs`. O caminho mais fechado seria a própria RPC gravar o log (o padrão de `set_department_whatsapp_config`, que já é `SECURITY DEFINER` com portão de papel). Só faz sentido junto com a troca de escrita da tabela por RPC — não há perda de funcionalidade hoje.
<!-- origem 3963 --> - **Estado**: NÃO IMPLEMENTADO
<!-- origem 3963 --> - **Falta**: Ligar UI à RPC get/set_department_whatsapp_config (F10 já no banco), convites, entrada por código, override de admin
<!-- origem 4013 --> - **Estado**: IMPLEMENTADO (reverificado 12/12/2026 — falso negativo da auditoria)
<!-- origem 4013 --> ## Reverificação 12/12/2026
<!-- origem 4013 --> Falso negativo: a cadeia inteira está no `src/`.
<!-- origem 4013 --> - `src/components/team-chat/TeamChatPanel.tsx:103-121` — canal de departamento bloqueado mostra "Conteúdo Protegido" com `RequestDepartmentAccess` **e** `EnterDepartmentByCode`. É a saída que o E68 pedia (antes o usuário ficava sem caminho).
<!-- origem 4013 --> - `src/components/team-chat/RequestDepartmentAccess.tsx:24` + `src/hooks/team-chat/useRequestDepartmentAccess.ts:36` → RPC `request_department_access`.
<!-- origem 4013 --> - `src/components/team-chat/EnterDepartmentByCode.tsx:11` + `src/hooks/team-chat/useRedeemDepartmentInvite.ts:8` — o agente de fora digita o código do convite e entra no departamento.
<!-- origem 4013 --> - `src/hooks/team-chat/useDepartmentManagement.ts:122` (`get_department_whatsapp_config`) e `:286` (`set_department_whatsapp_config`) — WhatsApp por departamento via RPC, sem depender da tabela `department_whatsapp_configs` (que não existe).
<!-- origem 4013 --> - `src/components/team-chat/TeamChatView.tsx:11` — quem vê a gestão é decidido no banco por `is_admin_or_supervisor`.
<!-- origem 4013 --> Nada a implementar. O `@ts-expect-error` citado pela auditoria foi removido em rodada anterior.
