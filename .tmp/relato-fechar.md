- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 11s;OK lint 155s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (08/10 23:49, gerados por máquina: valem mais que números escritos à mão)
```
 .../__tests__/useDepartmentManagement.test.tsx     | 222 +++++++++++++++---
 ...rtmentWhatsAppCredentials.contrato-rpc.test.tsx |  46 ++--
 src/hooks/team-chat/useDepartmentManagement.ts     | 254 +++++++++++++++------
 3 files changed, 394 insertions(+), 128 deletions(-)
```
- Testes alterados neste cartão (2 arquivo[s]) rodados AGORA no seu commit: Test Files 2 passed (2);Tests 14 passed (14)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — padrão sensível: padrão:SECURITY DEFINER, padrão:\.delete\(\)|\bDELET, padrão:requireRole|isAdmin|, padrão:service_role|SERVICE, padrão:verifyHmac|signature

Especialista: Hugo (area-front-hooks)

## O que mudou e por quê

1. `src/hooks/team-chat/useDepartmentManagement.ts` — o hook falava o contrato aposentado.
   - **Convites**: `useDepartmentInvites` lê `department_invitations` (`status='pending'`, `expires_at > now`, `order created_at desc`); `useCreateDepartmentInvite` chama a RPC `create_department_invite` (código gerado no servidor com `gen_random_bytes`, auditoria na mesma transação) com `p_max_uses=1`/`p_expires_hours=168`, que preservam o comportamento anterior (7 dias, uso único — a RPC tem outros defaults, 1/72h); `useDeleteDepartmentInvite` revoga por `status='revoked'` (F76) e **falha se nenhuma linha for afetada** (RLS filtra sem dar erro); `useAcceptDepartmentInvite` (novo) chama `accept_department_invite` e transforma o `ok:false` tipado em erro (`invalid_or_expired_code`, `invite_exhausted`, `not_authenticated`).
   - **WhatsApp**: `useDepartmentWhatsAppCredentials` lê `get_department_whatsapp_config` — a RPC antiga `get_department_whatsapp_credentials` é `service_role`-only (20260928550000) e devolvia `access_denied` para `authenticated`; `useSaveDepartmentWhatsApp` grava por `set_department_whatsapp_config` em vez do upsert em `department_whatsapp_configs`, tabela que **não existe** no schema e era o único `@ts-expect-error` do arquivo.
   - Saíram: `generateInviteCode`/`secureRandomChars` (o código agora é do servidor), a tabela `department_invites`, a tabela `department_whatsapp_configs` e os INSERT de auditoria feitos pelo cliente — `INSERT/UPDATE/DELETE` em `department_audit_logs` estão REVOGADOS para `authenticated` desde 20260928530000 e o verbo `delete_invite` nem existe no `department_audit_logs_action_check`.
   - `types.ts` não tem a RPC de leitura: usei **cast local** (`rpcForaDosTipos`, comentado) chamando o mesmo nome/parâmetro da migration 20261006213734, sem editar o arquivo de tipos.
   - `evolution_url`: não existe coluna de URL no banco (`departments.whatsapp_instance_id`). O campo continua na interface porque `DepartmentWhatsAppView` (camada de tela, fora de escopo) o lê, e passa a espelhar o `instance_id` da RPC — sem isso o campo voltaria vazio depois de salvar. Na escrita aceita tanto a interface nova (`instance_id`, `api_key`) quanto os nomes antigos, para nenhum valor digitado ser descartado em silêncio. O cartão de tela F77 troca o rótulo por "Instance ID".

2. `src/hooks/team-chat/__tests__/useDepartmentManagement.test.tsx` — reescrito para o contrato vivo, chamando os hooks REAIS (react-query real, fronteira Supabase dublada): leitura em `department_invitations` e nunca em `department_invites`; criação pela RPC (e nenhuma tabela tocada); revogação por status + zero linhas ≠ sucesso; aceite inválido/expirado, esgotado e válido; leitura de WhatsApp pela RPC nova.

