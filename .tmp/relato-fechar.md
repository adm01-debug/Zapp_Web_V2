- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 22s;OK lint 160s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (09/10 00:06, gerados por máquina: valem mais que números escritos à mão)
```
 .../__tests__/departmentInviteCode.random.test.tsx | 146 +++++++-----
 src/hooks/team-chat/__tests__/rls-contract.test.ts |  62 ++++-
 .../__tests__/useDepartmentManagement.test.tsx     | 222 +++++++++++++++---
 ...rtmentWhatsAppCredentials.contrato-rpc.test.tsx |  46 ++--
 src/hooks/team-chat/useDepartmentManagement.ts     | 254 +++++++++++++++------
 5 files changed, 539 insertions(+), 191 deletions(-)
```
- Testes alterados neste cartão (4 arquivo[s]) rodados AGORA no seu commit: Test Files 4 passed (4);Tests 21 passed | 1 todo (22)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — padrão sensível: padrão:SECURITY DEFINER, padrão:\.delete\(\)|\bDELET, padrão:requireRole|isAdmin|, padrão:service_role|SERVICE, padrão:verifyHmac|signature

Especialista: worker (testes) (area-testes-do-produto)

## O que mudou e por quê

O contrato do convite de departamento mudou em `t_aafdba3e` (RPC `create_department_invite` +
tabela `department_invitations`), mas dois arquivos de teste ficaram pinando o contrato aposentado
(`department_invites` + código sorteado no cliente) e estavam vermelhos — 4 testes. Reescrevi os 4
para provar o contrato ATUAL, sem reintroduzir `department_invites` nem geração de código no cliente.

- `src/hooks/team-chat/__tests__/departmentInviteCode.random.test.tsx` (3 testes, os 3 vermelhos):
  o código do convite passou a ser gerado pelo SERVIDOR (`create_department_invite` →
  `gen_random_bytes`) e gravado com a auditoria `create_invite` na mesma transação (SECURITY
  DEFINER); o INSERT de auditoria do cliente é REVOGADO para `authenticated` (20260928530000).
  Os 3 testes agora provam: (1) o hook devolve EXATAMENTE o código que a RPC devolveu
  (`{ok:true, invite_id:'inv-9', code:'ZX9Y8W7V'}`) e chama a RPC com `p_department_id`/
  `p_max_uses: 1`/`p_expires_hours: 168`, sem tocar em `crypto.getRandomValues`; (2) o cliente não
  escreve em tabela nenhuma — `from()` nunca é chamado, então nem `department_invites` nem
  `department_audit_logs`; (3) `ok:true` sem `code` no retorno é erro
  (`create_department_invite_failed`) — o cliente nunca inventa o código. Nenhum teste foi apagado:
  são 3 no lugar de 3 (o arquivo foi reescrito, o caminho ficou o citado no cartão).
- `src/hooks/team-chat/__tests__/rls-contract.test.ts` (1 teste vermelho + o guarda de vacuidade):
  a asserção de contrato de schema mira `department_invitations` (contrato vivo), não a tabela
  aposentada; o esperado continua vindo de `supabase/schema-manifest.json`, nunca de fixture do
  próprio teste. O teste do `useCreateDepartmentInvite` deixa de procurar um INSERT que não existe
  mais e passa a conferir o que a produção realmente manda: zero aresta de tabela (`f.arestas`
  vazio) e os nomes dos parâmetros batendo com a assinatura do banco no manifesto
  (`f:create_department_invite(p_department_id uuid, p_max_uses integer, p_expires_hours integer)`,
  lida via `manifesto.functions`) + `department_invitations.code` presente no snapshot.

Provas por mutação (só a PRODUÇÃO revertida: `git checkout 7191519fe --
src/hooks/team-chat/useDepartmentManagement.ts` traz o hook no contrato antigo):
- ANTES: `npx vitest run src/hooks/team-chat/__tests__/departmentInviteCode.random.test.tsx src/hooks/team-chat/__tests__/rls-contract.test.ts` → `Test Files 2 failed (2); Tests 4 failed |
  3 passed | 1 todo (8)`, com os 4 erros certos — `AssertionError: expected undefined to deeply
  equal { ok: true, invite_id: 'inv-9', …(1) }`; `AssertionError: expected [ 'department_invites',
  …(1) ] to deeply equal []`; `AssertionError: promise resolved "undefined" instead of rejecting`;
  `AssertionError: expected [ { …(3) }, { …(3) } ] to deeply equal []` (as duas arestas do hook
  antigo: `department_invites` + `department_audit_logs`, o INSERT de auditoria do cliente).
- DEPOIS (produção restaurada, `git checkout HEAD -- …/useDepartmentManagement.ts`, `git status`
  limpo fora dos 2 testes): `npx vitest run src/hooks/team-chat/__tests__` →
  `Test Files 11 passed (11); Tests 47 passed | 1 todo (48)`.

## Base da branch (importa para a integração)
`dia/2026-10-08` ainda NÃO tem o commit do cartão pai (`a3677664`, `t_aafdba3e`): fiz
`git cherry-pick a3677664` no meu workspace para que a produção a que os testes pinam exista aqui —
sem ele os 4 testes não teriam como ficar verdes. Meu commit (`74773f7a4`) contém SÓ os 2 arquivos
de teste; o outro commit da branch é o do pai, com a autoria dele (`Author: hugo`).

## O que NÃO fiz e por quê
- Não toquei `src/hooks/team-chat/useDepartmentManagement.ts` (proibido pelo cartão): ele está
  idêntico ao `HEAD` (o `git status` após a mutação ficou limpo). Nenhum teste exigiu mudá-lo.
- Não toquei `supabase/schema-manifest.json`, migrations nem qualquer arquivo de guarda.
- Não removi teste nenhum: 3 testes no arquivo de código do convite (reescritos um a um) e o
  contrato de schema do `rls-contract.test.ts` segue de pé, lendo o manifesto.
- `zapp-verify . --rapido` → `OK db_guard 0s; OK tipos 15s; OK lint 145s; OK migrations 1s;
  VERIFY: VERDE SEM BANCO (161s)` — o modo rápido não roda testes nem banco; o banco local não foi
  verificado (nada aqui toca SQL).

## Pendências / achados fora do escopo
- `useAddDepartmentMember`/`useRemoveDepartmentMember` ainda fazem INSERT de auditoria no cliente
  (revogado para `authenticated`) — já registrado pelo cartão pai; é produção, não é meu diff.
