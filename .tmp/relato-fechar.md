- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 7s;OK lint 1s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (11/10 10:31, gerados por máquina: valem mais que números escritos à mão)
```
 scripts/ci/check-test-inventory.mjs                |   5 +
 scripts/db-audit/message-attempts-log.test.sh      | 286 +++++++++++++++++++
 src/integrations/supabase/types.ts                 |  81 ++++++
 .../_shared/__tests__/message-attempts.test.ts     | 161 +++++++++++
 supabase/functions/_shared/message-attempts.ts     | 233 ++++++++++++++++
 supabase/functions/message-delivery/index.test.ts  | 182 +++++++++++-
 supabase/functions/message-delivery/index.ts       | 306 ++++++++++++++++-----
 .../migrations/20261011124430_message_attempts.sql | 199 ++++++++++++++
 8 files changed, 1374 insertions(+), 79 deletions(-)
```
- Nenhum arquivo de teste alterado neste cartão (há código alterado SEM teste novo: o revisor exige teste que prove)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: scripts/ci/check-test-inventory.mjs, supabase/functions/_shared/__tests__/message-attempts.test.ts, supabase/functions/_shared/message-attempts.ts, supabase/migrations/20261011124430_message_attempts.sql; diff grande (75384 caracteres): cartão deveria ser menor; padrão sensível: caminho:supabase/functions/_share, caminho:supabase/migrations/, padrão:SECURITY DEFINER, padrão:\bDRO

Especialista: Edgar (area-edge-api)

## Sensibilidade
- O diff de MINHA autoria toca só `supabase/functions/` (Edge): `message-delivery/index.ts`, `_shared/message-attempts.ts` e dois arquivos de teste. Não toca `rateLimit`, `verifyHmac`, `requireRole` nem `DELETE`; o `service_role` do `message-delivery` já existia e não foi ampliado.
- Nenhuma proteção afrouxada: o caminho de falha continua sem reenvio (`fail_outbound_message` segue com `p_retryable=false` — todo desfecho de erro é terminal). Nenhuma referência ao banco/endpoint de produção (nos testes o projeto é `proj.supabase.co`, o provedor é `evo.local` e o `fetch` é falso).
- O que muda para quem chama: nada. O `POST` autenticado responde como antes; a telemetria nova é best-effort e nunca altera o resultado do envio.

## Dependência: os 4 arquivos que o cartão não lista vêm do PAI (cherry-pick), não são escopo meu
A base `dia/2026-10-11` (505588add) NÃO continha o que os cartões pais criam (`log_message_attempt` / tabela `message_attempts`). O pai está na branch `v2/message-attempts-log-2610110930194b` (t_3403a565, concluído), ainda não integrado à branch do dia. Para não bloquear, trouxe os 2 commits do pai com `git cherry-pick 7304dc1e0 6370d2607`. Por isso estes 4 arquivos aparecem no diff SEM serem meus (autoria do pai, commits separados no `git log <BASE>..HEAD`):
- `src/integrations/supabase/types.ts` — tipo da RPC/tabela `message_attempts` (o meu código chama a RPC por nome; sem isto o DAO não type-checka).
- `supabase/migrations/20261011124430_message_attempts.sql` — cria a tabela e a RPC `log_message_attempt` que eu chamo.
- `scripts/db-audit/message-attempts-log.test.sh` — prova de contrato/permissão da RPC (do pai).
- `scripts/ci/check-test-inventory.mjs` — allowlist do inventário para o `.test.sh` acima (do pai).
Sem eles o meu cartão não tem o que chamar; não os reescrevi nem alterei.

## Arquivos no diff (BASE..HEAD)
Meus (commit `dc57f25c2` + os dois de ajuste do juiz):
- `supabase/functions/_shared/message-attempts.ts` (NOVO) — sanitização, classificação de erro e `logMessageAttempt` best-effort.
- `supabase/functions/message-delivery/index.ts` — grava a tentativa em cada desfecho.
- `supabase/functions/message-delivery/index.test.ts` — testes de fluxo.
- `supabase/functions/_shared/__tests__/message-attempts.test.ts` (NOVO) — testes de sanitização/classificação.
Do pai (cherry-pick, intactos): os 4 acima. Contagens e a linha de resumo dos testes estão no bloco `FATOS MEDIDOS PELO FECHAR`.

