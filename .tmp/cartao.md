Task t_0c04d5b6: fix(talkx): N-102 banco corrige cast, fuso, rollback e acesso da janela de envio
  status:    running
  assignee:  worker
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_0c04d5b6
  max-retries: 2 (default)
  created:   2026-10-10 10:49 by coordenador
  started:   2026-10-10 10:50
  parents:   t_1105ebec

Body:
Continua trabalho RECUSADO (rodada 1 de 2, nada entrou). A queda do senior foi INFRA (credencial 401 no provedor), nao defeito de escopo.

MOTIVO DO REVISOR (literal, parte banco):
1. Cast invalido: `(p_payload -> 'send_weekdays')::smallint[]` e `(p_limits -> 'send_weekdays')::smallint[]` (linhas ~106 e ~345) e cast direto de jsonb para smallint[] e falha em runtime. Converta via texto ou valide elemento a elemento, rejeitando valor fora de 0..6 ou nao-inteiro com 22023.
2. Fuso: a window usa `p_at` cru e mistura `ISODOW % 7` com `DOW`. Converta `p_at` com `AT TIME ZONE` do fuso da campanha antes de extrair weekday e DND.
3. Prova ausente: os 3 testes Deno usam mocks e nao provam a RPC. Exijo `.test.sh` em Postgres descartavel com papel real (insert/update/select como usuario autenticado e anonimo) mais o `.test.sh` registrado em `.github/workflows/db-guard.yml` (o check-test-inventory reprova se faltar).
4. Rollback nao executavel: comentarios com delimitadores trocados (`$$` abre e `$function$` fecha). E reversibilidade: `ON CONFLICT (key) DO UPDATE` sobrescreve `dnd_hours` de outro dono. O rollback precisa ser executavel de verdade e reversivel, restaurando schema e preservando valor alheio.
5. Seguranca: `GRANT EXECUTE ... window_open TO authenticated` sem checagem de ator. Ou `service_role`, ou checagem de ator dentro da funcao.

TRABALHO ANTERIOR (aproveite, nao recomeca): branch `v2/t-ef683815-2610091734ab0c` (commits d050faeed + 004dd0e05). No workspace novo, traga com `git cherry-pick` e corrija so o apontado.

PROBLEMA
A migration 20261009203548 cria `talkx_campaign_window_open` com 4 defeitos: cast jsonb->smallint[] que falha em runtime; `p_at` usado cru sem AT TIME ZONE do fuso da campanha (ISODOW%7 misturado com DOW); GRANT a authenticated sem checagem de ator; rollback em comentario com delimitadores trocados e ON CONFLICT que sobrescreve `dnd_hours` alheio.

ARQUIVOS QUE PODE TOCAR
- supabase/migrations/<HOJE>_talkx_n102_window_fixes.sql (nova; versao AAAAMMDDHHMMSS de hoje, maior que o maximo do ledger e >= generated_at de supabase/schema-catalog.json)
- scripts/db-audit/talkx-n102-window.test.sh (novo; usa retry-disposable-postgres-test.sh como os demais)
- .github/workflows/db-guard.yml (so a linha de registro do .test.sh novo)
- supabase/migrations/20261009203548_talkx_campaigns_send_weekdays_dnd.sql (leitura: vem no cherry-pick, nao editar; a correcao vai na migration nova)
Fora desta lista: nao tocar. Scheduler e hook estao no cartao-irmao. Achado em outro arquivo vira comentario no cartao.

CRITERIO DE PRONTO
1. Cast convertido via texto ou validado elemento a elemento; valor fora de 0..6 ou nao-inteiro rejeitado com 22023 (o .test.sh falha sem a correcao e passa com ela).
2. `p_at` convertido com AT TIME ZONE do fuso da campanha antes de weekday e DND; ISODOW e DOW consistentes (caso America/Sao_Paulo coberto no teste).
3. `window_open` sem GRANT a authenticated (so service_role) ou com checagem de ator; check-secdef-public-execute verde.
4. Rollback executavel em Postgres descartavel e reversivel: ida e volta restauram o schema e preservam `dnd_hours` pre-existente de outro dono.
5. `.test.sh` registrado no db-guard.yml, vermelho sem a correcao e verde com ela, com o log da execucao no relato.

· área migrations ·

O QUE NAO MUDAR: scheduler, hook e teste Deno (cartao-irmao); nomes das colunas; default de `dnd_hours`. Relato lista so o que o diff contem, com numeros conferidos.

