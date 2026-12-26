> **Anexo D da auditoria técnica de 25/12/2026** — Testes, CI/CD e Operações.
> Relatório detalhado da frente que leu o código (`main` @ `d85cd2f7`). Dimensões: 17, 5 e 20.
> As notas deste anexo são as **propostas pela frente**; a nota final de cada dimensão está no [relatório principal](../AUDITORIA_TECNICA_20_DIMENSOES_2026-12-25.md) e prevalece onde houver diferença.
> Esta frente trabalhou sem rede e sem acesso ao banco. O que ela marcou como "NÃO VERIFICADO" e pôde ser conferido depois, ao vivo, está na lista abaixo.
>
> **Conferência ao vivo em 25/12/2026 (banco de produção por `SELECT`, GitHub e Vercel por API) — o que muda na leitura deste anexo:**
> - **CORREÇÃO — "front sem deploy" (achados 2.4-A, C1 e nº 1 da seção 4):** a base era `docs/agentes/vercel-deploy.md`, que está desatualizado. Ao vivo: o front é publicado pelo projeto `zapp-web-v2` (com hífen) num time **pago** da Vercel; os 3 últimos deploys de produção estão `READY`, o mais recente no `HEAD` `5c74bde0` (25/12 06:07 UTC). Antes deles, **6 deploys de produção seguidos ficaram `BLOCKED`** (24/12 23:17 → 25/12 03:09 UTC; a API não informa o motivo).
> - **O que continua errado nessa área:** o verificador `front-release-targets` mede o endereço antigo (`zapp-web-v2.vercel.app`) e falhou em 10 de 10 execuções recentes; os domínios do projeto vivo (`app.zappweb.app.br`, `login.zappweb.app.br`, `zapp-web-v2-rosy.vercel.app`) **não estão na lista de origens aceitas pelas edges** (`supabase/functions/_shared/cors-origins.ts:13-27`) — inferência de código e configuração, não testada em navegador. As PRs #4128 e #3898 tratam disso e estão abertas.
> - **CORREÇÃO — baseline de typecheck (tabela 2.2 e 2.3):** `scripts/ci/typecheck-baseline.json` tem **93 entradas**, não 0. O "0" é o número de erros atuais registrado em 12/11 (`PENDENCIAS.md:85`); o arquivo nunca foi podado (ver Anexos A e B).
> - **Branch protection ao vivo:** 4 checks obrigatórios, `strict`, `enforce_admins`, histórico linear, sem force-push; assinaturas e resolução de conversa desligadas. Confere com o baseline.
> - **CI medido (últimas 100 execuções na `main`, 25/12 01:20–06:41 UTC):** `CI/CD Pipeline` 5/5 sucesso, mediana 28,3 min; `DB Guard` 5 sucessos e 1 falha, 25,2 min; `E2E logado` **6/6 falhas** (passo da suíte nos grupos autenticados 2 e 3); `Front release targets` 10/10 falhas; `Auto Update PR Branches` 7 falhas em 16.
> - **Repositório:** 284 PRs abertas, 566 branches, 19 issues abertas, 0 releases, 10.787 commits.
> - **Segredos do Actions:** 19 no nível do repositório (só nomes conferidos); 11 environments, 3 com revisor obrigatório.
> - Notas finais: Testes 6,5, CI/CD 6,5 e Operações 6 — iguais às propostas. O CI/CD não sobe para 7 porque, embora o deploy tenha voltado, o front publicado não está nas origens das edges, o verificador de release está vermelho há semanas e o E2E pós-merge está vermelho hoje.

---

# D — Testes (17) · CI/CD (5) · Operações (20)

Re-auditoria técnica do **Zapp Web V2** — `main` @ `d85cd2f7` (25/12/2026). Auditor: QA/SRE.
Caminhos relativos a `raiz do repositório`. Contexto gerado: `docs/contexto/ (branch `contexto`) → ` (25/12 05:11 UTC).

## 0. Método e limites

- Somente leitura, sem rede, sem rodar build nem suíte. Tudo abaixo vem de leitura de arquivo e contagem por script (comandos no Anexo A).
- **NÃO AUDITÁVEL nesta rodada (faltaria acesso à API do GitHub/Vercel):** tempos reais de execução do CI, taxa de falha/flaky por run, estado vivo da branch protection, alertas abertos do Scorecard/CodeQL, tags e releases no remoto (o clone é raso: `git log --oneline | wc -l` = 1, `git tag | wc -l` = 0), estado atual do deploy na Vercel depois de 20/12, issues abertas.
- Divergência de inventário: o brief cita 103 edges; no repositório há **101** pastas com `index.ts` em `supabase/functions/` (`ESTADO.md:7` diz o mesmo).

| Dimensão | 28/11 | Proposta 25/12 | Movimento |
|---|---|---|---|
| 17. Testes (×2) | 7 | **6,5** | caiu 0,5 |
| 5. CI/CD (×1) | 8 | **6,5** | caiu 1,5 |
| 20. Operações (×1) | 8 | **6** | caiu 2 |

As quedas não significam que o repositório piorou em volume ou em engenharia — em vários pontos melhorou. Elas vêm de três tipos de achado que a auditoria de 28/11 não conferiu: controle declarado que **não é imposto** (cobertura, testes de RLS fora dos checks obrigatórios), metade "CD" do pipeline **parada ou contornada** (front sem deploy, DDL fora do pipeline, sem preview) e documentação de processo que **se contradiz**.

---

## 1. Dimensão 17 — Testes

### 1.1 Inventário medido (25/12)

| Camada | Onde | Arquivos | Casos (≈) | Roda no CI? | Bloqueia merge? |
|---|---|---|---|---|---|
| Unidade/componente (Vitest, jsdom) | `src/**` (sem vendor) | 2.258 | 17.277 | sim, 3 shards (`ci.yml:78-114`) | sim (via `CI Gate`) |
| Vendorizado `promo-tarefas` | `src/vendor/promo-tarefas/**` | 84 | 979 | sim (mesmo include) | sim |
| Contrato (Vitest, node) | `tests/contracts/` | 101 | 957 | sim (`ci.yml:204-207`) | sim |
| Edge (Deno) | `supabase/functions/**/*.test.ts` | 279 | 3.067 | sim (`ci.yml:267-288`) | sim |
| Guardas de CI (`node --test`) | `scripts/ci/*.unit.mjs` + 19 de outras pastas | 198 + 19 | 1.922 | sim (`ci.yml:167-190`) | sim |
| Banco em Postgres 17 descartável | `scripts/db-audit/*.test.sh` / `*.test.mjs` | 238 / 56 | — | sim, job `Contrato DB offline` (`db-guard.yml:45-`) | **não** (ver 1.3-B) |
| SQL "de mesa" | `supabase/tests/*.sql` | 93 | — | **não** (ver 1.3-C) | não |
| Shell em `supabase/tests/db-audit/` | 4 `.test.sh` | 4 | — | sim (`db-guard.yml:801-828`) | não |
| E2E Playwright | `e2e/*.spec.ts` | 57 | 252 | 16 no PR, 44 pós-merge, 3 em nenhum workflow | **não** |
| Go (proxy de egress) | `infrastructure/preview-egress-proxy/main_test.go` | 1 | 6 | **não** (ver 1.3-F) | não |
| Mutação | `scripts/mutation/run-mapa.mjs` | 1 módulo | 6 mutantes | só se o PR toca o mapa (`ci.yml:642-715`) | não (`continue-on-error`, `ci.yml:647`) |
| Carga/stress | — | 0 | — | — | — |

Outros números: 47.840 chamadas `expect(` em `src` (média 20,4 por arquivo); linhas de teste em `src` ≈ 391 mil contra 359 mil de produto; 148 arquivos de unidade usam `vitest-axe` e 11 specs E2E usam axe; 1.015 arquivos de unidade (43,3%) mockam `@/integrations/supabase/client`; 1 arquivo usa snapshot e nenhum é só snapshot.

Comparação com 28/11 pelo mesmo gerador (`testes.json`): unit 2.579 → 2.846, contrato 116 → 121, E2E 76 → 81, SQL 92 → 93 (o gerador inclui cópias em `analise-prs/`, por isso os totais dele são maiores que os da tabela acima).

### 1.2 Item a item do roteiro

