# X036 — Vínculo em lote ZAPP↔CRM 360 com trilha

- **Estado**: ✅ ENTREGUE (07/12/2026) — executor, vínculo em lote, trilha e tela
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

**Conferido em produção (14/12/2026)** — ver a seção de conferência no fim do card.

---

## Evidência de conclusão (05/12/2026)

**Diagnóstico.** `crm_contact_links` existia com **0 linhas** em produção: a única via de escrita era
`upsert_crm_contact_link_guarded`, chamada pela Edge `crm-integration` só dentro de `processOutbox` — ou seja,
o contato só era vinculado depois de trocar mensagem. Contato que nunca escreveu nunca era ligado, e o público
"clientes do CRM" (X125) não tinha de onde sair. `talkx_crm_link_issues` não existia. O banco também não tem
`postgres_fdw`/`dblink`, então o lote precisa ser orquestrado pela Edge.

**Entregue.**

- `supabase/migrations/20261205184000_x036_vinculo_em_lote_crm.sql`:
  - `talkx_crm_link_issues` (PK `contact_id`, `status` com CHECK `linked|no_match|no_phone|conflict|error`,
    `attempts`, `last_error`, `detail`), RLS: admin/supervisor leem;
  - `talkx_run_crm_link_batch(p_limit)` — devolve a fila de contatos sem vínculo (com telefone normalizado);
  - `talkx_record_crm_link_batch_result(p_rows jsonb)` — vincula pela RPC guardada ou grava a falha na trilha.
- `supabase/functions/crm-integration/index.ts`, ação `linkBatch`: exige `is_admin_or_supervisor`, busca o
  telefone no CRM externo (`get_companies_by_phones_batch`) e trata 0 candidato (`no_match`), 1 (`linked`) e
  N (`conflict` — escolher um seria chute de identidade).

**Verificado** (Postgres 16 descartável `pg_x036`, cenário com 3 contatos):

| Cenário | Resultado |
|---|---|
| 1º lote | `{ linked: 1, issues: 2 }` |
| 2º lote (fila restante) | `{ linked: 1, issues: 1 }` |
| conflito de `external_contact_id` (UNIQUE) | não derruba o lote → `{ linked: 0, issues: 1 }`, `vinculos = 1` |
| trilha final | `conflict: 3 | no_phone: 1` |
| RLS | `anon` barrado; admin/supervisor leem |

**Edge** (`deno test --allow-all supabase/functions/crm-integration/`, handler real com rede dublada na
fronteira): **53/53 verdes**, incluindo os 3 testes novos do X036 — 403 sem permissão (não toca a fila),
400 para lote inválido (`0`, `101`, `-1`), e o caminho feliz provando que o resultado chega a
`talkx_record_crm_link_batch_result` com `status=linked` e telefone normalizado.

**Conferido em produção (14/12/2026)** — ver a seção de conferência no fim do card.

---

## Fechamento (07/12/2026) — a tela que faltava

**Lacuna medida.** O backend do X036 estava completo (despachante, RPCs do lote,
trilha `talkx_crm_link_issues` e a ação `linkBatch` da edge `crm-integration`),
mas **nenhum arquivo em `src/` citava `linkBatch` nem `talkx_crm_link_issues`**:
o operador não tinha como disparar o lote nem ver por que um contato não vinculou.

**Entregue.**

- `src/hooks/integrations/useTalkXCrmLinkBatch.ts` — `useTalkXCrmLinkIssues()`
  (lê a trilha, mais recente primeiro) e `useRunCrmLinkBatch()` (chama a ação
  `linkBatch` com limite 1..100 e invalida a trilha e os vínculos no sucesso).
- `src/components/talkx/tracking/TalkXCrmLinkBatchCard.tsx` — card
  "Vínculo em lote com o CRM 360" com botão "Vincular lote", resumo do lote
  (`Lote de N: X vinculado(s) e Y ficaram na trilha`), erro visível e a trilha
  traduzida por status (`Sem telefone`, `Telefone inválido`, `Não achei no CRM`,
  `Mais de um contato no CRM`, `Erro`).
- Ligado em `src/components/talkx/TalkXSettings.tsx`, ao lado de "Jobs de dados".
- `linkBatch` entrou em `CRMIntegrationAction` (`src/lib/crmIntegration.ts`).

**Verificado.** `npx vitest run src/components/talkx/__tests__/TalkXCrmLinkBatchCard.test.tsx`
→ **6/6 pass** (vazio, limite 100 no disparo, resumo, fila vazia, trilha traduzida,
erro visível). `node scripts/ci/typecheck-ratchet.mjs` → `novas=0`.

**Conferido em produção (14/12/2026):** as duas migrations estão aplicadas —
`public.talkx_run_data_jobs`, `public.talkx_run_crm_link_batch` e
`public.talkx_record_crm_link_batch_result` estão em `pg_proc`, e a tabela da trilha,
`public.talkx_crm_link_issues`, existe em `information_schema.tables` com RLS. A ressalva
acima sobre "migration sem apply" era falsa.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> **NÃO VERIFICADO.** Migration ainda não aplicada em produção (regra 8 — DDL).
<!-- origem 3844 --> **NÃO VERIFICADO.** Migrations `20261205160000` e `20261205184000` seguem sem
<!-- origem 3844 --> apply em produção (regra 8 — DDL): até lá a trilha não existe e o card mostra o
<!-- origem 3844 --> estado de erro da consulta, como os outros painéis.
