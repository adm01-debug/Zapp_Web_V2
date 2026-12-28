# Banco de dados — referência para agentes

Ler quando for rodar SQL, criar/aplicar migration, montar Postgres local ou auditar o ledger.
Resumo das regras no `AGENTS.md`; aqui está o detalhe. Errar o banco já causou retrabalho real.

## Onde se trabalha

| Situação | Banco | Como |
|---|---|---|
| Diagnóstico | **produção, só leitura** | `SELECT` pelo MCP `SUPABASE - ZAPP WEB V2 - MCP`; nunca escrita para "testar" |
| Migration nova | arquivo em `supabase/migrations/` | PR → CI (`db-guard.yml` faz o replay em Postgres descartável) → apply (abaixo) |
| Teste de comportamento de banco | **Postgres descartável** | `scripts/db-audit/*.test.sh` no CI; nunca no banco oficial |
| Migration destrutiva, segredos, rotação de chaves | **só com o dono do projeto** | — |

1. **O app só fala com um banco local por desvio explícito:** `VITE_ZAPP_LOCAL_SUPABASE_URL` +
   `VITE_ZAPP_LOCAL_SUPABASE_ANON_KEY`, aceitos apenas fora de build de produção e apenas para
   `http://127.0.0.1` ou `http://localhost` (`src/config/supabase.ts`). Sem as duas variáveis, o
   servidor de desenvolvimento aponta para a **produção** — confira antes de testar tela.
2. **E2E contra outro banco:** `e2e/fixtures/supabase-env.ts` aceita `E2E_SUPABASE_URL_OVERRIDE` e
   `E2E_SUPABASE_PUBLISHABLE_KEY_OVERRIDE`. Specs que fixam o projeto oficial (`e2e/catalog.spec.ts`,
   `e2e/fixtures/talkx-demo.ts`, `e2e/fixtures/mapa-mocks.ts`) não foram adaptados.
3. **Um Postgres local montado com estas migrations chama a produção se ninguém travar.** As
   migrations gravam a URL do banco oficial em jobs do `pg_cron`, funções e segredos do cofre; com
   `pg_cron` e `pg_net` ativos, o banco local faz POST nas edge functions reais. Antes de aplicar
   migrations em qualquer Postgres local: (a) apontar o host do projeto oficial para `127.0.0.1` no
   `/etc/hosts` do contêiner e (b) `alter system set cron.launch_active_jobs = off`.
   `scripts/db-audit/replay-local.sh` já faz as duas coisas e aborta se alguma falhar.
4. **Replay do zero não é igual à produção.** Reaplicar as migrations deixa falhas esperadas
   listadas em `scripts/db-audit/replay-known-failures.json`; a referência da estrutura real é
   `supabase/schema-manifest.json` (snapshot da produção, mantido pelo `types-sync`).

## Banco OFICIAL

| O que | Valor |
|---|---|
| Projeto Supabase | **`tnnnlkbymytvtqngbbqh`** (Supabase **Cloud**) |
| URL | `https://tnnnlkbymytvtqngbbqh.supabase.co` |
| Dashboard | https://supabase.com/dashboard/project/tnnnlkbymytvtqngbbqh |
| PostgreSQL | 17.6 |
| MCP para SQL | **`SUPABASE - ZAPP WEB V2 - MCP`** (`db_query` via `mcp_exec`, service_role; multi-statement = 1 transação; timeout 120s). `mcp_exec`/`mcp_exec_many` são infra do gateway (SQL arbitrário, EXECUTE só `postgres`/`service_role`): aparecem como órfãs no inventário por uso externo; nunca chamar do front |
| Ledger | `supabase_migrations.schema_migrations` |

### Bancos que NÃO são deste projeto (não escrever neles)

- **`uqysyzndkfiwfztbqvsl`** — MCP "ZAPP WEB - LOVABLE" antigo. **NÃO é o banco atual.**
- **`vpkmqeumtxhrwgawxdrl`** — MCP "MCP - SUPABASE LOVABLE CLOUD - ZAPP WEB V2" (origem Lovable,
  `src_query` read-only). Nome quase idêntico ao MCP oficial — conferir sempre qual dos dois foi
  carregado antes de rodar SQL.
- **Supabase self-hosted da VPS AtomicaBR** — outros sistemas; o ZAPP não roda nele.
- `pgxfvjmuubtbowutlide` (Gestão de Clientes/CRM) e `doufsxqlfjyuvxuezpln` (Catálogo de Produtos) —
  bancos **externos, somente leitura** consumidos pelo front/edges. Nunca aplicar migration neles a
  partir deste repo.

## Regras de migration

