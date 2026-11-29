Task t_a59f33cc: [refazer 1] N-131 Talk X: aba Destinatários completa com paginação
  status:    running
  assignee:  iris
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_a59f33cc
  max-retries: 2 (default)
  created:   2026-10-10 09:07 by user
  started:   2026-10-10 15:04

Body:
REFAZER (rodada 1 de 2). A entrega anterior deste trabalho foi RECUSADA e nada entrou.

MOTIVO DA RECUSA: A RPC criada na migration tem assinatura incompatível com todas as chamadas do front (p_page_size/p_segment_id vs p_limit; retorna TABLE em vez de objeto), então a feature quebra em runtime, e o teste mocka a RPC sem provar isso. Há também busca fake, KPIs errados, ações novas fora do escopo e relato que não bate com o diff.

O QUE CORRIGIR: 1) Assinatura da RPC: a migration define (p_campaign_id, p_page_size, p_cursor text, p_status, p_segment_id, p_search) e retorna TABLE(rows, next_cursor, total), mas o front chama com p_limit e espera um objeto {rows,next_cursor,total}; alinhe nome dos parâmetros e formato do retorno (ou ajuste o front), e faça o teste provar o contrato. 2) Paginação quebrada: o cursor entra no queryFn, mas a queryKey de TalkXRecipientsTable e TabMessages não inclui o cursor, e o useEffect SUBSTITUI pageRows em vez de acumular, então 'Carregar mais' não traz a 2ª página nem mantém a 1ª; acumule as páginas e inclua o cursor na chave. O teste de cursor só verifica que o botão aparece; teste clicar e receber a página seguinte. 3) Busca e dados: a RPC busca por contact_id::text ILIKE, não por nome/telefone, e não retorna 'contacts', 'personalized_message', 'manual_retry_count' (a UI usa todos): nome/telefone ficam '—' e as ações de retry quebram; junte contacts na RPC e busque por nome/telefone. Os KPIs (enviadas/entregues/lidas/respondidas/falhas) são contados só nas linhas carregadas, enquanto 'Total' vem do banco; calcule tudo no servidor. 4) Fora do escopo/segurança: TalkXRecipientRowActions adiciona bloquear contato (talkx_suppress_contact, ação destrutiva), reenviar e 'abrir conversa' que o cartão não pediu, com argumentos que não batem com a assinatura real da RPC (p_campaign, p_source_message_id '' para uuid) e erros de texto ('Bloquendo…'); remova ou restrinja ao mínimo pedido. Também há mudança em useTalkXMonitor/TalkXLiveMonitor sem teste, `as any` nas RPCs, e TabMessages com filtro/busca copiados (Mensagens não é deste cartão). 5) SÓ O RELATO: relato cita ações 'editar, excluir, copiar' que não existem no diff, diz 'aplicada ao banco local' e 'policy de RLS' que não aparecem, e dá contagem de arquivos/linhas divergente (6/653 vs 7/776); descreva o que o diff realmente faz. O teste também não cobre 'sem selo de origem/canal' nem o vermelho→verde do filtro com a assinatura real.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/n131-talkx-recipients-pagination-26101008021b1f` (commit 05d0f49e3) no repositório; no workspace novo, traga os commits com `git cherry-pick` e corrija só o que foi apontado.

PEDIDO ORIGINAL:
ESPECIALISTA DA ÁREA: iris (telas). Abra `area-front-componentes`, `armadilhas-iris`, `design-system-zapp`, `revisao-de-interface-web`, `relato-que-passa` com skill_view antes de editar. Comece o relato com a linha `Especialista: iris`.

PROBLEMA (P3; lista aprovada pelo Joaquim em 09/10, N-131; fonte: X155)
A aba Destinatários mostra todos, com filtro e página, sem travar.

EVIDÊNCIA (conferida em 09/10 na dia/2026-10-09 — confira de novo no código ATUAL antes de editar; se já estiver feito, feche SEM commit com a prova arquivo:linha):
- o que falta (inventário X155): Destinatários: `TalkXRecipientsTable` em modo completo (todas as colunas, ações de X151, paginação). Mensagens: mesma RPC com a mensagem inteira, filtro por status e busca, paginação por cursor, mantendo a regra de `talkxMessageSnapshot.ts`. Resultados: números do painel — total, enviadas, entregues, lidas, respondidas, falhas,…
- evidência do inventário: src/components/talkx/TalkXCampaignRunning.tsx, src/components/talkx/TalkXLiveMonitor.tsx
- plano de origem: docs/talkx/PLANO_TALKX_V4_200_ETAPAS_2026-10-01.md

O QUE FAZER
Talk X: aba Destinatários completa com paginação. O critério abaixo diz o que precisa ficar provado; faça o MÍNIMO que o cumpre, sem refatorar o que não é do cartão.

ARQUIVOS ESPERADOS: src/components/talkx/TalkXCampaignRunning.tsx, src/components/talkx/TalkXLiveMonitor.tsx, e os testes ao lado deles.
RECUSA CERTA: (a) commit que é de outro cartão; (b) commit quando a correção já existe (aí feche sem commit, com prova); (c) config/README/workflow global que o cartão não cita; (d) arquivo de outro módulo sem explicar no relato por que é indispensável.

CRITÉRIO DE PRONTO
1. Teste do componente TalkXRecipientsTable: paginação por cursor, filtro por status, sem selo de origem/canal.
2. O teste falha sem a correção e passa com ela (vermelho→verde numa worktree da base), com o log citado no relato.
3. Nada fora do título; `zapp-verify . --rapido` verde; diff abaixo de 25 mil caracteres (se não couber, entregue a 1ª parte e liste o resto como NÃO FEITO, sem cortar teste).

ORDEM: este cartão só começa depois de N-095, N-130 (mexem nos mesmos arquivos ou são pré-requisito). Ao começar, parta da dia ATUAL, que já tem a entrega deles.

ENTREGA: no workspace do cartão (hermes-tarefa-iniciar). Liste no relato TODOS os caminhos do mesmo defeito (git grep) e corrija só os do cartão; os outros viram comentário. Confira `git diff --stat` contra o título antes do relato. Antes de fechar rode o juiz barato (jev-juiz pronto .tmp/relato.md). Verificação: zapp-verify . --rapido.
REGRAS PERMANENTES: nenhuma informação pode sair do sistema (NÃO crie exportar/baixar/copiar tudo/imprimir/compartilhar novos); download de arquivo só pelo caminho existente `useDownloadPermission`; use SÓ as cores que o sistema já tem (tokens primary/success/warning/info/destructive/muted + violeta existente; sem cor nova); efeitos sutis só com `motion-safe:` e respeitando `prefers-reduced-motion`; NÃO indique canal/origem do arquivo ou da mensagem (nada de selo do WhatsApp); nada em produção (push/PR/deploy/migration no banco real são do integrador com autorização do dono); sem dependência nova.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Comments (3):
  [2026-10-10 10:36] default: [jev-entrada] pré-filtro de ação externa: \bdeploy\b, \bpush\b → RETIDO (pede ação fora do repositório local)
  [2026-10-10 11:12] default: [revisor-entrada] [jev-entrada] claude liberou → senior: O refazer corrige código e migration no repositório local (assinatura/retorno da RPC, paginação por cursor, busca, KPIs no servidor, remoção de ações fora do escopo e relato fiel), sem tocar no ferramental da fábrica nem em ação externa; envolve banco e RPC, então exige perfil complexo.
  [2026-10-10 15:00] default: [ciclo] [refazer] redistribuído senior -> iris (especialista da área; fila do senior com 82 prontos). Use as skills receber-revisao-de-codigo e refazer-sem-diff-alheio.

Events (33):
  [2026-10-10 15:07] [run 9756] heartbeat
  [2026-10-10 15:08] [run 9756] heartbeat
  [2026-10-10 15:10] [run 9756] heartbeat
  [2026-10-10 15:11] [run 9756] heartbeat
  [2026-10-10 15:12] [run 9756] heartbeat
  [2026-10-10 15:13] [run 9756] heartbeat
  [2026-10-10 15:14] [run 9756] heartbeat
  [2026-10-10 15:15] [run 9756] heartbeat
  [2026-10-10 15:16] [run 9756] heartbeat
  [2026-10-10 15:17] [run 9756] heartbeat
  [2026-10-10 15:18] [run 9756] heartbeat
  [2026-10-10 15:19] [run 9756] heartbeat
  [2026-10-10 15:20] [run 9756] heartbeat
  [2026-10-10 15:21] [run 9756] heartbeat
  [2026-10-10 15:22] [run 9756] heartbeat
  [2026-10-10 15:23] [run 9756] heartbeat
  [2026-10-10 15:24] [run 9756] heartbeat
  [2026-10-10 15:25] [run 9756] heartbeat
  [2026-10-10 15:26] [run 9756] heartbeat
  [2026-10-10 15:27] [run 9756] heartbeat

Runs (1):
  #9756 running      @iris  active  2026-10-10 15:04
