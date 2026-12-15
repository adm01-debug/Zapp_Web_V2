# Auditoria do trabalho que existe só no disco — 18/12/2026

Objetivo do dono: nenhum trabalho de outro agente perdido, nem total nem parcial. Os laudos anteriores
(`docs/audits/LAUDO-BRANCHES-2026-11-17.md`, `docs/audits/PRS-FECHADAS-SEM-MERGE-2026-12-18.md`) cobrem
PRs e branches remotas. Esta rodada fecha as duas fontes que faltavam: **worktrees locais** e **branches
que existem só no clone local** (nunca empurradas), além dos **stashes**.

Medido contra `origin/main` em `8cbaf4ca006`.

## 1. O que foi resgatado (entra neste PR)

| Item | Onde estava | Prova de que não estava na main |
|---|---|---|
| 77 documentos: fechamentos de pendências, `_ESTADO_REAL` (registra `run_queue_rebalance` como RESOLVIDO com a prova de produção de 12/12: 288 sucessos, 0 falhas em 24 h), auditoria `_AUDITORIA-495-PRS-FECHADAS-2026-12-13`, `docs/auditoria/orfaos-2026-12-14/{itens.csv,RELATORIO.md}`, `docs/crm-integration/PEDIDO-SINGU-CT-111-112.md`, nota de dependência radix 224, veredito das tabelas sem consumidor | worktrees `lote1` e `lote2`, **não commitados**, na branch `main` (último commit `3acb553d7dd`) | linha adicionada a linha adicionada contra a versão de `origin/main` do mesmo arquivo; os 6 arquivos novos não existiam em `origin/main` |

Sem esse resgate o conteúdo se perderia na primeira limpeza de worktree (trabalho em `main` não pode ser
commitado — regra 1).

## 2. O que foi conferido e **não** é trabalho perdido

### 2.1 Branches remotas sem PR aberta (3)

| Branch | Conteúdo | Destino |
|---|---|---|
| `copilot/feat-zapp-notify-261214-1900` | edge `zapp-notify` (186 linhas) + 185 de teste + manifest + docs | PRs abertas **#4018** e **#4069** |
| arquivo `2026-12-15/zapp-integration-gateway/` (na branch de arquivamento) | `integration-auth.ts`, `integration-contract.ts`, `integration-keys.ts`, migration `20261216090000_integration_gateway_v1.sql` (956 linhas) | PR aberta **#4025** |
| arquivo `2026-12-15/zapp-zappsend/` | `tracked.diff` com 0 linha | nada a resgatar |

### 2.2 Branches que existem só no clone local

`4 534` branches sem equivalente em `origin`. Triagem por data: `244` com ponta a partir de 24/11/2026
(as demais são o acervo histórico de outubro/novembro, já coberto pelo laudo de 17/11). Dessas, `46` com
patch-id diferente dos 8 639 da `main`; para cada uma, arquivo novo **fora da main e fora das PRs abertas**
→ `6` candidatas, todas resolvidas:

| Branch | Arquivo "ausente" | Prova de destino |
|---|---|---|
| `claude/feat-ct086-lixeira-restaurar-contato-261213-0440`, `claude/feat-lixeira-contatos-261212-2303` | `ContactTrashDialog.tsx`, `useContactTrash.ts`, testes, migration `20261213120000_ct086_*` | entregue na main como `ContactsTrashDialog.tsx`, `src/hooks/contacts/useContactsTrash.ts`, `src/services/contactTrash.service.ts` (+ teste) e `20261213173000_ct086_lixeira_de_contatos.sql` — plural no arquivo e RPCs renomeadas |
| `claude/feat-evo2-pressao-de-contato-261204-1620` | `20261204170000_evo2_pressao_de_contato.sql` | main tem `20261206180000_evo2_pressao_de_contato.sql` |
| `claude/feat-filaper-alerta-dispensa-persistida-261213-0225`, `fea-filaper` | `filaper_queue_alert_dismissals` / `filaper_dispensas_de_alerta_de_fila` | PRs abertas **#3845** e **#4055** (`20261212070000_filaper_dispensa_alerta_de_fila.sql`, `20261213150000_filaper_profile_id_aponta_para_profiles.sql`) |
| `claude/feat-resgate-x041-x075-261206-1700` | `PaymentLinksView.tsx`, `usePaymentLinks.ts`, `useAgentPendingCounts.ts`, `useAgentRecentSends.ts` | feature de pagamento **removida do produto de propósito** (L-21/X-041: `PaymentMessage` saiu) — resgatar reintroduziria tela morta |

