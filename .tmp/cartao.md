Task t_2f61bbd8: fix(db): limpar telemetria só por admin, com auditoria e retenção automática
  status:    running
  assignee:  workersql
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_2f61bbd8
  max-retries: 2 (default)
  created:   2026-10-13 08:13 by claude
  started:   2026-10-13 16:33
  parents:   t_63416647
  children:  t_0cd4a91b

Body:
ESPECIALISTA DA ÁREA: workersql (banco, migrations e RLS). Abra a skill de área do seu perfil antes de editar. A PRIMEIRA LINHA do `.tmp/relato.md` deve ser EXATAMENTE `Especialista: workersql`; o relato diz o que mudou, o comando de verificação rodado e a linha de resultado (ex.: `Test Files 3 passed, Tests 27 passed`), sem 'parcial'.
CONTEXTO: 3ª passada da auditoria de paridade V3 -> V2 do doc `docs/estado/05-features-admin.md` (módulo admin da V3). As passadas PD (12/10) e PF/PG (13/10) já geraram cartões; estes são os ACHADOS QUE ELAS DEIXARAM PASSAR (relatórios de 3 leitores, com os mais graves reconferidos no código da branch viva em 13/10/2026). A V3 é só REFERÊNCIA (repositório em `~/projetos/Zapp_Web_V3`, leia sempre `git -C ~/projetos/Zapp_Web_V3 show origin/main:<caminho>`: a árvore de trabalho está 99 commits atrás); a V2 costuma estar melhor: NÃO devolva o que a V2 já faz melhor (atomicidade do XP, presença no servidor, sem reprocesso automático, lease de envio). FORA DE ESCOPO (decisões do dono): tags/etiquetas, exportar/importar/baixar/copiar/imprimir/CSV, edição em massa, ciclo de vida de negócios, SLA de Resolução, webhook externo de alerta, persistir QR no navegador, Evolution fallback, Retry config por tela, API pública, Sicoob, STS, route_permissions dinâmico. Antes de editar, confirme no código ATUAL (a branch do dia muda) e, se algo já estiver feito, prove no relato.
REGRAS: o cartão compila e passa sozinho (`zapp-verify . --rapido` verde); atualize ou crie testes dos arquivos que tocar e liste-os no relato; sem dependência nova; migrations só ADITIVAS, com `-- Rollback:` completo no topo, `SET search_path` e grants explícitos, e PROVA no banco LOCAL com o papel real (agent/anon/service_role) mostrando o que passa e o que é negado; NADA vai para produção (quem aplica é o Joaquim). Texto de interface em pt-BR; nada novo que exporte, baixe, copie ou imprima dados; sem log de telefone, token ou texto de mensagem.

