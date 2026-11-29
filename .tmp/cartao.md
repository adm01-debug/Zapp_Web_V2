Task t_19d2fd12: Etapa 046: testes da barra de ferramentas de tarefas
  status:    running
  assignee:  workertestes
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_5c87e35b
  max-retries: 2 (default)
  created:   2026-10-12 08:17 by auto-decomposer
  started:   2026-10-12 08:39
  parents:   t_91a3a129
  children:  t_5c87e35b, t_ebe1005d

Body:
Especialista: workertestes. Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: workertestes`.

CONTEXTO: leia a seção 8-bis (barra de ferramentas) do plano em `~/hermes-workspaces/.assets/tarefas/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` e as imagens 01–05. Respeite `docs/design/TAREFAS_QUADRO_STATUS.md`: G-5 (sem filtros em linguagem natural), G-8 (concluídas limitadas a 7 dias), B13 (uma única query para alimentar a tela).

OBJETIVO (Etapa 046 do plano): cobrir por teste automatizado a barra de ferramentas da tela de tarefas.

CASOS OBRIGATÓRIOS:
- Busca por texto (digitação, debounce se houver, limpar busca).
- Dropdowns (agrupamento por prazo opcional — decisão D1 — e demais seletores da barra).
- Popover de filtros: abrir, marcar/desmarcar, aplicar e fechar.
- Chips de filtro ativo: aparecem, refletem o filtro e removem o filtro ao clicar no X.
- Sincronia com a URL: cada filtro/busca vira parâmetro de query e o estado inicial é lido da URL (deep-link).
- Toggle de concluídas: alterna a exibição respeitando o limite de 7 dias (G-8).

ONDE: `src/components/tasks/__tests__/` (arquivo novo ou existente).

COMO: TDD — teste falhando primeiro, prova no relato, depois código mínimo se faltar. Antes de mexer, confira no código ATUAL o que já existe; se a etapa já estiver feita, prove no relato com o teste existente e a linha correspondente, e não reescreva.

CRITÉRIO DE PRONTO: todos os casos acima verdes, relato citando para cada elemento a linha da tabela da seção 8-bis, e `zapp-verify . --rapido` verde. Sem migration, Edge Function ou dependência nova.

Comments (1):
  [2026-10-12 08:47] workertestes: Etapa 046 (testes da barra): coberto pela tela real em src/components/tasks/__tests__/TasksFilterBar.test.tsx. Lacuna de UI que NÃO é deste cartão e por isso ficou como `it.todo` (declarado no relato): o **chip de filtro ativo com X** e o **popover "Filtros"** (Prioridade/Contato dentro do popover em telas estreitas) não existem no HEAD — são da **etapa 044 (iris)** (imagem 05 do plano). Hoje o indicador/removedor de filtro ativo na tela é o botão "Limpar" (X), que o teste cobre. Sem essa UI não há chip a testar; quando a 044 integrar, é só trocar o todo pelo caso verde, no mesmo arquivo.

(O dropdown de agrupamento por prazo, D1, também não existe no HEAD — é opcional/T08 — e não virou teste.)

Events (16):
  [2026-10-12 08:17] created {'by': 'auto-decomposer', 'from_decompose_of': 't_5c87e35b'}
  [2026-10-12 08:17] linked {'parent': 't_91a3a129', 'child': 't_19d2fd12'}
  [2026-10-12 08:30] promoted
  [2026-10-12 08:32] reprioritized {'priority': 9}
  [2026-10-12 08:39] [run 10830] claimed {'lock': 'Joaquim:15248', 'expires': 1791806050, 'run_id': 10830}
  [2026-10-12 08:39] [run 10830] spawned {'pid': 25464, 'started_at': '|179180515043'}
  [2026-10-12 08:39] [run 10830] heartbeat
  [2026-10-12 08:40] [run 10830] heartbeat
  [2026-10-12 08:41] [run 10830] heartbeat
  [2026-10-12 08:42] [run 10830] heartbeat
  [2026-10-12 08:43] [run 10830] heartbeat
  [2026-10-12 08:44] [run 10830] heartbeat
  [2026-10-12 08:45] [run 10830] heartbeat
  [2026-10-12 08:46] [run 10830] heartbeat
  [2026-10-12 08:47] commented {'author': 'workertestes', 'len': 703}
  [2026-10-12 08:47] [run 10830] heartbeat

Runs (1):
  #10830 running      @workertestes  active  2026-10-12 08:39
