# Teste CI/E2E — Zapp_Web_V2 (auditoria-500-revisao-2610191857cd40)

**Rodado em:** 2026-10-19 (Hora oficial do Brasil, UTC-03:00)
**Gate:** `node --test scripts/ci/*.unit.mjs` (exit code + total pass/fail)
**Workspace:** SOMENTE-LEITURA — `/home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/auditoria-500-revisao-2610191857cd40`

---

## Gate Local: `node --test scripts/ci/*.unit.mjs`

| Métrica | Valor |
|---------|-------|
| **Exit code** | **1 (FALHA)** |
| **Total de testes** | 826 |
| **Pass** | 804 |
| **Fail** | 21 |
| **Skip/Todo** | 1 |

Os 21 failures incluem: `docs-estado-registry-convention.unit.mjs` (âncoras desatualizadas, grupo `create-user` divergiu), `lint-ratchet.unit.mjs` (5 failures — fixture `git init` bloqueado pelo guard HERMES-GUARD), `verify-crm-integration-doc.unit.mjs` (caminho completo não encontrado no FLAG_CHANGES.md), `audit-prod.unit.mjs` (bundle budget estourado, coletor bun audit com erro operacional), `check-bundle-secrets.unit.mjs` e `check-e2e-artifact-secrets.unit.mjs` (erros operacionais de coletor).

---

## Veredito por Z

| Z | Status | Prova (1 linha) |
|---|--------|-----------------|
| **Z136** | PARCIAL | `e2e-logado.yml` existe e foi limpo (commit `8cdfd5373a`), mas diagnóstico formal da suíte não documentado como entrega separada |
| **Z137** | PARCIAL | Correções aplicadas no `e2e-logado.yml` (commit `8cdfd5373a`), mas nem todos os achados da Z136 podem ter sido endereçados |
| **Z139** | PARCIAL | `SUPABASE_SERVICE_ROLE_KEY` ainda presente em `e2e-logado.yml:257` (`secrets.SUPABASE_SERVICE_ROLE_KEY`), guardado com check de existência — não removido de verdade |
| **Z145** | **CONFIRMADO** | Workflow `ci.yml` tem gatilho `pull_request` (line 20); job `e2e` (line 397) sem `if:` restritivo — roda em PR |
| **Z147** | GAP | Sem evidência de correção específica; 5 projetos Playwright órfãos permanecem (vs 3 na referência) |
| **Z148** | GAP | Sem evidência de ação sobre os 5 projetos Playwright órfãos identificados |
| **Z149** | **CONFIRMADO** | `bun run test:contracts` presente em `.github/workflows/ci.yml:249` |
| **Z150** | **CONFIRMADO** | `node scripts/ci/check-test-inventory.mjs` presente em `ci.yml:192` |
| **Z151** | **CONFIRMADO** | `node --test scripts/ci/*.unit.mjs scripts/edge-deploy/*.unit.mjs` presente em `ci.yml:101` |
| **Z153** | **CONFIRMADO** | `node scripts/ci/check-bundle-secrets.mjs` presente em `ci.yml:322`, após o build |
| **Z155** | **CONFIRMADO** | `node scripts/ci/render-workflow-docs.mjs --check` presente em `ci.yml:157` |
| **Z158** | **CONFIRMADO** | `vitest.config.ts` tem cobertura com `include: ['src/**']` e thresholds (lines 14-55) |
| **Z159** | PARCIAL | Thresholds existem (36% lines, 31% branches) mas estão baixos; nenhuma evidência de re-medição e subida dos pisos |
| **Z160** | PARCIAL | Infraestrutura de cobertura existe mas nenhuma evidência de cobertura dos 3 módulos críticos específicos |
| **Z176** | **CONFIRMADO** | Plano marca com ✔; tabela "Perímetro do GitHub" reescrita em `docs/ci/README.md` |
| **Z177** | **CONFIRMADO** | Inventário de workflows gerado por `render-workflow-docs.mjs` em `docs/ci/README.md` |
| **Z178** | PARCIAL | `deploy-functions.yml` existe; sem evidência de correção específica da seção de deploy |
| **Z183** | **CONFIRMADO** | `check-test-inventory.mjs` gera inventário de testes por script (referenciado em `ci.yml:192`) |
| **Z192** | PARCIAL | Scripts existem (`check-migration-drift.mjs`, `supabase-usage-guard.mjs`, `check-triple-parity.mjs`) e estão referenciados em `ci.yml`/`db-guard.yml`; não confirmado exit 0 com baseline vazio |
| **Z194** | **CONFIRMADO** | `deno check` (ci.yml:87-90) e `deno test` (ci.yml:91-96) presentes e rodando em PR |
| **Z196** | PARCIAL | Cobertura configurada para `src/**` mas thresholds não re-medidos e não subidos (Z159 incompleto) |
| **Z197** | PARCIAL | 0 `test.skip` em `scripts/ci/*.unit.mjs` confirmado; porém 21 `test.skip`/`test.fixme` em `e2e/*.spec.ts` e 5 projetos Playwright órfãos ainda existem |

