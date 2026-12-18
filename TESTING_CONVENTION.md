# TESTING_CONVENTION.md — onde cada teste mora e como ele roda

Convenção de testes do Zapp Web V2 na ponta do dia `dia/2026-10-20`. O objetivo é
responder, para qualquer teste novo, **onde ele mora e qual comando o executa** — sem
descobrir isso lendo o `package.json` e o `ci.yml`.

Há **cinco camadas**. Cada uma tem seu runner, seu diretório e seu motivo de existir.

## 1. Testes de unidade/componente do app — `src/`

* Moram em `src/`, como `*.test.ts(x)`/`*.spec.ts(x)` perto do código ou em
  `src/**/__tests__/` (exemplo real: `src/adapters/__tests__/evolutionAdapter.test.ts`
  cobre `src/adapters/evolutionAdapter.ts`).
* Runner: **Vitest** com ambiente `jsdom` e `setupFiles: ['./src/test/setup.ts']`
  (`vitest.config.ts`, `include: ['src/**/*.{test,spec}.{ts,tsx}']`, `testTimeout: 15000`).
* Comando: `bun run test` (alias de `vitest run`). Cobertura: `bun run test:coverage`
  (pisos em `vitest.config.ts`; ratchet — o piso só sobe).
* É esta a suíte que o portão local da fábrica (`zapp-verify`, sem `--rapido`) executa,
  via `zapp-db-guard run -- bun run test`.

## 2. Contratos das Edge Functions — `tests/contracts/`

* Todo arquivo do diretório é `*.test.ts` (predomina o sufixo
  `*.contract.test.ts`).
* Runner: **Vitest em `environment: 'node'`**, por uma config própria,
  `vitest.contracts.config.ts` (`include: ['tests/contracts/**/*.test.ts']`). A config
  existe também para reescrever o import Deno `https://esm.sh/zod@3.23.8` do
  `_shared/schemas.ts` para o alias `zod3` — o fonte continua igual e o Deno em produção
  segue resolvendo a URL.
* Comando: `bun run test:contracts` (alias de
  `vitest run --config vitest.contracts.config.ts`).
* Vive fora de `src/` de propósito: contrato do servidor roda em Node, não em jsdom.

## 3. Testes Deno das próprias edges — `supabase/functions/**/*.test.ts`

* Moram dentro da pasta da edge (`supabase/functions/<edge>/index.test.ts`) e importam o
  handler direto.
* Runner: **Deno**, com a config `scripts/ci/deno.json` e lock próprio.
* Comando (CI, passo "Run executable Edge handler contracts"):
  `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 $(git ls-files 'supabase/functions/**/*.test.ts')`.
  O `deno check --config scripts/ci/deno.json --frozen supabase/functions/*/index.ts`
  roda antes, no mesmo job.

## 4. Guardas de CI e de deploy — `scripts/**/*.unit.mjs`

* Moram em `scripts/ci/`, `scripts/edge-deploy/`, `scripts/talkx/`, `scripts/db-audit/`
  (os três últimos com o mesmo padrão de nome; em `db-audit` há dois `.test.mjs`).
* Runner: **`node:test`** (nativo), sem framework. O job `node-scripts` da CI roda
  as guardas `*.unit.mjs` de `scripts/ci/` e as suítes offline de `lib`, `qa`, `talkx`,
  team chat e `ui-audit` listadas no passo; as suítes de deploy e os contratos de
  Edge rodam nos workflows específicos.
* Comando (CI, passo "Run Node CI scripts tests"):
  `node --test scripts/ci/*.unit.mjs scripts/catalog/validate-plan.unit.mjs scripts/db/gen-db-inventory.unit.mjs scripts/db-tests/run-all.unit.mjs scripts/docs/verificar-docs-realtime.unit.mjs scripts/eslint/no-secret-compare.unit.mjs scripts/inventario/gerar-repo.unit.mjs scripts/lib/seguranca-processo.unit.mjs scripts/qa/contatos-redesign-baseline.unit.mjs scripts/qa/contraste-auditores.unit.mjs scripts/qa/medir-tipografia.unit.mjs scripts/qa/prova-visao-classificadores.unit.mjs scripts/qa/reconciliar-ledger.unit.mjs scripts/talkx/gen-estados.unit.mjs scripts/talkx/lado-a-lado.unit.mjs scripts/talkx/v4-status.unit.mjs scripts/tarefas/seed-local-imagens.unit.mjs scripts/team-chat/team-chat-db-validate.unit.mjs scripts/ui-audit/contacts-navy-header.unit.mjs scripts/ui-audit/layout-guard.unit.mjs scripts/ui-audit/view-container-padding.unit.mjs`.
