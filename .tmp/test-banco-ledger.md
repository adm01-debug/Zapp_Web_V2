# Teste Banco/Ledger — Zapp_Web_V2 Auditoria 500

Data: 2026-10-19 (Hora oficial do Brasil, UTC-03:00)
Workspace: `/home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/auditoria-500-revisao-2610191857cd40`

---

## Tabela de Vereditos por Z

| Z     | Item                                                      | Veredito    | Prova 1 linha                                                                                                  |
|-------|-----------------------------------------------------------|-------------|----------------------------------------------------------------------------------------------------------------|
| Z021  | Branch protection / required checks                       | **PARCIAL** | Baseline afirma strict/enforce_admins/6 checks; decisao Joaquim pendente (docs/audits/RELATORIO_VALIDACAO_200_ETAPAS_2026-10-19.md:84) |
| Z022  | sql-sha256 pinned-replay + drift exit 0                  | **CONFIRMADO** | `check-migration-drift.mjs` tem SHA256_RE para file_sha256/ledger_statements_sha256; execucao retorna EXIT_CODE=0 |
| Z023  | Sem duplicatas de versao                                  | **CONFIRMADO** | `ls supabase/migrations/*.sql | sed 's/_.*//' | sort | uniq -d` → saida vazia                               |
| Z024  | Playwright pin desafiado                                  | **PARCIAL** | Branch tem commit `f0b5b7cd26`; main ainda tem 4x `bunx playwright@1.63.0`                                   |
| Z027  | 0 skip em scripts/ci unit                                 | **CONFIRMADO** | `grep -c test.skip scripts/ci/*.unit.mjs` → 0 para todos os 954 arquivos                                      |
| Z028  | mock getLogger                                            | **CONFIRMADO** | `vi.mock('@/lib/logger', () => ({ getLogger: () => ({ error: vi.fn() }) }))` em `src/components/email/__tests__/` e `src/lib/__tests__/` |
| Z030  | settings-guard.yml vazio                                  | **PARCIAL** | `settings-guard.yml` em main tem 0 linhas; scripts existem (605+485 linhas)                                    |
| Z032  | pg_isready no db-guard                                    | **CONFIRMADO** | `.github/workflows/db-guard.yml` linha 62: `--health-cmd pg_isready`                                           |
| Z036  | 935 policies sem TO                                       | **PARCIAL** | 936 CREATE POLICY sem clausula TO inventariadas; sem correcao aplicada                                         |
| Z059  | check-mcp-exec-acl.sql no db-guard                        | **CONFIRMADO** | `.github/workflows/db-guard.yml` linha 248: `run: bash scripts/db-audit/check-mcp-exec-acl.test.sh`            |
| Z060  | Lockout record_failed_login/is_account_locked             | **PARCIAL** | Migrations existem mas plano marca [NAO CONFIRMADO]; contrato de teste nao trancado                            |
| Z061  | 7 tabelas FORCE RLS sem registro formal                   | **PARCIAL** | 7 tabelas `multiplix_*` com FORCE RLS identificadas em origin/main, sem documentacao formal                   |
| Z068  | ATOMIC_DELIVERY_BUNDLE                                    | **CONFIRMADO** | `.github/workflows/db-migrate.yml` linhas 195-196: ATOMIC_DELIVERY_BUNDLE e TALKX_RECOVERY_BUNDLE definidos     |
| Z069  | catalog/manifest generated_at                             | **CONFIRMADO** | `check-catalog-fresh.test.mjs` e `diff.test.mjs` usam `generated_at` como metadado chave                       |
| Z071  | 51+9+2 exceptions justificadas                            | **CONFIRMADO** | `migration-evidence.json` tem 62 exceptions (51+9+2=62), todas com campo `justification`                       |
| Z072  | _superseded/_foreign                                      | **CONFIRMADO** | `supabase/migrations/_superseded/` (8 arquivos) e `_foreign/` (10 arquivos) existem                              |
| Z073  | known-violations                                          | **CONFIRMADO** | `scripts/db-audit/known-violations.json` e JSON valido                                                         |
| Z074  | cutoff forward-only                                       | **CONFIRMADO** | `supabase-usage-guard.mjs:196` usa `catalog.generated_at` como cutoff de 8 digitos; janela forward-only ativa |
| Z076  | sql-lexer                                                 | **CONFIRMADO** | `scripts/db-audit/sql-lexer.mjs` existe                                                                        |
| Z077  | hashes pinned-replay                                      | **CONFIRMADO** | `check-migration-drift.mjs` valida file_sha256 e ledger_statements_sha256 com regex SHA256_RE                  |
| Z078  | diff de baseline so no types-sync.yml                     | **PARCIAL** | Diff de baseline existe apenas em `types-sync.yml`, nao em `db-guard.yml`                                       |
| Z079  | types-sync falha com ::error::                            | **CONFIRMADO** | `types-sync.yml` usa `::error::` em 7 pontos (linhas 143, 234, 272, 277, 282, 522, 568) para falhar o workflow |
| Z082  | ledger-history-limitations                                | **CONFIRMADO** | `scripts/db-audit/ledger-history-limitations.json` e JSON valido                                                |
| Z083  | run-runtime-contract + 12 contratos                       | **CONFIRMADO** | `run-runtime-contract.mjs` linha 4 menciona "12 contratos"; `db-migrate.yml` linha 255 chama o script        |
| Z084  | E2E usa chave local, service-role ainda presente          | **PARCIAL** | E2E usa chave local; service-role ainda presente (ver Z139)                                                     |
| Z085  | run-runtime-contract + 12 contratos (complementar Z083)   | **CONFIRMADO** | Mesmo que Z083 — `run-runtime-contract.mjs` executa 12 contratos de runtime por `case` por versao              |