| Item | Estado | Evidência |
|---|---|---|
| Cobertura > 70% na lógica crítica | ❌ | Piso global 36/35/43/31 medido em 05/09 (`vitest.config.ts:36-42`); o `coverage.include` só enxerga `src/lib`, `src/services`, location-picker, `ContactForm` e catálogo (`vitest.config.ts:25-34`) — hooks (621), componentes e páginas ficam fora da medição. Pisos por pasta só para mapa e catálogo (`vitest.config.ts:45-61`). **E nenhum workflow coleta cobertura** (1.3-A). Cobertura atual: NÃO VERIFICADO (não rodei a suíte; último número versionado é o de setembro). |
| Unitários | ✅ | 2.342 arquivos, 0 `.only`, 0 `.skip` (Anexo A-3). Amostras lidas são testes de comportamento com asserções específicas (`src/hooks/chat/__tests__/useForwardMessage.test.ts:185-208`, `src/services/__tests__/evolution.service.test.ts:335-355`). |
| Integração | ⚠️ | Boa em duas frentes: handlers de edge executados contra Supabase falso em loopback (`supabase/functions/evolution-webhook/index.test.ts:51-60,142-230`) e 294 testes em Postgres descartável aplicando a migration real (`scripts/db-audit/queues-distribution-overflow.test.sh:1-11`). Falta a junção: nenhuma suíte roda edge real + banco real juntos antes do merge. |
| E2E dos caminhos críticos | ⚠️ | Login real, conversa e envio existem (`e2e/auth.setup.ts`, `e2e/conversation.spec.ts`, `e2e/messaging.spec.ts:40-65`), mas só rodam **depois** do merge (`e2e-logado.yml:13-16,36-42`) e não são check obrigatório. No PR roda só tela de login renderizada (`e2e/auth.spec.ts:4-13`) e specs com sessão falsa e backend mockado (`ci.yml:575`). |
| Contrato de APIs externas | ⚠️ | Contrato do adaptador Evolution GO com `fetch` injetado e respostas montadas à mão (`tests/contracts/messaging-adapter.contract.test.ts:1-20`). Não há fixture gravada do provedor real nem verificação contra a versão do Evolution GO em uso (só 4 arquivos em `supabase/functions/_shared/__fixtures__`). |
| Carga/stress | ❌ | Nenhum k6/artillery/locust (Anexo A-9). Existe só um micro-benchmark manual de p95 de RPC, fora do CI (`scripts/perf/talk-me-p95.test.sh:1-14`). |
| Testes de RLS | ⚠️ | 155 testes de banco trocam de papel (`SET ROLE anon/authenticated`) e provam positivo e negativo (`scripts/db-audit/multiplix-rls.test.sh:236-241,657-695`). Limites: (a) não são check obrigatório; (b) rodam sobre schema mínimo recriado, não sobre o replay completo; (c) só ≈138 das 271 tabelas de produção aparecem em algum deles (limite superior, Anexo A-7); (d) o "teste de fronteira RLS" de unidade é tautológico (1.3-D). |
| Mocking adequado | ✅/⚠️ | Guarda de rede troca o `fetch` global e recusa `*.supabase.co` (`src/test/setup.ts:79-128`), criada depois do incidente em que a suíte fazia 408 requests à produção por execução (`docs/audits/incidente-testes-vazando-producao-2026-10-03.md:22-25`). Ressalva: a guarda só barra Supabase por `fetch`; WebSocket e outros hosts (Evolution, ElevenLabs, Mapbox) passam (`src/test/setup.ts:99-100,127`). |
| Fixtures/factories | ⚠️ | `src/test/mocks/` tem 6 utilitários, usados por 92 de 2.342 arquivos; o mock do cliente Supabase compartilhado é usado por 2 arquivos, enquanto 1.015 redeclaram `vi.mock` do cliente à mão (Anexo A-5). E2E tem fixtures boas e semente própria (`e2e/fixtures/`, `scripts/e2e-isolated/seed-*.mjs`). |
| < 5 min no CI | ❌ | O próprio workflow registra shard 1/3 em ~11,6 min (726 arquivos, 6.062 testes) e por isso subiu o timeout para 20 (`ci.yml:81-84`); o job E2E tem teto de 45 min e instalação fria medida em ~20 min (`ci.yml:510-516`); a suíte logada usa 75 min por shard (`e2e-logado.yml:53,56,59`). Tempo real hoje: NÃO VERIFICADO (sem dados de run). |
| Determinísticos (sem flaky) | ⚠️ | Quarentena formal com prazo e lista vazia (`e2e/quarantine.js:22`); retries 0 nos projetos deslogados (`playwright.config.ts:26,35`). Mas há `retries` dentro de spec que roda no PR (`e2e/email-navy-visual.spec.ts:11`) e em specs pós-merge (`e2e/files-tab.spec.ts:265`, `e2e/quick-controls-volume.spec.ts:181`); o Firefox do visual tem crash probabilístico documentado em ~2 de 3 execuções (`ci.yml:584-596`); 65 arquivos de unidade usam `setTimeout` real como espera (Anexo A-6). |

### 1.3 Achados de qualidade

**A. O piso de cobertura não é imposto em lugar nenhum.** `ci.yml:354-356` diz que os shards rodam sem cobertura; uma guarda de CI **proíbe** que o `ci.yml` chame `vitest run --coverage` (`scripts/ci/ci-artifacts.unit.mjs:200-203`); `grep -n -i coverage .github/workflows/*.yml` só devolve esse comentário. Os hooks locais também não rodam (`.husky/pre-push` roda só typecheck, lint e drift de migration). O "ratchet: só sobe, nunca desce" de `vitest.config.ts:36-37` depende de alguém rodar `bun run test:coverage` à mão. O gap de 28/11 ("piso de 36%") era, na prática, "piso nenhum".

**B. Os 294 testes de banco não bloqueiam merge.** Os checks obrigatórios são 4: `✅ CI Gate`, `🏗️ Build`, `🔎 TypeCheck` e `Replay local das migrations` (`scripts/ci/github-settings-baseline.json:1`, chave `required_status_checks`; `docs/agentes/github-ci.md:31`). `Contrato DB offline` — onde moram os testes de RLS, grants e FSM — não está na lista, embora a ADR-004 o cite como compensação da falta de revisão (`docs/adr/ADR-004-branch-protection-solo-maintainer.md:18-19`). Com auto-merge ligado e 0 aprovações, um PR com teste de RLS vermelho pode entrar.

**C. 93 suítes SQL nunca rodam automaticamente.** Nenhum workflow nem script executa `supabase/tests/*.sql` (Anexo A-8: 0 execuções; as 27 citações encontradas são comentário ou JSON de evidência). Elas são rodadas à mão com `zapp-db-local psql` (`supabase/tests/inbox_scope_permissions.sql:19-20`). O inventário de testes só confere `.test.ts`, `.test.sh` e suítes Node (`scripts/ci/check-test-inventory.mjs:2-14`). Consequência mais grave: a RPC **`ingest_inbound_message`** — coração do recebimento de mensagem do WhatsApp — só tem teste nessas suítes manuais (`supabase/tests/ingest_inbound_message_reabre_conversa.sql:1-20`); nos testes de edge ela é respondida por um servidor falso (`supabase/functions/evolution-webhook/index.test.ts:58-60`).

**D. Teste de RLS que testa o próprio mock.** `src/__tests__/rls-boundary.test.ts:93-102` configura o mock para devolver `42501` e afirma que o mock devolveu `42501`, para 10 tabelas "críticas". Os três casos que provariam algo estão como `it.todo` (`:269-280`). Dá falsa sensação de cobertura de segurança.

**E. "Contrato por regex".** Em `tests/contracts/` (101 arquivos): **57 só leem código-fonte** e nunca executam nada (459 casos), 15 leem e também importam código (230), 24 só executam (249), 5 outros (19) (Anexo A-4). Exemplo: a ordem "autenticar antes de gastar no provedor" é provada por `indexOf('requireAiIdentity') < indexOf('generateWithRouting(')` no texto do arquivo (`tests/contracts/ai-endpoints-auth.contract.test.ts:16-17,48-56`); o próprio cabeçalho admite que a versão anterior deixava passar três mutações (`:8-14`). Valor real: bom como trava contra remoção acidental e contra drift de documentação; fraco como prova de comportamento (código morto, retorno antecipado ou chamada em outra função satisfazem o texto). Nas guardas `scripts/ci/*.unit.mjs`, 142 de 198 leem arquivo — ali é esperado, são guardas estáticas.

**F. Testes Go não rodam.** Nenhum workflow tem `go test` nem `setup-go` (`grep -n 'go test\|setup-go' .github/workflows/*.yml` vazio), mas o Dependabot afirma que rodam no `ci.yml` (`.github/dependabot.yml:88`). O proxy é a barreira de SSRF do `fetch-link-preview`.

**G. Defeitos conhecidos documentados em teste e não corrigidos.** 14 `it.fails` descrevem bug real de produto, por exemplo: duração `59,6 s` exibida como "60s" (`src/lib/__tests__/formatters.test.ts:150-158`), contato com nome nulo derruba a lista de encaminhar (`src/hooks/chat/__tests__/useForwardMessage.test.ts:195`), corpo do erro 403 do envio descartado (`src/services/__tests__/evolution.service.test.ts:343`), erros de RLS engolidos (`src/hooks/integrations/__tests__/useTalkXTemplates.test.ts:622,735`). Lista completa no Anexo A-3. Há ainda 40 `it.todo` em 17 arquivos (5 arquivos são só `todo`, sem asserção: p.ex. `src/hooks/connections/__tests__/reconexao-automatica.todo.test.ts`) e 3 testes Deno com `ignore: true` (`supabase/functions/talkx-send/engine.integration.test.ts:190`, `_shared/__tests__/gmail-cursor-cas-db.test.ts:186`, `gmail-history-cas-db.test.ts:130`).

**H. Skips no E2E.** 19 `test.skip` + 1 `test.fixme` (`e2e/telefonia.spec.ts:297`). A maioria é condicional legítima (navegador, dado ausente); na suíte isolada, skip em tempo de execução reprova o escopo, salvo uma exceção fixada por hash (`scripts/e2e-isolated/runtime-skips.md`). Bom desenho.

**I. Lacunas de alvo.** Edges sem nenhum teste: 5 de 101 — `ai-enhance-message`, `eventos-despachante`, `eventos-inbox`, `tarefas-api`, `tarefas-inbox` (`testes.json`, `.sem_teste.edges`; conferido no disco). Edges cujo teste não importa o handler: 16 de 101 (Anexo A-10). Hooks sem teste: 145 de 621 (23%; eram 135 de 541 em 28/11) — 46 em `src/hooks/copilot`, e também `useEvolutionInstance`, `useEvolutionFlavor`, `useBackupCodes`, `useMessageSendAttempts`. Serviços sem teste que os importe: `queue.service.ts`, `deadLetter.service.ts`, `mediaMigration.service.ts`, `message-unread.service.ts`. Proxy estático: 1.574 de 2.055 arquivos de produto em `src` (76,6%) têm ao menos um teste mapeado (por arquivo, não por linha).