* Guarda de documentação entra aqui: quando um doc afirma algo do código, o teste lê os
  dois lados e falha se divergirem (ex.: `scripts/ci/dashboard-readme-drift.unit.mjs`).
* Rodar um só: `node --test scripts/ci/<arquivo>.unit.mjs`.

## 5. E2E no navegador — `e2e/`

* Moram em `e2e/`, specs `*.spec.ts`; fixtures e helpers em `e2e/fixtures/` e `e2e/support/`.
* Runner: **Playwright** (`playwright.config.ts`; `bun run test:e2e`).
* **E2E de PR (`ci.yml`):** roda sem autenticação real; não é a suíte de login real.
* **Suíte logada (`e2e-logado.yml`):** Playwright com login real contra produção. Executa em
  `push` para `main` ou `workflow_dispatch`, com uma guarda que encerra a execução se a ref
  não for `main`. Usa a conta de teste dedicada por `E2E_TEST_EMAIL`/`E2E_TEST_PASSWORD`;
  não reutilize `e2e/.auth/*` de outra sessão.
* O workflow declara teardown das fixtures de produção. A limpeza de
  `conversation_closures` roda com `if: always()` e `continue-on-error`; a limpeza de
  `catalog_send_events` também é best-effort, pode ser pulada sem a service role e sua falha
  não reprova o job.
* **Quarentena com prazo:** um spec quebrado e adiado entra em `e2e/quarantine.js`, com
  `spec`, `motivo`, `issue` e `prazo` (`AAAA-MM-DD`). O verificador
  `scripts/ci/check-quarantine.mjs` recusa item sem forma completa e **derruba o CI** quando
  o prazo vence. Quarentena sem prazo é `skip` com outro nome.

## Regras de nome e de escolha

| Quero testar | Onde crio | Runner |
|---|---|---|
| Lógica/componente do app | `src/…/<arquivo>.test.ts(x)` ou `src/…/__tests__/` | Vitest (jsdom) |
| Contrato de handler de Edge | `tests/contracts/<assunto>.contract.test.ts` | Vitest (node) |
| Handler Deno no próprio runtime | `supabase/functions/<edge>/index.test.ts` | Deno |
| Guarda de CI, doc ou deploy | `scripts/<área>/<nome>.unit.mjs` | `node --test` |
| Fluxo no navegador | `e2e/<fluxo>.spec.ts` | Playwright |

* Nome do arquivo diz o que ele é: `.test.ts`/`.spec.ts` = suíte de código;
  `.unit.mjs` = guarda executável de CI. O job de scripts varre
  `scripts/ci/*.unit.mjs`; os diretórios de deploy e os contratos `.test.mjs`
  têm workflows/steps próprios.
* Teste que prova correção de defeito nasce **vermelho** e fica verde com a correção; teste
  que não falha sem a correção não prova nada.
* A suíte `e2e-logado.yml` é a execução existente contra produção descrita acima. Não use
  dados reais de clientes em fixtures; as amostras de teste devem ser sintéticas.

## Portão local (fora do repositório)

`zapp-verify <cópia>` roda, nesta ordem: trava contra produção, `db_guard`, tipos
(`typecheck-ratchet`), lint (`lint-ratchet`), migrations (`check-migration-drift`) e — só
sem `--rapido` — `bun run test` e `bun run build`. `zapp-verify . --rapido` é a checagem a
cada edição; ele **pula** unidade e build, então não substitui a suíte completa.

As camadas 3, 4 e 5 **não** entram no `zapp-verify`: rodam na CI (`.github/workflows/ci.yml`)
e, no caso do E2E, pelo job próprio com banco local.
