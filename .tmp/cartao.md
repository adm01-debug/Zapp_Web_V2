Task t_7fa3929d: Tornar rollback executável e reversível preservando dnd_hours alheio
  status:    running
  assignee:  workersql
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_25061962
  max-retries: 2 (default)
  created:   2026-10-12 16:32 by auto-decomposer
  started:   2026-10-13 09:50
  parents:   t_37e0dde7
  children:  t_25061962, t_5d0f8628

Body:
OBJETIVO: consertar dois defeitos no bloco de rollback da migration de `talkx_campaign_window_open`: (1) os delimitadores estão trocados (`$$` abre e `$function$` fecha, então o arquivo não é executável) e (2) o `ON CONFLICT (key) DO UPDATE` sobrescreve `dnd_hours` de outro dono, ou seja, o rollback não é reversível.

ONDE: `supabase/migrations/<HOJE>_talkx_n102_window_fixes.sql` (mesma migration nova, seção de rollback/down). Não editar `20261009203548_talkx_campaigns_send_weekdays_dnd.sql`.

COMO:
- Padronize os delimitadores do corpo da função (`$$ ... $$` OU `$function$ ... $function$`, consistente em abertura e fechamento).
- No `ON CONFLICT (key) DO UPDATE`, restrinja o UPDATE ao registro do PRÓPRIO dono/campanha (condição no `WHERE`/`DO UPDATE ... WHERE`) de modo que `dnd_hours` de outro dono NUNCA seja tocado. Preserve o valor pré-existente alheio.
- Não altere nomes de colunas nem o default de `dnd_hours`.

CRITÉRIO DE PRONTO:
- O bloco de rollback EXECUTA sem erro de sintaxe em Postgres descartável (ida e volta).
- Teste de reversibilidade: inserir previamente um `dnd_hours` de OUTRO dono, rodar up + down, e comprovar que o valor alheio permanece INTACTO e que o schema volta ao estado anterior.
- Relato com o SQL de rollback final e a saída literal (valores antes/depois) do teste de reversibilidade.

Events (37):
  [2026-10-13 10:01] [run 12374] heartbeat
  [2026-10-13 10:02] [run 12374] heartbeat
  [2026-10-13 10:03] [run 12374] heartbeat
  [2026-10-13 10:04] [run 12374] heartbeat
  [2026-10-13 10:05] [run 12374] heartbeat
  [2026-10-13 10:06] [run 12374] heartbeat
  [2026-10-13 10:07] [run 12374] heartbeat
  [2026-10-13 10:08] [run 12374] heartbeat
  [2026-10-13 10:09] [run 12374] heartbeat
  [2026-10-13 10:10] [run 12374] heartbeat
  [2026-10-13 10:11] [run 12374] heartbeat
  [2026-10-13 10:12] [run 12374] heartbeat
  [2026-10-13 10:13] [run 12374] heartbeat
  [2026-10-13 10:14] [run 12374] heartbeat
  [2026-10-13 10:15] [run 12374] heartbeat
  [2026-10-13 10:16] [run 12374] heartbeat
  [2026-10-13 10:17] [run 12374] heartbeat
  [2026-10-13 10:18] [run 12374] heartbeat
  [2026-10-13 10:19] [run 12374] heartbeat
  [2026-10-13 10:20] [run 12374] heartbeat

Runs (1):
  #12374 running      @workersql  active  2026-10-13 09:50
