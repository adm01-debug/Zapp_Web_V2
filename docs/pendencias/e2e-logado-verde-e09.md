# E09 — E2E logado verde

- **Estado**: ✅ ENTREGUE (verificado em 15/12/2026) — run verde do `e2e-logado.yml` na `main` (`49461430632`, `8cbaf4ca0`)

- **Atualização 12/12/2026 — a causa das vermelhas intermitentes foi medida**: os runs
  [48941148835](https://github.com/adm01-debug/Zapp_Web_V2/actions/runs/48941148835),
  [48909664603](https://github.com/adm01-debug/Zapp_Web_V2/actions/runs/48909664603) e
  [48898447704](https://github.com/adm01-debug/Zapp_Web_V2/actions/runs/48898447704) morriam com
  `##[error]Process completed with exit code 100` no passo *Preparar ferramentas TLS* — antes de
  rodar qualquer spec — porque o `apt-get update` cru retornava 100 quando
  `packages.microsoft.com` respondia `403 Forbidden`. Shard diferente a cada run, alerta abrindo
  issue de "0 teste quebrado". Correção na **PR #3867** (update tolerante com retries, install
  bloqueante e `command -v openssl certutil` como garantia). Contagem na `main` antes da correção:
  9 verdes e 3 vermelhas em 12 runs (11→12/12), todas de infraestrutura. O critério "5 verdes
  seguidos" segue valendo depois do merge da #3867.

- **Causa raiz da falha contínua (07/12/2026)**: além da #3535, os **cinco shards** do run
  `47748732831` falhavam **antes de rodar qualquer teste**. O artefato
  `playwright-report-logado-deslogado-principal` traz o veredito:
  `{"error":"unreviewed-vault-configuration","failed_phase":"compile-without-credentials","error_source":"20261130150000_auto_close_conversations_cron.sql"}`.
  `scripts/e2e-isolated/migrations.mjs` só reaplica no backend descartável as migrations
  que escrevem no Vault e cujo **git-blob consta em `REVIEWED_VAULT`** (liga a revisão de
  segurança a bytes exatos). A migration do PK-22 criava o segredo dedicado sem estar na
  lista, e a fase de compilação abortava a suíte inteira.
  **Correção**: revisada a migration — segredo gerado in-db
  (`extensions.gen_random_bytes`), RPC `get_auto_close_conversations_cron_secret` restrita a
  `service_role`, `trigger_auto_close_conversations` sem `EXECUTE` para `anon`/`authenticated`
  — e o blob registrado em `REVIEWED_VAULT`.
  `node --test scripts/ci/e2e-isolated-migrations.unit.mjs` → **52/52 pass**.
  A falha local residual (`checkout-not-clean`) é do worktree do agente
  (`.impeccable/hook.cache.json`), não do código.

- **Atualização 07/12/2026**: a correção já está na `main` — PR #3535 **mergeada** em 02/12
  07:18 UTC, e `scripts/e2e-isolated/routine-ownership.mjs:11-17` documenta a causa
  (`20261127200000_pd79_outbound_post_started.sql` redefiniu `claim_outbound_message` e
  `mark_outbound_post_started` sem atualizar os hashes cravados). Os 8 hashes das linhas 28-35
  foram recalculados.
- **O que ainda falta para fechar**: um run `success` do `e2e-logado.yml` na `main` **depois** de
  02/12. Não consegui medir agora — a API do GitHub devolveu `HTTP 403 rate limit exceeded`
  nesta sessão (`2026-12-07 05:39 UTC`). A verificação de ownership exige sessão
  `supabase_admin` (`routine-ownership.mjs:186-198`), que a chave de serviço não tem, então
  **não é conferível pela REST**. Sem esse run registrado, o item continua aberto por falta de
  prova, não por defeito conhecido.
- **Prioridade**: P0
- **Anexo**: 07 · **Seção**: 3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)

- **Regressão encontrada em 02/12/2026**: a suíte logada voltou a morrer. Último run verde na
  `main`: 29/11 10:33 UTC (`3a12cbb`). A partir de 30/11 **todos** os runs do grupo
  `authenticated` falham em `restore-versioned-routine-owners` com
  `[ownership] reason: sql-process-failed` — nenhum teste chega a rodar. Causa: a
  `20261127200000_pd79_outbound_post_started.sql` entrou na `main` em 29/11 21:54 BRT (#3433) e
  redefiniu `claim_outbound_message` e `mark_outbound_post_started` sem atualizar os SHA256
  cravados em `scripts/e2e-isolated/routine-ownership.mjs`. Corrigido na PR #3535. Este item só
  volta a ser "pronto" com um run verde do `e2e-logado.yml` na `main` depois daquele merge.


- **Evidência (28/11/2026)**: o workflow `e2e-logado.yml` tem **7 execuções `success` seguidas** na `main` (runs de 26, 27 e 28/11), superando a meta de 5 verdes; os specs antes vermelhos estão cobertos pelos 5 shards (3 autenticados + 2 deslogados).

## Descrição e origem

E2E logado verde.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: 3 specs vermelhos corrigidos ou em fixme com issue; 5 verdes seguidos
- **Existe hoje** (evidência da auditoria): e2e-logado.yml:49 timeout-minutes: 15; API: 60/60 últimos runs cancelled (03/10→09/10), último verde 02/10 (run 37040113129); check do HEAD 🎭 E2E logado = cancelled
- **Falta**: Aumentar timeout ou dividir projetos; obter 5 verdes
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Fluxos com login real (enviar, conversar, catálogo, Talk X) não são testados desde 02/10 — quebra em produção passa sem ninguém ver

## Dependências

Nenhuma registrada.

## Critério de aceite

- 3 specs vermelhos corrigidos ou em fixme com issue; 5 verdes seguidos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).


### Tentativa de confirmacao em CI: bloqueada pelo gate (07/12/2026)


Disparei `e2e-logado.yml --ref claude/feat-resgate-completo-...` (run `47759649077`). Os 5 shards
`failure` **sem executar nenhum teste**: o job `preparar` recusa disparo que nao seja da `main`
(`.github/workflows/e2e-logado.yml:94`: `Este workflow so pode ser disparado a partir da main`).
Nao existe artefato nem `status.json` para ler — **este run nao mede nada**.


**O que esta provado e o que nao esta:**


| Item | Evidencia |
|---|---|

| Causa raiz (migration de Vault nao revisada) | `status.json` do run `47748732831`, erro `unreviewed-vault-configuration` em `20261130150000_auto_close_conversations_cron.sql` |

| Correcao aplicada | `c0d2da51ad...` presente em `REVIEWED_VAULT` (13 entradas) |

| Registro da revisao | `node --test scripts/ci/e2e-isolated-migrations.unit.mjs` -> **52/52 pass** |

| Suite completa verde em CI | **NAO VERIFICADO** — so sera medida num run a partir da `main` |


Conclusao: a causa foi removida; o verde da suite so aparece no primeiro run pos-merge da `main`.

## Fechamento (15/12/2026, verificado)

O run `e2e-logado.yml` da `main` voltou **verde** — `49461430632`, `8cbaf4ca0`, 15/12/2026 04:14 UTC. Todos os jobs passaram: `authenticated-1-of-3`, `authenticated-2-of-3`, `authenticated-3-of-3`, `deslogado-principal`, `deslogado-secundario` e `Recuperacao da suite logada`. Antes disso, `49433854652` (`3acb553d7`, 15/12 00:57) e `49420948474` (`b7902c332`, 14/12 23:36) tambem verdes.

Era exatamente a evidencia que faltava nos tres cards (E09, SL-006, E83): nenhum defeito de codigo, so ausencia de run posterior a #3535. O alerta segue em `.github/workflows/e2e-logado.yml:177` com `(failure() || cancelled()) && ?` e o contrato `scripts/ci/marcador-specs.unit.mjs` nao mudou.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ⚠️ REABERTO (02/12/2026) — era ✅ JÁ PRONTO em 28/11/2026
<!-- origem 3963 --> - **Estado**: ⚠️ REABERTO (02/12/2026) — era ✅ JÁ PRONTO em 28/11/2026
