Task t_d5b33620: [refazer 1] feat(tarefas): cartão do Quadro redesenhado (Urgente, Atrasada, espera, selecionado)
  status:    running
  assignee:  designer
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_d5b33620
  max-retries: 2 (default)
  created:   2026-10-11 19:01 by user
  started:   2026-10-11 19:09

Body:
REFAZER (rodada 1 de 2). A entrega anterior deste trabalho foi RECUSADA e nada entrou.

MOTIVO DA RECUSA: A etapa 090 está incompleta: não há sincronização de foco com o painel, e nada no app passa `isSelected` nem chama `openPanel`, então a seleção só funciona nos testes. O relato também não cita a linha da tabela da seção 3 para cada elemento, como o critério 1 exige.

O QUE CORRIGIR: 1) Etapa 090: o cartão pede seleção E foco sincronizados com o painel. O diff só pinta o card (`data-selected`) e não trata foco. Faça o card selecionado receber foco (ou exponha o ponto de foco) quando `selectedId` mudar, com teste. Hoje `TasksModule` não chama `openPanel` e nenhum chamador (BoardColumn/lista) passa `isSelected`. Passe `isSelected` nos pontos do módulo de Tarefas, ou declare no relato, sem ambiguidade, o cartão que fará essa ligação. 2) Alvo de toque: as regras de tela exigem alvos de pelo menos 40 px, e o `TaskCheckbox` do card tem 18 px. Dê ao checkbox, dentro de `WorkItemCard.tsx`, uma área clicável de 40 px (por exemplo um wrapper com padding ou pseudo-elemento, sem mudar o visual) e teste, ou justifique no relato por que não cabe neste cartão. 3) O teste da 087 só confere os rótulos 'Prazo' e 'Lembrete'. Acrescente asserção do texto do prazo no formato 'Hoje, 14:00' e da presença do sino âmbar do lembrete. 4) Relato: cite, para cada etapa 084–090, a linha da tabela da seção 3 do plano e a imagem conferida (critério de pronto 1). Hoje não há nenhuma citação.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/redesenhado-cartao-quadro-urgente-atrasa-26101118210995` (commit f1bd7fc85) no repositório; no workspace novo, traga os commits com `git cherry-pick` e corrija só o que foi apontado.

PEDIDO ORIGINAL:
ESPECIALISTA DA ÁREA: iris (telas e componentes). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: iris`.
Origem: plano `docs/plans/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (v2), aprovado pelo Joaquim em 11/10/2026 com as decisões D1 (Quadro por estado; agrupar por prazo opcional), D13 (tempo médio = da criação à conclusão) e D14 (painel de detalhes não modal). Enquanto o plano não estiver integrado na branch do dia, leia a cópia em `~/hermes-workspaces/.assets/tarefas/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (seções 3, 6 e 8-bis são a referência de aceite); as 5 imagens estão em `~/hermes-workspaces/.assets/tarefas/01.png` a `05.png` e a especificação visual do designer sai em `docs/tarefas/ESPECIFICACOES.md` (cartão T01). Antes de mexer, confira no código ATUAL o que já existe; se a etapa já estiver feita, prove no relato e não reescreva. Respeite `docs/design/TAREFAS_QUADRO_STATUS.md` (G-5 sem linguagem natural, G-6 limites, G-8 concluídas 7 dias, B13 uma query só, decisões declaradas). Sem migration, Edge Function ou dependência nova; nenhuma informação sai do sistema (sem exportar/baixar/imprimir).

