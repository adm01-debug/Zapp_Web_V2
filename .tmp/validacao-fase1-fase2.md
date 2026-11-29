# Validação FASE 1+2 (Z021–Z065) — 2026-10-19

Base: `origin/main` (branch de trabalho: `claude/fix-z022-z024-dbguard-ci-261018-1930`, 1 commit exclusivo `f0b5b7cd26`).

## Tabela Z|status|evidência

| Z   | Status      | Evidência |
|-----|-------------|-----------|
| Z021 | PARCIAL | `scripts/ci/github-settings-baseline.json` afirma `strict:true, enforce_admins:true, 6 required checks` (medido 2026-10-16); `gh api repos/get_branch_protection` confirma 6 required checks em main. Plano marca Z021 como decisão para Joaquim; baseline medido no mesmo dia do incidente. |
| Z022 | IMPLEMENTADO | `c41f5e5737` (origin/main): "fix: adiciona sql-sha256 nas 51 exceções pinned-replay + corrige testes 25 e 34". `check-migration-drift.mjs` expectedKeys para PINNED_REPLAY_KIND inclui `sql-sha256`. Drift checker sai 0. |
| Z023 | IMPLEMENTADO | Sem duplicatas de versão em migrações: `ls *.sql | sed 's/_.*//' | sort | uniq -d` retorna vazio. Commit `f0b5b7cd26` confirma: "Z023: sem arquivos 20261016* em main; ledger já tem versões distintas". |
| Z024 | PARCIAL | Branch tem commit `f0b5b7cd26` substituindo `playwright@1.63.0` por `playwright` em `e2e-logado.yml` e `e2e-talkx.yml`. Em `origin/main`, 4 call sites ainda usam `bunx playwright@1.63.0` (e2e-logado.yml:127,131; e2e-talkx.yml:91,95). |
| Z025 | NAO IMPLEMENTADO | Sem evidência de split de Node CI Scripts em blocking/informative. |
| Z026 | NAO IMPLEMENTADO | Sem evidência de reescrita dos 8 contratos em `ci-artifacts.unit.mjs`, `ci-e2e-projects.unit.mjs`, `playwright-config-e81.unit.mjs`. |
| Z027 | IMPLEMENTADO | `grep -c "test.skip" scripts/ci/*.unit.mjs` retorna 0. Nenhum test.skip neutralizado nos unit tests de CI. |
| Z028 | IMPLEMENTADO | Commit `9bf8014e40` (origin/main): "Fix missing getLogger mock" — ajusta mock de `@/lib/logger` em `useExternalCatalog` para incluir export `getLogger`. |
| Z029 | NAO IMPLEMENTADO | Sem evidência de motivo de gate types-sync no Job Summary do CI. |
| Z030 | PARCIAL | `settings-guard.yml` em `origin/main` tem 0 linhas (workflow vazio/apagado). Scripts permanecem: `github-settings-guard.mjs` (605 linhas), `github-settings-baseline.json`, `github-settings-guard.unit.mjs` (485 linhas). |
| Z031 | NAO IMPLEMENTADO | `github-settings-baseline.json` ainda afirma `branch_protection_main: {strict:true, enforce_admins:true, 6 checks}`. Não anulado/conforme o estado real da API. |
| Z032 | IMPLEMENTADO | `db-guard.yml:62` contém `--health-cmd pg_isready`. Presente em `origin/main` e no checkout local. |
| Z033 | NAO IMPLEMENTADO | Sem evidência de `ci.yml` congelado atrás de aprovação humana (CODEOWNERS/branch protection para `.github/workflows/ci.yml`). |
| Z034 | NAO IMPLEMENTADO | Sem evidência de job agregador para matriz de Unit Tests (3 jobs separados ainda existem). |
| Z035 | NAO IMPLEMENTADO | Sem evidência de job agregador para matriz do e2e-logado. |
| Z036 | PARCIAL | 935 linhas `CREATE POLICY` sem cláusula `TO` encontradas em `supabase/migrations/*.sql`. Inventário existe como dado, mas não há lista anexada a PR nem correção aplicada. |
| Z037 | NAO IMPLEMENTADO | Sem evidência de correção das 58 policies sem `TO` (authenticated-only). |
| Z038 | NAO IMPLEMENTADO | Sem evidência de correção das policies de service_role. |
| Z039 | NAO IMPLEMENTADO | Sem evidência de correção das policies de anon. |
| Z040 | NAO IMPLEMENTADO | Sem evidência de correção das policies de authenticated para operations de escrita. |
| Z041 | NAO IMPLEMENTADO | Sem evidência de correção das policies restantes sem TO. |
| Z042 | NAO IMPLEMENTADO | Sem evidência de inventário das 100 policies de UPDATE sem `WITH CHECK`. |
| Z043 | NAO IMPLEMENTADO | Sem evidência de adição de `WITH CHECK` onde não existe trigger. |
| Z044 | NAO IMPLEMENTADO | Sem evidência de adição de `WITH CHECK` onde não existe trigger. |
| Z045 | NAO IMPLEMENTADO | Sem evidência de adição de `WITH CHECK` onde não existe trigger. |
| Z046 | NAO IMPLEMENTADO | Sem evidência de adição de `WITH CHECK` onde não existe trigger. |
| Z047 | NAO IMPLEMENTADO | `supabase/migrations/20260905080000_conversation_status_fsm.sql:17`: `SECURITY DEFINER` sem `SET search_path` em `origin/main`. |
| Z048 | NAO IMPLEMENTADO | `supabase/migrations/20260911120000_talkx_e87_external_id_delivered.sql:13`: `LANGUAGE sql SECURITY DEFINER` sem `SET search_path` em `origin/main`. |
| Z049 | NAO IMPLEMENTADO | `supabase/migrations/20260927370000_add_wa_tag_rpc_functions.sql`: 4 funções `SECURITY DEFINER` sem `search_path` e 0 linhas `GRANT`/`REVOKE` em `origin/main`. |
| Z050 | NAO IMPLEMENTADO | `supabase/migrations/20261016190000*.sql` em `origin/main` usa DO block com execução dinâmica em `pg_proc` para ajustar `search_path`. Não substituído por função SQL estática. |
| Z051 | NAO IMPLEMENTADO | Sem guard offline que impeça `SECURITY DEFINER` novo sem `SET search_path`. |
| Z052 | NAO IMPLEMENTADO | Sem guard offline que impeça `SECURITY DEFINER` novo sem `REVOKE ... FROM PUBLIC`. |
| Z053 | NAO IMPLEMENTADO | `supabase/migrations/20261016170000*.sql` mantém comentário tecnicamente incorreto sobre `pg_temp` sombrear funções (risco real é sobre tabelas, não funções). |
| Z054 | NAO IMPLEMENTADO | `scripts/db-audit/grants-baseline.sql` contém apenas `anon_table_select`; `anon_table_write` ausente. |
| Z055 | NAO IMPLEMENTADO | `scripts/db-audit/grants-baseline.json` tem `generated_at: 2026-10-04` (15 dias atrás em 2026-10-19). |
| Z056 | NAO IMPLEMENTADO | Commit `f18bed48f0` ("feat: Z056 — REVOKE INSERT/UPDATE/DELETE de anon em todas as tabelas") existe no repo mas NÃO está em `origin/main`. |
| Z057 | NAO IMPLEMENTADO | `GRANT ALL ON public.talkx_settings TO anon, authenticated, service_role` encontrado em `20260930410000_talkx_settings_replay_idempotent.sql:31` em `origin/main`. Nenhuma regra de lint contra isso. |
| Z058 | NAO IMPLEMENTADO | Sem evidência de documentação das 9 tabelas com RLS habilitado e zero policy. |
| Z059 | IMPLEMENTADO | `scripts/db-audit/check-mcp-exec-acl.sql` existe (381 linhas) e `db-guard.yml:248` o referencia como passo de guard de PR (`run: bash scripts/db-audit/check-mcp-exec-acl.test.sh`). |
| Z060 | PARCIAL | Migrations para `record_failed_login`/`is_account_locked` existem mas o plan marca `[NÃO CONFIRMADO]`. Contrato de teste não trancado. |
| Z061 | PARCIAL | 7 tabelas com `FORCE ROW LEVEL SECURITY` identificadas em `origin/main`, mas não documentadas em registro formal. |
| Z062 | NAO IMPLEMENTADO | Sem evidência de medição de `idx_scan` para 21 índices redundantes. |
| Z063 | NAO IMPLEMENTADO | Sem evidência de drop de índices redundantes. |
| Z064 | NAO IMPLEMENTADO | Sem evidência de criação de índices para 6 FKs descobertas. |
| Z065 | NAO IMPLEMENTADO | Sem evidência de padronização de nomes de índices (`idx_<table>_<column>_fk`). |

## Resumo por status

- **IMPLEMENTADO**: Z022, Z023, Z027, Z028, Z032, Z059 (6 etapas)
- **PARCIAL**: Z021, Z024, Z030, Z036, Z060, Z061 (6 etapas)
- **NAO IMPLEMENTADO**: Z025, Z026, Z029, Z031, Z033–Z046, Z047–Z058, Z062–Z065 (37 etapas)

## Notas sobre a branch `claude/fix-z022-z024-dbguard-ci-261018-1930`

- 1 commit exclusivo vs `origin/main`: `f0b5b7cd26` (Z024 — desafixar Playwright).
- `git log origin/main..branch` retorna apenas esse commit.
- Nenhuma das Z036–Z065 (banco/ACL/RLS/search_path) tem commits nessa branch.
- A branch é candidate para merge do Z024; as Zs de banco permanecem pendentes.