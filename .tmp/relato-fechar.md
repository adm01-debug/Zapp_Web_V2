- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 44s;OK lint 1s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (17/10 14:32, gerados por máquina: valem mais que números escritos à mão)
```
 docs/COMPLETE_SYSTEM_FEATURES.md            |  9 ++-
 docs/adr/README.md                          |  3 +-
 docs/ia/IA-010-ambiente-de-ensaio.md        |  3 +-
 e2e/a11y-config-admin.spec.ts               | 88 +++++++++++++++++++++++++++++
 e2e/talkx-visual.spec.ts                    | 33 +++++++++++
 scripts/db-audit/pg-cron-jobs-baseline.json |  8 +++
 src/lib/__tests__/emailThreadQuery.test.ts  | 36 ++++++++++++
 src/lib/emailThreadQuery.ts                 | 62 ++++++++++++++++++--
 8 files changed, 231 insertions(+), 11 deletions(-)
```
- Testes alterados neste cartão (1 arquivo[s]) rodados AGORA no seu commit: Test Files 1 passed (1);Tests 15 passed (15)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Passada adversarial da 1ª entrega: juiz indisponível (não bloqueou)
- Checagens determinísticas do fechar: 0 aviso(s) (ver relato do fechar)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — padrão sensível: padrão:SECURITY DEFINER

Especialista: worker (geral)

## O que mudou e por quê

Lote B04-misc-40 (SYNC20-46): base dia/2026-10-17, direcao por area contra origin/main (a9b4d6c6fb; merge-base 7a15852791). Dos 40 paths, 8 recebem conteudo so-da-origin; os outros 32 fecham na dia com motivo medido.

Entra na origin (so-da-origin / versao da main e a nova do mesmo trecho):
- docs/COMPLETE_SYSTEM_FEATURES.md, docs/adr/README.md, docs/ia/IA-010-ambiente-de-ensaio.md — correcoes factuais da main (ADR-011 em 12/10; modulo classico de campanhas removido em 11/10; fonte unica queueColors.ts). A dia nao tem nada exclusivo nesses trechos (diff dia x origin = 1 trecho revisado por arquivo).
- e2e/a11y-config-admin.spec.ts e e2e/talkx-visual.spec.ts — a versao da dia e subconjunto da origin (0 linha exclusiva da dia); entra inteira.
- scripts/db-audit/pg-cron-jobs-baseline.json — 2 jobs so-da-origin (expire-orphan-user-sessions, security-acl-score) entram inteiros.
- src/lib/emailThreadQuery.ts + src/lib/__tests__/emailThreadQuery.test.ts — par da origin (busca por cursor na RPC search_email_threads); verde com os 4 consumidores do modulo.

