Task t_6c3ac46f: [fechamento] feat(tarefas): cards de KPI no nível da imagem 01
  status:    running
  assignee:  iris
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_6c3ac46f
  max-retries: 2 (default)
  created:   2026-10-12 07:30 by claude
  started:   2026-10-12 07:46

Body:
ESPECIALISTA DA ÁREA: iris. A PRIMEIRA LINHA do `.tmp/relato.md` deve ser EXATAMENTE `Especialista: iris` (é o que o revisor confere, mesmo que outro perfil execute este cartão; duas rodadas foram recusadas por isso).
Origem: cartão t_174e6d38 ("feat(tarefas): cards de KPI no nível da imagem 01") esgotou as duas rodadas de refazer; o trabalho está quase pronto. Este cartão termina a entrega, sem recomeçar.

PONTO DE PARTIDA (obrigatório)
- Traga o trabalho do 2º refazer (t_c64af965): branch `v2/t-c64af965-26101121585ff9`, commit `62d7e4447210ae9d1cdbfc0fe461e64de7f51db2`. No workspace novo: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges dia/2026-10-11..62d7e4447210ae9d1cdbfc0fe461e64de7f51db2)` (se a branch do dia mudou de nome, use a atual).
- Corrija SÓ o que está abaixo. Não reescreva o resto.

O QUE A ÚLTIMA RECUSA PEDIU (texto do revisor, siga item a item)
Motivo: Ponto 1: resolvido; workItemAggregates.ts só ganha avgLeadTimeDays no KpiSnapshot/kpis() e formatLeadTime, sem agendaDayCounts, daySubtitle, mudança em DayGroup ou groupUpcomingByDay, nem import de localDayKey ou format. Ponto 2: resolvido; o teste só acrescenta os dois casos de D13 (lead time e formatLeadTime) e o import não traz mais agendaDayCounts, agendaDayAriaLabel, daySubtitle ou localDayKey. Ponto 3: resolvido, o relato agora bate com o diff. Ponto 4: não, o relato começa com 'Especialista: senior (area-front-hooks)'. Ponto 5: não, o relato não cita o tamanho final do diff. O código está correto e no escopo: os 5 cards seguem as etapas 017–020 e 022, o Tempo médio usa avgLeadTimeDays/formatLeadTime, os testes têm prova vermelho→verde e os arquivos fora da lista se justificam pelo campo do T03 e pelo mock tipado. Só o relato precisa mudar.
Corrigir: SÓ O RELATO: 1) A primeira linha do relato deve ser exatamente 'Especialista: iris', como o cartão exige (hoje é 'Especialista: senior (area-front-hooks)'). 2) Cite o tamanho final do diff medido depois da poda (os FATOS dão 7 arquivos, 376 inserções e 35 remoções; informe também os caracteres, em comparação com os 98 mil e os 43 mil das rodadas anteriores). 3) Responda ponto a ponto aos 5 pontos da recusa anterior, com a numeração dela: Ponto 1 hook podado, Ponto 2 teste podado, Ponto 3 relato coerente, Ponto 4 especialista, Ponto 5 tamanho. Hoje os 'Pontos 1–3' do relato não correspondem aos da recusa. 4) Tire a frase 'não trouxe os commits/relatos do refazer 1', que contradiz o pedido de cherry-pick do trabalho anterior; diga o que foi trazido do e4421de60 e o que foi podado. 5) Cite a linha da tabela da seção 3 do plano para cada elemento (017, 018, 019, 020, 022), como pede o critério de pronto 2; hoje ela só aparece nos comentários do código.

CRITÉRIO DE PRONTO
1. Primeira linha do relato: `Especialista: iris`.
2. Cada item do "Corrigir" acima resolvido, e o relato responde ponto a ponto, com a numeração da recusa, citando arquivo e nome real de teste.
3. O relato bate com o diff (lista de arquivos e tamanho medido).
4. zapp-verify . --rapido verde.


Events (12):
  [2026-10-12 07:30] created {'assignee': 'iris', 'status': 'ready', 'parents': [], 'creator_task_id': None, 'tenant': None, 'workspace_kind': 'scratch', 'workspace_path': None, 'branch_name': None, 'project_id': None, 'skills': None, 'goal_mode': None, 'model_override': None, 'provider_override': None}
  [2026-10-12 07:32] reprioritized {'priority': 9}
  [2026-10-12 07:46] [run 10769] claimed {'lock': 'Joaquim:15248', 'expires': 1791802918, 'run_id': 10769}
  [2026-10-12 07:46] [run 10769] spawned {'pid': 18836, 'started_at': '|179180201820'}
  [2026-10-12 07:47] [run 10769] heartbeat
  [2026-10-12 07:48] [run 10769] heartbeat
  [2026-10-12 07:49] [run 10769] heartbeat
  [2026-10-12 07:50] [run 10769] heartbeat
  [2026-10-12 07:51] [run 10769] heartbeat
  [2026-10-12 07:52] [run 10769] heartbeat
  [2026-10-12 07:53] [run 10769] heartbeat
  [2026-10-12 07:54] [run 10769] heartbeat

Runs (1):
  #10769 running      @iris  active  2026-10-12 07:46
