# CLAUDE.md — ZAPP WEB V2 (leitura OBRIGATÓRIA antes de qualquer ação)

> Este arquivo é a fonte de verdade sobre **qual banco** e **qual Evolution API** este projeto usa.
> Errar o banco aqui já causou retrabalho real. Confira SEMPRE antes de rodar SQL ou deploy.

---

## 0. Onde se trabalha: banco LOCAL; a produção só recebe o lote do dia (desde 2026-10-04)

**Agente não desenvolve nem testa contra o banco oficial.** O banco da seção 1 é a produção e a fonte
de verdade da estrutura; o trabalho do dia a dia acontece numa cópia local, uma por cópia de trabalho.

| Situação | Banco | Como |
|---|---|---|
| Desenvolver ou testar uma tarefa | **local** | um Supabase local por cópia de trabalho (worktree) |
| Migration nova durante a tarefa | **local** | arquivo em `supabase/migrations/` + aplicar no banco local da cópia |
| Portão antes de o commit entrar na branch do dia | **local** | tipos, lint, migrations, estrutura do banco local, testes |
| Migration chegando à produção | **produção, uma vez por dia** | depois do push e do merge, por `db-migrate.yml` (dry-run + aprovação humana) |
| Diagnóstico | **produção, só leitura** | consulta `SELECT`; nunca escrita |
| Migration destrutiva, segredos, rotação de chaves | **só o Joaquim** | — |

Regras que decorrem disso:

1. **Git local, push quando o Joaquim pedir.** Commits entram numa branch local do dia
   (`dia/AAAA-MM-DD`); um PR por lote. Nenhum agente faz push, abre PR ou mergeia por conta própria.
