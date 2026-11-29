Task t_aafdba3e: SL-069 hooks: migrar contrato de convites/config de departamento para RPCs atuais
  status:    running
  assignee:  hugo
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_aafdba3e
  max-retries: 2 (default)
  created:   2026-10-08 19:09 by coordenador
  started:   2026-10-08 19:09
  children:  t_014dac7e, t_5fffed4f

Body:
· área hooks ·

PROBLEMA
O hook de gestão de departamentos ainda usa o contrato antigo: lê/grava/remove `department_invites` e chama credencial WhatsApp antiga, enquanto as migrations já expõem `department_invitations`, `create_department_invite`, `accept_department_invite` e `get/set_department_whatsapp_config`. Isso bloqueia F76/F77/F79 do SL-069 e faz a tela depender de tabela legada.

ARQUIVOS QUE PODE TOCAR
- src/hooks/team-chat/useDepartmentManagement.ts
- src/hooks/team-chat/__tests__/useDepartmentManagement.test.tsx
- src/hooks/team-chat/__tests__/useDepartmentWhatsAppCredentials.contrato-rpc.test.tsx
Fora desta lista: não tocar. Achado em outro arquivo vira comentário no cartão.

CRITÉRIO DE PRONTO
1. `useDepartmentManagement.ts` deixa de consultar/inserir/remover `department_invites` e passa a usar o contrato atual de `department_invitations`/RPCs existentes para criar e aceitar convite.
2. A configuração WhatsApp de departamento usa `get_department_whatsapp_config`/`set_department_whatsapp_config` ou o nome atual confirmado nas migrations, sem função antiga.
3. Teste do hook cobre convite inválido/expirado ou esgotado, e fica vermelho sem a troca de contrato.
4. `zapp-verify . --rapido` verde.

Contexto: decomposição do bloqueio em `t_5720e079`; não mexer em componente nem migration neste cartão.

Latest summary:
Área hooks (`src/hooks/team-chat/`): o perfil correto é `hugo` — não é cartão do `worker` (geral), que não pega área técnica. O filho `t_5fffed4f` (`· área components ·`) é do `iris`. Trocar o assignee dos dois antes de re-disparar.

Comments (4):
  [2026-10-08 19:10] worker: **Roteamento — não é cartão do `worker` (geral).**

O corpo do cartão abre com `· área hooks ·` e todos os arquivos da lista moram em `src/hooks/team-chat/`. Pela minha lista de escopo, cartão de área técnica não é tentado por mim: tem especialista. Área hooks/estado → perfil **`hugo`**.

Verificação de que o destino é real (para não virar cartão órfão em `ready`):
```
$ ls -1 /mnt/c/Users/Joaquim Ataides/AppData/Local/hermes/profiles
complexo coordenador designer edgar hugo iris senior vera worker workerauth workeria workermensageria workersql workertestes
```
→ `hugo` existe (hooks), `iris` existe (telas/componentes).

**Efeito na cadeia (importante para o coordenador):** o filho `t_5fffed4f` ("SL-069 components: convite por código e telas de departamento") está com `assignee=worker` e o corpo abre com `· área components ·`, com arquivos em `src/components/team-chat/`. Esse é do **`iris`**. Ou seja: os dois cartões desta decomposição foram criados como `worker` (dono exigido pelo Hermes) e o roteador não trocou nenhum — o `t_aafdba3e` chegou a `running` comigo. Precisa de troca de assignee nos dois.

Não toquei em nenhum arquivo, não criei branch e não rodei verificação: nada foi implementado neste run.
  [2026-10-08 19:19] default: UNBLOCK: Coordenador: bloqueio era roteamento/capacidade do worker geral, nao infra nem portao; reatribuido para hugo e liberado.
  [2026-10-08 23:37] default: [supervisor] REINICIAR: Após 265 min o diff está vazio: só reconhecimento, com leituras fora do escopo (guard de DB, known-violations, workflows, hermes-tarefa-fechar, types.ts) e nenhuma edição.
ORIENTAÇÃO: Pare de explorar e edite agora. Você já leu as migrations e os componentes, então o contrato está definido: troque `department_invites` por `department_invitations`, use as RPCs `create_department_invite` e `accept_department_invite` para criar e aceitar convite, e use `get_department_whatsapp_config` e `set_department_whatsapp_config` na config de WhatsApp, sem a função antiga de credenciais. Altere somente os 3 arquivos permitidos. Se `types.ts` não tiver a RPC ou a tabela, use cast local no hook e registre isso como comentário no cartão, sem tocar em `types.ts`, `known-violations.json`, guards ou workflows. Escreva em seguida o teste de convite inválido, expirado ou esgotado, e confirme que ele falha com o contrato antigo. Rode `zapp-verify . --rapido` e feche.
  [2026-10-08 23:45] hugo: **Achados FORA do escopo (só os 3 arquivos da lista foram tocados).**

