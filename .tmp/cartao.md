Task t_b48175a8: SL-103A Performance: remover framer-motion dos importadores estáticos do caminho inicial
  status:    running
  assignee:  worker
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_b48175a8
  max-retries: 2 (default)
  created:   2026-10-08 20:09 by coordenador
  started:   2026-10-09 02:29
  parents:   t_2bc057d7
  children:  t_c91e2a5f

Body:
· área components ·

PROBLEMA
O SL-103 foi bloqueado porque a correção mínima em `skip-link.tsx` não muda o bundle inicial. Na ponta medida pelo executor, o grafo estático ainda puxa framer-motion por `button.tsx`, `card.tsx`, `accessible-toast.tsx` e `RouteTransition.tsx`; enquanto esses importadores existirem, o chunk de framer-motion continua no caminho inicial e a meta de Initial JS <= 300 KB não fecha.

Decisão de escopo: este cartão NÃO mexe em configuração de build. Ele só remove importação/runtime de framer-motion dos componentes do caminho inicial, preservando comportamento visual com CSS/tokens existentes e `motion-safe:`/redução de movimento.

ARQUIVOS QUE PODE TOCAR
- src/components/ui/button.tsx
- src/components/ui/card.tsx
- src/components/ui/accessible-toast.tsx
- src/components/transitions/RouteTransition.tsx
- src/components/ui/__tests__/button.test.tsx (novo ou existente)
- src/components/ui/__tests__/card.test.tsx (novo ou existente)
- src/components/ui/__tests__/accessible-toast.test.tsx (novo ou existente)
- src/components/transitions/__tests__/RouteTransition.test.tsx (novo ou existente)
Fora desta lista: não tocar. Achado em outro arquivo vira comentário no cartão.

CRITÉRIO DE PRONTO
1. Nenhum dos quatro arquivos de produção listados importa `framer-motion` nem renderiza `motion.*`/`AnimatePresence`.
2. As animações/foco/estado visual continuam usando somente classes CSS e tokens já existentes; efeitos sutis usam `motion-safe:` e respeitam redução de movimento.
3. Testes dos componentes cobrem o comportamento preservado; o teste do defeito fica vermelho sem a correção e verde com ela.
4. O relato lista a checagem exata usada para provar que estes quatro arquivos não importam framer-motion.
5. `zapp-verify . --rapido` verde.

Events (36):
  [2026-10-09 02:39] [run 3846] heartbeat
  [2026-10-09 02:40] [run 3846] heartbeat
  [2026-10-09 02:41] [run 3846] heartbeat {'note': 'SL-103A: 4 arquivos de produção sem o runtime de animação JS + 4 testes novos; verify --rapido verde; rodando a suíte completa e a medição do bundle inicial'}
  [2026-10-09 02:41] [run 3846] heartbeat
  [2026-10-09 02:42] [run 3846] heartbeat
  [2026-10-09 02:44] [run 3846] heartbeat
  [2026-10-09 02:45] [run 3846] heartbeat
  [2026-10-09 02:46] [run 3846] heartbeat
  [2026-10-09 02:47] [run 3846] heartbeat
  [2026-10-09 02:48] [run 3846] heartbeat
  [2026-10-09 02:49] [run 3846] heartbeat
  [2026-10-09 02:50] [run 3846] heartbeat
  [2026-10-09 02:51] [run 3846] heartbeat
  [2026-10-09 02:52] [run 3846] heartbeat
  [2026-10-09 02:53] [run 3846] heartbeat
  [2026-10-09 02:54] [run 3846] heartbeat
  [2026-10-09 02:55] [run 3846] heartbeat
  [2026-10-09 02:56] [run 3846] heartbeat
  [2026-10-09 02:57] [run 3846] heartbeat
  [2026-10-09 02:58] [run 3846] heartbeat

Runs (1):
  #3846 running      @worker  active  2026-10-09 02:29
