Task t_70ea93c3: [refazer 2] feat(tarefas): painel não modal ao lado do quadro (D14), modo expandido e URL
  status:    running
  assignee:  designer
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_70ea93c3
  max-retries: 2 (default)
  created:   2026-10-11 19:10 by user
  started:   2026-10-11 19:23

Body:
REFAZER (rodada 2 de 2). A entrega anterior deste trabalho foi RECUSADA e nada entrou.

MOTIVO DA RECUSA: O código do painel não modal (145/146) está correto, no escopo e com teste próprio, sem afrouxar segurança. O relato, porém, não cumpre o que o cartão exigia: não abre com `Especialista: iris`, não cita a linha da tabela da seção 3 por elemento e não prova a etapa 147.

O QUE CORRIGIR: SÓ O RELATO: 1) Comece o relato com a linha exata `Especialista: iris` (hoje está `worker (design) (design-system-zapp)`). 2) Cumpra o critério 2: cite, para cada elemento do painel (cabeçalho, badges, Estado/Prioridade, Contato, Planejamento, descrição, rodapé, expandir, não modal), a linha da tabela da seção 3 do plano e a imagem 03 que ele atende. 3) Prove a etapa 147 em vez de afirmar: cite arquivo e linha em `TasksModule.tsx` e em `useWorkItemNotifications.openTask()` que gravam e leem `?task=<id>`, e nomeie o teste existente que cobre a abertura por Agenda, Lista, Quadro e notificação. Se nenhum teste cobre, diga isso com franqueza. 4) Esclareça a remoção de `WorkItemSheet.rodape.test.tsx`: o commit ainda traz `PainelRodape.tsx`, `PlanejamentoSection.tsx`, `planejamento.ts`, `rodape.ts` e `workItemFormat.ts` sem teste direto neste diff. Diga qual teste cobre cada um ou em qual cartão pai eles já foram testados.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/painel-nao-modal-d14-26101117176d89` (commit 5a983858c) no repositório; no workspace novo, traga os commits com `git cherry-pick` e corrija só o que foi apontado.

PEDIDO ORIGINAL:
ESPECIALISTA DA ÁREA: iris (telas e componentes). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: iris`.
Origem: plano `docs/plans/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (v2), aprovado pelo Joaquim em 11/10/2026 com as decisões D1 (Quadro por estado; agrupar por prazo opcional), D13 (tempo médio = da criação à conclusão) e D14 (painel de detalhes não modal). Enquanto o plano não estiver integrado na branch do dia, leia a cópia em `~/hermes-workspaces/.assets/tarefas/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (seções 3, 6 e 8-bis são a referência de aceite); as 5 imagens estão em `~/hermes-workspaces/.assets/tarefas/01.png` a `05.png` e a especificação visual do designer sai em `docs/tarefas/ESPECIFICACOES.md` (cartão T01). Antes de mexer, confira no código ATUAL o que já existe; se a etapa já estiver feita, prove no relato e não reescreva. Respeite `docs/design/TAREFAS_QUADRO_STATUS.md` (G-5 sem linguagem natural, G-6 limites, G-8 concluídas 7 dias, B13 uma query só, decisões declaradas). Sem migration, Edge Function ou dependência nova; nenhuma informação sai do sistema (sem exportar/baixar/imprimir).

