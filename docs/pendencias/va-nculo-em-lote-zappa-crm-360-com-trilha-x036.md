# X036 — Vínculo em lote ZAPP↔CRM 360 com trilha

- **Estado**: PARCIAL — executor entregue (05/12/2026); falta o vínculo em lote
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.5 Talk X — Fase 4 · Dados comerciais e vínculo CRM (X036–X041: 0 concluídos)

## Descrição e origem

Vínculo em lote ZAPP↔CRM 360 com trilha.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.5 Talk X — Fase 4 · Dados comerciais e vínculo CRM (X036–X041: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Job em lotes + talkx_data_jobs/talkx_crm_link_issues
- **Existe hoje** (evidência da auditoria): crm_contact_links existe; 0 ocorrências de talkx_data_jobs/talkx_data_sync_runs/talkx_crm_link_issues em migrations
- **Falta**: Job, tabelas, métricas
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Público "clientes do CRM" não se resolve

## Dependências

Nenhuma registrada.

## Critério de aceite

- Job em lotes + talkx_data_jobs/talkx_crm_link_issues
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Veredicto (05/12/2026) — executor do painel criado

**Causa medida.** `public.talkx_data_jobs` existe em produção e o painel "Jobs de dados" do Talk X
a lê (`useTalkXDataJobs.ts`, `TalkXDataJobsCard.tsx`), mas **nada executava os jobs**: nenhuma
migration, edge ou cron atualiza `last_started_at`/`last_finished_at`, e
`public.talkx_run_data_jobs()` não existe. O job `recompute_purchase_metrics` (1440 min, enabled)
aparecia como "nunca executou" — registro sem executor.

**Entregue.** `supabase/migrations/20261205160000_x036_despachante_talkx_data_jobs.sql`:

- `public.talkx_run_data_jobs(p_force boolean DEFAULT false)` — despachante que percorre
  `talkx_data_jobs`, respeita `interval_minutes`, marca `last_started_at` **antes** de rodar
  (evita disparo duplo entre ticks concorrentes), executa a rotina mapeada, marca
  `last_finished_at` e devolve o resumo em `jsonb` com o motivo de cada job pulado;
- job pg_cron `talkx-data-jobs-15min` (`8,23,38,53 * * * *`) que só acorda o despachante —
  quem decide a cadência real é o `interval_minutes` de cada linha;
- `EXECUTE` só para `service_role`; `anon`/`authenticated` barrados.

**Verificado** (Postgres 16 descartável, `x36`/`x36b`, com as roles e `cron` simulados):

| Cenário | Resultado |
|---|---|
| 1ª execução, job habilitado e rotina presente | executou, `_calls = 1` |
| 2ª execução imediata | `intervalo nao vencido`, `_calls` continua 1 |
| `p_force = true` | executou, `_calls = 2` |
| job com `enabled = false` | `desabilitado`, não executa |
| job habilitado **sem** `talkx_recompute_purchase_metrics` | `rotina ausente (...)`, não quebra o despachante |
| job habilitado sem rotina mapeada (`sync_crm_links`) | executou a marcação, motivo `sem rotina mapeada para este job` |
| grants | `anon = f`, `service_role = t` |
| 2ª aplicação da migration | `cron.job = 1` (idempotente) |
| ambiente sem pg_cron | `NOTICE`, sem erro |

**Observação.** Falta ainda, para o critério de aceite completo do X036, a trilha por
`talkx_crm_link_issues` e o vínculo em lote ZAPP↔CRM 360 (tabelas ausentes em produção —
levantado, não implementado nesta rodada).

**NÃO VERIFICADO.** Migration ainda não aplicada em produção (regra 8 — DDL).