**Errata (19:05, mesma sessao):** este laudo classificou o teste de banco do CT-086 (`scripts/db-audit/ct086-lixeira-contatos.test.sh`, da branch nunca empurrada `claude/feat-lixeira-contatos-261212-2303`) como **obsoleto por construcao**. Era leitura errada: o que mudou foram os NOMES das RPCs (`list_deleted_contacts` -> `contacts_trash`, `expire_deleted_contacts` -> `purge_contacts`, `restore_contact(id)` -> `restore_contacts(uuid[])`, `*_retention_days` -> `contact_trash_purge_after`), nao o que ele prova ? e ele e a UNICA prova em banco do CT-086, porque a `main` so tem `src/services/__tests__/contactTrash.service.test.ts` (servico TypeScript, nenhuma assercao de permissao/RPC/ACL). Portado para a API real e para o desenho que subiu (o expurgo e `DELETE` protegido por FK, nao anonimizacao por varredura) na **PR #4082**: 12/12 assercoes verdes em `postgres:17-alpine` descartavel, `check-test-inventory` OK e `actionlint` limpo; fica aberta aguardando o dono por tocar `.github/workflows/db-guard.yml` (regra 8).

### 2.3 Worktrees locais (60 varridas)

- `lote1` / `lote2`: resgatados aqui (item 1).
- `e08-enforce-admins`: diff não commitado **já está** na PR aberta **#4043** (commit `e92916b614b`); o resto do
  diff da worktree são cards de 14/12 que já estão na main.
- `api-mensageria-261215-2340`: não commitado = `supabase/config.toml` + `deployment-manifest.json` (gerados); a
  edge `integration-messages` está na PR aberta **#4025**.
- **Achado que evitou um erro**: a cópia de `scripts/db-audit/l39-codigos-backup-mfa.test.mjs` nos lotes **reverte**
  o fix da #4006 (`SELECT count(*) FROM pg_roles` → `SELECT 1`). Era experimento de depuração, não trabalho a
  preservar — ficou de fora.
- Os dois cards `documentos-pedido-ao-singu...-ct111/ct112.md` dos lotes estavam com encoding corrompido
  (mojibake) e rebaixavam o texto já saneado da main — ficaram de fora; o pedido formal novo
  (`docs/crm-integration/PEDIDO-SINGU-CT-111-112.md`) entra junto e resolve o assunto.

### 2.4 Branches nunca empurradas com commits

| Branch | Situação |
|---|---|
| `copilot/fix-docs-catalogo-sem-anunciar-inexistente-261215-0630` | patch-id presente nos 8 639 da `main` (entrou como **#4033**) |
| `copilot/chore-docs-fechar-p1-defasados-1214-2109` | PR **#4028** MERGED |
| `claude/feat-dp-mensagem-261214-2206` | `git diff origin/main..branch` vazio: idêntica à main |

### 2.5 Stashes

`git stash list` no clone e em todos os worktrees: **nenhum stash**. Nada preso ali.

## 3. Limites desta auditoria

- **Produção não foi consultada** nesta rodada: presença de migration no repositório não prova objeto aplicado
  (ver a lição de `LAUDO-BRANCHES-2026-11-17.md`: o ledger mente).
- As `4 218` branches locais anteriores a 24/11/2026 não foram retriadas uma a uma nesta rodada; ficam cobertas
  pelo laudo de 17/11 e pelo card `docs/pendencias/ca-digo-morto-de-ui-c16.md`. Se alguma delas tiver trabalho
  novo, o filtro de arquivo novo fora da main e fora das PRs abertas (comando abaixo) acha em minutos.
- Nenhum arquivo de código entrou neste PR: só documentos.

## 4. Como repetir

```bash
# 1. worktrees com trabalho não commitado
git worktree list --porcelain | grep '^worktree ' | awk '{print $2}' | while read -r w; do
  echo "$w $(git -C "$w" status --porcelain | wc -l)"; done

# 2. branches só locais e recentes
git for-each-ref --format='%(refname:short) %(committerdate:short)' refs/heads

# 3. arquivo novo de uma branch fora da main e fora das PRs abertas
mb=$(git merge-base origin/main "$B")
git diff --name-status "$mb".."$B" | awk '$1=="A"{print $2}' | while read -r f; do
  git cat-file -e origin/main:"$f" 2>/dev/null || echo "ausente: $f"; done
```