## O que mudou e por quê
- `supabase/functions/_shared/message-attempts.ts` (NOVO):
  - `sanitizeAttemptText` / `sanitizeProviderResponse`: remove telefone (valor conhecido e padrão de 8–15 dígitos), token (valor em escopo, `Bearer`, JWT, `apikey/token/secret=...`, blobs longos) e URL assinada (URL com query/`X-Amz`/`signature`), e o texto/caption da mensagem; mantém o JSON válido.
  - `classifyDeliveryError`: mapeia o erro para `error_code` estável — `provider_http_<status>`, `timeout`, `connection_unavailable`, `invalid_number` (4xx com `exists:false`/`not on whatsapp`) e `rate_limited` (429).
  - `logMessageAttempt`: chama `public.log_message_attempt` e NUNCA lança — falha de telemetria é engolida e logada só com o código.
- `supabase/functions/message-delivery/index.ts`:
  - Extraí a entrega pós-claim para `deliverClaimedMessage(claim, deps)`, com `service`/`caller`/`url`/`fetcher` injetáveis (padrão de deps de `effect-reconcile`), para provar cada desfecho sem rede. `handleMessageDeliveryRequest` só faz auth/rate-limit/claim e delega.
  - Grava UMA linha por tentativa com `attempt_no = claim.delivery_attempt_count`: `claimed` logo após o claim, `sent` depois do recibo durável, e `failed_final` em todo ramo de falha (provedor, recibo inválido, falha ao persistir, exceção).
  - `failClaim` ganhou o detalhe da falha (`error_code`, `error_message`, `provider_status`, `provider_response`, `duration_ms`) e grava a tentativa depois da transição para failed.
- Testes: `index.test.ts` cobre os fluxos (claimed+sent, attempt_no, failed_final com invalid_number, 5xx com reconciliação, ausência de PII no log, falha do log não mudando o 200); `_shared/__tests__/message-attempts.test.ts` cobre sanitização, classificação e o "log nunca lança".

## Ramos de erro: antes × depois
- Antes: nenhuma linha de tentativa era gravada; o `message-delivery` só fazia claim→complete/fail.
- Depois: `claimed` é gravado logo após o claim; o desfecho (`sent`/`failed_final`) é gravado no MESMO ponto em que a transição de estado já acontecia. O comportamento de envio e de reconciliação (5xx, recibo inválido, falha ao persistir) não mudou: os `if` que enfileiram reconciliação são idênticos aos anteriores.
- `failed_retryable` não é emitido hoje porque o caminho de envio deliberadamente nunca retenta (`p_retryable=false`); o enum cobre o caso futuro. Não alterei essa política.

## Prova
- vermelho antes (index.ts do pai, sem a minha mudança): `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/message-delivery/index.test.ts` → `error: Type checking failed.` / `Found 5 errors.` (os testes novos não acham `deliverClaimedMessage`).
- verde depois: o MESMO comando nos dois arquivos → `ok | ... passed | 0 failed` (linha de resumo no bloco FATOS MEDIDOS).
- contrato do pai preservado: `node scripts/ci/check-test-inventory.mjs` → `check-test-inventory: OK — ci.yml usa glob (supabase/functions/**/*.test.ts)`.

## Ajustes pós-juiz barato
- Tirei dos testes um literal parecido com segredo (`sk-live-...`) trocando por placeholder sem cara de segredo (`chave-falsa-de-teste-0000` / const `FAKE_TOKEN`) em `index.test.ts` e `_shared/__tests__/message-attempts.test.ts`; a sanitização continua provada pelos mesmos testes (verde). Commits de teste novos.
- Este relato passou a enumerar os 8 arquivos do diff e a dizer, com nome, quais são do pai.

## O que NÃO fiz e por quê
- Não alterei `fail_outbound_message` nem a política de reenvio (fora do cartão; mexer nisso arrisca duplicar mensagem).
- Não liguei `scripts/db-audit/message-attempts-log.test.sh` ao `.github/workflows/db-guard.yml` — é do worker (ci); o cartão de ligação já foi criado pelo pai (t_d8069ecf), e esse teste usa `docker exec ... psql`, vedado a mim.
- Não editei os arquivos do pai (migration/types/db-audit/allowlist): vieram intactos por cherry-pick.