DEPENDÊNCIA: este cartão parte do trabalho dos cartões pai, que podem estar done mas NÃO integrados na branch do dia. Se o que eles criam não estiver no seu workspace, ache cada commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges dia/2026-10-11..<sha>)`, na ordem dos pais. Só bloqueie se houver conflito que você não resolva, dizendo o arquivo.

REGRAS DE TELA: só tokens do sistema (nenhuma cor literal), claro, escuro e skins; framer-motion só em transform/opacity com `useReducedMotion`; alvos de pelo menos 40 px; teclado completo e foco visível; contraste AA; sem rolagem horizontal em 360, 768 e 1280 px. Use os primitivos de `src/components/tasks/shared/` (TaskCheckbox, PriorityPill, StatusPill, DateLabel, ContactAvatar, cartão T11) e as funções de `src/hooks/tasks/workItemFormat.ts`/`workItemPresets.ts` (cartão T04) em vez de reimplementar. Não altere `src/components/ui/*` (componentes compartilhados do app).

O QUE FAZER (etapas do plano)
- Etapa 084, Card redesenhado: Checkbox CIRCULAR (D16: só a imagem 05 usa quadrado), título em até 2 linhas, ⋮, pílula de prioridade, contato com avatar pequeno e nome (D18) e linha de prazo, com altura adaptativa.
- Etapa 085, Pílula Urgente ao lado do título: Urgente em destaque junto ao título e a prioridade padrão abaixo (como no card "Enviar orçamento" da imagem 05).
- Etapa 086, Tag "Atrasada": Ícone de alerta + texto no card com prazo vencido, ao lado do prazo em vermelho.
- Etapa 087, Prazo e lembrete no card: "Hoje, 14:00" com calendário e lembrete com sino âmbar; no card em Fazendo/selecionado, os rótulos "Prazo" e "Lembrete" em duas colunas.
- Etapa 088, Descrição curta no card: Até 2 linhas no card em Fazendo e no selecionado.
- Etapa 089, Chip de espera: Em Aguardando, chip com ponto âmbar e o motivo curto, truncado com tooltip; prazo vermelho se atrasado.
- Etapa 090, Card selecionado: Borda primary, fundo primary/10 e alça de arrastar ⠿; seleção e foco sincronizados com o painel de detalhes.

ARQUIVOS QUE PODE TOCAR
- src/components/tasks/shared/WorkItemCard.tsx
- src/components/tasks/__tests__/ (testes novos ou existentes)

CRITÉRIO DE PRONTO
1. Todas as etapas acima feitas e conferidas contra as imagens e a seção 3 do plano (cite no relato a linha da tabela de cada elemento).
2. Testes unitários PRÓPRIOS deste cartão (vermelho antes, verde depois quando houver comportamento novo), listados no relato com o nome de cada caso.
3. zapp-verify . --rapido verde.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Comments (2):
  [2026-10-11 19:02] default: [jev-entrada] rota=designer (conf 0.71 → coordenador, p_humano=0.00), faixa=components, injeção=0.25, ação externa=0.06
  [2026-10-11 19:27] designer: Etapa 090 — a ligação que NÃO é deste cartão (declaração do Ponto 1 da recusa).

Este cartão só pode tocar `src/components/tasks/shared/WorkItemCard.tsx` e seus testes. Nele, o card já lê a seleção das duas fontes: a prop `isSelected` e o `selectedId` do `useTasksUiOptional()`, e passa a receber FOCO na transição para selecionado (com teste vermelho→verde).

Falta (arquivos de outros cartões): passar `isSelected`/`openPanel` nos chamadores.
- `TasksModule.tsx` → cartão **t_18834b02** (feat(tarefas): painel Detalhes da tarefa…), que já altera `TasksModule.tsx`.
- `BoardColumn.tsx` / `TasksBoardMode.tsx` / `TasksListMode.tsx` → cartão **t_a1c22e3a** (feat(tarefas): subtítulo nas colunas, limite de Fazendo…).

Nenhum chamador passa `isSelected` hoje; enquanto isso, o card cai no `selectedId` do provider (que o painel usa), então a seleção sincroniza o visual e o foco assim que o provider estiver no caminho da tela.

Events (26):
  [2026-10-11 19:09] [run 10573] heartbeat
  [2026-10-11 19:10] [run 10573] heartbeat
  [2026-10-11 19:11] [run 10573] heartbeat
  [2026-10-11 19:12] [run 10573] heartbeat
  [2026-10-11 19:13] [run 10573] heartbeat
  [2026-10-11 19:14] [run 10573] heartbeat
  [2026-10-11 19:15] [run 10573] heartbeat
  [2026-10-11 19:16] [run 10573] heartbeat
  [2026-10-11 19:17] [run 10573] heartbeat
  [2026-10-11 19:18] [run 10573] heartbeat
  [2026-10-11 19:19] [run 10573] heartbeat
  [2026-10-11 19:20] [run 10573] heartbeat
  [2026-10-11 19:21] [run 10573] heartbeat
  [2026-10-11 19:22] [run 10573] heartbeat
  [2026-10-11 19:23] [run 10573] heartbeat
  [2026-10-11 19:24] [run 10573] heartbeat
  [2026-10-11 19:25] [run 10573] heartbeat
  [2026-10-11 19:27] [run 10573] heartbeat
  [2026-10-11 19:27] commented {'author': 'designer', 'len': 925}
  [2026-10-11 19:28] [run 10573] heartbeat

Runs (1):
  #10573 running      @designer  active  2026-10-11 19:09
