Task t_56e8f367: [retomar] fix(hooks): arquivar conversa grava o estado arquivada pela RPC (individual, em massa e no generico)
  status:    running
  assignee:  iris
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_56e8f367
  max-retries: 2 (default)
  created:   2026-10-12 10:04 by claude
  started:   2026-10-13 01:19

Body:
RETOMAR (entrega parada na fila do integrador, resgatada em 12/10). Esta entrega NÃO entrou e o trabalho não pode se perder.

SITUAÇÃO: estado 'conflito', conflita hoje com dia/2026-10-12.
MOTIVO REGISTRADO: marcado pelo Claude em 12/10: aprovado, mas CONFLITA com a ponta de dia/2026-10-12; segue para retomada por rebase

O QUE FAZER: CONFLITA com a ponta atual de dia/2026-10-12: traga a ponta atual para o workspace (merge/rebase), resolva os conflitos PRESERVANDO o que já entrou nela. Antes de mexer, confira no código ATUAL se o defeito do pedido ainda existe; se já foi corrigido, escreva isso em .tmp/relato.md com a prova e feche sem commit de código.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/arquivar-grava-estado-arquivada-261011121791df` (commit 01b28905a) no repositório; no workspace novo traga os commits com `git cherry-pick` e ajuste só o necessário.

PEDIDO ORIGINAL:
ESPECIALISTA DA ÁREA: hugo (hooks, estado e dados no front). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: hugo`.
Origem: pedido do Joaquim em 11/10/2026 (decisões: Arquivar passa a gravar o estado arquivada em ordem segura, e contadores dos chips pelo mesmo critério da lista) (plano: docs/plans/PLANO_ARQUIVAR_E_CONTADORES_2026-10-11.md). Antes de mexer, confira no código ATUAL (dia/2026-10-11) o que existe e reaproveite. Se já estiver feito, escreva isso em .tmp/relato.md com a prova e feche sem commit de código. Sem migration, sem Edge Function, sem dependência nova. Fique estritamente nos arquivos listados no cartão.

DEPENDÊNCIA: este cartão só começa depois dos cartões pai. Se o que eles criam não estiver no seu workspace, o pai ainda não integrou: localize o commit em ~/hermes-workspaces/.v2-fila/*.json (campo `cartao` igual ao id do pai), traga com git cherry-pick <sha> se `git merge-base --is-ancestor <sha> HEAD` falhar, e siga. Se não achar, bloqueie dizendo qual.

PROBLEMA
Hoje archiveContact (src/hooks/chat/useConversationActions.ts) e bulkArchive (src/hooks/inbox/useInboxBulkActions.ts) só fazem contacts.assigned_to = null, então a conversa nunca vira 'archived' e o chip Arquivadas (cartões B1/B2) fica sempre em 0. A RPC public.set_conversation_status(p_contact_id uuid, p_next text, p_reason text) já existe em produção (SECURITY DEFINER, executável por authenticated) e o ADR-005 manda que transições passem por ela; o front ainda não a chama em lugar nenhum. Decisão do Joaquim (11/10/2026): Arquivar passa a gravar o estado de verdade, DEPOIS que a reabertura automática (cartão E1) existir. Decisão de desenho: arquivar NÃO mexe em assigned_to (o estado 'archived' é a marca; ao reabrir a conversa volta ao mesmo responsável).

O QUE FAZER
1. Em archiveContact: troque o update de assigned_to por supabase.rpc('set_conversation_status', { p_contact_id, p_next: 'archived', p_reason: <texto curto sem dado pessoal> }). Confira a assinatura e quem pode chamar na migration/banco (a RPC valida papel e transição); trate erro com o toast existente 'Erro ao arquivar conversa'. O Desfazer vira set_conversation_status(contactId, 'open') (archived só volta para open na tabela de transições do ADR) e mantém o toast com Desfazer atual.
2. Em bulkArchive (useInboxBulkActions.ts): mesmo comportamento para N contatos, chamando a RPC por contato com concorrência limitada (ex.: 5 por vez); se alguns falharem, informe 'X arquivadas, Y falharam' e mantenha a seleção só dos que falharam; o Desfazer reabre as que foram arquivadas.
3. O ramo 'archive' do hook genérico src/hooks/inbox/useBulkActions.ts que grava conversation_status direto em contacts deve passar a usar a mesma RPC quando tableName === 'contacts' (as outras tabelas ficam como estão).
4. Confira todos os chamadores (ConversationListSidebar, RealtimeInboxView atalho Delete/Backspace, ContactDetails, ContactActionButtons, useChatPanelHandlers case 'archive', slash command) e garanta que todos passam pelas funções acima, nenhum grava status direto. Liste no relato todos os caminhos do mesmo defeito (git grep).
5. Com a conversa selecionada sendo arquivada, ela sai das listas abertas (o filtro já exclui archived): confirme que a tela não quebra e relate o que acontece com a conversa aberta no painel.
6. Testes em src/hooks/chat/__tests__/ e src/hooks/inbox/__tests__/ (ou onde já houver): chama a RPC com 'archived', não mexe em assigned_to, Desfazer chama 'open', erro mostra toast, bulk com falha parcial.

ARQUIVOS QUE PODE TOCAR
- src/hooks/chat/useConversationActions.ts
- src/hooks/inbox/useInboxBulkActions.ts
- src/hooks/inbox/useBulkActions.ts (só o ramo archive de contacts)
- testes dos três em src/hooks/**/__tests__/

CRITÉRIO DE PRONTO
1. Arquivar (individual, em massa, atalho, menu, slash) grava archived via RPC e o Desfazer reabre.
2. assigned_to intocado; erros tratados; testes dos casos acima.
3. zapp-verify . --rapido verde.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo como resolveu o motivo acima. REGRAS: nenhuma informação sai do sistema; só cores/tokens existentes; sem DDL/Edge/dependência nova salvo se o pedido original exigia.

Events (9):
  [2026-10-12 10:04] created {'assignee': 'iris', 'status': 'ready', 'parents': [], 'creator_task_id': None, 'tenant': None, 'workspace_kind': 'scratch', 'workspace_path': None, 'branch_name': None, 'project_id': None, 'skills': None, 'goal_mode': None, 'model_override': None, 'provider_override': None}
  [2026-10-12 10:04] reprioritized {'priority': 5}
  [2026-10-13 01:19] [run 11930] claimed {'lock': 'Joaquim:32040', 'expires': 1791866073, 'run_id': 11930}
  [2026-10-13 01:19] [run 11930] spawned {'pid': 9240, 'started_at': '|179186517379'}
  [2026-10-13 01:19] [run 11930] heartbeat
  [2026-10-13 01:20] [run 11930] heartbeat
  [2026-10-13 01:22] [run 11930] heartbeat
  [2026-10-13 01:23] [run 11930] heartbeat
  [2026-10-13 01:24] [run 11930] heartbeat

Runs (1):
  #11930 running      @iris  active  2026-10-13 01:19