1. `src/hooks/team-chat/__tests__/departmentInviteCode.random.test.tsx` — 3 testes pinam o contrato APOSENTADO: exigem `INSERT` em `department_invites` e geração do código no cliente. O hook agora cria pela RPC `create_department_invite`, que sorteia o código no servidor (`gen_random_bytes`) — é impossível manter os dois. Ficam vermelhos (`supabase.rpc is not a function` no mock deles). Não toquei (fora da lista).
2. `src/hooks/team-chat/__tests__/rls-contract.test.ts:149` — mesmo caso: `useCreateDepartmentInvite grava so colunas que existem em department_invites` exige a aresta de INSERT em `department_invites`. Vermelho pelo mesmo motivo.
3. `scripts/db-audit/known-violations.json` — a única entrada do baseline (`from:department_whatsapp_configs:src/hooks/team-chat/useDepartmentManagement.ts`) fica OBSOLETA: `scripts/db-audit/supabase-usage-guard.mjs` sai com exit 1 quando a violação some ("Entradas obsoletas no baseline (a violacao sumiu - remova-as)"). O `@ts-expect-error` e o acesso à tabela inexistente saíram deste cartão. A entrada precisa ser removida (guarda, fora de escopo).
4. `supabase/schema-catalog.json` não tem `get_department_whatsapp_config` — o mesmo guard valida `.rpc()` contra o catálogo e acusaria violação NOVA. O catálogo é regenerado pelo `types-sync`; o nome vem da migration 20261006213734.
5. `src/hooks/team-chat/useDepartmentManagement.ts` (mesmo arquivo, fora do critério 1/2): `useAddDepartmentMember`/`useRemoveDepartmentMember` seguem gravando `department_audit_logs` pelo cliente — INSERT/UPDATE/DELETE estão REVOGADOS para `authenticated` desde 20260928530000, e o verbo `add_member` não existe no `department_audit_logs_action_check`. Mesma família, não pedido neste cartão.
6. `src/components/team-chat/department-management/DepartmentWhatsAppView.tsx` (camada de tela): ainda lê escreve `evolution_url`. O contrato atual não tem coluna de URL (`departments.whatsapp_instance_id`); o cartão F77 troca o campo por Instance ID e passa a ler `instance_id`.

`src/integrations/supabase/types.ts` não tem a RPC de leitura — usei cast local no hook (comentado), como orientado.

Events (76):
  [2026-10-08 23:35] [run 3636] heartbeat
  [2026-10-08 23:36] [run 3636] heartbeat
  [2026-10-08 23:37] commented {'author': 'default', 'len': 982}
  [2026-10-08 23:37] [run 3636] reclaimed {'manual': True, 'reason': None, 'prev_lock': 'Joaquim:26104', 'retry_status': 'ready', 'prev_pid': 25684, 'host_local': True, 'termination_attempted': False, 'terminated': True, 'sigkill': False, 'pid_recycled': True}
  [2026-10-08 23:37] [run 3646] claimed {'lock': 'Joaquim:26104', 'expires': 1791514364, 'run_id': 3646}
  [2026-10-08 23:37] [run 3646] spawned {'pid': 17704, 'started_at': '|179151346492'}
  [2026-10-08 23:37] [run 3646] heartbeat
  [2026-10-08 23:38] [run 3646] heartbeat
  [2026-10-08 23:39] [run 3636] terminal_worker_reaped {'pid': 25684, 'worker_started_at': '|179151316416', 'prev_pid': 25684, 'host_local': True, 'termination_attempted': True, 'terminated': True, 'sigkill': False}
  [2026-10-08 23:39] [run 3646] heartbeat
  [2026-10-08 23:40] [run 3646] heartbeat
  [2026-10-08 23:41] [run 3646] heartbeat
  [2026-10-08 23:42] [run 3646] heartbeat
  [2026-10-08 23:44] [run 3646] heartbeat
  [2026-10-08 23:45] [run 3646] heartbeat
  [2026-10-08 23:45] commented {'author': 'hugo', 'len': 2198}
  [2026-10-08 23:46] [run 3646] heartbeat
  [2026-10-08 23:47] [run 3646] heartbeat
  [2026-10-08 23:48] [run 3646] heartbeat
  [2026-10-08 23:49] [run 3646] heartbeat

Runs (5):
  #2927 blocked      @worker  43s  2026-10-08 19:09
        → Área hooks (`src/hooks/team-chat/`): o perfil correto é `hugo` — não é cartão do `worker` (geral), que não pega área técnica. O filho `t_5fffed4f` (`· área comp
  #3133 rate_limited @hugo  23s  2026-10-08 20:33
        ! pid 32656 exited rate-limited (quota wall) — requeued without counting a failure
  #3309 rate_limited @hugo  23s  2026-10-08 20:38
        ! pid 24456 exited rate-limited (quota wall) — requeued without counting a failure
  #3636 reclaimed    @hugo  293s  2026-10-08 23:32
        ! manual_reclaim lock=Joaquim:26104
  #3646 running      @hugo  active  2026-10-08 23:37
