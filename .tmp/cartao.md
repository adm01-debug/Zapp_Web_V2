Task t_96f638ab: Atualizar testes de useContactQuickActions para VIP/bloqueio sem tags
  status:    running
  assignee:  workertestes
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_bce8d44b
  max-retries: 2 (default)
  created:   2026-10-13 01:53 by auto-decomposer
  started:   2026-10-13 19:34
  parents:   t_7aaefc5d
  children:  t_bce8d44b, t_fbf98249

Body:
Objetivo: atualizar src/hooks/inbox/__tests__/useContactQuickActions.test.tsx para cobrir VIP e bloqueio sem qualquer uso de tags de contato.

Arquivo permitido: apenas src/hooks/inbox/__tests__/useContactQuickActions.test.tsx.

Passos:
1. Remova/reescreva asserções que dependam de `tags` de contato.
2. Adicione casos que provem: (a) marcar/desmarcar VIP usa a coluna dedicada (is_vip ou equivalente); (b) bloquear/desbloquear usa a coluna dedicada (blocked_at ou equivalente); (c) nenhum texto de tag/etiqueta de contato é exposto pelo hook.
3. Trabalhe test-first: rode o teste antes/depois e capture a evidência (falha esperada -> verde).
4. Se a coluna dedicada não existir (ver reconhecimento), cubra apenas a ausência da escrita em tags e registre o gap.

Prova exigida: saída do runner de testes mostrando os novos casos passando, e `git grep -n "tags" -- src/hooks/inbox/__tests__/useContactQuickActions.test.tsx` sem referência a tags de contato.

Critério de pronto: suíte do hook verde, cobrindo VIP/bloqueio sem tags.

Primeira linha de .tmp/relato.md: EXATAMENTE 'Especialista: worker (testes) (area-testes-do-produto)'

Comments (1):
  [2026-10-13 19:43] workertestes: GAP registrado (passo 4 do cartão): `is_vip`/`blocked_at` NÃO existem no schema (recon t_e71f3ba9) e o cartão proíbe migration, então não há coluna dedicada a cobrir no teste. Cobri o que resta: (a) o hook `useContactQuickActions` expõe SÓ `block` (sem VIP, sem addTag/removeTag/markVip); (b) bloquear/Desfazer vão para a Evolution (`update-block-status`, status `block`/`unblock`) e NÃO gravam nada em `contacts` — o `update` do cliente é espionado e provado nunca chamado; (c) nenhum texto de etiqueta/marcador sai nos avisos. O selo VIP que ainda aparece no cabeçalho é legado do `ContactHeaderSection` (cartão TG-A), fora deste cartão.

OBS de base: a `dia/2026-10-13` local ainda NÃO contém o cartão pai t_7aaefc5d (ab6a87cacf), por isso a minha branch foi cortada em cima da branch do pai (declarado como FAIXA DO PAI no relato). Meu commit é só de teste.

Events (18):
  [2026-10-13 01:53] created {'by': 'auto-decomposer', 'from_decompose_of': 't_bce8d44b'}
  [2026-10-13 01:53] linked {'parent': 't_7aaefc5d', 'child': 't_96f638ab'}
  [2026-10-13 19:14] promoted
  [2026-10-13 19:15] reprioritized {'priority': 5}
  [2026-10-13 19:33] reprioritized {'priority': 9}
  [2026-10-13 19:34] [run 16147] claimed {'lock': 'Joaquim:41912', 'expires': 1791931799, 'run_id': 16147}
  [2026-10-13 19:34] [run 16147] spawned {'pid': 41088, 'started_at': '|179193089967'}
  [2026-10-13 19:35] [run 16147] heartbeat
  [2026-10-13 19:36] [run 16147] heartbeat
  [2026-10-13 19:37] [run 16147] heartbeat
  [2026-10-13 19:38] [run 16147] heartbeat
  [2026-10-13 19:39] [run 16147] heartbeat
  [2026-10-13 19:40] [run 16147] heartbeat
  [2026-10-13 19:41] [run 16147] heartbeat
  [2026-10-13 19:42] [run 16147] heartbeat
  [2026-10-13 19:43] [run 16147] heartbeat
  [2026-10-13 19:43] commented {'author': 'workertestes', 'len': 861}
  [2026-10-13 19:44] [run 16147] heartbeat

Runs (1):
  #16147 running      @workertestes  active  2026-10-13 19:34