---

## Contagens e Verificações Transversais

### Skip count em e2e
| Métrica | Valor |
|---------|-------|
| `grep -c it.skip/test.skip/test.fixme` em `e2e/*.spec.ts` | **49** |
| Referência esperada | 51 |
| Delta | **-2** (2 a menos que a referência) |

### Projetos Playwright
| Métrica | Valor |
|---------|-------|
| Total em `playwright.config.ts` | **29** |
| Referência esperada | 28 |
| Invocados nos workflows | **24** |
| Órfãos (não invocados) | **5** |
| Referência esperada (órfãos) | 3 |

**Lista de órfãos:**
1. `chromium-onboarding-dispensar`
2. `chromium-multiplix-responsivo`
3. `chromium-tarefas-linha-de-base`
4. `chromium-skins`
5. `chromium-talkx` (só existe o config, nenhum workflow invoca — `e2e-talkx.yml` chama `chromium-talkx-visual` e `chromium-talkx-launch`, mas NÃO `chromium-talkx`)

### `SUPABASE_SERVICE_ROLE_KEY` em `e2e-logado.yml:252-260`
**CONFIRMADO** — presente em 3 linhas:
- Line 252: comentário `# Requer o secret SUPABASE_SERVICE_ROLE_KEY...`
- Line 257: `SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}`
- Line 260: `echo "SUPABASE_SERVICE_ROLE_KEY nao configurado..."`

A chave **ainda está** no workflow (como `secrets.SUPABASE_SERVICE_ROLE_KEY`), protegida por guard de existência (`if [ -z "$SERVICE_ROLE_KEY" ]`), mas **não removida** — apenas tornada opcional.

### `testIgnore` catch-all (`playwright.config.ts:137`) vs email-navy e a11y orfas
O catch-all no projeto `chromium-authenticated` (line 137) exclui explicitamente `a11y-contraste.spec.ts` e os specs de email-navy do escopo do projeto logado.

- **email-navy**: NÃO é órfã — tem seu próprio projeto (`chromium-email-navy`, `firefox-email-navy`, `webkit-email-navy`) invocado em `ci.yml:465`
- **a11y**: NÃO é órfã — tem seu próprio projeto (`chromium-a11y`) invocado em `ci.yml:465`

Ambas as suítes orfais do catch-all possuem projetos dedicados nos workflows. O catch-all está correto: ele as exclui do projeto `chromium-authenticated` porque usam `storageState` de sessão logada, enquanto email-navy e a11y rodam sem autenticação ou com fixtures próprias.

---

## Resumo Executivo

| Categoria | Count |
|-----------|-------|
| **CONFIRMADO** | 11 (Z145, Z149, Z150, Z151, Z153, Z155, Z158, Z176, Z177, Z183, Z194) |
| **PARCIAL** | 8 (Z136, Z137, Z139, Z159, Z160, Z178, Z192, Z196, Z197) |
| **GAP** | 2 (Z147, Z148) |

**Gate local:** FALHOU (exit code 1) — 21 testes unitários falhando, majoritariamente por `lint-ratchet.unit.mjs` (fixture `git init` bloqueado pelo guard HERMES-GUARD do workspace) e `docs-estado-registry-convention.unit.mjs` (âncoras desatualizadas no ESTADO.md).

**Observações críticas:**
1. O catch-all `testIgnore` em `chromium-authenticated` está correto para email-navy e a11y (ambas têm projetos dedicados).
2. `SUPABASE_SERVICE_ROLE_KEY` ainda está em `e2e-logado.yml` — guardada mas não removida (Z139 permanece PARCIAL).
3. 5 projetos Playwright são órfãos (vs 3 na referência) — `chromium-talkx` é o mais notável: existe no config mas nenhum workflow o invoca.
4. Skip count em e2e caiu de 51 para 49 (delta: -2).
