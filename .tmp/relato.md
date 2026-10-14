Especialista: hugo

## O que mudou e por quê
- `src/lib/appRole.ts` (novo): guard `isAppRole` com a lista ÚNICA dos 4 papéis da V2 (`admin`, `supervisor`, `agent`, `special_agent`). Valor fora dela (``, `admin `, `owner`, `superadmin`) é recusado. Antes o `v as AppRole` de `AdminUsersTable` mandava qualquer string do Select para a RPC `admin_set_role`. O tipo `AppRole` continua vindo de uma fonte só (`role.service`, reexportado por `useUserRole`) — o arquivo novo só o consome.
- `src/components/admin/AdminUsersTable.tsx`: o Select de papel passou a `if (isAppRole(v)) onRoleChange(user.user_id, v)` — valor inválido não dispara a mutação (nem com o papel atual, que seria uma RPC inútil).
- `src/hooks/crm/useAgentReassignment.ts`: `onSuccess` das DUAS RPCs agora invalida `contatos` (`contacts-search`, `contacts-kpi`, `contacts-type-counts`), `conversas` (`conversation-tab-counts`, `agents-active-chats`, `agent-stats`) e War Room (`warroom-alerts`, `warroom-agents`, `warroom-queues`) via `invalidateQueries`. São os nomes REAIS do repositório: `['contacts']` e `['conversations']` não casam com query nenhuma (o prefixo de array não casa com `contacts-search`) e seriam no-op. Erro da RPC NÃO invalida (nada mudou no banco).

## Testes (novos)
- `src/lib/__tests__/appRole.test.ts` — aceita os 4, recusa `''`/`owner`/`superadmin`/`dev` e valor com espaço ou caixa diferente.
- `src/components/admin/__tests__/AdminUsersTable.papel-invalido.test.tsx` — dublê do `@/components/ui/select` entrega a string crua no `onValueChange` (é o boundary de verdade): inválido não chama `onRoleChange`; válido chama com o `user_id`.
- `src/hooks/crm/__tests__/useAgentReassignment.invalidacao.test.tsx` — chama a mutação REAL do hook e cobra cada chave; erro da RPC não invalida.

## Prova
- vermelho antes (mesmos 3 arquivos, sem o diff): `npx vitest run <3 arquivos>` → `Test Files 3 failed (3); Tests 3 failed | 3 passed (6)`
- verde depois: `npx vitest run <3 arquivos>` → `Test Files 3 passed (3); Tests 9 passed (9)`
- sem regressão na vizinhança: `npx vitest run src/components/admin/__tests__/ src/components/inbox/__tests__/AgentReassignmentPanel.rotulos-botao.test.tsx src/hooks/crm/__tests__/useAgentReassignment.invalidacao.test.tsx src/lib/__tests__/appRole.test.ts` → `Test Files 22 passed (22); Tests 77 passed (77)`
- verificação do cartão: `zapp-verify . --rapido` → `OK db_guard; OK tipos; OK lint; OK migrations` / `VERIFY: VERDE SEM BANCO (21s)`
  (na 1ª rodada o `tipos` ficou vermelho: `TS2322` no teste novo — `vi.fn()` sem assinatura não é atribuível a `(userId: string, role: AppRole) => void`; corrigido com `vi.fn<(userId: string, role: AppRole) => void>()` e re-rodado verde.)

## Já estava feito por outro cartão (provei)
- "só aceite `max_chats` inteiro 1..50 no envio": a tela já normaliza — `AdminView.tsx` traz `LIMITE_CHATS_MIN=1`, `LIMITE_CHATS_MAX=50` e `normalizarLimiteChats` (`Math.trunc` + clamp) aplicado no `onChange` e no envio, obra do cartão pai t_f1f716dd. Nada a fazer no hook.

## Pedidos abertos fora da minha área
- t_d801d1cf (workersql): CHECK `1..50` em `profiles.max_chats` e o comportamento de `max_chats` NULL em `reassign_overloaded_agents`. Evidência do furo: `supabase/schema-manifest.json` (retrato da produção) só lista em `profiles` as constraints `profiles_department_id_fkey`, `profiles_pkey`, `profiles_role_check`, `profiles_user_id_fkey`, `profiles_user_id_key` — nenhum CHECK em `max_chats`; e a migration `20260409100431` filtra `p.max_chats IS NOT NULL AND p.max_chats > 0`, ou seja, quem está com NULL nunca entra no balanceamento.
- t_1c38a0e7 (iris): `src/components/admin/AdminView.tsx:326` ainda faz `v as AppRole` no Select de papel do diálogo "Adicionar usuário" — mesmo defeito (a) do cartão, em arquivo que não é da minha lista.

## O que NÃO fiz e por quê
- Não toquei em `src/components/admin/AdminView.tsx`: fora de ARQUIVOS QUE PODE TOCAR. O achado está no `kanban_comment` e no cartão t_1c38a0e7.

## FAIXA DO PAI
commits `1ce886758b`, `ba1fbc3423`, `f86ead84e1`, `85cdfd1450` do cartão t_f1f716dd (iris) — trazidos por cherry-pick como dependência, NÃO são deste cartão. São eles que põem estes arquivos no diff: `src/components/admin/AdminView.tsx`, `src/components/admin/__tests__/AdminView.limiteChats.test.tsx`, `src/components/admin/__tests__/AdminView.a11y.test.tsx`, `src/components/admin/__tests__/AdminView.avatarRevogaUrl.test.tsx`, `src/components/admin/__tests__/AdminView.section-error-boundary.test.tsx`. NENHUM destes é alteração minha: os meus commits são `96d0eaf2d7` (6 arquivos: appRole, AdminUsersTable, useAgentReassignment + 3 testes), `c6bdfb9e6f`, `4345ffde02` e `be3165ed48` (só `.tmp/relato.md` e o teste novo) — nenhum toca `AdminView.tsx`; `git log --oneline -3 -- src/components/admin/AdminView.tsx` mostra `f86ead84e1` e `1ce886758b` (do t_f1f716dd). Trouxe a faixa porque o cartão declara a dependência do t_f1f716dd; sem ela o workspace não teria o pai.
