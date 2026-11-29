Task t_ef683815: N-102 Talk X: banco: dias da semana e "não perturbe" na janela de envio
  status:    running
  assignee:  complexo
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_ef683815
  max-retries: 2 (default)
  created:   2026-10-09 14:25 by claude
  started:   2026-10-09 15:12
  children:  t_b921142a

Body:
ESPECIALISTA DA ÁREA: workersql (banco). Abra `area-sql-banco`, `armadilhas-workersql`, `provar-rls-com-papel-real`, `funcao-segura-no-banco`, `rollback-de-verdade`, `migration-sem-quebrar-o-existente`, `relato-que-passa` com skill_view antes de editar. Comece o relato com a linha `Especialista: workersql`.

PROBLEMA (P2; lista aprovada pelo Joaquim em 09/10, N-102; fonte: X060)
Campanha não dispara em dia ou horário que o cliente não quer receber.

EVIDÊNCIA (conferida em 09/10 na dia/2026-10-09 — confira de novo no código ATUAL antes de editar; se já estiver feito, feche SEM commit com a prova arquivo:linha):
- o que falta (inventário X060): Migration: `talkx_campaigns.send_weekdays smallint[]` (0–6; nulo = todos) e `respect_dnd boolean not null default true`; setting `dnd_hours` (`start`, `end`, `sundays`, `holidays[]`); `save_talkx_campaign_draft` e `update_talkx_campaign_limits` aceitam os dois campos; função `talkx_campaign_window_open(p_campaign_id, p_at)` com…
- evidência do inventário: src/hooks/integrations/useTalkX.ts, supabase/functions/talkx-scheduler/index.ts
- plano de origem: docs/talkx/PLANO_TALKX_V4_200_ETAPAS_2026-10-01.md

O QUE FAZER
Talk X: banco: dias da semana e "não perturbe" na janela de envio. O critério abaixo diz o que precisa ficar provado; faça o MÍNIMO que o cumpre, sem refatorar o que não é do cartão.

ARQUIVOS ESPERADOS: src/hooks/integrations/useTalkX.ts, supabase/functions/talkx-scheduler/index.ts, e os testes ao lado deles.
RECUSA CERTA: (a) commit que é de outro cartão; (b) commit quando a correção já existe (aí feche sem commit, com prova); (c) config/README/workflow global que o cartão não cita; (d) arquivo de outro módulo sem explicar no relato por que é indispensável.

CRITÉRIO DE PRONTO
1. Teste: talkx_campaign_window_open fecha fora de send_weekdays e dentro de dnd_hours quando respect_dnd=true; save_talkx_campaign_draft aceita os dois campos.
2. O teste falha sem a correção e passa com ela (vermelho→verde numa worktree da base), com o log citado no relato.
3. Nada fora do título; `zapp-verify . --rapido` verde; diff abaixo de 25 mil caracteres (se não couber, entregue a 1ª parte e liste o resto como NÃO FEITO, sem cortar teste).

MIGRATION (este cartão leva DDL): arquivo NOVO em supabase/migrations/ com versão da DATA DE HOJE (AAAAMMDDHHMMSS de agora), maior que o máximo do ledger E >= `generated_at` de supabase/schema-catalog.json (NÃO use o retorno de `reserve_migration_version` se vier com data anterior ao catálogo: o supabase-usage-guard só projeta migration com data >= generated_at). Primeiras linhas com `-- Rollback:` em SQL EXECUTÁVEL (corpo anterior inteiro das funções que trocar, com os REVOKE/GRANT). SECURITY DEFINER com `SET search_path = public, pg_temp` e REVOKE de PUBLIC/anon. Prova em Postgres descartável aplicando as migrations reais e com papel real (SET LOCAL ROLE authenticated + claims), mais o .test.sh registrado em .github/workflows/db-guard.yml (o check-test-inventory reprova se faltar).

ENTREGA: no workspace do cartão (hermes-tarefa-iniciar). Liste no relato TODOS os caminhos do mesmo defeito (git grep) e corrija só os do cartão; os outros viram comentário. Confira `git diff --stat` contra o título antes do relato. Antes de fechar rode o juiz barato (jev-juiz pronto .tmp/relato.md). Verificação: zapp-verify . --rapido.
REGRAS PERMANENTES: nenhuma informação pode sair do sistema (NÃO crie exportar/baixar/copiar tudo/imprimir/compartilhar novos); download de arquivo só pelo caminho existente `useDownloadPermission`; use SÓ as cores que o sistema já tem (tokens primary/success/warning/info/destructive/muted + violeta existente; sem cor nova); efeitos sutis só com `motion-safe:` e respeitando `prefers-reduced-motion`; NÃO indique canal/origem do arquivo ou da mensagem (nada de selo do WhatsApp); nada em produção (push/PR/deploy/migration no banco real são do integrador com autorização do dono); sem dependência nova.