**J. Documento de convenção desatualizado.** `TESTING_CONVENTION.md:63-70` ainda diz que a suíte logada faz "login real contra produção" com teardown em produção; o workflow hoje roda em Supabase descartável e "não toca a produção" (`e2e-logado.yml:3,8`). O documento lista 5 camadas; existem 8 (faltam banco em Postgres descartável, SQL de mesa e Go).

### 1.4 Caminhos críticos — tem teste que executa de verdade?

| Caminho | Unidade | Edge (handler real) | Banco (Postgres real) | E2E | Veredito |
|---|---|---|---|---|---|
| Login | sim | `auth-login/index.test.ts` (37 casos) | `scripts/db-audit/login_gate_rpc.test.sh` | login real em backend descartável, pós-merge (`e2e/auth.setup.ts`) | ⚠️ executa; não é gate |
| Enviar mensagem | sim | `message-delivery/index.test.ts` (54), `evolution-api` (131) | `message-delivery-phase1-behavior.test.sh`, `enqueue-connection-scope.test.sh`, `send-messages-permission-authorization.test.sh` | `e2e/messaging.spec.ts:40-65` com provedor falso, pós-merge | ⚠️ executa; não é gate |
| Receber mensagem (webhook Evolution) | — | `evolution-webhook/index.test.ts` (4 casos de dead-letter) + 8 suítes em `_shared/__tests__/evolution-webhook-*` | **nenhum no CI** — `ingest_inbound_message` só em SQL manual (1.3-C) | não há spec que injete webhook de entrada | ❌ lacuna na RPC |
| Distribuição de fila | `queue.service.ts` sem teste | n/a | `queues-distribution-overflow.test.sh` (478 linhas, com rollback) | — | ⚠️ banco coberto, não é gate |
| RLS das tabelas sensíveis | tautológico (1.3-D) | helpers de autorização a 67,1% agregado, piso 50% (`docs/audits/edge-functions-authz-coverage.md`) | `inbox-contact-authorization`, `profiles-role-escalation-guard`, `anon-privileges-contact-messages`, `dashboard-rls-authorization` etc. | — | ⚠️ existe e é bom; não é gate; `global_settings` só em SQL manual |

### 1.5 Re-verificação dos gaps de 28/11

| Gap de 28/11 | Hoje | Evidência |
|---|---|---|
| Piso global de cobertura 36% | **Aberto e pior do que descrito** — o piso não é executado no CI | `vitest.config.ts:39`; `ci.yml:354-356`; `scripts/ci/ci-artifacts.unit.mjs:203` |
| 135 hooks sem teste | **Aberto** — 145 (base cresceu de 541 para 621) | `testes.json` `.sem_teste.hooks` |
| 1 teste instável (DB Guard) | **Fechado** | prontidão exige 2 `SELECT 1` seguidos (`scripts/db-audit/talkx-ai-requests-trail.test.mjs:104-109`) e o passo passa pelo wrapper que só repete assinatura de bootstrap (`db-guard.yml:248`; `scripts/db-audit/retry-disposable-postgres-test.sh:4-17`) |
| E2E logado contra produção (implícito) | **Fechado** | Supabase descartável + TLS local, host oficial neutralizado (`e2e-logado.yml:3,8`; `scripts/e2e-isolated/runtime-contract.mjs:8-17`) |

### 1.6 Gaps para 10/10

1. Cobertura medida e imposta no CI, com piso ≥ 70% por pasta crítica (envio/recebimento, auth, fila, serviços).
2. Testes de banco (RLS/grants) e um E2E mínimo dos caminhos críticos como checks obrigatórios.
3. As 93 suítes `supabase/tests/*.sql` rodando no CI sobre o schema do replay; `ingest_inbound_message` com teste automático.
4. Remover o teste tautológico de RLS e substituir por matriz real anon/authenticated nas tabelas sensíveis.
5. Testes Go no CI.
6. Contratos críticos por execução, não por regex.
7. Teste de carga do caminho webhook → ingest → realtime.
8. Zerar `it.fails` (corrigir os 14 defeitos) e `it.todo` órfãos; retries fora de spec de PR.
9. Suíte de unidade < 5 min por shard.
10. Mutação além do mapa, bloqueante nos módulos críticos.
11. Contrato com fixture real do Evolution GO.

### 1.7 Ações corretivas

| # | Ação | Impacto | Esforço | Tipo | Arquivos | Critério de aceite |
|---|---|---|---|---|---|---|
| T1 | Impor cobertura no CI | Alto | Médio | Código/Config | `.github/workflows/ci.yml`, `vitest.config.ts`, `scripts/ci/ci-artifacts.unit.mjs` | PR que derruba cobertura abaixo do piso reprova o `CI Gate` |
| T2 | `Contrato DB offline` e E2E de PR obrigatórios | Alto | Baixo | Config | branch protection, `scripts/ci/github-settings-baseline.json`, `docs/agentes/github-ci.md`, `ci.yml:475` | merge bloqueado com teste de RLS vermelho |
| T3 | Rodar `supabase/tests/*.sql` no CI | Alto | Médio | Código/Config | `.github/workflows/db-guard.yml`, `scripts/ci/check-test-inventory.mjs` | as 93 suítes executam; `ingest_inbound_message_reabre_conversa.sql` verde no PR |
| T4 | Trocar `rls-boundary.test.ts` por matriz real | Alto | Médio | Código | `src/__tests__/rls-boundary.test.ts`, novo `scripts/db-audit/rls-matriz-tabelas-criticas.test.sh` | remover uma policy de `messages` numa cópia da migration reprova o teste |
| T5 | Job Go no CI | Médio | Baixo | Config | `.github/workflows/ci.yml`, `.github/toolchain.json` | `go test ./...` verde e dentro do gate |
| T6 | Smoke crítico no PR em backend descartável | Alto | Médio | Config/Código | `e2e-logado-isolado.yml`, `scripts/e2e-isolated/runtime-contract.mjs`, novo spec de webhook de entrada | PR roda login + enviar + receber em < 10 min, obrigatório |
| T7 | Contratos críticos por execução | Médio | Médio | Código | `tests/contracts/ai-endpoints-auth.contract.test.ts` e os de auth/assinatura | mutação "chamar provedor antes de autenticar" é pega por teste que executa o handler |
| T8 | Corrigir os 14 `it.fails`; resolver 40 `it.todo` | Médio | Médio | Código | arquivos do Anexo A-3 | 0 `it.fails`; `todo` só com cartão no backlog |
| T9 | Retries fora do PR | Baixo | Baixo | Código | `e2e/email-navy-visual.spec.ts:11`, `scripts/ci/playwright-config-e81.unit.mjs` | guarda reprova `retries` em spec de projeto deslogado |
| T10 | Teste de carga do recebimento | Médio | Médio | Código | novo `scripts/perf/webhook-ingest.k6.js`, workflow noturno | relatório p95/erros publicado; limite acordado vira alerta |
| T11 | Unidade < 5 min | Médio | Baixo | Config | `ci.yml:85-88,112` | shard mais lento < 5 min em 10 runs seguidos |
| T12 | Testes para as 5 edges e 4 serviços sem teste | Médio | Médio | Código | `supabase/functions/{ai-enhance-message,eventos-*,tarefas-*}`, `src/services/*` | `testes.json` com `.sem_teste.edges` e `.servicos` vazios |
| T13 | Mutação nos módulos críticos | Médio | Alto | Código | `scripts/mutation/` | fila, status de mensagem e formatadores com mutantes mortos; job bloqueante |
| T14 | Atualizar `TESTING_CONVENTION.md` | Baixo | Baixo | Documentação | `TESTING_CONVENTION.md:7,63-70` | 8 camadas descritas; guarda de drift cobre a frase do E2E logado |

Trechos:

```yaml
# T1 — ci.yml: shards geram blob; um job agrega e aplica os thresholds uma vez
unit-tests:
  steps:
    - run: bun vitest run --shard=${{ matrix.shard }}/3 --coverage --reporter=blob
    - uses: actions/upload-artifact@<sha>   # blob-report-${{ matrix.shard }}
cobertura:
  needs: unit-tests
  steps:
    - uses: actions/download-artifact@<sha>
    - run: bun vitest run --merge-reports --coverage   # falha se abaixo do piso
```
```ts
// T1 — vitest.config.ts: escopo e pisos por pasta crítica (começar no valor medido, catraca só sobe)
include: [..., "src/hooks/{auth,evolution,inbox,chat,connections}/**/*.{ts,tsx}", "src/adapters/**/*.ts"],
thresholds: { ..., "src/services/**/*.ts": { lines: 70 }, "src/hooks/evolution/**": { lines: 70 } }
```
```yaml
# T3 — db-guard.yml, no job do replay (schema completo já aplicado)
- name: Suítes SQL de supabase/tests
  run: |
    for f in supabase/tests/*.sql; do
      echo "::group::$f"
      docker exec -i "$REPLAY_CONTAINER" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres < "$f"
      echo "::endgroup::"
    done
```
```yaml
# T5 — ci.yml
go-tests:
  runs-on: ubuntu-24.04
  timeout-minutes: 5
  steps:
    - uses: actions/checkout@<sha>
      with: { persist-credentials: false }
    - uses: actions/setup-go@<sha>
      with: { go-version: '1.24.x' }
    - run: go vet ./... && go test ./...
      working-directory: infrastructure/preview-egress-proxy
```

### 1.8 Nota — **6,5** (28/11: 7 → caiu 0,5)

Volume e engenharia de teste estão acima do padrão de uma operação deste tamanho, e dois gaps de 28/11 foram fechados (flaky do DB Guard; E2E logado saiu da produção). A nota cai porque a conferência mostrou que três redes que a auditoria anterior contou como firmes não seguram merge: cobertura não é medida no CI, os testes de RLS/banco e os E2E críticos não são obrigatórios, e 93 suítes SQL (inclusive a do recebimento de mensagem) só rodam à mão. Somam-se carga inexistente, um teste de RLS tautológico e 57 contratos por regex.

