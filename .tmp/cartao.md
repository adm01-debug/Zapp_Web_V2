Task t_a332243d: feat(tarefas): primitivos compartilhados (checkbox, pílulas, data, avatar) e contexto da tela
  status:    running
  assignee:  iris
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_a332243d
  max-retries: 2 (default)
  created:   2026-10-11 14:09 by claude
  started:   2026-10-11 14:42
  parents:   t_3d9b0963, t_f268a0d8
  children:  t_174e6d38, t_5b4373b0, t_5f27cbe9, t_a1c22e3a, t_f6c4421e, t_f704d755, t_f79814ae

Body:
ESPECIALISTA DA ÁREA: iris (telas e componentes). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: iris`.
Origem: plano `docs/plans/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (v2), aprovado pelo Joaquim em 11/10/2026 com as decisões D1 (Quadro por estado; agrupar por prazo opcional), D13 (tempo médio = da criação à conclusão) e D14 (painel de detalhes não modal). Enquanto o plano não estiver integrado na branch do dia, leia a cópia em `~/hermes-workspaces/.assets/tarefas/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (seções 3, 6 e 8-bis são a referência de aceite); as 5 imagens estão em `~/hermes-workspaces/.assets/tarefas/01.png` a `05.png` e a especificação visual do designer sai em `docs/tarefas/ESPECIFICACOES.md` (cartão T01). Antes de mexer, confira no código ATUAL o que já existe; se a etapa já estiver feita, prove no relato e não reescreva. Respeite `docs/design/TAREFAS_QUADRO_STATUS.md` (G-5 sem linguagem natural, G-6 limites, G-8 concluídas 7 dias, B13 uma query só, decisões declaradas). Sem migration, Edge Function ou dependência nova; nenhuma informação sai do sistema (sem exportar/baixar/imprimir).

DEPENDÊNCIA: este cartão parte do trabalho dos cartões pai, que podem estar done mas NÃO integrados na branch do dia. Se o que eles criam não estiver no seu workspace, ache cada commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges dia/2026-10-11..<sha>)`, na ordem dos pais. Só bloqueie se houver conflito que você não resolva, dizendo o arquivo.

REGRAS DE TELA: só tokens do sistema (nenhuma cor literal), claro, escuro e skins; framer-motion só em transform/opacity com `useReducedMotion`; alvos de pelo menos 40 px; teclado completo e foco visível; contraste AA; sem rolagem horizontal em 360, 768 e 1280 px. Use os primitivos de `src/components/tasks/shared/` (TaskCheckbox, PriorityPill, StatusPill, DateLabel, ContactAvatar, cartão T11) e as funções de `src/hooks/tasks/workItemFormat.ts`/`workItemPresets.ts` (cartão T04) em vez de reimplementar. Não altere `src/components/ui/*` (componentes compartilhados do app).

O QUE FAZER (etapas do plano)
- Etapa 069, Primitivos compartilhados e contexto da tela: ANTES das superfícies: `TaskCheckbox` (círculo), `PriorityPill`, `StatusPill`, `DateLabel` e `ContactAvatar` (foto com iniciais de reserva) em `shared/`, uma implementação usada por Lista, Quadro, Agenda, painel e modal; e um `TasksUiContext` (seleção, painel, modal, densidade) para as superfícies não editarem `TasksModule.tsx` de novo.
- Etapa 124, Foto do contato em todas as superfícies: Imagens 02 e 04 mostram foto; 01 e 05 iniciais. Usar `avatar_url` quando existir e iniciais como reserva, pelo `ContactAvatar` da etapa 069. (Substitui o marcador de "agora", que não está nas imagens.)

ARQUIVOS QUE PODE TOCAR
- src/components/tasks/shared/TaskCheckbox.tsx, PriorityPill.tsx, StatusPill.tsx, DateLabel.tsx, ContactAvatar.tsx (novos)
- src/components/tasks/shared/TasksUiContext.tsx (novo)
- src/components/tasks/TasksModule.tsx (SOMENTE envolver o conteúdo no provider do contexto)
- src/components/tasks/__tests__/ (testes novos ou existentes)

CRITÉRIO DE PRONTO
1. Primitivos usados por nenhuma tela ainda é aceitável; cada um com teste (estados, tokens, acessibilidade).
2. ContactAvatar com foto (`avatar_url`) e iniciais de reserva.
3. Todas as etapas acima feitas e conferidas contra as imagens e a seção 3 do plano (cite no relato a linha da tabela de cada elemento).
4. Testes unitários PRÓPRIOS deste cartão (vermelho antes, verde depois quando houver comportamento novo), listados no relato com o nome de cada caso.
5. zapp-verify . --rapido verde.


Events (18):
  [2026-10-11 14:09] created {'assignee': 'iris', 'status': 'todo', 'parents': ['t_3d9b0963', 't_f268a0d8'], 'creator_task_id': None, 'tenant': None, 'workspace_kind': 'scratch', 'workspace_path': None, 'branch_name': None, 'project_id': None, 'skills': None, 'goal_mode': None, 'model_override': None, 'provider_override': None}
  [2026-10-11 14:09] dependency_wait {'reason': 'parent_not_done', 'parent': 't_3d9b0963'}
  [2026-10-11 14:40] promoted
  [2026-10-11 14:41] reprioritized {'priority': 9}
  [2026-10-11 14:42] [run 10372] claimed {'lock': 'Joaquim:13456', 'expires': 1791741429, 'run_id': 10372}
  [2026-10-11 14:42] [run 10372] spawned {'pid': 20964, 'started_at': '|179174052968'}
  [2026-10-11 14:42] [run 10372] heartbeat
  [2026-10-11 14:43] [run 10372] heartbeat
  [2026-10-11 14:44] [run 10372] heartbeat
  [2026-10-11 14:45] [run 10372] heartbeat
  [2026-10-11 14:46] [run 10372] heartbeat
  [2026-10-11 14:47] [run 10372] heartbeat
  [2026-10-11 14:48] [run 10372] heartbeat
  [2026-10-11 14:49] [run 10372] heartbeat
  [2026-10-11 14:50] [run 10372] heartbeat
  [2026-10-11 14:51] [run 10372] heartbeat
  [2026-10-11 14:52] [run 10372] heartbeat
  [2026-10-11 14:53] [run 10372] heartbeat

Runs (1):
  #10372 running      @iris  active  2026-10-11 14:42