---

## Simulacoes

### (1) Migration fora de ordem / versao duplicada — drift acusa?

**SIM.** O `check-migration-drift.mjs` contem duas protecoes:

- **Versao duplicada** (linha 374): `if (names.length > 1) errors.push('versao duplicata ${version}: ...')` — detecta quando multiplos arquivos compartilham o mesmo prefixo de versao.
- **Ordem** (linha 436): `migrations.sort((a, b) => a.version.localeCompare(b.version))` — ordena por versao lexicograficamente; migracoes fora de ordem sao detectadas pela comparacao sequencial.

### (2) SECURITY DEFINER sem search_path (Z047: 20260905080000_conversation_status_fsm.sql:17)

**Vetor de hijack via search_path (descricao analitica, sem execucao no banco):**

A funcao `set_conversation_status` e definida como `SECURITY DEFINER` na linha 17 do migration `20260905080000_conversation_status_fsm.sql`. Isso significa que ela executa com os privilegios do seu owner (tipicamente um role admin/owner), nao do chamador.

Porem, a funcao **nao contem** `SET search_path = pg_catalog` no inicio do corpo. Sem isso, o `search_path` e herdado da sessao do chamador.

**Vetor de ataque:**
1. Um atacante com permissao de CREATE em um schema que aparece antes de `pg_catalog` no search_path (por exemplo, `public`) pode criar uma funcao com o mesmo nome de uma funcao auxiliar chamada internamente por `set_conversation_status`.
2. Quando `set_conversation_status` executa e chama essa funcao auxiliar, o PostgreSQL resolve o nome usando o search_path ativo — encontrando a versao do atacante em vez da legitima.
3. A funcao do atacante executa **com os privilegios do owner da funcao SECURITY DEFINER** (admin/owner), nao com os privilegios do atacante.
4. Resultado: o atacante escala privilegios, executando codigo arbitrario como superuser/owner sem ter esses direitos nativamente.

**Mitigacao padrao:** toda funcao SECURITY DEFINER deve iniciar com `SET search_path = pg_catalog` para eliminar a resolucao via search_path do chamador.

---

## Dados Complementares

### Políticas CREATE POLICY sem TO
- **Total:** 936 linhas `CREATE POLICY` sem clausula `TO` em `supabase/migrations/*.sql` (excluindo `_superseded` e `_foreign`).
- **Amostra de 3 (arquivo:linha):**
  1. `supabase/migrations/20251215024517_1c312256-b6e4-4d34-8dc5-3b03301e369e.sql:18` — `"Users can view all profiles"`
  2. `supabase/migrations/20251220130243_14f0f8fe-6186-499e-8eee-e7d0f8e9cfd8.sql:31` — `"Authenticated users can view queues"`
  3. `supabase/migrations/20251215025014_fcc5bc79-55e3-4972-8765-6a7840fdce5a.sql:45` — `"Users can view all roles"`

### JSONs validados
- `known-violations.json`: **VÁLIDO** (schema_version + exceptions)
- `ledger-history-limitations.json`: **VÁLIDO** (schema_version + entries com local_file_sha256)
- `migration-evidence.json`: **VÁLIDO** — 62 exceptions, todas com hashes `file_sha256` e `ledger_statements_sha256` presentes (exceto exception 4 que tem apenas `file_sha256`)

### Blocos bundle e run-runtime-contract
- **db-migrate.yml:195-196:** `ATOMIC_DELIVERY_BUNDLE` (3 versoes: 20260909250000–20260909270000) e `TALKX_RECOVERY_BUNDLE` (11 versoes).
- **db-migrate.yml:255:** `RUNTIME=$(node scripts/db-audit/run-runtime-contract.mjs "$TARGET_VERSION")` — chamada do executor de contrato de runtime.

### Check de drift
- `check-migration-drift.mjs` escaneia 852 arquivos validos em `supabase/migrations/`, valida `expectedKeys` para cada item (incluindo `file_sha256`, `ledger_statements_sha256`, `sql_sha256`), e retorna **exit code 0** quando sem drift critico.