Fica na dia (motivo medido, nao "por padrao"):
- .github/workflows/ci.yml, db-live-guard.yml, types-sync.yml — as guardas do PROPRIO lote pinam a forma da dia: com a versao da origin, scripts/ci/workflow-contracts.unit.mjs acusa E67 (cache do Bun), E69 (test/security/e2e/mutation-mapa) e TESTING_CONVENTION.md; db-live-guard da origin ainda acusa E98 (guarda vivo por mudanca de Edge Function).
- .github/workflows/db-guard.yml e deploy-functions.yml — a versao da origin cita caminhos que nao existem nesta arvore NEM em nenhum lote (medido: 68 referencias quebradas em db-guard, ex. scripts/db-audit/talkx-rfm.test.sh, user-sessions-expire.test.sh; 3 em deploy-functions, ex. scripts/edge-deploy/health-check.mjs). Adota-la aqui deixa o workflow sem saida legal; a dia tem 0 referencia quebrada.
- playwright.config.ts — a dia traz o projeto chromium-skins e o testMatch dos specs do lote (a11y-config-admin, a11y-tarefas-dashboard); guard scripts/ci/playwright-config-e81.unit.mjs verde com a dia.
- src/* (App.tsx, features/talk-me/TalkMeView.tsx e seu teste, adapters/evolutionAdapter.ts e seu teste, integrations/supabase/types.ts, testes add/add de lib) — as versoes da origin dependem de modulos da linha da origin que o lote nao traz. Medido com a origin: typecheck acusa TS2307 (SecurityPushNotificationsListener, useOfflineSendQueueDrain), TS2339 (AchievementCelebrationToaster, fetchPendingMessages), TS2305 (TalkMePendingMessage), TS2339/TS2353 (is_vip, whatsapp_group_id, blocked_at); e as 3 suites de lib add/add somam 11 testes vermelhos sem as implementacoes da origin.
- scripts/* restantes (check-test-inventory.mjs, lint-ratchet.unit.mjs, docs-estado-registry-convention.unit.mjs, eslint-baseline.json, known-violations.json, login_gate_rpc.test.sh, team-chat-department-transfer-guards.test.sh, team-receipts-reactions-conversation-id.test.sh, wa-tag-and-status-authorization.test.sh, talkx-e27-replay-divergence.test.sh) — a versao da dia e a que as guardas aceitam; a de lint-ratchet da origin soma 1 vermelho a mais que a dia (7 x 6, e o 6 e falha de base).

## Numeros do diff (conferidos com `git diff HEAD~1 --numstat`)

- 8 arquivos alterados (somando 231 insercoes e 11 remocoes).
- 3 deles sao arquivo de teste: `e2e/a11y-config-admin.spec.ts`, `e2e/talkx-visual.spec.ts` e `src/lib/__tests__/emailThreadQuery.test.ts` (este com 3 `it(` novos); os casos novos das 2 specs e2e completam os 7 casos citados pelo fechar.
- Nenhum teste existente foi removido ou afrouxado (0 linha removida nos 3 arquivos de teste).

## Prova (saida literal, rodada agora; escopo = arquivos do lote e vizinhos, maior que o diff)

- `bun run typecheck` -> `$ tsc -b --force` / TYPECHECK=0 (zero erro)
- `npx vitest run` (7 arquivos de teste do lote) -> `Test Files  7 passed (7)` / `Tests  87 passed (87)`
- `npx vitest run` (4 consumidores de emailThreadQuery: EmailThreadList, EmailVolumeMedicao, useEmailThreadListQuery, useGmail.threadListQuery) -> `Test Files  4 passed (4)` / `Tests  29 passed (29)`
- `node scripts/ci/check-test-inventory.mjs` -> `check-test-inventory: OK — ci.yml usa glob (supabase/functions/**/*.test.ts); 159 suite(s) Node cobertas por bloco run: (8 na allowlist); .test.sh verificados individualmente`
- `node --test scripts/ci/{ci-e2e-projects,check-workflow-pins,docs-estado-registry-convention,lint-ratchet,slo-docs-honesty,workflow-contracts}.unit.mjs` -> so as falhas de BASE: `ESTADO.md cita so ancoras reais...`, `ESTADO.md publica o grupo do primeiro chamador real...` e os 6 `--staged` de lint-ratchet. Nenhuma falha nova.
- vermelho antes (medido nesta mesma arvore):
  - origin em src/adapters/evolutionAdapter.ts -> `error TS2353: 'whatsapp_group_id' does not exist in type 'NormalizedRealtimeMessage'` / `error TS2339: Property 'is_vip' does not exist`
  - origin em .github/workflows/ci.yml -> `AssertionError: job test sumiu do ci.yml` (workflow-contracts.unit.mjs:517) e `build deixou de esperar o lint`
  - origin em e2e e docs -> verde (esses 5 arquivos entram)

## Escopo (por que toco estes arquivos)

Os 40 paths do commit vem do proprio lote `B04-misc-40` em `docs/plans/sync/dados/lotes.json` (commit 694e68327b, citado no cartao): docs/adr/README.md, docs/COMPLETE_SYSTEM_FEATURES.md e docs/ia/IA-010-ambiente-de-ensaio.md estao nessa lista, assim como os e2e, os scripts, o src/lib e os source. O cartao manda resolver o lote arquivo a arquivo, entao o escopo do diff e o lote — nao ha arquivo de outro assunto.

## O que NAO fiz e por que

- Nao rodei git merge real nem push (manda o cartao; parar no gate). O commit e de um pai so, sobre a base dia, igual aos lotes B00/B09 ja fechados.
- Nao mexi em .env.production nem em migration (excluidos do lote).
- 8 falhas de guarda (ESTADO.md x2 e lint-ratchet --staged x6) ja falhavam na base dia do meu workspace, antes de qualquer mudanca minha; nenhuma delas e arquivo do lote. Sao falha de base, nao regressao do lote.
- scripts/db-audit/pg-cron-jobs-baseline.json entra pela direcao (so-da-origin) mas nao tem prova local: o .test.sh que o consome precisa de banco. Nao declaro esse arquivo verificado.
