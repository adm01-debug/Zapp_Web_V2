Task t_12413a9a: feat(talkx): ativar tela 'Campanha Pausada' já construída (roteamento)
  status:    running
  assignee:  workermensageria
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_12413a9a
  max-retries: 2 (default)
  created:   2026-10-10 17:14 by user
  started:   2026-10-10 19:44

Body:
PROBLEMA (ver docs/campanhas/PLANO_REDESIGN_TALKX_2026-10-10.md, Onda 1.1)
A tela "Campanha Pausada" do mockup JÁ FOI CONSTRUÍDA — `TalkXCampaignPaused.tsx` +
`TalkXSentSummaryChart.tsx` ("Resumo de Enviados", gráfico real em recharts com seletor
de período) + `TalkXKeyMetricsCard.tsx` ("Principais Métricas" com vs.média) — prontos,
testados, mas NENHUM dos três é importado fora da própria pasta/teste. `TalkXView.tsx`
manda status `paused` pra `TalkXCampaignRunning.tsx` (tela genérica, sem nada disso) em
vez desses três componentes. Os docs internos (`TALKX_MULTIPLIX.md`, item X156) marcam
como NOT_IMPLEMENTED, mas o código já existe — conserto de roteamento, não construção.

O QUE FAZER
1. Trocar o roteamento em TalkXView.tsx (e onde mais decidir o componente por status) pra
   status `paused` abrir `TalkXCampaignPaused.tsx` em vez de `TalkXCampaignRunning.tsx`.
2. Ler `TalkXCampaignPaused.tsx` por inteiro ANTES de tocar — ele já tem: cabeçalho com
   "pausada por" + data, modal "Retomar campanha?" (`TalkXConfirmDialog`), banner de
   alerta. Confirmar se algo ficou desatualizado desde que foi escrito (ex. nomes de
   prop, hooks que mudaram) e corrigir só o necessário pra funcionar, sem reescrever.
3. Plugar `TalkXSentSummaryChart.tsx` e `TalkXKeyMetricsCard.tsx` dentro da tela (eles já
   existem prontos — só importar e passar os dados reais da campanha).
4. Gaps que o mockup tem e nem o componente órfão cobre — ADICIONAR:
   - Breadcrumb (nenhuma das 3 telas de campanha tem hoje — ver se faz sentido
     padronizar aqui ou deixar pra um cartão de navegação à parte; decidir e registrar).
   - "Quem pausou" no banner (hoje só tem a data, não o nome do usuário).
5. NÃO mexer no sistema de cores ainda (fica pro cartão da Onda 4, `t_f3f17002`) — usar
   só tokens que já existem.

ARQUIVOS QUE PODE TOCAR
- src/components/talkx/TalkXView.tsx (roteamento por status)
- src/components/talkx/TalkXCampaignPaused.tsx
- src/components/talkx/tracking/TalkXSentSummaryChart.tsx
- src/components/talkx/tracking/TalkXKeyMetricsCard.tsx
- docs/reconciliation/reports/modules/TALKX_MULTIPLIX.md (corrigir o status de X156 pra
  refletir a realidade depois de integrado)
Fora desta lista: não tocar em TalkXCampaignRunning.tsx além do necessário pra remover a
rota de 'paused' dele (ele continua sendo usado pra 'sending'/'running').

CRITÉRIO DE PRONTO
1. Pausar uma campanha de verdade (preview) mostra a tela nova, não a genérica.
2. "Resumo de Enviados" e "Principais Métricas" aparecem com dado real da campanha.
3. Modal "Retomar campanha?" pede confirmação antes de retomar.
4. Nenhuma regressão em campanhas com status diferente de 'paused'.
5. zapp-verify . --rapido verde.


Latest summary:
cartão sem [refazer no título: sou senior só de refazer, não executo cartão novo — reatribuir a worker/complexo/designer via portão de entrada

Comments (3):
  [2026-10-10 20:18] senior: Sou o senior de refazer e este cartão não tem `[refazer` no título — é cartão novo (feat/roteamento TalkX), não refazer de revisão recusada. Pelo meu papel, não executo cartão novo, não pego tela/design e não planejo/divido. Devolvo para triagem: o portão de entrada deve decidir o NÍVEL (worker/complexo/designer) e reatribuir. Não fiz nenhuma alteração de código.
  [2026-10-10 20:22] coordenador: Coordenador: bloqueio do senior procedente (cartao novo sem [refazer]; senior so pega refazer). Reatribuido senior->workermensageria (tema Talk X, atribuicao direta) e desbloqueado. Obs: premissa 'JA FOI CONSTRUIDA' diverge do codigo atual — TalkXCampaignPaused.tsx, tracking/TalkXSentSummaryChart.tsx e tracking/TalkXKeyMetricsCard.tsx NAO existem em src (so TalkXView.tsx + TalkXCampaignRunning/Scheduled); TalkXView.tsx:184 manda 'paused' para openRunning. Executor: ler docs/campanhas/PLANO_REDESIGN_TALKX_2026-10-10.md Onda 1.1 e construir o que faltar a partir do mockup, sem reescrever o resto. area components.
  [2026-10-10 20:22] default: UNBLOCK: sensor blk:t_12413a9a: bloqueio procedente, reatribuido a workermensageria

Events (59):
  [2026-10-10 20:18] [run 9968] heartbeat
  [2026-10-10 20:18] commented {'author': 'senior', 'len': 365}
  [2026-10-10 20:19] [run 9968] blocked {'reason': 'cartão sem [refazer no título: sou senior só de refazer, não executo cartão novo — reatribuir a worker/complexo/designer via portão de entrada', 'kind': 'capability', 'recurrences': 1, 'source_status': 'ready'}
  [2026-10-10 20:22] commented {'author': 'coordenador', 'len': 618}
  [2026-10-10 20:22] assigned {'assignee': 'workermensageria', 'from': 'senior'}
  [2026-10-10 20:22] commented {'author': 'default', 'len': 83}
  [2026-10-10 20:22] unblocked
  [2026-10-10 20:22] reprioritized {'priority': 9}
  [2026-10-10 20:23] [run 9976] claimed {'lock': 'Joaquim:16708', 'expires': 1791675483, 'run_id': 9976}
  [2026-10-10 20:23] [run 9976] spawned {'pid': 17912, 'started_at': '|179167458356'}
  [2026-10-10 20:23] [run 9976] heartbeat
  [2026-10-10 20:24] [run 9976] heartbeat
  [2026-10-10 20:25] [run 9976] heartbeat
  [2026-10-10 20:26] [run 9976] heartbeat
  [2026-10-10 20:27] [run 9976] heartbeat
  [2026-10-10 20:28] [run 9976] heartbeat
  [2026-10-10 20:29] [run 9976] heartbeat
  [2026-10-10 20:30] [run 9976] heartbeat
  [2026-10-10 20:31] [run 9976] heartbeat
  [2026-10-10 20:32] [run 9976] heartbeat

Runs (3):
  #9948 timed_out    @senior  2054s  2026-10-10 19:44
        ! Iteration budget exhausted (200/200) — task could not complete within the allowed iterations
  #9968 blocked      @senior  24s  2026-10-10 20:18
        → cartão sem [refazer no título: sou senior só de refazer, não executo cartão novo — reatribuir a worker/complexo/designer via portão de entrada
  #9976 running      @workermensageria  active  2026-10-10 20:23