DEPENDÊNCIA: este cartão parte do trabalho dos cartões pai, que podem estar done mas NÃO integrados. Se o que eles fazem não estiver no seu workspace, ache o commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges <base_dia do JSON do pai>..<sha do pai>)`; se `git merge-base --is-ancestor <sha> HEAD` já for verdade, não traga. Só bloqueie se houver conflito que você não resolva, dizendo o arquivo.

PROBLEMA (evidência conferida)
Conferido: a política de DELETE de `query_telemetry` é `is_admin_or_supervisor` (`20260323120607:34-37`, com o nome 'Admins can delete'), e grep de cron/`delete from` para `query_telemetry` em `supabase/migrations` não acha retenção: a tabela cresce indefinidamente e o supervisor apaga com um clique.

O QUE FAZER
1. Migration ADITIVA: DELETE só para admin; RPC `clear_old_telemetry(p_days int)` que registra em `audit_logs` (quem, quantas linhas) e devolve a contagem; job de retenção (pg_cron) para 30 dias.
2. Coordene com o PD-13 (t_63416647), que inventaria o que já expurga.

ARQUIVOS QUE PODE TOCAR
- supabase/migrations/<ts>_query_telemetry_retention.sql (novo)
- supabase/tests/
- src/integrations/supabase/types.ts

CRITÉRIO DE PRONTO
1. Prova: supervisor não consegue DELETE direto nem pela RPC; admin consegue e fica auditado.
2. Job apaga só o antigo.
3. `zapp-verify . --rapido` verde.


Events (434):
  [2026-10-14 09:18] [run 16429] heartbeat
  [2026-10-14 09:19] [run 16429] heartbeat
  [2026-10-14 09:20] [run 16429] heartbeat
  [2026-10-14 09:21] [run 16429] heartbeat
  [2026-10-14 09:22] [run 16429] heartbeat
  [2026-10-14 09:23] [run 16429] heartbeat
  [2026-10-14 09:25] [run 16429] heartbeat
  [2026-10-14 09:26] [run 16429] heartbeat
  [2026-10-14 09:27] [run 16429] heartbeat
  [2026-10-14 09:28] [run 16429] heartbeat
  [2026-10-14 09:29] [run 16429] heartbeat
  [2026-10-14 09:30] [run 16429] heartbeat
  [2026-10-14 09:31] [run 16429] heartbeat
  [2026-10-14 09:32] [run 16429] heartbeat
  [2026-10-14 09:33] [run 16429] heartbeat
  [2026-10-14 09:34] [run 16429] heartbeat
  [2026-10-14 09:35] [run 16429] heartbeat
  [2026-10-14 09:36] [run 16429] heartbeat
  [2026-10-14 09:37] [run 16429] heartbeat
  [2026-10-14 09:38] [run 16429] heartbeat

Runs (22):
  #12684 rate_limited @workersql  33s  2026-10-13 16:33
        ! pid 8940 exited rate-limited (quota wall) — requeued without counting a failure
  #12824 rate_limited @workersql  36s  2026-10-13 16:39
        ! pid 44896 exited rate-limited (quota wall) — requeued without counting a failure
  #12979 rate_limited @workersql  36s  2026-10-13 16:44
        ! pid 41380 exited rate-limited (quota wall) — requeued without counting a failure
  #13142 rate_limited @workersql  34s  2026-10-13 16:50
        ! pid 14416 exited rate-limited (quota wall) — requeued without counting a failure
  #13332 rate_limited @workersql  24s  2026-10-13 16:56
        ! pid 44072 exited rate-limited (quota wall) — requeued without counting a failure
  #13496 rate_limited @workersql  24s  2026-10-13 17:02
        ! pid 14748 exited rate-limited (quota wall) — requeued without counting a failure
  #13653 rate_limited @workersql  36s  2026-10-13 17:07
        ! pid 33164 exited rate-limited (quota wall) — requeued without counting a failure
  #13825 rate_limited @workersql  23s  2026-10-13 17:13
        ! pid 41056 exited rate-limited (quota wall) — requeued without counting a failure
  #14005 rate_limited @workersql  34s  2026-10-13 17:19
        ! pid 31296 exited rate-limited (quota wall) — requeued without counting a failure
  #14170 rate_limited @workersql  36s  2026-10-13 17:24
        ! pid 40548 exited rate-limited (quota wall) — requeued without counting a failure
  #14343 rate_limited @workersql  24s  2026-10-13 17:30
        ! pid 41492 exited rate-limited (quota wall) — requeued without counting a failure
  #14509 rate_limited @workersql  35s  2026-10-13 17:36
        ! pid 42252 exited rate-limited (quota wall) — requeued without counting a failure
  #14677 rate_limited @workersql  35s  2026-10-13 17:41
        ! pid 29756 exited rate-limited (quota wall) — requeued without counting a failure
  #14845 rate_limited @workersql  33s  2026-10-13 17:47
        ! pid 23148 exited rate-limited (quota wall) — requeued without counting a failure
  #15029 rate_limited @workersql  35s  2026-10-13 17:53
        ! pid 40088 exited rate-limited (quota wall) — requeued without counting a failure
  #15191 rate_limited @workersql  33s  2026-10-13 17:58
        ! pid 40280 exited rate-limited (quota wall) — requeued without counting a failure
  #15360 rate_limited @workersql  37s  2026-10-13 18:04
        ! pid 43372 exited rate-limited (quota wall) — requeued without counting a failure
  #15513 rate_limited @workersql  38s  2026-10-13 18:10
        ! pid 41304 exited rate-limited (quota wall) — requeued without counting a failure
  #15694 rate_limited @workersql  23s  2026-10-13 18:16
        ! pid 33840 exited rate-limited (quota wall) — requeued without counting a failure
  #15866 rate_limited @workersql  22s  2026-10-13 18:21
        ! pid 32316 exited rate-limited (quota wall) — requeued without counting a failure
  #16033 rate_limited @workersql  21s  2026-10-13 18:27
        ! pid 41864 exited rate-limited (quota wall) — requeued without counting a failure
  #16429 running      @workersql  active  2026-10-14 08:58