<<<<<<< HEAD
2. **Ordem do lote na produção:** push → PR → 6 checks → merge → deploy do código (Vercel e edge
=======
2. **Ordem do lote na produção:** push → PR → 7 checks (desde W84, 15/10/2026 noite) → merge → deploy do código (Vercel e edge
>>>>>>> origin/main
   functions) → `db-migrate.yml` com `apply=false` → aprovação do Joaquim no environment
   `producao-ddl` → `apply=true`. É a mesma ordem da regra 6 da seção 1; o que muda é que acontece
   uma vez por lote, e quem dispara é a sessão do Claude Code que fez o push, nunca um agente executor.
3. **A exceção da regra 6 (DDL aditivo na produção antes do merge) deixa de valer para trabalho de
   agente.** Ela existia porque o `supabase-usage-guard` precisava do catálogo regenerado a partir do
   banco oficial; no fluxo local a estrutura nova é provada no banco local. Só o Joaquim pode
   autorizar um apply fora do lote.
4. **O app só fala com o banco local por desvio explícito:** `VITE_ZAPP_LOCAL_SUPABASE_URL` +
   `VITE_ZAPP_LOCAL_SUPABASE_ANON_KEY`, aceitos apenas fora de build de produção e apenas para
   `http://127.0.0.1` ou `http://localhost` (`src/config/supabase.ts`). Sem as duas variáveis, o
   servidor de desenvolvimento aponta para a **produção** — confira antes de testar tela.
5. **Testes E2E rodam contra o banco local da própria cópia de trabalho**, com os dados de exemplo
   locais. `e2e/fixtures/supabase-env.ts` já aceita `E2E_SUPABASE_URL_OVERRIDE` e
   `E2E_SUPABASE_PUBLISHABLE_KEY_OVERRIDE`. Specs que fixam o identificador do projeto oficial
   (`e2e/catalog.spec.ts`, `e2e/fixtures/talkx-demo.ts`, `e2e/fixtures/mapa-mocks.ts`) ainda não
   foram adaptados.
6. **Um banco local montado com estas migrations chama a produção se ninguém travar.** As migrations
   gravam a URL do banco oficial em 4 jobs do `pg_cron`, 3 funções e 2 segredos do cofre; com
   `pg_cron` e `pg_net` ativos, o banco local faz POST nas edge functions reais. Antes de aplicar
   migrations em qualquer Postgres local: (a) apontar o host do projeto oficial para `127.0.0.1` no
   `/etc/hosts` do contêiner e (b) `alter system set cron.launch_active_jobs = off`.
   `scripts/db-audit/replay-local.sh` já faz as duas coisas e aborta se alguma falhar.
7. **Estrutura local = estrutura da produção só depois da reconciliação.** Reaplicar as migrations
   do zero deixa 21 falhas esperadas (`scripts/db-audit/replay-known-failures.json`) e, sem ajuste,
   64 diferenças reais em relação a `supabase/schema-manifest.json` (52 funções, índices, políticas
   do Team Chat). O banco local só vale como portão quando a comparação com o manifesto dá zero.

Na máquina de desenvolvimento do Joaquim (WSL) existem ferramentas locais, **fora deste
repositório**, que implementam o acima: `zapp-db-local` (sobe o banco local da cópia, aplica
migrations, reconciliação e dados de exemplo, e compara com o manifesto), `zapp-db-guard` (recusa
qualquer comando, ambiente ou cópia que aponte para o banco oficial), `zapp-verify` (o portão) e
`zapp-db-ler` (leitura só-`SELECT` da produção). Em outra máquina, as regras valem do mesmo jeito;
as ferramentas é que precisam ser recriadas.

---

## 1. Banco de dados OFICIAL do projeto

| O que | Valor |
|---|---|
| Projeto Supabase | **`tnnnlkbymytvtqngbbqh`** (Supabase **Cloud**) |
| URL | `https://tnnnlkbymytvtqngbbqh.supabase.co` |
| Dashboard | https://supabase.com/dashboard/project/tnnnlkbymytvtqngbbqh |
| PostgreSQL | 17.6 |
| MCP para SQL | **`SUPABASE - ZAPP WEB V2 - MCP`** (`db_query` via `mcp_exec`, service_role; multi-statement = 1 transação; timeout 120s) |

### ⚠️ Bancos que NÃO são deste projeto (não escrever neles)

- **`uqysyzndkfiwfztbqvsl`** — MCP "ZAPP WEB - LOVABLE" antigo. **NÃO é o banco atual.**
- **`vpkmqeumtxhrwgawxdrl`** — MCP "MCP - SUPABASE LOVABLE CLOUD - ZAPP WEB V2" (origem Lovable, `src_query` read-only). Nome quase idêntico ao MCP oficial da seção 1 — conferir sempre qual dos dois foi carregado antes de rodar SQL.
- **Supabase self-hosted da VPS AtomicaBR** — outros sistemas; o ZAPP não roda nele.
- `pgxfvjmuubtbowutlide` (Gestão de Clientes/CRM) e `doufsxqlfjyuvxuezpln` (Catálogo de Produtos) — bancos **externos, somente leitura** consumidos pelo front/edges. Nunca aplicar migration neles a partir deste repo.

### Regras de migration (self-explicativas, já validadas)

1. `supabase_apply_migration` **está bugado** (coluna `executed_at` inexistente). Procedimento: DDL via `db_query` + `INSERT INTO supabase_migrations.schema_migrations(version,name,statements)` manual. Para apply em produção com dry-run + confirmação de hash SHA-256 (**preferível** a fazer manual pelo MCP), existe `.github/workflows/db-migrate.yml` (`workflow_dispatch` na `main`, `apply=false` primeiro para o dry-run, depois `apply=true` com `confirm_runtime_sha256` do dry-run anterior). Desde 2026-09-25 (PR #695) ele aceita **qualquer** migration: quando a version não tem contrato runtime dedicado no workflow, cai no contrato genérico (`scripts/db-audit/generic-migration-runtime.sql`), que não afirma nada sobre a semântica do alvo mas prova que o schema `public` não mudou entre o dry-run e o apply. Antes disso o fallback rejeitava toda migration nova, e foi por isso que o DDL passou a ir por MCP — origem dos drifts de setembro/2026. O job exige aprovação humana no environment `producao-ddl` (PR #687). Se outra sessão aplicar DDL entre o dry-run e o apply, o apply falha fechado: repetir o dry-run e usar o hash novo, nunca relaxar a comparação.
2. Antes de registrar: `SELECT max(version)` e usar versão estritamente maior; `INSERT ... ON CONFLICT DO NOTHING` com `RETURNING`/SELECT de conferência (DO NOTHING já mascarou colisão duas vezes em 2026-09-16). `scripts/db-audit/register-migration.mjs <arquivo.sql> [--apply]` automatiza esse ritual — gera o bloco SQL pronto (dry-run) ou aplica e aborta sozinho se `RETURNING` vier vazio.
3. Toda mudança de DDL = arquivo em `supabase/migrations/` + registro no banco + `supabase/schema-catalog.json` atualizado + `scripts/db-audit/known-violations.json` se o guard mudar.
4. Validação de fechamento: `node scripts/db-audit/supabase-usage-guard.mjs` exit 0 (`novas: 0`) + paridade arquivos↔registros (count + md5 dos prefixos).
5. `CREATE INDEX CONCURRENTLY` falha (gateway envolve em transação) — usar `CREATE INDEX` simples (tabelas são pequenas).
6. **Ordem obrigatória: arquivo → PR → merge em `main` → deploy → apply. Nunca DDL a partir de branch paralelo.**
   _(Desde 2026-10-04 a exceção abaixo, de DDL aditivo antes do merge, não vale mais para trabalho de
   agente: a estrutura nova é provada no banco local — ver seção 0, regra 3.)_
   Só aplique DDL em produção **depois** do merge em `main` e do deploy do código que
   depende dele. Única exceção: DDL **aditivo e compatível com o código atual de `main`**
   (tabela/função/coluna nullable/índice novos, que nada em produção usa ainda) pode ser
   aplicado antes do merge, e só porque o `supabase-usage-guard` precisa do catálogo
   regenerado a partir do banco para o PR passar — o PR precisa estar verde e ser mergeado
   no mesmo turno. `REVOKE`, `DROP`, rename ou mudança de contrato de função usada pelo
   front/edges: **nunca** antes do deploy do código correspondente. Aplicar de um branch que fica aberto foi a
   causa dos dois drifts de setembro/2026 (2026-09-02: 2 migrations; 2026-09-04: 5 migrations
   dos PRs #213/#218) — o segundo quebrou o lockout de login em produção porque o `REVOKE`
   entrou no banco antes do código que o acompanhava. Se o PR não vai mergear agora, o DDL
   espera. Validação local antes do push: `DESTINO_URL=postgres://x PSQL_BIN=<shim que
   imprime o ledger> node scripts/db-audit/check-migration-drift.mjs` (o ledger sai de
   `SELECT json_build_object('version',version,'name',name,'statements',statements)::text
   FROM supabase_migrations.schema_migrations`).
7. Ao registrar no ledger, `statements` é o SQL **real e completo**, um statement por elemento,
   sem `;` final e sem comentários — nunca resumo em prosa ("... (add guard)"). Resumo obriga
   exceção `pinned-replay` em `migration-evidence.json` para sempre.
8. `supabase/migrations/_foreign/` e `_superseded/` são arquivo morto (cada um com seu README) —
   **nunca** contar com `ls supabase/migrations/` sem filtrar `*.sql`, senão a paridade
   arquivos↔ledger dá falso positivo (aconteceu na auditoria de 2026-09-16).
9. Antes de propor um novo guard/script de CI, conferir se `.github/workflows/db-guard.yml`
   (por-PR) ou `db-live-guard.yml` (push em `main` **e agendado**) já cobre: este último já
   compara migrations com o ledger, regenera catálogo e manifesto contra o commitado, e
   verifica frescor de `types.ts` — reconstruir isso do zero é retrabalho.

---

## 2. Evolution GO (WhatsApp) — Hostinger

| O que | Valor |
|---|---|
| Flavor | **Evolution GO** (`evoapicloud/evolution-go`) — `EVOLUTION_API_FLAVOR=go` |
| URL pública | `https://evolution-go-rxj2.srv1481814.hstgr.cloud` |
| Hospedagem | VPS **Hostinger** `srv1481814.hstgr.cloud` → Gerenciador Docker, projeto **`evolution-go-rxj2`** |
| Containers | `evolution-go-rxj2-api-1` (porta host **32783** → 4000), `evolution-go-rxj2-postgres-1`, `evolution-go-rxj2-pg-backup-1` |
| Instância padrão | `PRINCIPAL` (`EVOLUTION_INSTANCE_NAME`) |
| Auth | `EVOLUTION_API_KEY` (global, endpoints admin `/instance/*`) e `EVOLUTION_INSTANCE_TOKEN` (endpoints por instância `/send/*`, `/message/*`) — secrets nas Edge Functions, nunca no front |
| Tradução de rotas | `supabase/functions/_shared/evolution-go-routes.ts` (GO ↔ v2 legada) |
| Gestão da VPS | MCP **`HOSTINGER`** (VPS/Docker). **NÃO** é a VPS AtomicaBR/Portainer — Portainer não enxerga estes containers. |

O Postgres do `evolution-go-rxj2` é interno da Evolution GO (estado de sessões WhatsApp). **Não confundir com o banco do projeto** (seção 1) e não aplicar migrations do repo nele.

### Runbook: QR Code não aparece / trava no spinner (sessão órfã na GO)

Sintoma: dialog "Escanear QR Code" fica só com o loader girando; a conexão nunca pareia.
Causa comum: a instância na Evolution GO tem **JID persistido mas está deslogada**
(`status` → `LoggedIn:false`/`Connected:false` com `jid` presente). Nesse estado o
`/instance/connect` reusa a sessão salva e **não emite QR novo**; `/instance/qr` volta
vazio. Diagnóstico rápido (edge `evolution-api`): `connect` responde `success` com `jid`
mas sem `qrcode`; `disconnect` (logout GO) → 400; `restart-instance` (reconnect GO) → 500
`no active session found`.

Diagnóstico ao vivo (2026-09-27, via `list-instances`): o registro da instância na GO vem
com `jid` preenchido, `connected:false` e **`disconnect_reason:"Reconnecting"`**. É a
assinatura exata: o device foi desvinculado no celular, mas o whatsmeow ainda tem
`Store.ID` setado e fica em loop tentando retomar a sessão salva — `Connect()` com
`Store.ID != nil` **não abre o canal de QR**. Por isso `/instance/qr` volta vazio e
`logout`/`reconnect` respondem 400/500 (`no active session found`): `Logout()` precisa de
conexão ativa para mandar o IQ ao WhatsApp.

Desde o fix de 2026-09-27 a edge `connect` resolve isso sozinha, em três camadas:
1. poll do `/instance/qr` (3× / 1,5s), porque o QR na GO é assíncrono;
2. sem QR + não logado + registro na GO com `jid` → **recria a instância na GO**
   (`DELETE /instance/delete/{id}` + `POST /instance/create` com o **mesmo**
   `EVOLUTION_INSTANCE_TOKEN` e o mesmo nome `PRINCIPAL`), o que zera o device store;
   em seguida reconecta e faz novo poll do QR, devolvendo `recovered:true`;
3. se ainda assim não sair QR, devolve `error:true`/409 em vez de `qrcode:undefined` —
   o front mostra erro com "Gerar novo código" (nada de spinner infinito).

`whatsapp_connections` **não** é tocado nesse fluxo (só o estado interno da GO), e o token
não muda — então nenhum secret precisa ser regerado. Não há mais passo manual no Postgres
da GO: o MCP `HOSTINGER` não expõe docker-exec e o Portainer não enxerga esses containers,
então esse caminho nunca foi executável por agente de qualquer forma.

---

## 3. Repo e escrita

- Repo: `adm01-debug/Zapp_Web_V2` (nome real no GitHub; a API aceita `zapp-web-v2` por case-insensitive, mas referências novas usam a grafia canônica), branch `main`, público. Deploy do front: Vercel; edges: Supabase Cloud.
- **Escrita no GitHub: somente MCP `GITHUB - MCP - FOREVER`** (`github_push_files`). O MCP padrão do GitHub retorna 403 em write.
- Diff mínimo, causa raiz. `github_push_files` sobrescreve o arquivo — mandar conteúdo integral com apenas a mudança semântica.
- Pode haver sessão paralela commitando no mesmo branch/banco: re-sync antes de editar, conferir `max(version)` antes de registrar migration, `uniq -d` nos prefixos após push.
- Branch mergeado = deletado no mesmo turno em que o merge é confirmado (local com `git branch -d`, remoto se ainda existir). Nunca trabalhar em worktree sob `/tmp` — `git worktree prune` não é automático e acumula silenciosamente (22 worktrees `prunable` encontrados na auditoria de 2026-09-16, todos de branches já mergeadas ou abandonadas).

---

*Atualizado em 2026-10-01. Se algo aqui divergir do banco/infra real, corrija ESTE arquivo no mesmo commit do fix.*

## Auditoria e plano de correções (2026-09-16)

<<<<<<< HEAD
**Plano vigente:** `docs/audits/PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01.md` (auditoria exaustiva dos 16 arquivos de `.github/workflows/` (+3 workflows dinâmicos) + meta CI score 10/10; supercede PLANO_MELHORIAS_50_ETAPAS_2026-09-20.md).
=======
**Plano vigente:** `docs/audits/PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-14.md` (auditoria exaustiva dos 19 arquivos de `.github/workflows/` (+3 workflows dinâmicos) + meta CI score 10/10; supercede PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01.md).
>>>>>>> origin/main
Auditoria exaustiva local↔GitHub↔banco em `docs/audits/PLANO_CORRECOES_50_ETAPAS_2026-09-16.md`.
Estado dos achados após re-auditoria de 2026-09-17:
- `messages` >75% dead tuples — **RESOLVIDO**: autovacuum executou em 2026-09-16 18:37; em
  2026-09-17 a tabela estava com 4,2% de dead tuples (1.557/35.900). Lembrete permanece válido:
  `VACUUM` manual não roda pelo MCP (`VACUUM cannot run inside a transaction block`); se voltar a
  acumular, usar `psql` direto ou o SQL Editor do dashboard.
- Branch protection sem `Contrato DB vivo` — **NÃO É BUG, é design**: `db-live-guard.yml`
  deliberadamente não tem trigger de `pull_request` (não expor `DESTINO_URL` a código de PR — ver
  cabeçalho do workflow), logo o check nunca reportaria no SHA de PR e torná-lo required
  congelaria todos os merges. O contrato vivo roda pós-merge (push na `main`), agendado (segunda
  06:00 UTC) e via `workflow_dispatch`; os required checks de PR seguem sendo os offline.
  Complemento E43 verificado em 2026-09-17: force-push e delеção da `main` bloqueados, strict
  mode ligado.

  **Correção de 2026-09-25:** a linha original afirmava "review obrigatório". A API não retorna
  `required_pull_request_reviews` para a `main` e `list_rulesets` volta vazio — **não há** revisão
  obrigatória, e o `.github/CODEOWNERS` é decorativo sem a regra ligada. Isso é deliberado: com
  vários agentes abrindo PR e usando auto-merge, exigir aprovação humana pararia o fluxo inteiro.
  `required_conversation_resolution` segue desligado pelo mesmo motivo (bots de review deixam
  threads abertas). O perímetro real da `main` hoje é: `enforce_admins`, sem force-push, sem
<<<<<<< HEAD
  deleção, e os 6 required checks da seção abaixo — consolidado na tabela canônica "Perímetro do GitHub".
=======
  deleção, e os required checks da seção abaixo (6 até 15/10/2026 noite, 7 depois do W84) — consolidado na tabela canônica "Perímetro do GitHub".
>>>>>>> origin/main

  **Correção de 2026-09-25 (auditoria de 5 agentes, achado do agente de cruzamento de PRs) — HISTÓRICA,
  SUPERADA (b):**
  `required_status_checks.strict` estava **`false`** ao vivo naquele momento (confirmado via
  `github_get_branch_protection` em `main`), não `true` como as linhas acima e a seção "Fila de
  merge" abaixo afirmavam. Não determinado quando/por quem foi desligado — possivelmente mitigação
  manual do próprio ciclo de `BEHIND` descrito na seção "Fila de merge". Com `strict=false`, uma PR
  não é automaticamente marcada `BEHIND` só por `main` ter avançado; o `auto-update-pr-branch.yml`
  ainda existe e roda, mas o gatilho que o tornava necessário (toda PR reprovada por estar atrás)
  não se aplica mais do jeito descrito abaixo. Confirmar o estado ao vivo antes de assumir qualquer
  um dos dois lados.

  **Correção de 2026-09-27 — HISTÓRICA, SUPERADA (b):** `strict` regrediu para `true` entre 25/09 e 27/09 — causa não
  identificada (busca no repo confirma: nenhum workflow toca branch protection; foi uma sessão
  manual que chamou `github_update_branch_protection` sem preservar o campo). Descoberto ao
  tentar mergear PR #958: todos os 6 required checks verdes no HEAD SHA, mas o merge retornava
  405 "6 of 6 required status checks are expected". Restaurado para `false` com
  `github_update_branch_protection` (PUT completo; 6 contexts + `enforce_admins: true`
  preservados; merge bem-sucedido em seguida — naquele dia, sob a política então vigente; **hoje o
  correto é manter `true`**). **Sintoma inconfundível de `strict=true` (diagnóstico, não instrução de
  reversão):**
  merge retorna 405 "N of N expected" com CI totalmente verde — o diagnóstico correto é
  verificar `strict` ao vivo com `github_get_branch_protection`, não retentar o merge.

  **Correção de 2026-10-01 — HISTÓRICA, SUPERADA (b):** `strict` voltou a `true` pela terceira vez (sintoma idêntico ao de 27/09: PR #1375 com os 6 checks verdes e merge 405 "6 of 6 expected"; a `main` avançava a cada poucos minutos e a PR voltava a `BEHIND` antes de o CI de 6 min terminar). Restaurado para `false` com `github_update_required_status_checks` (PATCH só do campo — o PUT completo `github_update_branch_protection` devolveu 500 e não alterou nada). Autor da regressão **não identificável por API**: nenhum workflow nem script do repo toca branch protection (`grep` em `.github/`, `scripts/`), nada no `/workspace` da VPS, e conta do tipo `User` não tem audit log via API — o único registro é o **Security log** da conta (Settings → Security log, filtrar `protected_branch`), que só o Joaquim consegue abrir. Hipótese mais provável: alguma sessão fazendo PUT completo de proteção (todo PUT precisa mandar `strict` explicitamente) para mexer em outro campo. Antes de qualquer `github_update_branch_protection`, ler o estado com
  `github_get_branch_protection`. **A instrução de repetir `strict: false` está REVOGADA** (E15(b), 02/10): a
  política vigente é `strict=true`, é ela que o `settings-guard` restaura, e nenhum agente reintroduz `false`.

  **Correção estrutural posterior de 2026-10-01:** `required_status_checks.strict` voltou a ser **`true`** como
  política permanente. O repositório agora permite auto-merge e o workflow
  `auto-update-pr-branch.yml` voltou a executar em cada push na `main`: PRs com auto-merge que
  ficarem `BEHIND` são atualizadas e têm os checks obrigatórios reiniciados automaticamente. Isso
  preserva os seis checks contra a base mais recente sem depender de rebases manuais. A fila de
  merge nativa não foi adotada porque este repositório público pertence a uma conta pessoal; a
  disponibilidade documentada pelo GitHub exige repositório público de organização ou organização
  com GitHub Enterprise Cloud para repositórios privados.

<<<<<<< HEAD
## Perímetro do GitHub — estado canônico (2026-10-03)

**Regra:** qualquer mudança nos campos abaixo atualiza **esta tabela** e `scripts/ci/github-settings-baseline.json`
**no mesmo PR** — o `settings-guard` compara a realidade com o baseline e divergência é regressão. Fonte: API do
GitHub medida em 03/10/2026 (`docs/audits/e95-perimetro-github-2026-10-03.md`).

| Campo | Estado canônico | Verificado por |
|---|---|---|
| Branch protection — required checks | **6**: `🔍 Lint & TypeCheck` · `🧪 Unit Tests` · `🏗️ Build` · `🔒 Security Audit` · `Contrato DB offline` · `🎭 E2E Tests (Playwright)` | `settings-guard` ⚠ |
| Branch protection — `strict` | **`true`** (política vigente desde 01/10; a opção `strict=false` foi **revogada** em 02/10 — E15(b)) | `settings-guard` ⚠ |
| Branch protection — `enforce_admins` | `true` | `settings-guard` ⚠ |
| Branch protection — review obrigatório | nenhum (deliberado: vários agentes com auto-merge) | — |
| Merge | `allow_squash_merge=true` · `allow_merge_commit=false` · `allow_rebase_merge=false` · `allow_auto_merge=true` · `delete_branch_on_merge=true` | `settings-guard` |
| Squash | `squash_merge_commit_message=PR_BODY` · `squash_merge_commit_title=PR_TITLE` | `settings-guard` |
| Environments | **7**: `copilot` · `db-ledger-evidence` · `legacy-import-destrutivo` · `Preview` · `producao-ddl` · `producao-edge-functions` · `Production` (E94 apaga 3) | `settings-guard` |
| Secrets (escopos) | repo + `producao-ddl` · `producao-edge-functions` · `legacy-import-destrutivo` · `db-ledger-evidence` | `check-pr-workflow-secrets` |
| Actions — `allowed_actions` | `selected` | `settings-guard` |
| Actions — `sha_pinning_required` | `true` | `check-workflow-pins` |
=======
## Perímetro do GitHub — estado canônico (2026-10-15)

**Regra:** qualquer mudança nos campos abaixo atualiza **esta tabela** e `scripts/ci/github-settings-baseline.json`
**no mesmo PR** — o `settings-guard` compara a realidade com o baseline e divergência é regressão. Fonte: API do
GitHub medida em 15/10/2026 (W14/W15/W18 do plano 2026-10-14).

| Campo | Estado canônico | Verificado por |
|---|---|---|
| Branch protection — required checks | **7** (W84, 15/10/2026 noite): `🔍 Lint & TypeCheck` · `🧪 Unit Tests` · `🏗️ Build` · `🔒 Security Audit` · `Contrato DB offline` · `🎭 E2E Tests (Playwright)` · `CodeQL` (GitHub Advanced Security — "No new alerts in code changed by this pull request"; o job `🔬 CodeQL (javascript-typescript)` só prova que a análise rodou, não é este) | `settings-guard` ⚠ |
| Branch protection — `strict` | **`true`** (política vigente desde 01/10; a opção `strict=false` foi **revogada** em 02/10 — E15(b)) | `settings-guard` ⚠ |
| Branch protection — `enforce_admins` | `true` | `settings-guard` ⚠ |
| Branch protection — `required_linear_history` | `true` (W15, 2026-10-15: squash-only já é a política; fecha o gap de merge-commit acidental) | `settings-guard` ⚠ |
| Branch protection — `allow_force_pushes` | `false` | `settings-guard` ⚠ |
| Branch protection — review obrigatório | nenhum (deliberado: vários agentes com auto-merge) | — |
| Merge | `allow_squash_merge=true` · `allow_merge_commit=false` · `allow_rebase_merge=false` · `allow_auto_merge=true` · `delete_branch_on_merge=true` | `settings-guard` |
| Squash | `squash_merge_commit_message=PR_BODY` · `squash_merge_commit_title=PR_TITLE` | `settings-guard` |
| Workflow permissions | `default_workflow_permissions=read` (medido em 15/10 18:31; vale só para job sem bloco `permissions:`, e não há nenhum — contrato em `workflow-contracts.unit.mjs`) · `can_approve_pull_request_reviews=true` (não desligar — ver CLAUDE.md) | `settings-guard` |
| Environments | **9** no baseline: `banco-leitura` · `copilot` · `db-ledger-evidence` · `legacy-import-destrutivo` · `perimetro-leitura` · `Preview` · `producao-ddl` · `producao-edge-functions` · `Production` (E94 apaga 3), **+4 criados pela Vercel** (`Preview – *`/`Production – *`, reconhecidos pelo prefixo) = **13** na API | `settings-guard` |
| Secrets (escopos) | repo (14, medido em 15/10) + `perimetro-leitura` (`SETTINGS_GUARD_TOKEN`) · `producao-ddl` · `producao-edge-functions` · `banco-leitura` · `db-ledger-evidence`. Os workflows já declaram o environment de cada secret; mover os **valores** é do Joaquim (`docs/runbooks/migracao-segredos-environments.md`) | `check-pr-workflow-secrets` · `secrets-environments.unit.mjs` |
| Actions — `allowed_actions` | `selected` | `settings-guard` |
| Actions — `selected_actions_patterns` | 15 padrões (ver `scripts/ci/allowed-actions.json` e baseline) | `settings-guard` |
| Actions — `sha_pinning_required` | `true` | `check-workflow-pins` |
| Rulesets | `0` (merge queue indisponível em conta `User` — ver CLAUDE.md) | `settings-guard` |
| Security — `secret_scanning` | `enabled` | `settings-guard` |
| Security — `secret_scanning_push_protection` | `enabled` | `settings-guard` |
| Security — `secret_scanning_validity_checks` | `disabled` (W16 bloqueado: requer plano pago, API ignora PATCH) | — |
| Security — `secret_scanning_non_provider_patterns` | `disabled` (deliberado: requer plano pago — ver CLAUDE.md) | — |
>>>>>>> origin/main
| GitHub Apps | **não auditado** — o token da sessão não lista instalações (E89 decide) | — |

⚠ Os campos de branch protection são lidos com o `GITHUB_TOKEN` de workflow, que **não** tem o escopo
`administration`: a API responde **403** e o guard marca o campo como **"NÃO VERIFICÁVEL"** — não como regressão.
**403 administrativo é limite de evidência**, nunca confirmação de configuração errada.

<<<<<<< HEAD
## Auditoria de workflows (2026-09-25) — estado dos guardas

Auditoria dos 16 workflows + 3 dinâmicos (19 total), da branch protection, dos secrets e dos environments. O que passou a
valer (confira antes de propor mudança de CI, para não refazer o que já existe):

**Correção de 2026-09-26 (auditoria exaustiva de GitHub Actions) — retificada em 05/10/2026:** são **16**
arquivos em `.github/workflows/` (`auto-update-pr-branch.yml`, `branch-hygiene-audit.yml`, `ci.yml`,
`codeql.yml`, `crm-sync-worker.yml`, `db-guard.yml`, `db-live-guard.yml`, `db-migrate.yml`,
`deploy-functions.yml`, `e2e-logado.yml`, `e2e-talkx.yml`, `settings-guard.yml`, `supabase-sync.yml`,
`talkx-status-regen.yml`, `targeted-ledger-evidence.yml`, `types-sync.yml`), mais 3 workflows dinâmicos
que não têm arquivo próprio no repo (Dependabot Updates, Dependency Graph, Copilot reviewer) — **19 no
total**. A fonte canônica do inventário é o **gerado** `docs/ci/README.md`
(`scripts/ci/render-workflow-docs.mjs --check`), não esta lista manual. Plano completo em
`docs/audits/PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01.md`.
=======
## CI sem desperdício (2026-10-15) — regras protegidas por contrato

Fonte: `docs/ci/ARQUITETURA_SEM_DESPERDICIO.md`. Contrato: `scripts/ci/arquitetura-sem-desperdicio.unit.mjs`
(roda no check obrigatório `🔍 Lint & TypeCheck`; regressão deixa a CI vermelha). Medido antes: 100 runs de CI em
~36 h, 8 de 9 pushes na `main` refazendo árvore já aprovada, 26 min de CI por merge (14 min só para rodar a suíte de
novo pela cobertura).

- **R1 — fila serial.** `auto-update-pr-branch.yml` atualiza **uma** PR por vez (`scripts/ci/fila-merge.mjs`): com
  uma PR em voo, ninguém mais é atualizado; sem PR em voo, vai a próxima por ordem de auto-merge (FIFO). PR com
  check obrigatório vermelho sai da fila até ser corrigida. **Não volte a atualizar todas as PRs BEHIND de uma vez.**
- **R2 — reuso de árvore.** No push na `main`, `ci.yml` e `db-guard.yml` dispensam os jobs quando a árvore é a mesma
  do head da PR e o último run da PR foi todo verde (`scripts/ci/reuso-arvore.mjs`; erro de API = roda tudo).
  Job novo nesses workflows precisa de `needs: reuso` e do `if:` com `needs.reuso.outputs.reusar != 'true'`.
- **R3 — a suíte de unidade roda uma vez.** 3 shards com cobertura em blob (`VITEST_SHARD_SEM_PISO=1`); o agregador
  `🧪 Unit Tests` junta e aplica o piso **na PR**. Não reintroduza `test:coverage` no CI.
- **R4 — nada espera o que não consome.** `Build`, `E2E` e `Security` não dependem dos testes.
- **R5 — cancelado não é vermelho.** Agregadores usam `!cancelled()`, nunca `always()`.
- **Relatório de E2E logado nunca sobe com credencial.** Em 15/10 o e-mail e a senha do usuário E2E estavam
  em 4 artifacts públicos (passo `Fill` dentro do ZIP embutido no `index.html` e nos traces); o redator só
  tratava texto solto. `scripts/ci/redigir-relatorio.mjs` agora abre ZIP embutido e aninhado e reprova o
  upload se sobrar ocorrência. Os 4 artifacts foram apagados; trocar `E2E_TEST_PASSWORD` é do Joaquim.
- **R6 — agente empurra lote validado.** Valide localmente (testes, lint, `actionlint`) e faça um push por lote:
  cada push reinicia ~10 jobs, e 68 heads numa só branch em 36 h geraram 32 runs cancelados.

## Auditoria de workflows (2026-09-25) — estado dos guardas

Auditoria dos 18 workflows + 3 dinâmicos (21 total), da branch protection, dos secrets e dos environments. O que passou a
valer (confira antes de propor mudança de CI, para não refazer o que já existe):

**Correção de 2026-09-26 (auditoria exaustiva de GitHub Actions) — retificada em 15/10/2026:** são **17**
arquivos em `.github/workflows/` (`auto-update-pr-branch.yml`, `branch-hygiene-audit.yml`, `ci.yml`,
`codeql.yml`, `crm-sync-worker.yml`, `db-guard.yml`, `db-live-guard.yml`,
`db-migrate.yml`, `deploy-functions.yml`, `e2e-logado.yml`, `e2e-talkx.yml`, `notifica-falha-main.yml`,
`scorecard.yml`, `settings-guard.yml`, `talkx-status-regen.yml`,
`targeted-ledger-evidence.yml`, `types-sync.yml`), mais 3 workflows dinâmicos
que não têm arquivo próprio no repo (Dependabot Updates, Dependency Graph, Copilot reviewer) — **20 ao
todo**. Em 15/10/2026 saíram `supabase-sync.yml` (desarmado, 0 runs em 30 dias) e
`cleanup-artifacts.yml` (0 runs; a retenção de 14 dias do repo já expira os artifacts sozinha).
A fonte canônica do inventário é o **gerado** `docs/ci/README.md`
(`scripts/ci/render-workflow-docs.mjs --check`), não esta lista manual. Plano completo em
`docs/audits/PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-14.md`.
>>>>>>> origin/main

**Required checks da `main`** (7 desde W84, 15/10/2026 noite; `strict` está `true` ao vivo — ver correção de 01/10 acima): `🔍 Lint & TypeCheck`, `🧪 Unit Tests`,
`🏗️ Build`, `🔒 Security Audit`, `Contrato DB offline`,
`🎭 E2E Tests (Playwright)` — este último passou a ser obrigatório em 25/09; antes rodava em PR
sem bloquear merge — e `CodeQL` (GitHub Advanced Security; W84 removeu o `paths-ignore` que travaria
para sempre PR só de docs/migration). `🔬 CodeQL (javascript-typescript)` (o job, diferente do check
acima) roda em CI mas **não** é required check (só prova que a análise rodou, não bloqueia merge).

**Environments com gate de aprovação** (branch policy restrita a branches protegidas) — os quatro já
criados no repo; os dois primeiros passam a ser exigidos pelos workflows quando a PR #687 mergear:
`producao-edge-functions` (deploy-functions.yml), `producao-ddl` (db-migrate.yml),
<<<<<<< HEAD
`legacy-import-destrutivo` (supabase-sync.yml) e `db-ledger-evidence` (que existia só com `branch_policy`).
=======
`legacy-import-destrutivo` (era do `supabase-sync.yml`, removido em 15/10/2026 — o environment ficou sem
workflow e apagá-lo é decisão do Joaquim) e `db-ledger-evidence` (que existia só com `branch_policy`).
>>>>>>> origin/main
**`required_reviewers` é campo administrativo:** com o `GITHUB_TOKEN` de workflow a API devolve **403** e o
guard marca "NÃO VERIFICÁVEL" (`docs/audits/e95-perimetro-github-2026-10-03.md`) — não presuma aprovação que
não foi medida; a medição de 03/10 registrou `producao-edge-functions` **sem** revisor obrigatório.
Disparar qualquer um desses workflows pausa em `Waiting` no environment configurado.

**`supabase-sync.yml` foi removido em 15/10/2026.** Estava desarmado desde 25/09 (exigia aprovação
no environment e o secret `LEGACY_IMPORT_UNLOCK`, que nunca existiu) e não teve nenhum run em 30 dias.
Importava um snapshot legado e defasado (`supabase-export/`) por cima do banco oficial — não recrie
esse caminho. Se um import legado for necessário um dia, regerar o export a partir do banco oficial e
escrever um fluxo novo com o perímetro atual (`db-migrate.yml` é a referência).

**CodeQL analisa os próprios workflows** (job `analyze-actions`, linguagem `actions`, check
`🔬 CodeQL (actions)`). Deliberadamente um job separado: matrixar o job `analyze` renomearia o
check required e travaria todos os merges.

**`db-live-guard` deixou de falhar em silêncio.** Como ele não roda em PR (por design), o vermelho
na `main` só aparecia para quem abrisse a aba Actions — foi assim que os drifts de 25/09 passaram.
Agora abre, ou comenta em, uma issue única com label `db-live-guard`. **Complemento de 25/09:** o job
liga `PSQL_CONNECT_RETRIES=2` — sem isso um timeout do pooler abria alerta de "contrato quebrado"
que não era verdade (run 36135041890 morreu em `timeout expired` antes de consultar qualquer coisa).
O retry vive em `withPsqlEnvironment` e é **desligado por padrão**: só cobre falha de transporte (o
comando não chegou ao servidor), nunca erro de SQL, de autenticação ou drift, e quem escreve
(`register-migration --apply`) não liga.

**Retry de conexão mora em UM lugar só: o transporte.** O PR #704 (sessão paralela) adicionou um
segundo retry dentro de `queryLedger()` em `check-migration-drift.mjs`, no mesmo dia em que o #707
adicionou o do transporte. Como `queryLedger()` chama `withPsqlEnvironment`, os dois empilhados
viram produto, não soma: 3 × 3 = 9 execuções de psql e ~47s de espera acumulada. Por isso o job do
`db-live-guard` passa `LEDGER_RETRY_DELAYS_MS: ""`, que desliga a camada de dentro — a de fora
cobre todos os passos (ledger, catálogo, manifesto, paridade tripla, runtime config), não só o
ledger. As duas regex ficam em sincronia deliberada: ao mexer numa, replique na outra. Cuidado ao
mexer no parsing de `LEDGER_RETRY_DELAYS_MS`: `Number("")` é `0`, não `NaN`, então entradas vazias
precisam ser descartadas **antes** do `Number()`, senão "vazio" vira um retry imediato em vez de
nenhum.

**Agendamentos sem colisão:** types-sync `49 5 * * 1` (semanal), db-live-guard `13 6 * * *` (**diário**;
não depende do types-sync para rodar), branch-hygiene `56 7 * * 1`, codeql `30 9 * * 1` e settings-guard
`15 */6 * * *`. Os dois primeiros da lista original rodavam ambos às 06:00 e disputavam o banco no mesmo minuto.

**Repo:** `sha_pinning_required` ligado no GitHub (além do `check-workflow-pins.mjs`).

**Fila de merge (merge queue) é IMPOSSÍVEL neste repo — não tente de novo.** Em 25/09, com `strict`
ligado (`false` na medição daquele dia; **a política vigente é `true`** — ver a tabela canônica do
perímetro do GitHub), e várias sessões mergeando, toda PR que não entra primeiro volta para `BEHIND`, o
`auto-update-pr-branch` recria o head e o CI (~6 min) recomeça; em 25/09 três PRs verdes ficaram
~40 min nesse ciclo. A fila do GitHub resolveria isso, e os gatilhos `merge_group` já foram
adicionados a `ci.yml`, `db-guard.yml` e `codeql.yml` (PR #712) — eles ficam lá, inertes e sem
custo, porque a fila em si **não pode ser ligada**: `POST /repos/.../rulesets` com
`{"type":"merge_queue"}` responde `422 Invalid rule 'merge_queue'` mesmo no payload mínimo.
Rulesets funcionam (um ruleset de teste com `deletion` foi criado e apagado com sucesso no mesmo
minuto); o que falta é a conta: `adm01-debug` é do tipo `User`, e merge queue é recurso exclusivo
de repositório de **organização**, independente do plano (a conta é `pro`). Só passa a existir se o
repo for transferido para uma org — decisão de negócio, não de CI.

**App "Supabase for GitHub" — DESLIGADO em 25/09, confirmado por teste real.** Apontava para o
banco oficial (`supabase/config.toml`: `project_id = "tnnnlkbymytvtqngbbqh"`) com "Automatic
branching" ligado e sem cobertura do Spend Cap (custo por PR que tocasse `supabase/`). Joaquim
desligou "Automatic branching" e "Deploy to production" no dashboard do Supabase
(Settings → Integrations → GitHub). **Confirmado pela API, não só pela tela**: o PR #703 (antes do
desligamento) tinha o check `Supabase Preview` vermelho; o PR #717 (mesma branch de origem, depois
do desligamento) **não tem esse check** — o app parou de reagir a PRs. Se precisar reativar o
preview um dia, aponte para um projeto Supabase separado, nunca para `tnnnlkbymytvtqngbbqh`.

Achado durante o fechamento deste item, e um erro meu no meio do caminho — registrado por
transparência, não escondido: `20260925170000` (reminders_pending) estava aplicada em produção com
a linha do ledger existindo mas `statements` NULL — corrigida com `UPDATE ... WHERE statements IS
NULL`, guardada por `RETURNING` não-vazio. Já `20260925133000` (dashboard_kpi) eu registrei por
engano: vi que a version não existia no ledger e inseri o conteúdo do arquivo, sem checar se a MESMA
função já estava registrada sob OUTRA version. Estava — `20260925132706`, reconciliada por outra
sessão momentos antes (PR #719) com conteúdo idêntico, e o PR #727 (mergeado durante esta mesma
sessão) já tinha apagado o arquivo `133000` do disco por ser duplicata. Meu INSERT recriou o
problema do lado do banco. Corrigido com `DELETE ... WHERE version = '20260925133000' AND
array_length(statements,1) = 3` (o formato exato do que eu tinha inserido), guardado por
`RETURNING` não-vazio — nada mais foi tocado. **Lição para quem for registrar uma migration
"ausente" no ledger: não basta checar se a VERSION existe — checar também se a MESMA função/tabela
já está registrada sob version diferente** (`SELECT version FROM supabase_migrations.schema_migrations,
LATERAL unnest(statements) s WHERE s LIKE '%nome_da_funcao%'` antes de inserir).

Os 7 versions com `statements` NULL encontrados na auditoria (`20260827140000`, `20260827150000`,
`20260901000002`, `20260901200001`, `20260906000001`, `20260925153000`, `20260925153100`) foram
corrigidos em sessão posterior de 25/09: cada arquivo já existia em `supabase/migrations/`, o
conteúdo aplicado em produção foi confirmado ao vivo (`pg_get_functiondef`, `pg_indexes`, grants,
existência de fila/coluna) antes de qualquer escrita, nenhum tocava função/tabela já registrada sob
outra version, e o `UPDATE ... WHERE statements IS NULL RETURNING` confirmou as 7 linhas gravadas
(`SELECT count(*) FILTER (WHERE statements IS NULL)` = 0 no ledger, 477 registros no total). Quem
encontrar `statements IS NULL` de novo: `SELECT version FROM supabase_migrations.schema_migrations
WHERE statements IS NULL` primeiro, confirmar o estado ao vivo do objeto antes de registrar, e
`scripts/db-audit/register-migration.mjs` (via `parseMigrationFile`/`buildInsertSql`) para gerar o
SQL exato do arquivo em vez de transcrever à mão.

**Sessões paralelas colidem de verdade — a regra 3 do fluxo Git existe por isso e não está sendo
seguida.** Em 25/09, em poucas horas: (a) duas sessões corrigiram o MESMO timeout de pooler em
camadas diferentes (#704 em `queryLedger()`, #707 em `withPsqlEnvironment`), as duas mergearam e as
tentativas viraram produto (3 × 3 = 9 execuções de psql) até o #716 consolidar; (b) o PR #703, de
sincronização de types, foi **fechado sem merge** por outra sessão enquanto esta o mergeava — o
conteúdo não entrou na `main`, o `types.ts` continuou sem `dashboard_hourly_volume` e o PR #700
seguiu travado até o types-sync ser redisparado e abrir o #717. Antes de abrir PR: liste as PRs
abertas e confira sobreposição de arquivos, como a regra 3 já manda. E **nunca feche PR de outra
sessão** sem antes confirmar que o conteúdo dela chegou na `main` — fechar não é neutro, é desfazer
trabalho alheio silenciosamente.

**NÃO desligue `can_approve_pull_request_reviews`.** O nome da API engana: esse toggle é a opção
"Allow GitHub Actions to create **and** approve pull requests" — ele governa a criação de PR por
Actions, não só a aprovação. Desliguei em 25/09 achando que fechava só o caminho de auto-aprovação;
o types-sync quebrou na hora, com `GitHub Actions is not permitted to create or approve pull
requests` no passo "Abrir ou atualizar PR de sincronizacao` (run 36133450406). Revertido para
ligado no mesmo dia. O ganho de segurança seria nulo de qualquer forma: sem
`required_pull_request_reviews` na `main`, não há aprovação para um workflow contornar.

**`types-sync`:** o PR de sincronização nasce com `GITHUB_TOKEN` porque `TYPES_SYNC_PR_TOKEN` não
existe, e pela política anti-loop do GitHub os checks do Actions nascem em `action_required` — o PR
não ficava verde sozinho (o rollup engana: parece verde contando só apps de terceiros). **Resolvido
em 2026-09-25 (PR #696):** o passo "Destravar os checks do PR de sincronizacao" aprova esses runs
com `actions:write`. Provado no run 36134562996 — CI, DB Guard e CodeQL do PR #668 passaram de
`action_required` para `run_attempt` 2 sem ninguém tocar e fecharam verdes. **O `TYPES_SYNC_PR_TOKEN`
deixou de ser necessário: não crie o secret.** Se o Job Summary algum dia listar runs "recusados
pelo GITHUB_TOKEN", é regressão de permissão — investigar, não contornar com PAT.

**Não mexer nestes, que parecem bugs e não são:**
- ~~`talkx.spec.ts` fora do CI~~ **Correção de 2026-09-28:** `talkx.spec.ts` roda nos 3 projetos
  de browser (`chromium`, `firefox`, `webkit`) incluindo `chromium-authenticated`. O spec foi
  habilitado depois de semear a conexão E2E (`e2e0e2e0-0000-4000-a000-e2e000000001`, status
  `connected`) e o segmento E2E (`621521f3-e9c9-49c2-834e-cea07545d476`) em produção — sem esses
  fixtures o 7º spec falha porque `useCampaignEditor` filtra `.eq('status','connected')` e o
  único connection real estava `disconnected`. **Não remover os fixtures do banco.**
  **Correção de 2026-09-26:** `conversation.spec.ts`/`messaging.spec.ts` NÃO estão mais
  nesta lista — havia um contato fixo já seedado em produção desde 24/09
  (`04dff4dc-c6b1-4283-ac22-bd8639804759`, "[E2E] Contato de teste - nao apagar", atribuído ao
  usuário de teste) que ninguém tinha ligado ao código; os dois specs tinham `test.skip` e
  seletores que nunca bateram com a UI real (`data-testid="message-input"`/`"message-bubble"`
  não existem no código; o fluxo de "resolver" real é `ChatPanelHeader` → "Mais ações" → "Marcar
  como resolvido" → `CloseConversationDialog`, não um botão simples). Reescritos e habilitados no
  `e2e-logado.yml` (ver `e2e/README.md` e `e2e/fixtures/e2e-contact.ts`).
- `vars.CRM_SYNC_WORKER_ENABLED` no crm-sync-worker: o schedule está comentado e a condição é
  preparação deliberada para a reativação, não código morto. **E nenhum `pg_cron` drena o
  `crm_sync_outbox`** (W93, medido em 15/10: 474 pending desde 26/09, 0 concluídos, as 7 tentativas
  falharam com `CRM_NOT_SYNCED`). Religar sem entender esse erro manda a fila para `dead_letter`;
  roteiro em `docs/runbooks/CRM_INTEGRATION_ROLLOUT.md`.
- `secret_scanning_non_provider_patterns` desligado: a API aceita o PATCH e ignora — exige GitHub
  Secret Protection (pago). Enquanto estiver off, um vazamento acidental da `DESTINO_URL` (que não
  casa com padrão de provider) não dispara alerta neste repo público.

## Incidente de 2026-09-26 — DDL do E40 direto no banco, sem PR (issue #724)

Às 11:38 outra sessão aplicou a mudança do E40 (decisão de Joaquim: `scheduled_report_configs`
vira owner-only) direto em produção via MCP, sem passar pelo fluxo arquivo→PR→merge da seção 3 —
nenhum arquivo em `supabase/migrations/`. Isso é exatamente o padrão dos drifts de setembro que a
seção 1/regra 6 já documenta, e voltou a acontecer apesar do aviso. `db-live-guard` pegou (version
`20260926113806` "DDL fora do Git"), reconciliado na PR #824 com o SQL exato lido do ledger — sem
aplicar nada novo, só documentando o que já estava em produção.

**Efeito cascata que isso disparou** (nenhum sozinho seria óbvio, juntos formam uma cadeia de 4 PRs
numa hora): (1) reconciliar o arquivo do E40 (#824) não bastou — o `types-sync` automático (#823)
ainda precisava rodar e mergear para o catálogo/`types.ts`/manifesto pegarem as novas policies,
porque o DDL aplicado fora do fluxo nunca passou pelo passo que regenera esses artefatos; (2) uma
auditoria de segurança (5 agentes, a pedido do Joaquim) sobre a migration reconciliada achou que a
policy de INSERT só validava `is_admin_or_supervisor()`, sem restringir `created_by` — um
supervisor podia plantar um registro "possuído" por outra pessoa (corrigido em #833); (3) o
`db-live-guard` disparado após o merge de #833 falhou de novo, mas por causa **não relacionada**:
3 exceções `pinned-replay` antigas (`20260904320000`, `20260904370000`, `20260909130000`) ficaram
obsoletas porque uma sessão paralela corrigiu essas linhas do ledger (que só tinham resumo em
prosa) para conter o SQL completo — coincidência de timing com sessões mergeando em paralelo,
removidas em #842.

**Lição:** um DDL fora do fluxo nunca é "só aquele objeto" — quebra o catálogo até o próximo
`types-sync`, e qualquer lacuna de segurança na migration reconciliada só aparece se alguém
auditar de propósito (a auditoria de 5 agentes achou o INSERT; um reconciliamento só de "faz o
guard passar" não teria achado). Se você é a sessão que vai aplicar DDL: pare, abra o arquivo,
espere o PR mergear — a regra 6 da seção 1 existe por isto, escrita depois dos drifts de
02/09 e 04/09, e ainda assim isso se repetiu em 26/09.

## Lição de UI (2026-09-25) — fundo de painel preto sem escopo de tema

PRs #755 → #771 → #774: pedido de fundo preto nos painéis do inbox (sidebar de conversas,
detalhes do contato, barra de chat) foi implementado com `bg-black` **fixo**, sem variante
`dark:`. Quebrou o light mode: contraste do texto principal caiu para 1.24:1 (mínimo WCAG AA é
4.5:1) e o modo alto-contraste claro chegou a 1:1 (texto preto sobre fundo preto, invisível).
Corrigido em #771 (`dark:bg-black`) e consolidado em #774 no token `--inbox-panel-bg` (definido
por tema em `src/styles/tokens.css`, classe Tailwind `bg-inbox-panel`) — usa-lo em vez de
`bg-black`/`dark:bg-black` literal sempre que escurecer um painel novo do inbox, para não repetir
o bug. Referência: `docs/audits/` não tem entrada dedicada; a auditoria completa (5 agentes,
cálculo de contraste WCAG) ficou só na sessão que corrigiu.

## Lição de UI (2026-10-02) — SalesView/Journey: renomear rótulo ≠ renomear id

SalesView/Journey (2026-10-02): os ids internos `orders`/`history` ficaram; só rótulo, conteúdo
e pasta mudaram. Quem for renomear id precisa de `TAB_REDIRECTS` em `useInboxUIState.ts`
(precedente `reminders → tasks`). Estatísticas do contato não têm série histórica — não
reintroduzir % de variação sem query real. Plano: `docs/design/PLANO_SALESVIEW_JOURNEY_50_ETAPAS_2026-10-02.md`.

## Decisões de 2026-09-26 — como DDL entra em produção, e por que merge ≠ deploy

**DDL em produção vai por MCP (`db_query`) + registro no ledger no mesmo turno, não pelo
`db-migrate.yml`.** O workflow existe, funciona e é mais seguro no papel (dry-run + hash), mas
pausa em `Waiting` no environment `producao-ddl` até alguém aprovar na aba Actions. Com várias
sessões trabalhando e o Joaquim fora do teclado, o DDL fica parado e o arquivo já mergeado passa a
ser drift — exatamente o que o guarda vivo acusa. Regra prática, nesta ordem:

1. arquivo em `supabase/migrations/` → PR → merge em `main` (regra 6 da seção 1 continua valendo);
2. `node scripts/db-audit/register-migration.mjs <arquivo.sql>` para gerar o SQL exato (nunca
   transcrever à mão — é isso que garante a regra 7 do `statements`);
3. o DDL e o `INSERT` no ledger na **mesma** chamada de `db_query` (1 transação), com
   `RETURNING` não-vazio como guarda;
4. fechar com `supabase-usage-guard.mjs` (`novas: 0`) e paridade arquivos↔ledger.

Aplicado assim hoje: `20260926120600` (`DROP INDEX idx_talkx_template_versions_template_version`,
índice duplicado da unique `(template_id, version_number)`; 0 linhas e 0 `idx_scan` na tabela
antes do drop). O arquivo estava em `main` desde a manhã sem nunca ter sido aplicado.

**Merge em `main` NÃO deploya edge function.** O front é Vercel e sobe sozinho; as edge functions
sobem **só** por `workflow_dispatch` do `deploy-functions.yml` (é deliberado — ver cabeçalho do
workflow), e o job ainda pausa em `Waiting` no environment `producao-edge-functions`. Ou seja:
uma correção de edge function mergeada continua **fora do ar** até alguém disparar o workflow E
aprovar. Quem mergear fix de edge function e disser "está em produção" sem esse par de passos está
reportando errado — aconteceu nesta sessão com o fix do `trash-thread` do Gmail (PR #840).

## Alocação de versão de migration (2026-09-28) — evita colisão entre sessões paralelas

Várias sessões `claude -p` aplicam DDL ao mesmo tempo; em 27/09 isso gerou 4 PRs concorrentes
(#1038, #1042, #1045, #1077) renomeando o mesmo arquivo para versões diferentes, cada uma colidindo
com outra migration real. Regras:

1. **Antes de criar arquivo ou aplicar DDL**, no mesmo turno: `SELECT max(version) FROM
   supabase_migrations.schema_migrations`, `ls supabase/migrations | tail` e busca de PRs abertas
   tocando `supabase/migrations/`. Versão nova = maior dos três + `10000`. Para reservar de forma atômica (sem colisão entre sessões), chame `SELECT supabase_migrations.reserve_migration_version('<sessao>', '<motivo>')` via `db_query`: ela pega o maior entre ledger e reservas, soma `10000`, grava a reserva e devolve a versão (confira ainda o `ls` e as PRs abertas, pois arquivos ainda sem ledger não entram no cálculo). Se existir PR aberta com o
   mesmo objetivo, pare e avise — não abra a segunda.
2. **O ledger ao vivo é a verdade.** Nunca renomeie um arquivo para outra versão "para resolver"
   colisão: se o slot está ocupado no ledger, o arquivo espera o SQL real dele e a versão que ele já
   tem no ledger; só o que nunca foi registrado pode ganhar versão nova.
3. **Rename = delete e create em commits separados.** O git detecta rename por similaridade e o guard
   "Rejeitar edicao de migration ja existente" (db-guard.yml) reprova o PR.
4. **Ledger só com comentário** (`ledger-only/comment-only`) não descreve o que rodou; confirme o
   estado real por `pg_get_functiondef`/`pg_indexes`/`pg_constraint` antes de citar a migration.

## graphify
This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.
- For codebase questions: `graphify query "<question>"` when graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code: `graphify update .` to keep graph current (AST-only, no API cost).

Instalação por clone (Linux, macOS ou WSL; precisa de `uv` ou `pipx`), depois do `bun install`: `bun run graph:setup`
(`scripts/graphify/setup.sh`). Instala `graphifyy[sql]` com versão fixada (o pacote oficial no
PyPI tem dois "y"; o comando é `graphify`), gera `.husky/post-commit` e `.husky/post-checkout`
(rebuild do grafo em background) e roda o primeiro `graphify update .`. `graphify-out/` (~50 MB)
e os dois hooks do husky ficam no `.gitignore`: cada clone gera os seus, porque os hooks gravam o
caminho do Python da máquina. Os hooks do Claude Code em `.claude/settings.json` chamam
`graphify hook-guard` pelo PATH e não fazem nada onde o graphify não estiver instalado.

## Frescura do Grafo
```sh
git rev-parse --short HEAD
grep "Built from commit" graphify-out/GRAPH_REPORT.md
```
Se divergirem, rode `graphify update .` localmente (fonte de verdade). O "Graph Sync — Dispatcher"
do N8N (id `67dWSoWEPUGTX5mA`) existe e está ativo, mas a cadência de 15min não se confirma na
prática (execução de 2026-09-15 12:00 falhou; nenhuma outra até 2026-09-17) — não depender dele
como única via de atualização.

## db-guard.yml — `docker-shim` e `SKIP_DOCKER_SHIM` (adicionado em E47, 2026-10-02)

E47 (PR #1538) consolidou os ~48 containers Docker por passo em um único `postgres:17-alpine`
como `services:` + script `scripts/db-audit/docker-shim` (instalado em `$HOME/.local/bin/docker`).

O shim intercepta os comandos Docker e os roteia para o container compartilhado.
Passos **incompatíveis** com o shim precisam de `SKIP_DOCKER_SHIM: "1"` no `env:` do step
(isso causa passthrough para o Docker real). Os 15 passos com essa exceção hoje são (W51, 2026-10-15):

1. `catalog-manifest.test.sh` — cria dois bancos (db_a, db_b) no mesmo container
2. `cron-secret-l5-contract.test.sh` — usa `docker exec createdb` e múltiplos bancos
3. `talkx-template-history-behavior.test.sh` — cria dois bancos no mesmo container
4. `talkx-transition-overload-postgrest.test.sh` — depende de container PostgREST separado
5. `talkx-engine-provider.test.sh` — depende de PostgREST + containers de rede
6. `message-delivery-phase1-behavior.test.sh` — cria dois bancos (db_a, db_b) no mesmo container
7. `psql-environment.integration.mjs` — conecta sem `-U` (usuário OS root); "role root does not exist" no serviço compartilhado
8. `network-policy-rpc.test.sh` — sobe 2 containers simultâneos com `CREATE ROLE` globais conflitantes
9. `runtime-config.test.sh` — `current_database()` deve devolver `'postgres'`; com o shim o banco isolado chama `shim_zapp-runtime-config-test-<PID>`, quebrando a asserção de identidade
10. `l11-departments-acl-escrita.test.sh` — sobe seu próprio container postgres e usa `docker exec createdb` para 4 bancos (antes, depois, mut_a, mut_b); o shim encerra com exit 1 em `exec createdb`
11. `ai-block03-vocabulary-contract.test.sh` — cria 3 containers (main, mut_a, mut_b), cada um executando `CREATE ROLE anon/authenticated/service_role`; roles globais colidem no cluster compartilhado
12. `talkx-settings-rls.test.sh` — sobe container próprio e cria roles globais (`anon`, `authenticated`, `service_role`) incompatíveis com o shim
13. `user-settings-sound-integrity-contract.test.sh` — sobe container próprio e cria roles globais incompatíveis com o shim
14. `pg-cron-escalonamento.test.sh` — cria container próprio e executa `CREATE ROLE anon/authenticated/service_role`; roles globais colidem no cluster compartilhado
15. `talkx-alerts-outcome-unknown-lote.test.sh` — cria container próprio e usa `docker logs` para readiness; sem o shim aplicaria as migrations ao serviço compartilhado, corrompendo o estado para steps seguintes

Ao adicionar novo passo em `db-guard.yml`, verificar se o script: usa múltiplos bancos num
container, depende de PostgREST, conecta sem `-U`, ou cria ROLEs globais conflitantes — se sim,
adicionar `SKIP_DOCKER_SHIM: "1"`. O shim suporta `docker logs` (fake readiness), `docker exec psql`
e `docker exec pg_isready` (W51); testes que só usam esses comandos são compatíveis.

## Talk X / Campanhas
Módulo em desenvolvimento ativo. **Plano vigente:** `docs/talkx/PLANO_TALKX_V4_200_ETAPAS_2026-10-01.md`
(200 etapas X001–X200). Os planos anteriores (`PLANO_IMPLEMENTACAO_TALKX_100.md`,
`PLANO_RECUPERACAO_100_ETAPAS_2026-09-11.md`, `PLANO_TALKX_V3_100_ETAPAS_2026-09-29.md` e
`PARIDADE.md`) estão marcados como SUBSTITUÍDO — não executar.
- Convenção V4: uma etapa = uma PR; branch `<agente>/<tipo>-talkx-x<NNN>-<slug>-<AAMMDD-HHMM>`; título de
  PR terminando em `(X<NNN>)`. Etapa do V3 em curso (PR aberta) termina pelo número V4 equivalente da tabela
  "V3 → V4" do plano.
- **NUNCA** imprimir tokens ou secrets no output.

## Contatos — critério de contato visível (2026-10-01, F5 / decisão D4)

- **Contato visível em Contatos** = `deleted_at IS NULL` + `is_lid_legacy = false` + `phone ~ '^[0-9]{10,15}$'`.
- `search_contacts(..., include_legacy boolean DEFAULT false)` e `contacts_count_by_type(include_legacy boolean DEFAULT false)` aplicam o critério quando `include_legacy` é falso (migration `20260930450000`).
- O front só envia `include_legacy: true` quando o toggle "Mostrar legados" está ligado (`localStorage` `contact-show-legacy`); `useContactsKpi(includeLegacy)` repete o filtro para KPI Total == aba "Todos".
- Mudar o critério = mudar os três juntos (migration + `CONTACT_VISIBLE_PHONE_PATTERN` em `src/hooks/crm/contactsAggregates.ts` + `scripts/db-audit/contacts-legacy-visibility.test.sh`).

## Issues de alerta — política de comentários excessivos de bot (2026-10-02, E51)

Issues com > 20 comentários de bot (ex.: `types-sync`, `db-live-guard`) acumulam ruído sem
valor — comentários individuais não podem ter labels removidas e a issue fica ilegível.
**Quando uma issue de alerta superar 20 comentários de bot: fechar a issue existente com
comentário-resumo e abrir uma nova limpa** (mesmo título + link para a anterior). O
`db-live-guard` já tem dedupe de 6 h (E44); o `types-sync` ganhará dedupe em E20.
Referência: issue #888 (`[types-sync]`, 89 comentários), fechada em 2026-10-01.