Caminho: **6,5 → 7,5** com T1, T2, T3, T5 (dias); **7,5 → 8,5** com T4, T6, T8, T12 (sprint); **8,5 → 10** com T7, T10, T11, T13 e contrato com fixture real do provedor.

---

## 2. Dimensão 5 — CI/CD

### 2.1 Os 26 workflows

Medidas gerais: **161 de 161** `uses:` fixados por SHA de 40 hex (Anexo A-11); **0** `pull_request_target`; 2 `workflow_run` com checagem de origem (`e2e-logado.yml:36-42`, `notifica-falha-main.yml:35`); todo `run:` usa `bash -euo pipefail`; `persist-credentials: false` nos checkouts lidos. 25 de 26 declaram `permissions` no topo.

| Workflow | Gatilho | O que faz | Permissões (topo → job) | Segredos | Observações |
|---|---|---|---|---|---|
| `auto-update-pr-branch` | push main; cron `7,37 * * * *`; dispatch | fila serial: atualiza a próxima PR com auto-merge e aprova os runs `action_required` | **sem bloco no topo** → job `contents/pull-requests/actions: write` (`:60-63`) | `GITHUB_TOKEN` | docs dizem que foi removido (2.4-H) |
| `automation-local` | PR; push main; dispatch | contratos dos scripts de automação local | `contents: read` | — | `ubuntu-latest` (`:32`) |
| `branch-hygiene-audit` | cron seg 07:56 UTC; dispatch | branches podáveis, PRs paradas > 7 d, SLA de code scanning, KPI | read → `audit`: +`issues: write`; `publicar-kpi`: `contents/pull-requests/actions: write` | — | `continue-on-error` só no passo de aprovar checks (`:310`) |
| `check-talkx-pr-body` | PR (inclui `edited`) | valida corpo de PR de etapa Talk X; informativo | `contents: read` | — | título/corpo entram por `env` (`:50-53`) |
| `ci` | PR; push main; dispatch | ver 2.2 | `contents: read` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (públicos, só no build) | — |
| `codeql` | cron diário 09:30 UTC; dispatch | SAST JS/TS e dos workflows | read → `security-events: write`, `actions: read` | — | **fora de PR desde 16/10** (`:17-19`) |
| `contexto` | push main (paths); cron `3 * * * *`; dispatch | gera a branch `contexto` (código, snapshot do banco de produção, regras) e uma PR diária com auto-merge | read → `sincronizar-main`: `contents/pull-requests: write`; `publicar`: `contents: write` | `SUPABASE_DB_URL` (job `banco`, **sem environment**, `:228`) | nome e docs dizem "10 min"; o cron é horário (2.4-H) |
| `crm-sync-worker` | só dispatch (cron comentado, `:32-33`) | drena `crm_sync_outbox` pela edge `crm-integration` | read; environment `producao-edge-functions` | `CRON_SECRET` | ninguém drena a fila automaticamente (`:9-17`) |
| `db-guard` | PR; push main; merge_group; dispatch | 232 passos: 238 `.test.sh` + 56 `.test.mjs` em Postgres 17 + replay das migrations | read → `offline-contract`: +`pull-requests: read` | nenhum (`:9`) | só o job de replay é obrigatório |
| `db-live-guard` | cron **seg** 06:13 UTC; dispatch | drift, paridade do ledger e config de runtime contra a produção | read → `issues: write`; environment `banco-leitura` | `DESTINO_URL` | 16 `continue-on-error`, todos consolidados num veredito que falha fechado (`:338-357`) |
| `db-migrate` | dispatch | migration em produção com dry-run + hash + environment `producao-ddl` | `contents: read` | `DESTINO_URL` | "hoje não é o caminho padrão" (`:18-27`) |
| `dependency-review` | PR | barra dependência nova com CVE alta/crítica | `contents: read` | — | pula Dependabot e forks (`:32`) |
| `deploy-functions` | push main (paths de edge); dispatch | deploy das edges: manifesto, `deno check`, plano, deploy, atestado, smoke ±, saúde 5 min, Deployment | read → `actions: read`, `deployments: write`; environment `producao-edge-functions` | `SUPABASE_ACCESS_TOKEN`, `CRON_SECRET` e 6 de integrações | environment sem revisor (`:101-106`) |
| `e2e-baselines` | dispatch | regenera screenshots de referência e abre PR | read → `contents/pull-requests/actions: write` | — | `continue-on-error` em aprovação de checks (`:157`) |
| `e2e-logado-isolado` | dispatch; PR por paths | prova de login / suíte em backend descartável | `contents: read` | — | — |
| `e2e-logado` | `workflow_run` (CI verde na main); dispatch | 5 grupos (3 shards autenticados, 2 deslogados) em Supabase descartável | read → `issues: write` | — | abre/fecha issue única; cobre timeout (`:171-177`) |
| `e2e-talkx` | PR por paths do Talk X; dispatch | visual e lançamento do Talk X | `contents: read` | — | não obrigatório |
| `front-release-targets` | push main; cron `17 * * * *`; dispatch | confere se o alias V2 publica o SHA da main; domínio principal = V3 | `contents: read` | — (`vars.ZAPP_PROD_TARGET`) | vermelho contínuo desde 08/12 (2.4-A) |
| `inventario-estado-semanal` | cron seg 10:23 UTC; dispatch | regenera `inventario/estado/` e abre PR com auto-merge | read → `contents/pull-requests/actions: write`; environment `producao-edge-functions` | `SUPABASE_ACCESS_TOKEN` | sobreposto ao `contexto` (`PENDENCIAS.md:141`) |
| `notifica-falha-main` | `workflow_run` de 8 workflows | abre ou comenta issue `falha-main` | `{}` → `issues: write` | — | sem dedupe (`:62-68`) |
| `scorecard` | cron seg 07:17 UTC; push main; dispatch | OpenSSF Scorecard → SARIF | `{}` → `security-events: write`, `id-token: write` | — | ficou apagado por acidente até 18/11 (`:7-15`) |
| `settings-guard` | cron diário 07:15 UTC; dispatch | compara branch protection/merge/environments com o baseline | read → `issues: write`; environment `perimetro-leitura` | `SETTINGS_GUARD_TOKEN` (PAT de 90 dias, `:56-62`) | sem o PAT, branch protection vira "não verificável" |
| `talkx-status-regen` | push main; cron seg 07:45 UTC; dispatch | regenera placar do Talk X e abre PR | read → `contents/pull-requests/actions: write` | — | **job sem `timeout-minutes`** |
| `targeted-ledger-evidence` | dispatch | exporta evidência cifrada do ledger | read; environment `db-ledger-evidence` | `DESTINO_URL` | — |
| `types-sync` | push main (migrations); cron seg 05:49 UTC; dispatch | `supabase gen types` + catálogo/manifesto do banco oficial; Gates 1 e 2; PR automática | read → `ler-banco` (environment `banco-leitura`); `gates-e-pr`: `contents/issues/pull-requests/actions: write` | `DESTINO_URL`, `TYPES_SYNC_PR_TOKEN` (opcional) | `continue-on-error` só em pré-pull e aprovação (`:191,200,711,776`) |
| `vercel-env-cleanup` | dispatch (`dry_run`) | lista/remove variáveis perigosas na Vercel | `contents: read` | `VERCEL_READONLY_TOKEN` (repo) | só audita: token é de leitura (`:15-16`); `ubuntu-latest` (`:40`) |

Agendados por dia: 48 + 24 + 24 + 1 + 1 = **98 runs/dia**, mais 6 semanais.

### 2.2 `ci.yml` em detalhe

| Job | Conteúdo | No gate? |
|---|---|---|
| `typecheck` (`:38-76`) | `tsc -b --force` por catraca (`scripts/ci/typecheck-ratchet.mjs`); baseline hoje com **0** erros (eram 93 em 28/11) | sim |
| `unit-tests` (`:78-114`) | Vitest em 3 shards, sem cobertura | sim |
| `node-scripts` (`:116-219`) | 217 suítes `node --test`, `tests/contracts`, manifesto de edges, layout-guard, exposição de erro interno | sim |
| `lint-ratchet` (`:228-265`) | ESLint só nos arquivos do diff, contra baseline de **528** violações conhecidas | sim |
| `edge-contracts` (`:267-288`) | `deno check` + `deno test` de todas as edges | sim |
| `build` (`:290-352`) | `bun run build`, orçamento de bundle, varredura de `service_role` no bundle | sim |
| `security` (`:361-412`) | `bun audit` (bloqueia HIGH/CRITICAL de produção), gitleaks no intervalo do evento | sim |
| `workflow-lint` (`:422-466`) | pins resolvem para o commit real, actionlint 1.7.7 + shellcheck (sha256 conferido), zizmor 1.30.1 | sim |
| `ci-gate` (`:471-502`) | `if: always()`, exige `success` dos 8 acima | é o gate |
| `e2e` (`:507-627`) | Playwright deslogado, 3 navegadores | **não** (`:475`) |
| `mutation-mapa` (`:642-715`) | mutação do mapa, `continue-on-error` | não |

Cache: `~/.bun/install/cache` por hash do `bun.lock` em todos os jobs e cache dos navegadores do Playwright (`:545-550`). Concurrency cancela só PR (`:33-35`). Tempo estimado de um PR: **NÃO VERIFICADO sem dados de execução**; pelos números registrados no próprio arquivo, o caminho crítico é o shard de unidade (~11,6 min, `:81-83`) seguido do build, e o E2E não obrigatório pode passar de 20 min com cache frio (`:510-515`).

### 2.3 Item a item do roteiro

