# C-E35 — Alertas operacionais (conexões, disco, backup, erro de edge)
- **Estado**: ENTREGUE — em produção (conferido em 12/12/2026)
- **Prioridade**: P1
- **Anexo**: 07 · **Seção**: 3.2 PLANO_MELHORIAS_50_ETAPAS_2026-09-20 e PLANO_CORRECOES_50_ETAPAS_2026-09-16
## Descrição e origem
Alertas operacionais (conexões, disco, backup, erro de edge).
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.2 PLANO_MELHORIAS_50_ETAPAS_2026-09-20 e PLANO_CORRECOES_50_ETAPAS_2026-09-16).
## Estado real conferido
- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Alertas + runbook
- **Existe hoje** (evidência da auditoria): Só detector de pg_cron no Talk X (20261009180000_pg_cron_detector_timeouts_e_falhas_seguidas.sql); nada de disco/conexões/backup
- **Falta**: (revisto 10/12/2026) Tentei as 3 lentes. (1) Está em main: confirmado — supabase/migrations/20261205200000_ce35_alertas_operacionais_servidor.sql está em origin/main (HEAD dee4d1fe92b5), chegou pelo PR #3713 (gh api repos/adm01-debug/Zapp_Web_V2/pulls/3713 → merged=true,…
## Entregue (05/12/2026)
- `supabase/migrations/20261205200000_ce35_alertas_operacionais_servidor.sql`:
  - `public.ops_alert_thresholds` — limiares por sinal (`disco` 90 %, `conexoes` 85 %,
    `backup` 180 min, `conexao_whatsapp` 3 amostras). Ajuste por `UPDATE`, sem deploy.
  - `public.ops_health_snapshot()` — medidas reais: `disco_bytes`/`disco_limite`,
    `conexoes`/`max_conexoes`, `minutos_sem_wal` (`pg_stat_archiver`), `whatsapp_caido`
    (`connection_health_logs` na última hora). `SECURITY DEFINER`, EXECUTE só para `service_role`.
  - `public.ops_alert_check()` — grava no máximo **um** alerta por sinal em `warroom_alerts`
    (dedupe `ops:<sinal>` no índice único parcial `ux_warroom_alerts_dedupe_key`), não duplica na
    reexecução, **fecha** o alerta quando o sinal normaliza e rearma na reincidência. Sinal com
    `habilitado = false`, limiar nulo ou negativo fica desligado (não alarma e não fecha nada).
  - Job `ce35-ops-alertas` no pg_cron a cada 10 min (criado só quando a extensão existe).
  - Rollback documentado no topo do arquivo.
- `scripts/db-audit/ce35-ops-alertas.test.sh` — prova em Postgres descartável: função ausente
  antes da migration, alerta criado uma única vez, reexecução idempotente, normalização fecha
  (`is_read = true`), sinal desligado não mexe em nada, reincidência reabre, e
  `authenticated`/`anon` não executam as funções.
- O alerta cai na UI que já existe: `warroom_alerts` é lida pela War Room (SLA-MON
  `20261204170000`), então não há painel novo a construir.
Evidência: `bash scripts/db-audit/ce35-ops-alertas.test.sh` -> `[OK] C-E35: alertas operacionais
no servidor`; `bash scripts/db-audit/replay-local.sh` -> `REPLAY=verde` (1186 ok, 25 falhas
esperadas, 0 inesperadas).
### Produção (conferido em 12/12/2026)
- `20261205200000` está em `supabase_migrations.schema_migrations`.
- `public.ops_health_snapshot()` e `public.ops_alert_check()` existem (sem argumentos).
- Job `ce35-ops-alertas` no pg_cron, `active = true`, `*/10 * * * *`.
Não há mais nada dependendo do dono neste item.
- Erro de edge como sinal de alerta segue coberto pelo detector do Talk X
  (`20261009180000_pg_cron_detector_timeouts_e_falhas_seguidas.sql`) e pela War Room; um sinal
  `ops:` próprio para edge exigiria tabela de falhas por função, fora do escopo deste item.
## Verificação byte-a-byte (histórico)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Camadas afetadas
banco, functions, UI, jobs
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
Incidente de banco só é visto quando o usuário reclama
## Dependências
dono (painel)
## Critério de aceite
- Alertas + runbook
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3849 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 3849 --> ### O que ainda depende do dono
<!-- origem 3849 --> - Promover a migration a produção (regra 8: DDL só entra pelo caminho de release).
<!-- origem 3853 --> - **Estado**: ENTREGUE (revisto em 10/12/2026)
<!-- origem 3853 --> - **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
<!-- origem 3853 --> - **Nota**: PR #3713 mergeada (`444ab9a33b11`); a migration `supabase/migrations/20261205200000_ce35_alertas_operacionais_servidor.sql` está em `origin/main`.
<!-- origem 3853 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
<!-- origem main --> - **Estado**: IMPLEMENTADO (conferido em 15/12/2026)
<!-- origem main --> - **Falta**: — (conferido em 15/12/2026; nada pendente — ver "Conferência de 15/12/2026")
<!-- origem main --> ## Conferência de 15/12/2026
<!-- origem main --> - Migration em main: `supabase/migrations/20261205200000_ce35_alertas_operacionais_servidor.sql` (PR #3713 merged).
<!-- origem main --> - Job `ce35-ops-alertas` no pg_cron a cada 10 min, criado só quando a extensão existe.
<!-- origem main --> - `scripts/db-audit/ce35-ops-alertas.test.sh` prova a função em Postgres descartável (`[OK] C-E35: alertas operacionais`).
<main perdedor> - **Estado**: ENTREGUE (revisto em 10/12/2026)
<main perdedor> - **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
<main perdedor> - **Nota**: PR #3713 mergeada (`444ab9a33b11`); a migration `supabase/migrations/20261205200000_ce35_alertas_operacionais_servidor.sql` está em `origin/main`.
<main perdedor> - **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
- **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
## Conferência de 15/12/2026
- Migration em main: `supabase/migrations/20261205200000_ce35_alertas_operacionais_servidor.sql` (PR #3713 merged).
- Job `ce35-ops-alertas` no pg_cron a cada 10 min, criado só quando a extensão existe.
- `scripts/db-audit/ce35-ops-alertas.test.sh` prova a função em Postgres descartável (`[OK] C-E35: alertas operacionais`).
- **Nota**: PR #3713 mergeada (`444ab9a33b11`); a migration `supabase/migrations/20261205200000_ce35_alertas_operacionais_servidor.sql` está em `origin/main`.
<!-- origem 3963 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 3963 --> - **Falta**: (revisto 10/12/2026) Tentei as 3 lentes. (1) Está em main: confirmado — supabase/migrations/20261205200000_ce35_alertas_operacionais_servidor.sql está em origin/main (HEAD dee4d1fe92b5), chegou pelo PR #3713 (gh api repos/adm01-debug/Zapp_Web_V2/pulls/3713 → merged=true,…
<!-- origem 3963 --> ### O que ainda depende do dono
<!-- origem 3963 --> - Promover a migration a produção (regra 8: DDL só entra pelo caminho de release).
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 4013 --> - **Estado**: ENTREGUE (revisto em 10/12/2026)
<!-- origem 4013 --> - **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
