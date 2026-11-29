Task t_a952dd9a: [refazer 1] feat(tarefas): KPIs clicáveis, faixa compacta no Quadro, responsivo e contagem animada
  status:    running
  assignee:  designer
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_a952dd9a
  max-retries: 2 (default)
  created:   2026-10-11 18:50 by user
  started:   2026-10-11 18:52

Body:
REFAZER (rodada 1 de 2). A entrega anterior deste trabalho foi RECUSADA e nada entrou.

MOTIVO DA RECUSA: A faixa de KPIs (023, 025–028) está correta no geral, mas o diff leva código de outros cartões que o relato diz não ter trazido, o card Fazendo anuncia um estado de alternância que não existe, e a mola e o movimento reduzido da etapa 028 não têm teste.

O QUE CORRIGIR: 1. O relato diz que a dependência veio "enxuta" (só avgLeadTimeDays e formatLeadTime), mas o diff também traz: agendaDayCounts e agendaDayAriaLabel; daySubtitle e os campos novos subtitle e dateKey em DayGroup; subtitle em KANBAN_COLUMNS; o filtro status em applyFilters; e contact_type no select de useMyWorkItems, que muda a query real. Nenhum desses itens é lido por esta tela e nenhum tem teste neste diff. Reverta esses trechos à versão do dia ou declare no relato, um a um, o cartão dono e o teste que os cobre. 2. O card Fazendo (onOpenBoard) recebe aria-pressed="false", então o leitor de tela o anuncia como botão de alternância, mas ele só navega para o Quadro. Emita aria-pressed apenas nos cards de recorte (Atrasadas e Para hoje) e deixe de fora no Fazendo; ajuste o teste de 023 para checar isso. 3. A etapa 028 pede mola e nenhuma animação em movimento reduzido, mas nenhum teste prova isso: os dois casos "028" só leem o texto do primeiro render. Adicione um caso que faça rerender com valor novo e confira que o kpi-value fecha no valor exato e que o kpi-live anuncia o valor final. Adicione outro caso que mocke useReducedMotion como true e confira que o valor muda no mesmo render. 4. O relato diz que foi ajustada "1 linha" de teste do T12, mas o diff de TasksModule.test.tsx altera várias expectativas (cores dos tiles, rótulo "Concluídas · 7 dias", subtítulos, anel e text-xl no Tempo médio). Corrija o texto para descrever o que mudou de fato.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/kpi-strip-interativo-261011-2610111514033f` (commit 06e81c9c6) no repositório; no workspace novo, traga os commits com `git cherry-pick` e corrija só o que foi apontado.

PEDIDO ORIGINAL:
ESPECIALISTA DA ÁREA: iris (telas e componentes). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: iris`.
Origem: plano `docs/plans/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (v2), aprovado pelo Joaquim em 11/10/2026 com as decisões D1 (Quadro por estado; agrupar por prazo opcional), D13 (tempo médio = da criação à conclusão) e D14 (painel de detalhes não modal). Enquanto o plano não estiver integrado na branch do dia, leia a cópia em `~/hermes-workspaces/.assets/tarefas/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (seções 3, 6 e 8-bis são a referência de aceite); as 5 imagens estão em `~/hermes-workspaces/.assets/tarefas/01.png` a `05.png` e a especificação visual do designer sai em `docs/tarefas/ESPECIFICACOES.md` (cartão T01). Antes de mexer, confira no código ATUAL o que já existe; se a etapa já estiver feita, prove no relato e não reescreva. Respeite `docs/design/TAREFAS_QUADRO_STATUS.md` (G-5 sem linguagem natural, G-6 limites, G-8 concluídas 7 dias, B13 uma query só, decisões declaradas). Sem migration, Edge Function ou dependência nova; nenhuma informação sai do sistema (sem exportar/baixar/imprimir).