| Item | Estado | Evidência |
|---|---|---|
| Build automatizado | ✅ | `ci.yml:290-322` |
| Lint + format | ⚠️ | lint por catraca só no diff (`ci.yml:260-265`); **Prettier instalado e não verificado** em CI nem em hook (`grep -i prettier .github/workflows .husky` vazio) |
| Testes no pipeline | ✅/⚠️ | 4 camadas no gate; cobertura, banco, E2E e Go fora (seção 1) |
| Typecheck | ✅ | catraca com baseline 0 (`scripts/ci/typecheck-baseline.json`) |
| Security scan | ⚠️ | audit + gitleaks + dependency-review + zizmor por PR; CodeQL só diário (`codeql.yml:17-23`); Scorecard semanal |
| Preview por PR | ❌ | **desligado desde 21/12**: só `VERCEL_ENV=production` monta (`scripts/vercel/ignore-build.sh:6-13`); os docs ainda prometem URL por PR (`docs/DEPLOYMENT.md:25`, `docs/runbooks/deploy.md:23`) |
| Deploy automático | ⚠️ | edges ✅ (`deploy-functions.yml`); front ❌ pelo registro mais recente (2.4-A); banco manual por agente (2.4-B) |
| Rollback | ⚠️ | edge: `source_ref` e `rollback_to_last_success` (`deploy-functions.yml:50,65,143-184`), sem ensaio registrado e sem citar o segundo no `docs/DEPLOYMENT.md`; front: Instant Rollback da Vercel (`docs/runbooks/deploy.md:29-34`), dependente de conta hoje travada; banco: sem DOWN (`docs/runbooks/deploy.md:62-65`), 527 de 1.309 migrations têm bloco `-- Rollback:` (301 das últimas 400) |
| Semver + changelog | ❌ | `package.json` 0.2.0; `CHANGELOG.md` parado em `[Unreleased]` com última entrada de 08/10 (`:8,31-33`), release "1.0.0 - 2024-XX-XX" (`:61`), links para o repositório legado (`:88-89`), `.nvmrc (v20)` (`:16`) contra `engines.node >= 24`; nenhuma ferramenta de release; tags locais = 0 (remoto NÃO VERIFICADO) |
| Cache de dependências | ✅ | `ci.yml:58-63,545-550` |
| Notificação de falha | ⚠️ | só issue no GitHub (`notifica-falha-main.yml:39-77`), sem canal direto para o dono e sem dedupe |
| Branch protection | ⚠️ | 4 checks, `strict`, `enforce_admins`, histórico linear, squash-only, 0 aprovações, 0 rulesets (`scripts/ci/github-settings-baseline.json:1`); estado vivo NÃO VERIFICADO; ver 2.4-G |
| `supabase gen types` no pipeline | ✅ | `types-sync.yml` (push de migration + semanal, Gates 1 e 2, PR automática) |

### 2.4 Achados

**A. O front não está sendo publicado (registro até 20/12).** `docs/agentes/vercel-deploy.md:42-49` (08/12, conta bloqueada por fatura), `:58-84` (14/12, `DEPLOYMENT_PAUSED`, alias responde 503) e `:86-119` (20/12, limite de builds do plano; "merge em `main` **não** está colocando front no ar, e nenhuma tela mergeada desde então está visível para o usuário final", `:107-108`). O domínio principal serve outra versão, a V3 (`docs/agentes/vercel-deploy.md:10`; `front-release-targets.yml:78-80`). Estado em 25/12: NÃO VERIFICADO (sem rede). Efeito colateral: `front-release-targets` falha a cada hora e a cada push, e cada falha vira comentário novo em issue.

**B. DDL de produção entra fora do pipeline.** A regra vigente é aplicar por `db_query` do MCP (service_role, SQL arbitrário), feito por agente depois do merge (`docs/agentes/banco.md:56-58,40`). O workflow com dry-run, hash e aprovação existe mas "hoje não é o caminho padrão" (`db-migrate.yml:18-27`) e não tem nenhuma execução verde com `apply=true` observada desde a correção de 31/10 (`docs/agentes/banco.md:62-65`). O único gate é a palavra do dono no chat (`AGENTS.md:70`). O detector de drift roda **uma vez por semana** (`db-live-guard.yml:21`), embora três documentos digam "diário" ou "no push" (`docs/runbooks/slo.md:29`, `docs/runbooks/revisao-7-dias-pos-go-live.md:22`, `docs/agentes/github-ci.md:106-107`).

**C. Segredo de banco de produção fora de environment e junto de dependência não fixada.** `contexto.yml:228` lê `secrets.SUPABASE_DB_URL` num job sem `environment`; o README recomenda que a URL use o usuário `postgres`, com `BYPASSRLS` (`scripts/supabase_snapshot/README.md:39-42`; a sessão é aberta em modo somente leitura pelo script, o que protege contra erro, não contra uso indevido da credencial). O mesmo job instala `psycopg[binary]>=3.1,<4` sem versão exata nem hash (`contexto.yml:193`; `scripts/supabase_snapshot/requirements.txt:1`). O contrato que prende segredos a environments não cobre esse (`scripts/ci/secrets-environments.unit.mjs:72-92`). Qual usuário está de fato no segredo: NÃO VERIFICADO. Isso contorna o desenho do `producao-ddl`, que exige revisor.

**D. Vermelho normalizado.** Três fontes de falha permanente sem relação com o código: check `Vercel – zapp_web_v2` em toda PR (`docs/agentes/vercel-deploy.md:92-95,112-113`), check `Supabase Preview` em toda PR (`docs/agentes/github-ci.md:67-81`, que já avisa: "treina agente e dono a ignorar CI vermelha") e `front-release-targets` na main. Em 14/11 eram 24 issues de bot entre 52 abertas (`PENDENCIAS.md:255-258`).

**E. Fila do Actions já travou merges.** Em 12–13/12 runs ficaram horas em `queued`, voltavam `cancelled`, e o `ci-gate` reprovava por job cancelado: "nenhuma PR mergeia enquanto a fila não drenar" (`docs/pendencias/_RECENSO-2026-12-13.md:26-40`). Com ~17 jobs por push de PR, CI inteiro repetido no push da main e 98 runs agendados por dia, o gargalo é concorrência de runner, não custo (repositório público, `docs/agentes/github-ci.md:8`).

**F. Compensações da ADR-004 encolheram sem nova ADR.** Em 05/09 a decisão de 0 aprovações se apoiava em `Contrato DB offline` obrigatório, CodeQL por PR e `required_conversation_resolution` (`docs/adr/ADR-004-branch-protection-solo-maintainer.md:17-26,33-41`). Hoje: `Contrato DB offline` saiu dos obrigatórios; CodeQL saiu do PR (`codeql.yml:17-19`); o baseline não monitora resolução de conversas; o revisor Copilot falhava em todos os runs por firewall em 31/10 (`docs/ci/PENDENCIAS.md:22-24`; hoje NÃO VERIFICADO). `codeql.yml:68-69` ainda afirma que o check é obrigatório; `docs/agentes/github-ci.md:111-112` diz que não é.

**G. Branch protection já sumiu e já regrediu.** O comentário do próprio workflow registra que a `main` estava sem proteção (API 404) no período em que a fila ficou desligada, de 18/10 até a verificação de 24/11 (`auto-update-pr-branch.yml:34-41`); e um `PUT` completo de agente já derrubou o `strict` três vezes (`docs/agentes/github-ci.md:55-57`). Os agentes operam com a mesma identidade do dono (`deploy-functions.yml:103-106`), então `enforce_admins` e "revisor obrigatório" de environment não são controles independentes. `default_workflow_permissions` segue `write` (gap de 28/11 aberto; `scripts/ci/github-settings-baseline.json:1`).

**H. Deriva entre workflow e documentação.** `contexto.yml:10` se chama "(10 min)" e `AGENTS.md:99`, `CONTRIBUTING.md:41-42` repetem; o cron é `3 * * * *` (`contexto.yml:45`) e um comentário ainda calcula "144 runs/dia" (`:233`). `docs/agentes/github-ci.md:60-62` e `docs/ci/ARQUITETURA_SEM_DESPERDICIO.md` (R1) dizem que `auto-update-pr-branch.yml` foi removido em 14/11; ele existe, com cron. A lista de agendamentos (`docs/agentes/github-ci.md:103-105`) omite `contexto`, `auto-update` e `scorecard`; a lista de 26 workflows (`:91-96`) omite `dependency-review`. `.github/dependabot.yml:88` cita um job `Lint & TypeCheck` com `go test` que não existe.

**I. Itens menores.** `talkx-status-regen` sem `timeout-minutes`; `ubuntu-latest` em 2 workflows contra `ubuntu-24.04` nos demais; `auto-update-pr-branch.yml` sem `permissions` no topo; orçamento de `total-assets` subiu 4100 → 4200 → 4240 → 4280 a cada saturação (`performance-budget.json`, campo `total-assets`), e o JS inicial tem teto de 325 KB contra os 250 KB do roteiro; convenção de commit só é cobrada por hook local, que não roda no caminho de escrita por MCP (`docs/agentes/github-ci.md:13-16`), e o título da PR — que vira o commit do squash — não é validado no CI; 6 workflows aprovam os próprios runs com `actions: write` e ligam auto-merge em PR de robô.

### 2.5 Re-verificação dos gaps de 28/11

| Gap de 28/11 | Hoje | Evidência |
|---|---|---|
| DB Guard vermelho por falso positivo | **Fechado** | ver 1.5 |
| 15 alertas do Scorecard (permissões, pins) | **Parcial / não verificável** — 161/161 actions fixadas; `pip` sem hash (`contexto.yml:152,193`, `ci.yml:463`); 1 workflow sem `permissions` no topo; alertas abertos NÃO VERIFICADO |
| `default_workflow_permissions = write` | **Aberto** | baseline, chave `workflow_permissions` |
| 0 revisões obrigatórias | **Aberto, com compensações menores** | 2.4-F |

