Task t_01838319: feat(design-system): chips de status em pílula grande com badge redondo (design do dono 11/10)
  status:    running
  assignee:  designer
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_01838319
  max-retries: 2 (default)
  created:   2026-10-11 18:08 by user
  started:   2026-10-11 18:21
  children:  t_19c58fd5

Body:
· área design-system/components · Especialista: designer.
PEDIDO DO DONO (11/10, imagem de referência): os chips de status da barra de conversas ficam maiores e em formato pílula, com o contador num "badge" redondo preenchido. Padrão:
- chip: h-11 (44px), px-4, rounded-full, text-[15px] font-medium, borda 1px; inativo: bg-muted/40 border-border text-foreground; hover bg-muted/70; ativo: border-primary + anel sutil por token (ring-2 ring-primary/40, sem sombra colorida fora de token) e texto text-foreground.
- contador (badge): rounded-full, h-7 min-w-7 px-2, text-sm font-bold, centralizado; tons por token iguais aos de hoje (COUNTER_TONE): Todas bg-primary text-primary-foreground; Não lidas bg-destructive/20 text-destructive; Aguardando bg-warning/20 text-warning; os demais bg-muted text-foreground. Contraste AA nos dois temas (há testes StatusChips.contrasteChipAtendendo e StatusChips.test que medem isso — mantenha-os verdes, ajuste só o que o novo tamanho exige).
- "Arquivadas" mantém o ícone Archive (h-4 w-4) antes do texto; gap-2 entre chips; flex-wrap (2–3 linhas conforme a largura); container px-4 pt-3 pb-3.
- Acessibilidade: cada chip é <button> com aria-pressed={isActive}; foco visível por token (focus-visible:ring-2 ring-primary/50).
- Transição só de cores (transition-colors), sem movimento; respeitar reduzir movimento.
ARQUIVOS QUE PODE TOCAR: src/components/inbox/conversation-list/StatusChips.tsx e os testes src/components/inbox/__tests__/StatusChips*.test.tsx. NÃO tocar: ConversationListSidebar.tsx (cartão irmão da Íris reorganiza o topo), InboxFilters.tsx.
REGRAS PERMANENTES: só tokens do sistema (nada de hex/rgb/cores Tailwind cruas como blue-500); sem selo de canal/origem; data-testid existentes preservados (status-chips, status-chip-<id>).
CRITÉRIO DE PRONTO: (1) chips e badges no tamanho/forma acima; (2) aria-pressed correto; (3) contraste AA provado pelos testes existentes (verdes) nos temas claro e escuro; (4) zapp-verify . --rapido verde; (5) relato descreve o antes/depois por classe. Diff < 25k.


Events (13):
  [2026-10-11 18:08] created {'assignee': 'designer', 'status': 'ready', 'parents': [], 'creator_task_id': None, 'tenant': None, 'workspace_kind': 'scratch', 'workspace_path': None, 'branch_name': None, 'project_id': None, 'skills': None, 'goal_mode': None, 'model_override': None, 'provider_override': None}
  [2026-10-11 18:10] reprioritized {'priority': 9}
  [2026-10-11 18:21] [run 10524] claimed {'lock': 'Joaquim:13456', 'expires': 1791754575, 'run_id': 10524}
  [2026-10-11 18:21] [run 10524] spawned {'pid': 27984, 'started_at': '|179175367579'}
  [2026-10-11 18:21] [run 10524] heartbeat
  [2026-10-11 18:22] [run 10524] heartbeat
  [2026-10-11 18:23] [run 10524] heartbeat
  [2026-10-11 18:24] [run 10524] heartbeat
  [2026-10-11 18:25] [run 10524] heartbeat
  [2026-10-11 18:26] [run 10524] heartbeat
  [2026-10-11 18:27] [run 10524] heartbeat
  [2026-10-11 18:28] [run 10524] heartbeat
  [2026-10-11 18:29] [run 10524] heartbeat

Runs (1):
  #10524 running      @designer  active  2026-10-11 18:21