1. **Como o DDL entra em produção:** só pelo `.github/workflows/db-migrate.yml`, depois do merge, e só
   quem dispara é o coordenador do ecossistema (`claude/joaquim-x`), com a mudança listada em
   `LIBERACOES.md` (pasta de coordenação) e aviso dele antes. A aprovação no environment
   `producao-ddl` é do dono. **O `db_query` do MCP fica para leitura:** não aplica DDL nem grava no
   ledger, nem quando o SQL sai do `register-migration.mjs` (que serve para gerar e conferir).
   Sequência: `apply=false` primeiro; depois `apply=true` com o `confirm_runtime_sha256` do dry-run.
   O hash cobre estrutura, arquivo e commit: se algo mudar no banco ou entrar na `main` no meio,
   repita o dry-run. O workflow recusa quando há mais de uma pendente ou quando o ledger tem versão
   sem arquivo no repositório; por isso, uma migration por vez.
   **NÃO VERIFICADO ponta a ponta:** a falha de 31/10 (`Cannot find project
   ref`) foi corrigida com `db push --db-url` e a execução de 01/11 recusou corretamente (migrations
   fora do ledger), mas nenhuma execução verde com `apply=true` foi observada desde a correção — confira
   o último run antes de contar com ele. Ele conecta como `postgres`, que não é superuser: `REVOKE` de
   grant do `supabase_admin` e `CREATE INDEX` em `cron.*` só pelo SQL Editor.
   **`idx_job_run_details_jobid_start` virou obsoleto — não abra chamado no Supabase.** A
   `20261118200000` deixa um `RAISE WARNING` dizendo que o índice depende de `supabase_admin`, e o
   comentário dela afirma que o ganho "só vem com o chamado". Medido no banco oficial em 19/11/2026:
   a causa raiz (C1, varredura sequencial) foi fechada pelo lock + janela da `20261117110000`, não
   pelo índice. Falhas de `talkx-scheduler-1min` por dia: 16/11 = 47 de 1.398 (3,36%); de 17/11 em
   diante = **0 de 3.020**. A tabela está estável em ~84 mil linhas e 81 MB por causa da retenção de
   7 dias (job `cron-historico-retencao-7d`, jobid 35). O `WARNING` no log daquele apply é histórico,
   não pendência.
2. **Versão sem colisão:** antes de criar arquivo ou aplicar DDL, no mesmo turno: `SELECT max(version)`
   no ledger, `ls supabase/migrations | tail` e busca de PRs abertas tocando `supabase/migrations/`.
   Para reservar de forma atômica: `SELECT supabase_migrations.reserve_migration_version('<sessao>', '<motivo>')`
   (pega o maior entre ledger e reservas e soma `10000`). `INSERT ... ON CONFLICT DO NOTHING` sempre
   com `RETURNING`/SELECT de conferência — `DO NOTHING` já mascarou colisão.
3. Toda mudança de DDL = arquivo em `supabase/migrations/` + registro no ledger (feito pelo workflow) +
   `supabase/schema-catalog.json` atualizado + `scripts/db-audit/known-violations.json` se o guard mudar.
4. Validação de fechamento: `node scripts/db-audit/supabase-usage-guard.mjs` exit 0 (`novas: 0`) +
   paridade arquivos↔registros (count + md5 dos prefixos).
5. `CREATE INDEX CONCURRENTLY` falha (o gateway envolve em transação) — usar `CREATE INDEX` simples
   (tabelas são pequenas). `VACUUM` também não roda pelo MCP (`cannot run inside a transaction block`).
6. **Ordem obrigatória: arquivo → PR → merge em `main` → deploy do código → apply.** Nunca DDL a
   partir de branch aberto. `REVOKE`, `DROP`, rename ou mudança de contrato de função usada pelo
   front/edges: **nunca** antes do deploy do código correspondente (já quebrou o lockout de login em
   produção). DDL aplicado fora desse fluxo vira drift: o `db-live-guard` acusa, o
   catálogo/`types.ts`/manifesto ficam errados até o próximo `types-sync`, e lacunas de segurança da
   migration só aparecem se alguém auditar de propósito.
7. Quem registra no ledger é o workflow. `statements` é o SQL **real e completo**, um statement por elemento, sem `;`
   final e sem comentários — nunca resumo em prosa. Resumo obriga exceção `pinned-replay` em
   `migration-evidence.json` para sempre. Antes de registrar uma migration "ausente": confira também se
   a **mesma** função/tabela já está registrada sob outra versão (`SELECT version FROM
   supabase_migrations.schema_migrations, LATERAL unnest(statements) s WHERE s LIKE '%nome%'`) — o
   incidente `dashboard_kpi` foi exatamente isso.
