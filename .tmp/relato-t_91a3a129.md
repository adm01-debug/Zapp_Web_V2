Cartao: t_91a3a129 — "Verificar e integrar faixa dos cartoes pai na branch do dia"
Especialista: default (executor do kanban / fabrica Zapp_Web_V2)
Workspace compartilhado (mesmo de t_5c87e35b, t_9d869daf, t_19d2fd12):
  ~/hermes-workspaces/Zapp_Web_V2/kpi-barra-tarefas-testes-26101117547d5f
  branch v2/kpi-barra-tarefas-testes-26101117547d5f @ a272fe310

## 1. SHAs dos pais
- t_0c220fdd -> 06e81c9c6 ("[T10] KPI ... interativo")
- t_2a65fbc1 -> c572842a3 ("[T11] barra com busca, prioridade, contato, popover Filtros e chips")
merge-base de cada faixa com o dia: 06e81c9c6 -> afccdbed7 ; c572842a3 -> 616782983

## 2. A faixa JA ESTA no workspace (cherry-pick dos pais, como o cartao manda)
git log --oneline --no-merges dia/2026-10-11..HEAD -> 30 commits; os de produto:
  40031b7e0 filtro de estado e prazo, subtitulo das colunas e testes do QuickAdd   [t_15507eb6 dep]
  9c79d65d9 tempo medio da criacao a conclusao, subtitulo de data e contagens do dia
  8052c8164 regra unica de datas e presets de prazo/lembrete
  0e947f1d7 tipo do contato (Cliente) junto da foto
  3a0dc036f primitivos compartilhados e contexto de UI
  9c2d2ba31 cards de KPI no nivel da imagem 01
  2ce0737be KPIs clicaveis, faixa compacta no Quadro, responsivo, contagem animada  [= t_0c220fdd]
  753273bc1 filtro de estado e prazo, subtitulo das colunas
  6d6e8d349 cabecalho com Nova tarefa, atalho N e menu do modulo
  011b3083b barra com busca, prioridade, contato, popover Filtros e chips          [= t_2a65fbc1]
  db3e46e77 captura de 48 px com chips ao focar, barra e vazio de filtro           [= t_2a65fbc1]
(945465851 "relato explica os cherry-picks dos pais" registra a origem)

## 3. Prova por conteudo
- dia/2026-10-12 (010b2d90f): AUSENTE. git grep avgLeadTimeDays|formatLeadTime|kpiStripTarefas|
  barraFiltros|kpi-acao em src/components/tasks + src/hooks/tasks -> 0 arquivos.
  TasksKpiStrip.tsx no dia = faixa antiga (Etapa 44); TasksFilterBar.tsx = 129 linhas.
- workspace HEAD a272fe310: PRESENTE. avgLeadTimeDays 10 ocorrencias, formatLeadTime 6,
  kpi-acao 15, barraFiltros 2, kpiStripTarefas 2. TasksFilterBar.tsx 317+ linhas.
  Arquivos adicionados pela faixa de 06e81c9c6 (kpiStripTarefas.test.tsx, TasksUiContext.tsx,
  tasksUi.ts): todos presentes no HEAD.

## 4. zapp-verify . --rapido -> VERDE (88s)
  OK db_guard 0s | OK tipos 84s | OK lint 4s | OK migrations 0s
  AVISO banco_local: NAO VERIFICADO (sem nome de conjunto) — esperado no --rapido
  registro: ~/.local/state/zapp-verify/b22d1e4fef89

## 5. Testes dos pais rodando na base (medido nesta sessao)
  npx vitest run kpiStripTarefas barraCapturaDisposicao barraFiltros workItemColumns
  -> Test Files 4 passed (4); Tests 37 passed (37); 2.98s

## 6. Achado fora do escopo (sem acao)
O TIP do pai t_2a65fbc1 (c572842a3) extrai 5 componentes ausentes no HEAD: ContactAvatar.tsx,
DateLabel.tsx, PriorityPill.tsx, TaskCheckbox.tsx, StatusPill.tsx. No HEAD existem inline/com outro
nome (ContactAvatar e funcao local em ContactCombobox.tsx; StatusPill vive em WorkItemCard.tsx);
nenhum arquivo do HEAD os referencia e o comportamento do cartao esta coberto por
barraFiltros/barraCapturaDisposicao VERDES. Refatoracao de apresentacao do tip -> nao cherry-piquei.

## 7. Pendencias que NAO sao deste cartao
- O dia ainda nao recebeu a faixa. Quem escreve o dia e o integrador (via .v2-fila), nao cartao de agente.
  A faixa inteira como UM cartao mede 132.007 chars adicionados (135.273 com .tmp/relato.md) contra o
  teto de 90.000 -> nao viaja como cartao unico. O pouso depende de t_0c220fdd, t_2a65fbc1,
  t_6c3ac46f, t_daa46982, t_c05eef3f.
- Hotspot: workItemFilters.ts, workItemAggregates.ts, TasksFilterBar.tsx, TasksKpiStrip.tsx e
  useTasksFilters.ts sao tocados por todos os cartoes desta arvore ao mesmo tempo.

## 8. Feito por este cartao
Nenhum arquivo de produto tocado (o cartao proibe). Verificacao, prova e relato.
Este arquivo e untracked (nao entra em diff).