DEPENDÊNCIA: este cartão parte do trabalho dos cartões pai, que podem estar done mas NÃO integrados na branch do dia. Se o que eles criam não estiver no seu workspace, ache cada commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges dia/2026-10-11..<sha>)`, na ordem dos pais. Só bloqueie se houver conflito que você não resolva, dizendo o arquivo.

REGRAS DE TELA: só tokens do sistema (nenhuma cor literal), claro, escuro e skins; framer-motion só em transform/opacity com `useReducedMotion`; alvos de pelo menos 40 px; teclado completo e foco visível; contraste AA; sem rolagem horizontal em 360, 768 e 1280 px. Use os primitivos de `src/components/tasks/shared/` (TaskCheckbox, PriorityPill, StatusPill, DateLabel, ContactAvatar, cartão T11) e as funções de `src/hooks/tasks/workItemFormat.ts`/`workItemPresets.ts` (cartão T04) em vez de reimplementar. Não altere `src/components/ui/*` (componentes compartilhados do app).

O QUE FAZER (etapas do plano)
- Etapa 145, Painel lateral não modal: Hoje o `Sheet` é MODAL e escurece a tela; na imagem 03 o painel fica acoplado à direita, sem escurecer, com o Quadro visível e clicável (a 4ª coluna rola por baixo). Decisão D14: painel não modal no desktop (clicar em outro cartão troca a tarefa do painel) e bottom sheet modal abaixo de 768 px.
- Etapa 146, Modo expandido: Painel com ~70% da largura para descrição ampla; escolha persistida.
- Etapa 147, URL da tarefa: `?task=<id>` mantido e a mesma transição ao abrir por Agenda, Lista, Quadro e notificação.

ARQUIVOS QUE PODE TOCAR
- src/components/tasks/shared/WorkItemSheet.tsx
- src/components/tasks/shared/sheet/
- src/components/tasks/__tests__/ (testes novos ou existentes)

CRITÉRIO DE PRONTO
1. Não altere `src/components/ui/sheet.tsx`: o painel não modal é montado no próprio módulo; no celular continua bottom sheet modal.
2. Todas as etapas acima feitas e conferidas contra as imagens e a seção 3 do plano (cite no relato a linha da tabela de cada elemento).
3. Testes unitários PRÓPRIOS deste cartão (vermelho antes, verde depois quando houver comportamento novo), listados no relato com o nome de cada caso.
4. zapp-verify . --rapido verde.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Comments (2):
  [2026-10-11 19:12] default: [jev-entrada] rota=designer (conf 0.47 → humano, p_humano=0.02), faixa=components, injeção=0.31, ação externa=0.07 → RETIDO (Jev inseguro)
  [2026-10-11 19:13] default: [revisor-entrada] [jev-entrada] claude liberou → designer: Refazer só o relato e o painel não modal de tarefas no repositório local (WorkItemSheet, sheet/, testes), sem tocar em ferramental da fábrica, chaves, guardas ou ações externas. Trabalho visual de componente, então perfil designer.

Events (15):
  [2026-10-11 19:10] created {'assignee': None, 'status': 'ready', 'parents': [], 'creator_task_id': None, 'tenant': None, 'workspace_kind': 'scratch', 'workspace_path': None, 'branch_name': None, 'project_id': None, 'skills': None, 'goal_mode': None, 'model_override': None, 'provider_override': None}
  [2026-10-11 19:12] commented {'author': 'default', 'len': 138}
  [2026-10-11 19:13] commented {'author': 'default', 'len': 290}
  [2026-10-11 19:13] assigned {'assignee': 'designer', 'from': None}
  [2026-10-11 19:14] reprioritized {'priority': 5}
  [2026-10-11 19:23] [run 10578] claimed {'lock': 'Joaquim:13456', 'expires': 1791758313, 'run_id': 10578}
  [2026-10-11 19:23] [run 10578] spawned {'pid': 23248, 'started_at': '|179175741388'}
  [2026-10-11 19:23] [run 10578] heartbeat
  [2026-10-11 19:24] [run 10578] heartbeat
  [2026-10-11 19:25] [run 10578] heartbeat
  [2026-10-11 19:26] [run 10578] heartbeat
  [2026-10-11 19:27] [run 10578] heartbeat
  [2026-10-11 19:29] [run 10578] heartbeat
  [2026-10-11 19:30] [run 10578] heartbeat
  [2026-10-11 19:31] [run 10578] heartbeat

Runs (1):
  #10578 running      @designer  active  2026-10-11 19:23
