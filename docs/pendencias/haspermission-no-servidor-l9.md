# L9 — hasPermission no servidor

- **Estado**: IMPLEMENTADO (17/12/2026) — gate server-backed na escrita da matriz de permissões
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)

## Descrição e origem

hasPermission no servidor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Policy server
- **Existe hoje** (evidência da auditoria): src/hooks/system/usePermissions.ts client-side
- **Falta**: RPC/policy (reverificado 10/12/2026 — a RPC `user_has_permission` já existe e já gateia a ROTA real em `ProtectedRoute.tsx` via `RoleService.checkPermission`. O gap real é outro: o hook genérico `usePermissions.ts.hasPermission` usado para proteger AÇÕES/botões só checa uma lista carregada no navegador, nunca chama o servidor — `checkPermissionServer` existe mas só é referenciado no mock de teste, nenhum componente de produção o usa. Decisão do dono: quais ações/botões específicos precisam de gate server-backed (risco de bypass client-side) vs. os que já são protegidos por RLS na escrita final.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, RLS/permissões, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Policy server
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Execução 17/12/2026
Fechado o gap que a reverificação de 10/12 apontou: `checkPermissionServer` existia em
`usePermissions.ts:124` mas só era referenciado no mock de teste — nenhum componente de produção o
chamava, então ações protegidas "por permissão" só valiam pela lista carregada no navegador.

Onde doía de verdade: `PermissionMatrix` (a tela que escreve `role_permissions`) não checava permissão
nenhuma no cliente. Qualquer usuário autenticado via os checkboxes habilitados e só descobria a
recusa ao salvar, pelo erro de RLS (`new row violates row-level security policy`).

- `handleToggle` agora chama `checkPermissionServer('manage_users')` antes de escrever; nega com aviso
  e não toca no banco. O gate é do servidor (`user_has_permission`, SECURITY DEFINER) — a lista local
  não vale como prova.
- O checkbox também fica desabilitado para quem não tem `manage_users` na lista local, para a tela não
  oferecer o que vai ser recusado. É UX, não segurança: a barreira real continua sendo a RPC + a RLS
  admin-only de `role_permissions`.

O que já estava certo e não foi tocado: a RLS de escrita `"Admins can manage role permissions"`
(`is_admin(auth.uid())`, de `20260830080000`), a RPC `user_has_permission` (corpo e `search_path` de
`20261016170000`) e o gate de rota em `ProtectedRoute.tsx:186`.

Verificado: `PermissionMatrix.test.tsx` 5/5 (2 testes novos provam o gate — falham se o fix sai);
`tsc --noEmit` limpo; 39 arquivos / 283 testes verdes em `permissions`, `hooks/system`, `pages/admin`.
