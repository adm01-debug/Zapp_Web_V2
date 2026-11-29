Task t_0c220fdd: feat(tarefas): KPIs clicáveis, faixa compacta no Quadro, responsivo e contagem animada
  status:    running
  assignee:  iris
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_0c220fdd
  max-retries: 2 (default)
  created:   2026-10-11 14:09 by claude
  started:   2026-10-11 15:14
  parents:   t_15507eb6, t_174e6d38
  children:  t_52e80bd2, t_5c87e35b, t_f6c4421e

Body:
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


Comments (1):
  [2026-10-11 15:51] iris: hotspot: src/components/tasks/shared/TasksKpiStrip.tsx — a etapa 100 (plano, linha 359: "Faixa compacta e abas do Quadro", também `iris`) volta a pedir a faixa compacta que a etapa 025 entregou aqui; a variante `density="compact"` já está pronta, então o cartão da 100 deve só consumi-la (e o `TasksModule` já passa `compact` no modo Quadro) em vez de reescrever o componente.
hotspot: src/hooks/tasks/useTasksFilters.ts — a etapa 036 (linha 272, popover de Filtros) e a 037 (linha 273, "estender useTasksFilters com estado e prazo") batem no mesmo hook; o escritor do prazo (`setDue`, action `due`) já existe neste cartão (era o que faltava para o clique do KPI, ver relato), então o popover deve reusar `setDue` em vez de criar novo estado.

Events (51):
  [2026-10-11 15:41] [run 10414] heartbeat
  [2026-10-11 15:42] [run 10414] heartbeat
  [2026-10-11 15:43] [run 10414] heartbeat
  [2026-10-11 15:44] [run 10414] heartbeat
  [2026-10-11 15:45] [run 10414] heartbeat
  [2026-10-11 15:46] [run 10414] heartbeat
  [2026-10-11 15:47] [run 10414] heartbeat
  [2026-10-11 15:48] [run 10414] heartbeat
  [2026-10-11 15:49] [run 10414] heartbeat
  [2026-10-11 15:50] [run 10414] heartbeat
  [2026-10-11 15:51] [run 10414] heartbeat
  [2026-10-11 15:51] commented {'author': 'iris', 'len': 742}
  [2026-10-11 15:52] [run 10414] heartbeat
  [2026-10-11 15:53] [run 10414] heartbeat
  [2026-10-11 15:54] [run 10414] heartbeat
  [2026-10-11 15:55] [run 10414] heartbeat
  [2026-10-11 15:56] [run 10414] heartbeat
  [2026-10-11 15:57] [run 10414] heartbeat
  [2026-10-11 15:58] [run 10414] heartbeat
  [2026-10-11 15:59] [run 10414] heartbeat

Runs (1):
  #10414 running      @iris  active  2026-10-11 15:14