DEPENDÊNCIA: este cartão parte do trabalho dos cartões pai, que podem estar done mas NÃO integrados na branch do dia. Se o que eles criam não estiver no seu workspace, ache cada commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges dia/2026-10-11..<sha>)`, na ordem dos pais. Só bloqueie se houver conflito que você não resolva, dizendo o arquivo.

REGRAS DE TELA: só tokens do sistema (nenhuma cor literal), claro, escuro e skins; framer-motion só em transform/opacity com `useReducedMotion`; alvos de pelo menos 40 px; teclado completo e foco visível; contraste AA; sem rolagem horizontal em 360, 768 e 1280 px. Use os primitivos de `src/components/tasks/shared/` (TaskCheckbox, PriorityPill, StatusPill, DateLabel, ContactAvatar, cartão T11) e as funções de `src/hooks/tasks/workItemFormat.ts`/`workItemPresets.ts` (cartão T04) em vez de reimplementar. Não altere `src/components/ui/*` (componentes compartilhados do app).

O QUE FAZER (etapas do plano)
- Etapa 023, KPIs clicáveis como filtro: Atrasadas e Para hoje aplicam o filtro de prazo correspondente (com chip visível, clicar de novo remove); Fazendo leva ao Quadro; Enter e Espaço funcionam.
- Etapa 025, Faixa compacta de KPIs: Variante da imagem 05: cinco leituras numa linha com separadores, usada no Quadro para ganhar altura; a densidade acompanha o modo.
- Etapa 026, Responsividade dos KPIs: 5 colunas a partir de 1280 px, 3 em 768 px e 2 em 360 px; a faixa compacta vira 2 linhas ou rolagem sem estourar a página.
- Etapa 027, Esqueleto dos KPIs: Esqueleto com brilho sutil e sem salto de layout ao carregar.
- Etapa 028, Valor que conta com mola: Número anima com mola curta (framer-motion, sem biblioteca nova) e narra por `aria-live=polite` quando muda; sem animação em movimento reduzido.

ARQUIVOS QUE PODE TOCAR
- src/components/tasks/shared/TasksKpiStrip.tsx
- src/components/tasks/TasksModule.tsx (SOMENTE ligar o clique ao filtro e a densidade por modo)
- src/components/tasks/__tests__/ (testes novos ou existentes)

CRITÉRIO DE PRONTO
1. O número do KPI continua mostrando o trabalho real mesmo com filtro ativo (regra da Fase F).
2. Todas as etapas acima feitas e conferidas contra as imagens e a seção 3 do plano (cite no relato a linha da tabela de cada elemento).
3. Testes unitários PRÓPRIOS deste cartão (vermelho antes, verde depois quando houver comportamento novo), listados no relato com o nome de cada caso.
4. zapp-verify . --rapido verde.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Comments (2):
  [2026-10-11 18:51] default: [jev-entrada] rota=designer (conf 0.47 → humano, p_humano=0.01), faixa=components, injeção=0.30, ação externa=0.05 → RETIDO (Jev inseguro)
  [2026-10-11 18:52] default: [revisor-entrada] [jev-entrada] claude liberou → designer: O refazer corrige só código e testes de tela no repositório local (TasksKpiStrip, ligação do clique em TasksModule e testes), sem tocar o ferramental da fábrica, chaves, guardas ou ações externas. Trabalho visual e de acessibilidade, então vai para designer.

Events (22):
  [2026-10-11 18:52] commented {'author': 'default', 'len': 317}
  [2026-10-11 18:52] assigned {'assignee': 'designer', 'from': None}
  [2026-10-11 18:52] [run 10567] claimed {'lock': 'Joaquim:13456', 'expires': 1791756462, 'run_id': 10567}
  [2026-10-11 18:52] [run 10567] spawned {'pid': 6372, 'started_at': '|179175556210'}
  [2026-10-11 18:52] [run 10567] heartbeat
  [2026-10-11 18:53] [run 10567] heartbeat
  [2026-10-11 18:55] [run 10567] heartbeat
  [2026-10-11 18:56] [run 10567] heartbeat
  [2026-10-11 18:57] [run 10567] heartbeat
  [2026-10-11 18:58] [run 10567] heartbeat
  [2026-10-11 18:59] [run 10567] heartbeat
  [2026-10-11 19:00] [run 10567] heartbeat
  [2026-10-11 19:01] [run 10567] heartbeat
  [2026-10-11 19:02] [run 10567] heartbeat
  [2026-10-11 19:03] [run 10567] heartbeat
  [2026-10-11 19:04] [run 10567] heartbeat
  [2026-10-11 19:05] [run 10567] heartbeat
  [2026-10-11 19:06] [run 10567] heartbeat
  [2026-10-11 19:07] [run 10567] heartbeat
  [2026-10-11 19:08] [run 10567] heartbeat

Runs (1):
  #10567 running      @designer  active  2026-10-11 18:52