Comments (2):
  [2026-10-10 12:26] default: [supervisor] REINICIAR: O agente concluiu o trabalho, mas o fechamento foi barrado pelo juiz (108.874 > 90.000 chars) e o diff traz arquivos fora do escopo, além de 36 compactações que degradam a precisão.
ORIENTAÇÃO: Não tente burlar o limite do juiz. Reduza o diff ao escopo do cartão. (1) Reverta no branch useTalkX.ts, talkx-scheduler/index.ts e index.test.ts, que são do cartão-irmão, e deixe um comentário no cartão sobre eles. (2) Use os nomes do cartão: supabase/migrations/<HOJE>_talkx_n102_window_fixes.sql e scripts/db-audit/talkx-n102-window.test.sh; ajuste o registro no db-guard.yml para esse nome. (3) Enxugue a migration de correção (608 linhas): faça só CREATE OR REPLACE das funções que mudam (cast validado com 22023, AT TIME ZONE, REVOKE/GRANT service_role, dnd_hours sem sobrescrever outro dono), sem recopiar o corpo inteiro do que não muda. Mantenha o rollback em uma linha executável. (4) Valide só no banco LOCAL do cartão (hermes-db-migrar com o ledger completo, em background) e rode o teste em vermelho e em verde. Depois repita o hermes-tarefa-fechar com um relato curto.
Trabalho anterior: branch v2/t-0c04d5b6-n102-janela-envio-26101010515b65 em /home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/t-0c04d5b6-n102-janela-envio-26101010515b65 — aproveite os commits que servirem (git cherry-pick) em vez de refazer.
  [2026-10-10 12:45] worker: Refazer N-102 (banco): removidos deste branch os arquivos do cartão-irmão de edge/scheduler — `src/hooks/integrations/useTalkX.ts` e `supabase/functions/talkx-scheduler/index.ts` + `index.test.ts` (voltaram ao estado da base). Eles pertencem ao cartão de scheduler/edge, não a este de banco. Migração renomeada para `20261010124150_talkx_n102_window_fixes.sql` e teste para `scripts/db-audit/talkx-n102-window.test.sh`; registrado em `.github/workflows/db-guard.yml`.

Events (109):
  [2026-10-10 12:26] [run 9418] reclaimed {'manual': True, 'reason': None, 'prev_lock': 'Joaquim:16708', 'retry_status': 'ready', 'prev_pid': 24404, 'host_local': True, 'termination_attempted': False, 'terminated': True, 'sigkill': False, 'pid_recycled': True}
  [2026-10-10 12:26] reprioritized {'priority': 1}
  [2026-10-10 12:28] [run 9418] terminal_worker_reaped {'pid': 24404, 'worker_started_at': '|179164023001', 'prev_pid': 24404, 'host_local': True, 'termination_attempted': True, 'terminated': True, 'sigkill': False}
  [2026-10-10 12:32] [run 9579] claimed {'lock': 'Joaquim:16708', 'expires': 1791647277, 'run_id': 9579}
  [2026-10-10 12:32] [run 9579] spawned {'pid': 4036, 'started_at': '|179164637729'}
  [2026-10-10 12:33] [run 9579] heartbeat
  [2026-10-10 12:34] [run 9579] heartbeat
  [2026-10-10 12:35] [run 9579] heartbeat
  [2026-10-10 12:36] [run 9579] heartbeat
  [2026-10-10 12:37] [run 9579] heartbeat
  [2026-10-10 12:38] [run 9579] heartbeat
  [2026-10-10 12:39] [run 9579] heartbeat
  [2026-10-10 12:40] [run 9579] heartbeat
  [2026-10-10 12:41] [run 9579] heartbeat
  [2026-10-10 12:42] [run 9579] heartbeat
  [2026-10-10 12:43] [run 9579] heartbeat
  [2026-10-10 12:44] [run 9579] heartbeat
  [2026-10-10 12:45] commented {'author': 'worker', 'len': 467}
  [2026-10-10 12:45] [run 9579] heartbeat
  [2026-10-10 12:46] [run 9579] heartbeat

Runs (2):
  #9418 reclaimed    @worker  5738s  2026-10-10 10:50
        ! manual_reclaim lock=Joaquim:16708
  #9579 running      @worker  active  2026-10-10 12:32
