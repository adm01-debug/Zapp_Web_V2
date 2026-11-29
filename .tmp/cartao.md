Task t_0a032dd9: fix(inbox): lista com paginação real e não lidas corretas para todos os contatos
  status:    running
  assignee:  hugo
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_0a032dd9
  max-retries: 2 (default)
  created:   2026-10-12 10:45 by claude
  started:   2026-10-13 02:44
  parents:   t_b3a9aa76
  children:  t_a533b441

Body:
ESPECIALISTA DA ÁREA: hugo (hooks, estado e dados no front). Abra a skill de área do seu perfil antes de editar. A PRIMEIRA LINHA do `.tmp/relato.md` deve ser EXATAMENTE `Especialista: hugo`; o relato diz o que mudou, o comando de verificação rodado e a linha de resultado (ex.: `Test Files 3 passed, Tests 27 passed`), sem 'parcial'.
CONTEXTO: auditoria de paridade V3 -> V2 dos docs docs/estado 04 a 16 (auth, admin, inbox, settings, contacts, connections/dashboard) (plano em `docs/plans/PLANO_PARIDADE_V3_DOCS_04_A_16_2026-10-12.md`; enquanto não integrado: `~/hermes-workspaces/.assets/paridade-docs/`). A V3 é só REFERÊNCIA (repositório em `~/projetos/Zapp_Web_V3`, leia com `git -C ~/projetos/Zapp_Web_V3 show origin/main:<caminho>`); a V2 costuma estar melhor: NÃO devolva o que a V2 já faz melhor. FORA DE ESCOPO (decisões do dono): tags/etiquetas de contato ou conversa (função excluída do sistema), exportar/importar/edição em massa, ciclo de vida de negócios (criar/editar/ganhar/perder deal), SLA de Resolução, webhook externo de alerta, persistir QR no navegador. Os achados abaixo foram CONFERIDOS no código da branch viva e no banco real em 12/10/2026; antes de editar, confirme no código ATUAL (a branch do dia muda) e, se algo já estiver feito, prove no relato.
REGRAS: o cartão compila e passa sozinho (`zapp-verify . --rapido` verde); atualize ou crie testes dos arquivos que tocar e liste-os no relato; sem dependência nova; migrations só ADITIVAS, com `-- Rollback:` completo no topo, `SET search_path` e grants explícitos, e PROVA no banco LOCAL com o papel real (agent/anon/service_role) mostrando o que passa e o que é negado; NADA vai para produção (quem aplica é o Joaquim). Texto de interface em pt-BR; nada novo que exporte, baixe, copie ou imprima dados; sem log de telefone, token ou texto de mensagem.

DEPENDÊNCIA: este cartão parte do trabalho dos cartões pai, que podem estar done mas NÃO integrados. Se o que eles fazem não estiver no seu workspace, ache o commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges <base_dia do JSON do pai>..<sha do pai>)`; se `git merge-base --is-ancestor <sha> HEAD` já for verdade, não traga. Só bloqueie se houver conflito que você não resolva, dizendo o arquivo.

PROBLEMA (evidência conferida)
`realtime.service.ts:21-22,131-147`: teto fixo de 500 contatos e 1000 mensagens, sem 'carregar mais' (`loadMore/hasMore/fetchNextPage` não existem); a migration 20260902023200 cita 1.105 contatos (banco hoje: 3.650, 542 excluídos), então já corta. `buildConversation` (`realtimeUtils.ts:181-188`) conta não lidas só na amostra de 1000 mensagens; `get_inbox_contact_summaries` só é chamado para contato sem mensagem na amostra (`realtime.service.ts:178-189`): as não lidas ficam subestimadas.

O QUE FAZER
1. Pagine a lista por cursor (carregar mais / rolagem infinita) e use `get_inbox_contact_summaries` para TODOS os contatos exibidos (não lidas, última mensagem), sem depender da amostra de mensagens; mantenha ordenação estável com desempate por id.
2. Testes: 600+ contatos, não lidas corretas fora da amostra.

ARQUIVOS QUE PODE TOCAR
- src/services/realtime.service.ts
- src/hooks/realtime/realtimeUtils.ts
- src/hooks/chat/useRealtimeMessages.ts (somente a paginação)
- testes

CRITÉRIO DE PRONTO
1. Nenhum contato fica fora da lista.
2. Não lidas exatas.
3. `zapp-verify . --rapido` verde.


Comments (1):
  [2026-10-13 03:39] hugo: Ponte que fica de fora deste cartão (hooks de dados entregues): `useRealtimeMessages` agora expõe `hasMore`, `loadingMore` e `loadMore` (paginação por cursor). Para a UI alcançar:

- `src/hooks/inbox/useRealtimeInbox.ts` (src/hooks/** — não está em ARQUIVOS QUE PODE TOCAR deste cartão) precisa repassar os três campos vindos de `useRealtimeMessages` para a sidebar.
- O cartão do Iris `t_a533b441` lista apenas `src/components/inbox/conversation-list/ConversationListSidebar.tsx`; ele não inclui `useRealtimeInbox.ts`, então o repasse ficaria sem dono. Ajustar o escopo do filho (ou criar um cartão de hooks) antes de fechar a UI.

Ordem observada na lista: `updated_at DESC, id DESC` (chave do cursor), com desempate por id. A ordenação visual (não lidas/tempo) continua em `useInboxFilters`; se a sidebar reordenar os itens, "carregar mais" pode inserir itens fora do fim visual — decisão de UI do filho.

Events (59):
  [2026-10-13 03:21] [run 12018] heartbeat
  [2026-10-13 03:22] [run 12018] heartbeat
  [2026-10-13 03:23] [run 12018] heartbeat
  [2026-10-13 03:24] [run 12018] heartbeat
  [2026-10-13 03:25] [run 12018] heartbeat
  [2026-10-13 03:26] [run 12018] heartbeat
  [2026-10-13 03:27] [run 12018] heartbeat
  [2026-10-13 03:28] [run 12018] heartbeat
  [2026-10-13 03:29] [run 12018] heartbeat
  [2026-10-13 03:30] [run 12018] heartbeat
  [2026-10-13 03:31] [run 12018] heartbeat
  [2026-10-13 03:32] [run 12018] heartbeat
  [2026-10-13 03:33] [run 12018] heartbeat
  [2026-10-13 03:34] [run 12018] heartbeat
  [2026-10-13 03:35] [run 12018] heartbeat
  [2026-10-13 03:36] [run 12018] heartbeat
  [2026-10-13 03:37] [run 12018] heartbeat
  [2026-10-13 03:38] [run 12018] heartbeat
  [2026-10-13 03:39] commented {'author': 'hugo', 'len': 907}
  [2026-10-13 03:39] [run 12018] heartbeat

Runs (1):
  #12018 running      @hugo  active  2026-10-13 02:44
