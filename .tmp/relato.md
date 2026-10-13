Especialista: worker

## O que mudou e por quê
- `docs/adr/ADR-009-permissoes-de-rota-e-special-agent.md` (novo): registra as duas decisões do cartão, com evidência `arquivo:linha`. O cartão pede `docs/decisoes/route-permissions-e-special-agent.md`, mas o diretório `docs/decisoes/` NÃO existe no V2 (o `docs/decisions/` está parado desde junho/2026); o diretório de decisões ATIVO é `docs/adr/` (ADR-001…ADR-008, com commits de 08–11/10/2026). Registro o caminho real: `docs/adr/ADR-009-permissoes-de-rota-e-special-agent.md`.
- Decisão 1 — NÃO portar o `route_permissions` dinâmico: o mecanismo da V3 é só de interface (`Zapp_Web_V3` `useRouteRoles.ts:30`, `ProtectedRoute.tsx:90`), não é fronteira de segurança; o V2 já tem autorização por papel × permissão (`PermissionMatrix.tsx:12-16`, `usePermissions.ts:99` via RPC `user_has_permission`) e gate por papel negando por padrão (`ProtectedRoute.tsx:121`, `AppRoutes.tsx:145,153`); a tabela não existe no V2 (`git grep -n "route_permissions" -- src supabase` vazio) e criá-la seria DDL, fora do escopo.
- Decisão 2 — NÃO remover `special_agent`: o V2 usa o papel em RLS (`20260909200000_harden_inbox_contact_authorization.sql:38,46`; `20260830120000_...sql:15-19`) e tem seed (`20260830090000_seed_special_agent_role_permissions.sql:8-11`); `git grep -n "special_agent" -- supabase/migrations` conta 30 ocorrências.
- Nenhum código de produto foi alterado (só o documento), como o cartão exige.

## Prova
- `git grep -n "special_agent" -- supabase/migrations | grep -i "role\|visibility"` → mostra o condicional real `20260909200000_harden_inbox_contact_authorization.sql:46: AND role_assignment.role = 'special_agent'` (e demais usos).
- `git grep -n "special_agent" -- supabase/migrations | wc -l` → `30`.
- `git grep -n "route_permissions" -- src supabase` → sem saída (a lacuna do V3 não existe no V2).
- Arquivo versionado: `git show --stat HEAD` → `1 file changed, 62 insertions(+)`, commit `662d066319`.
- Verificação do cartão: `zapp-verify . --rapido` → `OK dependencias / OK db_guard / OK tipos / OK lint / OK migrations` e `VERIFY: VERDE SEM BANCO (126s)`.

## O que NÃO fiz e por quê
- Não portei `route_permissions` nem removi `special_agent`: o cartão adota justamente essas duas decisões (não implementar).
- Não criei `docs/decisoes/`: o diretório não existe; usei o ativo (`docs/adr/`), como o cartão autoriza ("use o diretório de decisões que existir").
- Não decidi nada sobre exibir `special_agent` na UI da `PermissionMatrix`: é diferença de interface, fora deste cartão (registrada só como observação no ADR).