8. `supabase/migrations/_foreign/` e `_superseded/` são arquivo morto (cada um com seu README) —
   **nunca** contar com `ls supabase/migrations/` sem filtrar `*.sql`, senão a paridade
   arquivos↔ledger dá falso positivo.
9. Antes de propor um novo guard/script de CI, conferir se `.github/workflows/db-guard.yml` (por-PR)
   ou `db-live-guard.yml` (push em `main` e agendado) já cobre: este último já compara migrations com o
   ledger, regenera catálogo e manifesto contra o commitado e verifica frescor de `types.ts`.
10. **O ledger ao vivo é a verdade.** Nunca renomeie um arquivo para outra versão "para resolver"
    colisão: se o slot está ocupado no ledger, o arquivo fica com a versão que já tem lá. Rename =
    delete e create em commits separados (o guard "Rejeitar edicao de migration ja existente" do
    `db-guard.yml` reprova rename por similaridade). Ledger só com comentário não descreve o que rodou:
    confirme o estado real por `pg_get_functiondef`/`pg_indexes`/`pg_constraint`.

Sessões paralelas commitam no mesmo repo e no mesmo banco: re-sync antes de editar, conferir
`max(version)` antes de registrar migration.

## Funções de rede, lockout e papel — qual é a fonte de decisão (verificado no banco oficial em 2026-12-09)

Estas funções existem no banco sem consumidor em `src/`, `supabase/functions/`, `api/` ou `server/`
(só em `types.ts` e em fixtures de teste). **Não ligue nenhuma delas a UI ou edge nova**: a regra
canônica vive em outro lugar e ligá-las duplicaria e divergiria dela. Nada é dropado.

| Função | Status | Quem decide de verdade |
|---|---|---|
| `is_ip_blocked`, `is_ip_whitelisted` | superada, mantida como primitiva `service_role` | `resolve_network_policy` (usada por `auth-login` e `requireAuth`): IP bloqueado e não liberado nega; whitelist isenta só o bloqueio de IP, não país/cidade |
| `is_country_blocked`, `is_country_allowed` | superada, mantida como primitiva `service_role` | `resolve_network_policy`: país ausente em modo ativo nega (falha fechada); os helpers liberam país nulo (fail-open) |
| `get_own_lockout_status` | superada, só `service_role` | edge `auth-login` (`record_failed_login`/`consume_login_gate`) devolve o estado do lock; admin destrava por `admin_unlock_login`. Reabrir para `anon`/`authenticated` reintroduz enumeração de lockout (migration `20260924221209`) |
| `get_profile_role_for_check` | infra, `authenticated`: só o próprio papel ou, para admin/supervisor, o de outro | papel efetivo = `user_roles` + `role_permissions` (`user_has_permission`, `useUserRole`). `profiles.role` é espelho legado |
| `log_unauthorized_inbox_scope` | **integrada**, `authenticated` | `useInboxScopePermissions` → `useInboxFilters`: 'Mostrar todos' exige `inbox.view_all`; filtrar por outro atendente exige `inbox.view_department` ou `view_all`; tentativa negada é auditada (1/h por usuário+escopo, `audit_logs.action = 'unauthorized_inbox_scope_access'`, visível a admin na aba Auditoria) |
## Funções legadas ou de reparo, sem chamador no app (não religar sem decisão)

Conferido em 2026-12-09 (nenhuma é chamada em `src/`, `supabase/functions/`, `api/`, `server/` ou por outra função):

- `notify_due_reminders()` — **legada**. O aviso de lembrete vencido é `notify_due_tasks()` (cron `tasks-notify-due`,
  lê `conversation_tasks.remind_at`); `reminders` foi unificada em `conversation_tasks`
  (`20260928140000`) e o cron `notify-due-reminders` foi desagendado (`20260928140100`). Religar geraria aviso duplicado.
- `backfill_reminders_to_conversation_tasks()` — **helper de reparo** de uma migração já concluída (R2-DB-005).
  Só `service_role`: `SELECT public.backfill_reminders_to_conversation_tasks();`. Teste: `scripts/db-audit/reminders-migracao-identidade.test.sh`.
- `goal_target_at(uuid, timestamptz)` — forma unitária da vigência de metas; o app usa a variante em lote
  `goal_target_at_period(uuid[], timestamptz)` (`src/hooks/analytics/useGoalsDashboard.ts`).
- `register_conversation_ownership(uuid, uuid, integer)` — **superada** por `hold_conversation` (a conexão vem do contato,
  não do cliente). Não usar como porta de assunção.