3. `src/hooks/team-chat/__tests__/useDepartmentWhatsAppCredentials.contrato-rpc.test.tsx` — pinava a RPC antiga; agora pina `get_department_whatsapp_config` + `p_department_id` + o mapeamento da tabela `(mode, instance_id, has_api_key)`, e afirma que a RPC antiga não é mais chamada.

## Prova

- **Vermelho antes** (teste novo + hook antigo):
  `npx vitest run src/hooks/team-chat/__tests__/useDepartmentManagement.test.tsx`
  → `Test Files 1 failed (1)` / `Tests 9 failed (9)` — nenhum teste passava com o contrato antigo (o `useAcceptDepartmentInvite` nem existia e a leitura chamava `get_department_whatsapp_credentials`).
- **Verde depois** (mesmos dois arquivos de teste, hook novo):
  `npx vitest run .../useDepartmentManagement.test.tsx .../useDepartmentWhatsAppCredentials.contrato-rpc.test.tsx`
  → `Test Files 2 passed (2)` / `Tests 14 passed (14)`.
- **Verificação do cartão**: `zapp-verify . --rapido` → `OK db_guard 0s; OK tipos 25s; OK lint 175s; OK migrations 0s` / `VERIFY: VERDE SEM BANCO (200s)`. O aviso é o esperado do `--rapido` sem nome de conjunto: testes unitários e build são pulados por definição do passo.
- ESLint nos 3 arquivos (`npx eslint <os 3>`): sem nenhum aviso.

## O que NÃO fiz e por quê (efeito conhecido, registrado também em comentário no cartão)

- **2 arquivos de teste FORA da lista ficam vermelhos**, porque pinam o contrato aposentado — é impossível ter os dois: `departmentInviteCode.random.test.tsx` (3 testes: exige `INSERT` em `department_invites` e código sorteado no cliente) e `rls-contract.test.ts:149` (exige a aresta de INSERT em `department_invites`). O código que eles provam deixou de existir por ordem do critério 1. Não os toquei (o cartão proíbe). Efeito medido: `Test Files 2 failed | 2 passed` no conjunto todo; os 4 vermelhos são só esses. Precisa de cartão de follow-up: criei `t_014dac7e` (filho deste, "SL-069 testes: atualizar pinos dos convites de departamento para department_invitations/RPC"), com roteamento registrado no corpo para o perfil `workertestes` — a guarda do `kanban_create` só aceita worker/complexo/designer/coordenador como assignee.
- **`scripts/db-audit/known-violations.json` fica com entrada obsoleta**: `supabase-usage-guard.mjs` sai com exit 1 quando a violação some ("Entradas obsoletas no baseline"). Arquivo de guarda, fora de escopo (o supervisor proibiu explicitamente).
- **`supabase/schema-catalog.json` não tem `get_department_whatsapp_config`** — o mesmo guard acusaria violação NOVA; o catálogo é regenerado pelo `types-sync`.
- **`useAddDepartmentMember`/`useRemoveDepartmentMember` seguem com o mesmo defeito** (INSERT de auditoria no cliente, revogado; verbo `add_member` fora do CHECK). Está no mesmo arquivo, mas fora do critério 1/2 (que fala de convites e config de WhatsApp) — não mexi.
- **`DepartmentWhatsAppView.tsx`** (camada de tela) ainda escreve `evolution_url`; o ajuste é do cartão de tela (F77).
- **Banco local não verificado**: o `--rapido` do cartão não roda o passo `banco_local` (exige nome de conjunto) e eu não subi conjunto local. As afirmações sobre a RPC são das migrations lidas (`20260928510000`, `20260928520000`, `20261006213734`) e dos mocks; não houve execução contra banco.

## Conclusão

Critério de pronto 1 a 4 cumpridos, com a ressalva acima (2 arquivos de teste fora do escopo, que o próprio cartão proíbe tocar, ficam vermelhos por pinarem a tabela aposentada).