### 2.6 Gaps para 10/10

1. Front publicando a cada merge, com verificação verde, e uma só versão no domínio principal.
2. DDL de produção só por pipeline com dry-run, aprovação e drift diário.
3. Preview por PR (ou substituto verificável).
4. Checks obrigatórios cobrindo banco, E2E e cobertura.
5. Segredos de produção só em environment protegido; dependências de job com segredo fixadas por hash.
6. Identidade dos agentes separada da do dono.
7. Semver, tags, releases e changelog gerados.
8. Zero vermelho herdado; notificação com dedupe e canal direto.
9. Rollback ensaiado nas três trilhas.
10. Documentação de CI sem deriva (guardas cobrindo cron e lista de workflows).

### 2.7 Ações corretivas

| # | Ação | Impacto | Esforço | Tipo | Arquivos | Critério de aceite |
|---|---|---|---|---|---|---|
| C1 | Restabelecer o deploy do front e decidir o domínio | Alto | Baixo (dono) | Processo/Config | Vercel; `vars.ZAPP_PROD_TARGET`; `docs/agentes/vercel-deploy.md` | `V2 · alias Vercel` verde em 3 pushes seguidos; `/version.json` = SHA da main |
| C2 | DDL só por pipeline | Alto | Médio | Config/Processo | `db-migrate.yml`, `docs/agentes/banco.md:56-66`, MCP de produção | 1 apply verde registrado; MCP do dia a dia com papel sem DDL; `banco.md` e `CONTRIBUTING.md:93` dizendo o mesmo |
| C3 | Ampliar checks obrigatórios | Alto | Baixo | Config | branch protection, `scripts/ci/github-settings-baseline.json`, `docs/agentes/github-ci.md:31` | baseline com `Contrato DB offline` e E2E; nova ADR substituindo a 004 |
| C4 | Prender `SUPABASE_DB_URL` a environment, papel dedicado e pip com hash | Alto | Baixo | Config | `contexto.yml:171-240`, `scripts/supabase_snapshot/requirements.txt`, `scripts/ci/secrets-environments.unit.mjs` | job declara `environment: banco-leitura`; contrato cobre o segredo; `pip install --require-hashes` |
| C5 | `default_workflow_permissions: read` + `permissions: {}` no topo que falta | Médio | Baixo | Config | settings; `auto-update-pr-branch.yml:49` | baseline e Scorecard sem alerta de token |
| C6 | Drift diário e CodeQL no push da main | Médio | Baixo | Config | `db-live-guard.yml:21`, `codeql.yml:16-23` | cron diário; SAST por commit da main |
| C7 | Substituto de preview | Médio | Médio | Config | `scripts/vercel/ignore-build.sh`, `docs/DEPLOYMENT.md:25` | preview por rótulo `preview` na PR, ou docs corrigidos dizendo que não há |
| C8 | Tirar o vermelho herdado e dar dedupe ao alerta | Médio | Baixo | Config/Processo | integração Supabase↔GitHub; projeto Vercel legado; `notifica-falha-main.yml:53-77` | PR nova sem check vermelho alheio; 1 comentário por causa, não por run |
| C9 | Release semanal com tag e notas | Médio | Médio | Config | novo `release.yml`, `CHANGELOG.md`, `package.json` | tag `v0.x.y` semanal; changelog gerado; título de PR validado no CI |
| C10 | Prettier no diff | Baixo | Baixo | Config | `ci.yml` (job `lint-ratchet`) | PR com arquivo desformatado reprova |
| C11 | Guardas de deriva dos docs de CI | Baixo | Baixo | Código | `scripts/ci/ci-docs-baseline.unit.mjs`, `contexto.yml:1-10,233`, `docs/agentes/github-ci.md:60-62,91-105` | teste falha se cron ou lista de workflows divergir |
| C12 | Ensaio trimestral de rollback | Médio | Baixo | Processo | `docs/DEPLOYMENT.md`, `docs/runbooks/deploy.md` | registro datado de rollback de edge (`dry_run`) e de front; guarda exigindo `-- Rollback:` em migration nova |
| C13 | Reduzir carga da fila | Médio | Médio | Config | `ci.yml` (pular no push quando a árvore = head da PR), `front-release-targets.yml:13` | fila sem espera > 10 min em semana normal |
| C14 | Higiene | Baixo | Baixo | Config | `talkx-status-regen.yml`, `automation-local.yml:32`, `vercel-env-cleanup.yml:40` | todo job com `timeout-minutes`; runner fixado |
| C15 | Vigiar validade do PAT do settings-guard | Baixo | Baixo | Processo | `settings-guard.yml:56-62` | lembrete 15 dias antes do vencimento; guard nunca cai em "não verificável" |

Trechos:

```yaml
# C4 — contexto.yml
banco:
  environment: banco-leitura        # segredo sai do nível do repositório
  steps:
    - run: python3 -m pip install --require-hashes --only-binary :all: -r scripts/supabase_snapshot/requirements.lock
```
```js
// C8 — notifica-falha-main.yml: só comenta quando a causa muda
const marcador = `<!-- sha:${wf.head_sha} wf:${wf.workflow_id} -->`;
if (existente) {
  const { data: cs } = await github.rest.issues.listComments({ owner, repo, issue_number: existente.number, per_page: 100 });
  if ((cs.at(-1)?.body ?? existente.body ?? '').includes(`wf:${wf.workflow_id}`)) return; // mesma falha, sem ruído
}
```
```yaml
# C9 — título da PR vira o commit do squash: validar no CI
- name: Título da PR no padrão de commit
  if: github.event_name == 'pull_request'
  env: { PR_TITLE: "${{ github.event.pull_request.title }}" }
  run: printf '%s\n' "$PR_TITLE" > "$RUNNER_TEMP/t" && node scripts/ci/commit-msg-lint.mjs "$RUNNER_TEMP/t"
```

### 2.8 Nota — **6,5** (28/11: 8 → caiu 1,5)

A metade "CI" continua acima da média: actions 100% fixadas, permissões por job, lint dos próprios workflows, deploy de edge com atestado, smoke e rollback, typecheck zerado, flaky de 28/11 corrigido. A nota cai pela metade "CD" e pelo perímetro: front sem publicar desde 08/12 pelo último registro, DDL de produção aplicado por agente fora do pipeline, preview desligado, sem versão/tag/changelog, testes de banco e E2E fora dos obrigatórios, um segredo de banco de produção fora de environment, e vermelho permanente em toda PR. Se o deploy do front tiver sido restabelecido depois de 20/12 (não verificável aqui), a nota seria 7.

Caminho: **6,5 → 7,5** com C1, C3, C4, C5, C8 (quick wins, 3 dependem do dono); **7,5 → 8,5** com C2, C6, C9, C11, C12; **8,5 → 10** com identidades separadas, preview real, staging e rollback ensaiado nas três trilhas.

---

## 3. Dimensão 20 — Operações (processos do time)

### 3.1 Item a item do roteiro