Comments (2):
  [2026-10-09 17:31] default: [supervisor] ESCALADO workersql → complexo: falhou repetidamente (pid 38052 exited with code 1 Worker's last output: '50m \x1b[0m    Add credits with DeepSeek: \x1b[1mhttps://platform.deepseek.com/top_up\x1b[0m           \x1b[38;2;205;127;50m \x1b[0m \x1b[38;2;205;127;50m \x1b[0m    Or switch providers with \x1b[1m/model <model> --provider <provider>\x1b[0m.      ).
  [2026-10-09 17:31] default: UNBLOCK: escalado workersql → complexo

Events (721):
  [2026-10-09 17:45] [run 8401] heartbeat
  [2026-10-09 17:46] [run 8401] heartbeat
  [2026-10-09 17:48] [run 8401] heartbeat
  [2026-10-09 17:49] [run 8401] heartbeat
  [2026-10-09 17:50] [run 8401] heartbeat
  [2026-10-09 17:51] [run 8401] heartbeat
  [2026-10-09 17:52] [run 8401] heartbeat
  [2026-10-09 17:53] [run 8401] heartbeat
  [2026-10-09 17:54] [run 8401] heartbeat
  [2026-10-09 17:55] [run 8401] heartbeat
  [2026-10-09 17:56] [run 8401] heartbeat
  [2026-10-09 17:57] [run 8401] heartbeat
  [2026-10-09 17:58] [run 8401] heartbeat
  [2026-10-09 17:59] [run 8401] heartbeat
  [2026-10-09 18:00] [run 8401] heartbeat
  [2026-10-09 18:01] [run 8401] heartbeat
  [2026-10-09 18:02] [run 8401] heartbeat
  [2026-10-09 18:03] [run 8401] heartbeat
  [2026-10-09 18:04] [run 8401] heartbeat
  [2026-10-09 18:05] [run 8401] heartbeat

Runs (24):
  #4278 rate_limited @workersql  32s  2026-10-09 15:12
        ! pid 24200 exited rate-limited (quota wall) — requeued without counting a failure
  #4430 rate_limited @workersql  21s  2026-10-09 15:18
        ! pid 23608 exited rate-limited (quota wall) — requeued without counting a failure
  #4598 rate_limited @workersql  22s  2026-10-09 15:23
        ! pid 17648 exited rate-limited (quota wall) — requeued without counting a failure
  #4768 rate_limited @workersql  22s  2026-10-09 15:29
        ! pid 32192 exited rate-limited (quota wall) — requeued without counting a failure
  #4943 rate_limited @workersql  21s  2026-10-09 15:34
        ! pid 12092 exited rate-limited (quota wall) — requeued without counting a failure
  #5121 rate_limited @workersql  21s  2026-10-09 15:40
        ! pid 43408 exited rate-limited (quota wall) — requeued without counting a failure
  #5297 rate_limited @workersql  21s  2026-10-09 15:45
        ! pid 22584 exited rate-limited (quota wall) — requeued without counting a failure
  #5475 rate_limited @workersql  21s  2026-10-09 15:51
        ! pid 9712 exited rate-limited (quota wall) — requeued without counting a failure
  #5649 rate_limited @workersql  22s  2026-10-09 15:56
        ! pid 1484 exited rate-limited (quota wall) — requeued without counting a failure
  #5827 rate_limited @workersql  33s  2026-10-09 16:01
        ! pid 7228 exited rate-limited (quota wall) — requeued without counting a failure
  #6006 rate_limited @workersql  21s  2026-10-09 16:07
        ! pid 28788 exited rate-limited (quota wall) — requeued without counting a failure
  #6181 rate_limited @workersql  22s  2026-10-09 16:12
        ! pid 31796 exited rate-limited (quota wall) — requeued without counting a failure
  #6361 rate_limited @workersql  21s  2026-10-09 16:18
        ! pid 26904 exited rate-limited (quota wall) — requeued without counting a failure
  #6534 rate_limited @workersql  22s  2026-10-09 16:23
        ! pid 38056 exited rate-limited (quota wall) — requeued without counting a failure
  #6708 rate_limited @workersql  22s  2026-10-09 16:29
        ! pid 2852 exited rate-limited (quota wall) — requeued without counting a failure
  #6882 rate_limited @workersql  22s  2026-10-09 16:34
        ! pid 31584 exited rate-limited (quota wall) — requeued without counting a failure
  #7056 rate_limited @workersql  22s  2026-10-09 16:40
        ! pid 31952 exited rate-limited (quota wall) — requeued without counting a failure
  #7236 rate_limited @workersql  22s  2026-10-09 16:45
        ! pid 9464 exited rate-limited (quota wall) — requeued without counting a failure
  #7419 rate_limited @workersql  22s  2026-10-09 16:50
        ! pid 10052 exited rate-limited (quota wall) — requeued without counting a failure
  #7602 rate_limited @workersql  22s  2026-10-09 16:56
        ! pid 39992 exited rate-limited (quota wall) — requeued without counting a failure
  #7783 rate_limited @workersql  22s  2026-10-09 17:01
        ! pid 25488 exited rate-limited (quota wall) — requeued without counting a failure
  #7965 rate_limited @workersql  23s  2026-10-09 17:07
        ! pid 22992 exited rate-limited (quota wall) — requeued without counting a failure
  #8159 crashed      @workersql  11s  2026-10-09 17:12
        ! pid 38052 exited with code 1 Worker's last output: '50m \x1b[0m    Add credits with DeepSeek: \x1b[1mhttps://platform.deepseek.com/top_up\x1b[0m           \x1b[
  #8401 running      @complexo  active  2026-10-09 17:31
