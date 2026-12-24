# L9 — hasPermission no servidor

- **Estado**: NÃO IMPLEMENTADO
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