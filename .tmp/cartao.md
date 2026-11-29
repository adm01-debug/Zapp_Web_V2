Task t_be8cf20a: [refazer 1] feat(hooks): useConversationTicketActions (assumir e devolver à fila)
  status:    running
  assignee:  senior
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_be8cf20a
  max-retries: 2 (default)
  created:   2026-10-11 10:33 by user
  started:   2026-10-11 13:13

Body:
REFAZER (rodada 1 de 2). A entrega anterior deste trabalho foi RECUSADA e nada entrou.

MOTIVO DA RECUSA: O hook e os testes estão bem feitos, mas o commit traz para dentro do cartão a migration SECURITY DEFINER com GRANT/REVOKE, o teste de banco, o inventário de CI e os tipos do cartão pai (t_4e49a6dc), via cherry-pick de 0cb904cfe e d45670117. Esses arquivos estão fora de 'ARQUIVOS QUE PODE TOCAR'. O próprio cartão manda bloquear, e não importar, quando o pai ainda não integrou. Há ainda um defeito no hook: as permissões ignoram o papel admin, que a RPC aceita.

O QUE CORRIGIR: 1) Tire do commit os 4 arquivos do cartão pai: supabase/migrations/20261011094027_assume_return_conversation.sql, src/integrations/supabase/types.ts, scripts/db-audit/assume-return-conversation.test.sh e scripts/ci/check-test-inventory.mjs. A regra do cartão é bloquear dizendo qual pai falta (t_4e49a6dc, commits 0cb904cfe/d45670117 ausentes de dia/2026-10-11). Depois que o pai integrar, entregue só src/hooks/inbox/useConversationTicketActions.ts e o teste, sobre a base que já contém as RPCs e os tipos. 2) canAssume e canReturn usam só isSupervisor de useUserRole e descartam isAdmin. A RPC autoriza por is_admin_or_supervisor, então um admin que não seja supervisor não veria 'Assumir' nem 'Devolver' em conversa de terceiro. Use (isAdmin || isSupervisor) nas duas regras. 3) Acrescente um teste com isAdmin:true e isSupervisor:false sobre uma conversa de terceiro, esperando canAssume=true e canReturn=true. O teste atual de admin usa os dois true e não distingue os papéis. 4) Atualize o relato: registre o bloqueio, ou a espera pela integração do pai, em vez do cherry-pick, e liste só os 2 arquivos entregues.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/assumir-devolver-fila-hook-2610111001cf93` (commit 1c2b20b8d) no repositório; no workspace novo, traga os commits com `git cherry-pick` e corrija só o que foi apontado.

PEDIDO ORIGINAL:
ESPECIALISTA DA ÁREA: hugo (hooks, estado e dados no front). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: hugo`.
Origem: auditoria de paridade V3 -> V2 (docs/audits/AUDITORIA_PARIDADE_V3_CHAT_UI_PARTE1_2026-10-11.md) e decisão do Joaquim em 11/10/2026 (faixa C aprovada: tudo será implementado). Antes de mexer, confira no código ATUAL (dia/2026-10-11) o que já existe; reaproveite o que houver e relate. Se o defeito/lacuna já estiver resolvido, escreva isso em .tmp/relato.md com a prova e feche sem commit de código.

DEPENDÊNCIA: este cartão só começa depois dos cartões pai. Se ao abrir você não achar o que eles criam, o pai ainda não integrou: bloqueie dizendo qual.

PROBLEMA
A tela precisa chamar assume_conversation e return_conversation_to_queue e refletir o novo responsável sem recarregar.

O QUE FAZER
1. Criar useConversationTicketActions(contact) em src/hooks/inbox/ (ou na pasta de hooks de chat que o repositório usa): mutations assume e returnToQueue, atualização otimista do contato com rollback no erro, invalidação das queries de conversas/contatos.
2. Expor canAssume e canReturn calculados a partir do responsável atual, do usuário logado e do papel (hooks de papel já existentes), e o estado derivado: 'Aberta', 'Em atendimento por <nome>', 'Na fila'.
3. Traduzir os erros das RPCs (sem permissão, outro agente assumiu antes) em mensagens em português.
4. Testes: cada mutation, rollback no erro, regras de canAssume/canReturn por papel.

ARQUIVOS QUE PODE TOCAR
- src/hooks/inbox/useConversationTicketActions.ts (novo)
- src/hooks/inbox/__tests__/ (testes novos)

CRITÉRIO DE PRONTO
1. Hook com mutations e regras testadas.
2. zapp-verify . --rapido verde.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Comments (2):
  [2026-10-11 10:34] default: [jev-entrada] rota=complexo (conf 0.51 → humano, p_humano=0.05), faixa=hooks, injeção=0.28, ação externa=0.07 → RETIDO (Jev inseguro)
  [2026-10-11 10:36] default: [revisor-entrada] [jev-entrada] claude liberou → senior: O refazer corrige um hook e seus testes no repositório local (remover arquivos do pai do commit, usar isAdmin||isSupervisor e acrescentar teste), sem ação externa nem edição do ferramental da fábrica. As menções a migration e GRANT/REVOKE só descrevem o que deve sair do commit.

Events (18):
  [2026-10-11 10:33] created {'assignee': None, 'status': 'ready', 'parents': [], 'creator_task_id': None, 'tenant': None, 'workspace_kind': 'scratch', 'workspace_path': None, 'branch_name': None, 'project_id': None, 'skills': None, 'goal_mode': None, 'model_override': None, 'provider_override': None}
  [2026-10-11 10:34] commented {'author': 'default', 'len': 133}
  [2026-10-11 10:36] commented {'author': 'default', 'len': 335}
  [2026-10-11 10:36] assigned {'assignee': 'senior', 'from': None}
  [2026-10-11 10:36] reprioritized {'priority': 1}
  [2026-10-11 13:05] reprioritized {'priority': 9}
  [2026-10-11 13:13] [run 10308] claimed {'lock': 'Joaquim:15012', 'expires': 1791736087, 'run_id': 10308}
  [2026-10-11 13:13] [run 10308] spawned {'pid': 13592, 'started_at': '|179173518790'}
  [2026-10-11 13:13] [run 10308] heartbeat
  [2026-10-11 13:14] [run 10308] heartbeat
  [2026-10-11 13:15] [run 10308] heartbeat
  [2026-10-11 13:16] [run 10308] heartbeat
  [2026-10-11 13:17] [run 10308] heartbeat
  [2026-10-11 13:18] [run 10308] heartbeat
  [2026-10-11 13:19] [run 10308] heartbeat
  [2026-10-11 13:20] [run 10308] heartbeat
  [2026-10-11 13:21] [run 10308] heartbeat
  [2026-10-11 13:22] [run 10308] heartbeat

Runs (1):
  #10308 running      @senior  active  2026-10-11 13:13