| Item | Estado | Evidência |
|---|---|---|
| Git flow documentado | ✅/⚠️ | `AGENTS.md:59-75` é claro (branch por tarefa, squash, nunca na main, quando chamar o dono) e parte é imposta: squash-only e histórico linear (baseline), hooks de mensagem/lint/typecheck (`.husky/*`). Ressalvas: `CONTRIBUTING.md` descreve outro fluxo (3.2-A); os hooks não rodam no caminho de escrita por MCP (`docs/agentes/github-ci.md:16`); `AGENTS.md:69-70` põe "workflow" tanto na lista do que o agente mergeia sozinho quanto na do que exige o dono. |
| Code review (quem, SLA) | ❌ | 0 aprovações por decisão (`docs/adr/ADR-004…:30`); o dono não revisa diff (`AGENTS.md:19-20`); o agente mergeia a própria PR (`AGENTS.md:69`). `CODEOWNERS:11` diz "todas as mudanças requerem aprovação do admin" — sem efeito. Compensações automáticas: SonarCloud por app (`.sonarcloud.properties:1`), CodeQL diário, guardas de CI; nenhuma é check obrigatório de revisão, e as da ADR-004 encolheram (2.4-F). Sem SLA. |
| Deploy documentado | ⚠️ | Existe em três lugares que divergem: `docs/DEPLOYMENT.md:56,81-92` (edges automáticas no push), `docs/runbooks/deploy.md:38` (edges "manual… **não** é automático em push"), `docs/agentes/vercel-deploy.md:23-28` (automático). Times diferentes (`juca1` × `tipromos-projects`/`promo-brindes-2027`), contagem de checks diferente (3, 4 ou 6). |
| Hotfix | ❌ | Não há procedimento escrito: `grep -rn -i hotfix` em `AGENTS.md`, `CONTRIBUTING.md`, `docs/agentes`, `docs/runbooks`, `docs/INCIDENT-RUNBOOK.md`, `docs/DEPLOYMENT.md` não devolve nada; a única menção é a ADR-004 (`:12`). |
| Gestão de incidentes | ⚠️ | `docs/INCIDENT-RUNBOOK.md` tem severidades com RTO (`:30-37`), 6 cenários e modelo de postmortem (`:228-262`). Mas é a v1.0 de 11/04, com revisão trimestral vencida desde 11/07 (`:348`), cita canal "Slack #incidents" (`:315`), comandos da Evolution API antiga (`:100-118`; o sistema usa Evolution GO) e dois links para arquivos que não existem (`:341-342`). Post-mortems guardados: **1** (`docs/audits/incidente-testes-vazando-producao-2026-10-03.md`, fora do modelo) mais o runbook `docs/runbooks/auth-pendurado-saturacao-postgres.md`. Sem registro formal: front sem deploy desde 08/12, `main` sem proteção (2.4-G), 6 workflows apagados por acidente (`scorecard.yml:7-11`), lockout de login quebrado em produção por ordem de DDL (`docs/agentes/banco.md:86-88`), fila do Actions travada em 12/12. |
| Backlog técnico visível | ⚠️ | Visível demais e sem fonte única (3.2-B). |
| Rotina de dependências | ✅/⚠️ | Dependabot semanal para bun, actions, gomod e docker, minor/patch agrupados (`.github/dependabot.yml:10,31-37,56,95,114`); `dependency-review` por PR; `bun audit` no gate. Faltam: política para major (ignorados, `:39-42`, sem calendário), auto-merge do grupo semanal, e bump de actions fica parado esperando o dono (`HANDOFF_NEXT_SESSION.md:17`). |
| Rotina de revisão de segurança | ✅/⚠️ | Agendadas: Scorecard semanal, CodeQL diário, `settings-guard` diário, `branch-hygiene` semanal com SLA de alertas de code scanning (`branch-hygiene-audit.yml:183-199`), `db-live-guard` semanal. Falta o lado humano: P0 de segurança que dependem do dono ficam semanas abertos (3.2-C) e não há revisão periódica de segredos/tokens (PAT de 90 dias, `settings-guard.yml:56-58`). |
| Troubleshooting | ⚠️ | `docs/TROUBLESHOOTING.md` (414 linhas), última atualização 12/04 (`:414`); manda rodar `supabase functions deploy evolution-api` direto (`:208`), o que a regra atual proíbe (`AGENTS.md:92`). Há 15 runbooks em `docs/runbooks/`, parte recente. |
| Comunicação de mudanças | ❌ | Sem release notes para dono ou usuários; `CHANGELOG.md` parado (2.3); changelogs por módulo parados em outubro, salvo Talk X (09/12). Com ~830 PRs entre 14/11 (#3113, `PENDENCIAS.md:147`) e 25/12 (#3941), ninguém fora do repositório sabe o que mudou. |

### 3.2 Achados

**A. Os documentos de processo se contradizem.**

| Assunto | Um documento diz | Outro diz |
|---|---|---|
| Quem mergeia | "o agente… **nunca** mergeia por conta própria" (`CONTRIBUTING.md:36`) | "Mergeie sem aprovação… PR sua pronta" (`AGENTS.md:69`) |
| DDL em produção | "passa por `db-migrate.yml` com aprovação humana" (`CONTRIBUTING.md:93`) | "por `db_query` do MCP oficial" (`docs/agentes/banco.md:56`) |
| Agente em produção | "Agente não acessa produção" (`docs/runbooks/revisao-7-dias-pos-go-live.md:9`) | agente aplica DDL em produção (`docs/agentes/banco.md:56-58`) |
| Checks obrigatórios | 6 (`CONTRIBUTING.md:58-69`) · 3 (`docs/runbooks/deploy.md:26-27`) · 4 antigos (`ADR-004:18-19`) | 4 atuais (`docs/agentes/github-ci.md:31`) |
| Branch de trabalho | `dia/AAAA-MM-DD` (`CONTRIBUTING.md:35`) | `claude/<tipo>-<slug>-<AAMMDD-HHMM>` (`AGENTS.md:65`) |
| E2E logado | contra produção (`TESTING_CONVENTION.md:63`) | backend descartável (`e2e-logado.yml:8`) |
| Stack | React 18, testes em `node:test` (`CONTRIBUTING.md:25,53`) | React 19, Vitest |

`AGENTS.md:3-4` resolve a precedência ("vencem `docs/`"), o que salva o agente; mas quem lê `CONTRIBUTING.md` ou um runbook recebe a regra errada.

**B. Quatro backlogs paralelos, nenhum é a fonte.**
- `PENDENCIAS.md` (raiz): três blocos datados de 12, 14 e 15/11; mistura relatório de sessão com decisões do dono; contém instrução já superada (apagar o secret `VERCEL_READONLY_TOKEN`, `:139`, usado pelo workflow restaurado).
- `docs/pendencias/`: 1.108 cartões. O próprio recenso diz que o índice `_ordem.md` não é mantido por script e está defasado (`docs/pendencias/_ESTADO_REAL.md:3-5`), que 17% são o mesmo item repetido (`:23-33`) e que 31% dos P1 "não entregues" já estavam entregues (`:43`). O campo `Estado` tem 26 grafias (Anexo A-12). O ledger parou de atualizar em 12/12 por causa da fila do CI (`_RECENSO-2026-12-13.md:26-40`).
- `docs/plans/PLANO_PENDENCIAS_300_ETAPAS_2026-12-23.md`: 300 etapas priorizadas (P0 21 · P1 170), **0 de 300** marcadas; a planilha de origem e o anexo das etapas sensíveis ficam fora do repositório, na máquina do dono (`:9,13-14`); não cita `docs/pendencias/` e não é citado por `AGENTS.md`.
- Issues do GitHub e `HANDOFF_NEXT_SESSION.md` (revisado em 02/11).
Somam-se 114 arquivos `PLANO_*`, 14 `HANDOFF*` e 335 arquivos em `docs/audits/`. É backlog exaustivo, não utilizável: não há uma tela que responda "o que vem agora e o que espera o dono".

**C. Decisões do dono sem prazo.** Itens que só ele resolve e seguem registrados como abertos: revogar token do GitHub vazado — P0 desde 08/10, "sem evidência de revogação" (`docs/pendencias/revogar-token-github-vazado-tl099.md:3,17-18`); 7 segredos de servidor no target `preview` da Vercel desde 14/11 (`PENDENCIAS.md:203-226`; `vercel-env-cleanup.yml:8-16`); nenhum dos 10 usuários com MFA (`PENDENCIAS.md:354`); app do Supabase criando preview em projeto errado (`PENDENCIAS.md:239-253`); conta Vercel travada desde 08/12. Estado em 25/12 de cada um: NÃO VERIFICADO. O processo "chame o dono" não tem fila única, prazo nem escalonamento.

**D. Identidade única.** Agentes e dono operam pela mesma conta (`deploy-functions.yml:103-106`), então "revisor obrigatório" em `producao-ddl` não distingue quem aprovou, e o perímetro pode ser alterado pelo mesmo ator que ele deveria conter (2.4-G).

**E. O que funciona bem.** Regras para agente curtas e com precedência explícita (`AGENTS.md`); "pronto = mergeado + deploy confirmado + comportamento verificado" (`AGENTS.md:41-42`); guardas que derrubam o CI quando documento e código divergem (`ESTADO.md:9-18`, `TESTING_CONVENTION.md:54-55`); higiene semanal de branches e PRs paradas; alertas com dedupe por causa em `db-live-guard` e `e2e-logado`; recensos honestos do próprio backlog.

### 3.3 Re-verificação dos gaps de 28/11

| Gap de 28/11 | Hoje | Evidência |
|---|---|---|
| Revisão humana zerada (ADR-004) | **Aberto, compensações menores** | 2.4-F |
| Sem release notes | **Aberto** | 3.1, última linha |

### 3.4 Gaps para 10/10

1. Uma fonte única de backlog, com fila separada do que espera o dono, prazo e idade de cada item.
2. Documentos de processo coerentes entre si, com guarda de deriva.
3. Procedimento de hotfix escrito e ensaiado.
4. Post-mortem para todo incidente SEV-1/2, guardado em um lugar só, com ações rastreadas.
5. Revisão independente (identidade separada + segundo par de olhos automático obrigatório).
6. Runbook de incidentes e troubleshooting atualizados ao stack real.
7. Release notes periódicas em linguagem de negócio.
8. Política de major e auto-merge de dependências; calendário de rotação de segredos.

### 3.5 Ações corretivas

| # | Ação | Impacto | Esforço | Tipo | Arquivos | Critério de aceite |
|---|---|---|---|---|---|---|
| O1 | Backlog único | Alto | Médio | Processo/Código | `docs/pendencias/`, `PENDENCIAS.md`, `docs/plans/PLANO_PENDENCIAS_300_ETAPAS_2026-12-23.md`, novo `scripts/pendencias/gerar-indice.mjs` | um índice gerado (estado normalizado em enum, sem duplicata); os outros três viram ponteiro para ele; guarda reprova `Estado` fora do enum |
| O2 | Fila do dono com prazo | Alto | Baixo | Processo | novo `FILA_DO_DONO.md` (gerado de O1) | no máximo 10 itens, cada um com data de abertura, risco em uma frase e a ação exata; P0 de segurança com prazo de 7 dias; resumo semanal enviado ao dono |
| O3 | Reconciliar documentos de processo | Alto | Baixo | Documentação | `CONTRIBUTING.md:25,35-36,53,58-69,93`, `docs/runbooks/deploy.md:15,26-27,38`, `TESTING_CONVENTION.md:63-70`, `CODEOWNERS:11`, nova ADR-012 | nenhuma linha da tabela 3.2-A sobra; guarda de deriva cobre checks obrigatórios e fluxo de DDL |
| O4 | Runbook de hotfix | Médio | Baixo | Documentação | novo `docs/runbooks/hotfix.md`, link em `AGENTS.md` | passos abaixo; 1 ensaio registrado |
| O5 | Post-mortems | Médio | Baixo | Processo/Documentação | novo `docs/postmortems/` + modelo de `docs/INCIDENT-RUNBOOK.md:228-262` | 5 retroativos (os de 3.1) + regra "SEV-1/2 = post-mortem em 48 h"; ações viram cartões de O1 |
| O6 | Identidade separada e revisão obrigatória | Alto | Médio | Config/Processo | GitHub App ou usuário-máquina para agentes; branch protection; environments | commits de agente com autor distinto; `producao-ddl` aprovado só pela conta do dono; um check de revisão automática obrigatório |
| O7 | Atualizar runbook de incidentes e troubleshooting | Médio | Baixo | Documentação | `docs/INCIDENT-RUNBOOK.md:19-27,100-118,315,341-348`, `docs/TROUBLESHOOTING.md:192-208,393-414` | sem link quebrado, sem Slack, comandos do Evolution GO, data de revisão futura |
| O8 | Notas de versão semanais | Médio | Baixo | Processo/Código | novo `scripts/release/notas-semanais.mjs`, `CHANGELOG.md` | toda segunda: "o que mudou para o atendente / para o gestor" em PT-BR, gerado dos títulos das PRs |
| O9 | Política de dependências | Baixo | Baixo | Config/Processo | `.github/dependabot.yml`, `docs/agentes/github-ci.md` | auto-merge do grupo semanal com CI verde; janela trimestral para major; bump de actions em lote mensal aprovado pelo dono |
| O10 | Calendário de segurança | Médio | Baixo | Processo | issue recorrente + `docs/runbooks/secret-rotation.md` | checklist mensal (Scorecard, alertas no SLA, validade de PAT, rotação) fechado com data |

Conteúdo mínimo de O4:

```markdown
# Hotfix em produção
1. Abra issue "[hotfix] <sintoma>" com severidade (SEV-1/2) e horário.
2. Branch `claude/fix-<slug>-<AAMMDD-HHMM>` a partir da main; diff mínimo; teste que falha sem o fix.
3. PR com rótulo `hotfix`: os checks obrigatórios valem; nada de pular gate. Se o gate estiver preso
   na fila, cancele os runs agendados em andamento antes de pensar em bypass.
4. Front: confirme `/version.json` = SHA. Edge: confirme o run do deploy-functions. Banco: só com o dono.
5. Não resolveu em 30 min → rollback (front: Instant Rollback; edge: `rollback_to_last_success`).
6. Post-mortem em 48 h em `docs/postmortems/`.
```

### 3.6 Nota — **6** (28/11: 8 → caiu 2)

Há muito processo escrito e automatizado, e a parte de fluxo Git e higiene é boa. A nota cai porque o laço operacional de fato tem falhas que a nota 8 não refletia: documentos de processo contraditórios em pontos centrais (quem mergeia, como o DDL entra), nenhuma revisão independente e compensações encolhidas, quatro backlogs sem fonte única, decisões P0 do dono abertas há semanas sem prazo, nenhum procedimento de hotfix, runbook de incidentes vencido, um único post-mortem guardado e nenhuma comunicação de mudança.

Caminho: **6 → 7** com O2, O3, O4, O7 (dias, quase só documentação); **7 → 8** com O1, O5, O8, O10 (sprint); **8 → 10** com O6 e rotinas sustentadas por três meses.

---

## 4. Os 10 achados mais graves (ordem de risco)

1. Front sem deploy pelo último registro; merges não chegam ao usuário — `docs/agentes/vercel-deploy.md:86-119`.
2. DDL de produção aplicado por agente via MCP, fora do pipeline aprovado — `docs/agentes/banco.md:56-66`; `db-migrate.yml:18-27`.
3. Cobertura não é medida nem imposta no CI — `ci.yml:354-356`; `scripts/ci/ci-artifacts.unit.mjs:203`.
4. Testes de RLS/banco e E2E fora dos checks obrigatórios, com auto-merge e 0 revisões — `scripts/ci/github-settings-baseline.json:1`; `ci.yml:475`.
5. `SUPABASE_DB_URL` de produção em job sem environment, com `pip` sem hash — `contexto.yml:193,228`.
6. 93 suítes SQL fora do CI; `ingest_inbound_message` sem teste automático — `supabase/tests/ingest_inbound_message_reabre_conversa.sql:1-20`; `scripts/ci/check-test-inventory.mjs:2-14`.
7. Teste de RLS tautológico — `src/__tests__/rls-boundary.test.ts:93-102`.
8. Documentos de processo contraditórios — `CONTRIBUTING.md:36,93` × `AGENTS.md:69` × `docs/agentes/banco.md:56`.
9. Quatro backlogs sem fonte única; P0 do dono sem prazo — `docs/pendencias/_ESTADO_REAL.md:3-5,21-33`; `docs/pendencias/revogar-token-github-vazado-tl099.md:3`.
10. Preview por PR desligado e sem release/tag/changelog — `scripts/vercel/ignore-build.sh:6-13`; `CHANGELOG.md:8,61,88`.

---

## Anexo A — comandos de medição (rodados em `raiz do repositório`)

- **A-1 Inventário por tipo:** `git ls-files 'src/**' | grep -E '\.(test|spec)\.(ts|tsx)$' | wc -l` → 2.342 (84 em `src/vendor/`); `git ls-files 'tests/**' | wc -l` → 101; `git ls-files 'e2e/**' | grep -E '\.spec\.ts$' | wc -l` → 57; `git ls-files 'supabase/functions/**' | grep -cE '\.test\.ts$'` → 279; `ls scripts/db-audit/*.test.sh | wc -l` → 238; `ls scripts/db-audit/*.test.mjs | wc -l` → 56; `git ls-files 'supabase/tests/**' | sed 's/.*\.//' | sort | uniq -c` → 93 sql, 5 sh (1 não é `.test.sh`); `git ls-files 'scripts/ci/**' | grep -cE '\.unit\.mjs$'` → 198.
- **A-2 Casos e asserções:** script Python (`-I`) com regex `^\s*(it|test)(\.each\(...\)|\.fails|\.todo)?\(` e `Deno\.test\(` por grupo; `expect(`/`assert*` para densidade.
- **A-3 skip/only/todo/fails:** `git ls-files 'src/**' | grep -E '\.(test|spec)\.' | xargs grep -E -c '<padrão>'` somado. Resultado `src`: `.skip` 0 · `.only` 0 · `.todo` 40 (17 arquivos) · `.fails` 14. `it.fails`: `useForwardMessage.test.ts:195,313`; `useInboxBulkActions.test.ts:877`; `useQuarantineMedia.test.tsx:145,247`; `useTalkXTemplates.test.ts:622,735`; `useGeoBlocking.test.ts:468`; `formatters.test.ts:150,156`; `quarantineStore.test.ts:94,240`; `SipCallAdapter.test.ts:272`; `evolution.service.test.ts:343`. E2E: `test.skip` 19, `test.fixme` 1, `test.only` 0. Deno: `ignore: true` 3.
- **A-4 Contrato por leitura de fonte:** script Python classificando cada `tests/contracts/*.test.ts` por presença de `readFileSync|readFile(|readdirSync` e de import relativo para `supabase/functions|src|api|server|scripts` → 57 só leem · 15 leem e importam · 24 só importam · 5 outros.
- **A-5 Mocks compartilhados:** `grep -rl "test/mocks/" src --include='*.test.ts*' | wc -l` → 92; `vi.mock('@/integrations/supabase/client'` em 1.015 arquivos.
- **A-6 Esperas reais:** `grep -l -E "await new Promise\(\s*\(?r(esolve)?\)?\s*=>\s*setTimeout"` em testes de `src` → 65 arquivos.
- **A-7 RLS por tabela:** tabelas `public` do snapshot de produção (`jq -r '.db.tables[]|select(.schema=="public")|.name' snapshot.json` → 271, todas com `rls_enabled`), cruzadas com o texto dos 155 testes de `scripts/db-audit` + `supabase/tests/db-audit` que contêm `SET ROLE anon|authenticated` → 138 citadas (citar ≠ provar a policy: limite superior).
- **A-8 SQL de mesa:** `grep -rn -E 'supabase/tests/[a-z_0-9]+\.sql' scripts/db-audit/*.test.sh scripts/ci/*.mjs .github/workflows` → 1 ocorrência, em comentário; `grep -l ingest_inbound_message scripts/db-audit/*.test.*` → vazio.
- **A-9 Carga:** `git ls-files | grep -iE 'k6|artillery|locust|loadtest'` → nada de ferramenta (só CSVs de bancada em `docs/audits/`).
- **A-10 Edges:** 101 pastas; 96 com `.test.ts`; 85 com teste que importa `index.ts`; 16 sem: `ai-churn-analysis`, `ai-classify-tickets`, `ai-conversation-analysis`, `ai-conversation-summary`, `ai-enhance-message`, `classify-audio-meme`, `classify-emoji`, `classify-sticker`, `copilot-live`, `csp-report`, `eventos-despachante`, `eventos-inbox`, `get-mapbox-token`, `tarefas-api`, `tarefas-inbox`, `voice-agent`.
- **A-11 Workflows:** `grep -h -E '^\s*-?\s*uses:' .github/workflows/*.yml | grep -v -E '@[0-9a-f]{40}' | wc -l` → 0 de 161; `grep -n pull_request_target` → só comentário; `grep -n 'cron:'` para a agenda; script Python para permissões por job, environment, `timeout-minutes` e nomes de segredos.
- **A-12 Backlog:** `grep -h -m1 '^- \*\*Estado\*\*:' docs/pendencias/*.md | <normaliza> | sort | uniq -c` → 26 grafias; prioridade: P3 542 · P2 374 · P1 164 · P0 19; `grep -c '^- \[x\]' docs/plans/PLANO_PENDENCIAS_300_ETAPAS_2026-12-23.md` → 0 (de 300).
- **A-13 Migrations com rollback:** `grep -l -i -E '^-- *rollback' supabase/migrations/*.sql | wc -l` → 527 de 1.309.
- **A-14 Hooks/serviços sem teste:** `jq '.sem_teste' …/codigo/testes.json` → hooks 145, edges 5, serviços 5, telas 3; por pasta com `awk -F/`.
