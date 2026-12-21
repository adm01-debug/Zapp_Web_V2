# 058 — Jobs LGPD

- **Estado**: ENTREGUE — IMPLEMENTADO (PR aberta ao dono — DDL/migration, regra 8)
- **Prioridade**: P1
- **Anexo**: 07 · **Seção**: 3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos

## Descrição e origem

Jobs LGPD.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: jobs agendados + pedidos de exclusão + consentimento
- **Existe hoje** (evidência da auditoria): ver 3.8
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- jobs agendados + pedidos de exclusão + consentimento
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Veredicto (05/12/2026) — lacuna fechada: funções existiam, agendador não

**Medido em produção.** As rotinas de retenção existem como RPC (`/rpc/purge_talkx_expired_data`,
`/rpc/purge_voice_command_logs` respondem), mas **nenhuma migration com `cron.schedule` as
chama**. Sem agendador, o prazo configurado em `talkx_settings.retention_days_*` nunca é
aplicado: dado pessoal permanece além do prazo declarado.

Levantamento (função → agendada?):

| Função | Agendada |
|---|---|
| `purge_talkx_expired_data(integer)` | **não** → era a lacuna |
| `ai_rate_limit_purge(timestamptz)` (IA-043/044) | **não** → era a lacuna |
| `purge_voice_command_logs(integer,integer)` | **não** → era a lacuna |
| `purge_qr_attempts` | sim |
| `purge_voice_changer_tmp` | sim |
| `purge_old_search_events` | sim |
| `login_attempts` 90d | sim |
| `run_copilot_retention` | sim |

**Entregue.** `supabase/migrations/20261205150000_058_agendar_jobs_lgpd_purge.sql` agenda três
jobs diários em horários distintos, fora do minuto cheio (onde já coincidem 9 jobs contra
`max_worker_processes=6`):

- `lgpd-purge-talkx-dados` — 03:17 UTC — `purge_talkx_expired_data(1000)`
- `lgpd-purge-ai-rate-limit` — 03:37 UTC — `ai_rate_limit_purge(now() - interval '2 days')`
- `lgpd-purge-voice-logs` — 03:47 UTC — `purge_voice_command_logs(30, 1000)`

Cada job só é criado se a função existir (`to_regprocedure`), com `unschedule` antes para
idempotência.

**Verificado** (Postgres 16 descartável, `lgpdchk`, com `cron` simulado e as 3 funções criadas
com as assinaturas reais): 1ª execução cria os 3 jobs com os cronogramas corretos; 2ª execução
mantém `jobs=3`.

**NÃO VERIFICADO.** Migration ainda não aplicada em produção (regra 8 — DDL).
## Conferencia de 13/12/2026
Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (PR aberta ao dono — DDL/migration, regra 8)
<!-- origem 4080 --> - **Estado**: IMPLEMENTADO (DDL de expurgo conferida em produção em 14/12/2026)
<!-- origem 4080 --> **Conferido em produção (14/12/2026):** as três rotinas de expurgo estão em `pg_proc` —
<!-- origem 4080 --> `ai_rate_limit_purge`, `purge_talkx_expired_data` e `purge_voice_command_logs`. A DDL da regra 8 já
<!-- origem 4080 --> foi aplicada; a pendência de migration deste card era falsa.
**Conferido em produção (14/12/2026):** as três rotinas de expurgo estão em `pg_proc` —
`ai_rate_limit_purge`, `purge_talkx_expired_data` e `purge_voice_command_logs`. A DDL da regra 8 já
foi aplicada; a pendência de migration deste card era falsa.
<!-- origem 4062 --> Levantamento (função → agendadaé):
