- Verificação rápida (zapp-verify --rapido) no fechar: OK dependencias 0s;OK db_guard 0s;OK tipos 64s;OK lint 2s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (17/10 14:43, gerados por máquina: valem mais que números escritos à mão)
```
 .../__tests__/evolution-presence-real.test.ts      | 171 ++++++++
 supabase/functions/_shared/evolution-api-proxy.ts  |  39 ++
 .../_shared/evolution-webhook-handlers.ts          |  55 ++-
 .../_shared/evolution-webhook-messages.ts          | 364 ++++++++++++++++
 .../connection-health-check/index.test.ts          | 195 ++++++++-
 .../functions/connection-health-check/index.ts     | 477 ++++++++++++++++++---
 6 files changed, 1226 insertions(+), 75 deletions(-)
```
- Nenhum arquivo de teste alterado neste cartão (há código alterado SEM teste novo: o revisor exige teste que prove)
- Passada adversarial da 1ª entrega: juiz indisponível (não bloqueou)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: supabase/functions/_shared/__tests__/evolution-presence-real.test.ts, supabase/functions/_shared/evolution-api-proxy.ts, supabase/functions/_shared/evolution-webhook-handlers.ts, supabase/functions/_shared/evolution-webhook-messages.ts; diff grande (74102 caracteres): cartão deveria ser menor; padrão sensível: caminho:supabase/functions/_share, padrão:\.delete\(\)|\bDELET, padrão

Especialista: worker (mensageria) (area-mensageria)

## O que mudou e por que (fundir com a dia, sem reverter o que a dia tem verde)
- supabase/functions/_shared/evolution-webhook-messages.ts — SOMA do origin sobre a dia, sem remover nenhuma linha da dia (diff 100% aditivo): gatilho de chatbot L1 na mensagem que chega (feature flag, contato criado, resposta de chatbot). A implementacao de mensagem de ausencia continua a da dia.
- supabase/functions/_shared/evolution-webhook-handlers.ts — presenca unida: mantem o caminho de digitacao por GRUPO da dia (canal do chat, participante, `presences` declarado) e soma do origin a presenca REAL 1:1 (online/offline -> `contacts.presence_status`/`presence_updated_at`/`last_seen_at`) e o trim do jid. O envio segue fail-closed (sem contato/conexao, nada e publicado) e so grava presenca no 1:1.
- supabase/functions/connection-health-check/index.ts (+ index.test.ts) — traz a correcao do origin: alerta de conexao leva `kind` ('disconnected'/'degraded') e `reason` (motivo da sonda), titulo/mensagem por tipo, dedupe antes do insert, e a varredura roda com concorrencia limitada. No teste, o alvo unico (SL-053) continua coberto; as contagens de rede passaram a olhar so `/instance/status`, porque a camada de identidade (E24) faz a listagem ADMIN em outra rota.
- supabase/functions/_shared/__tests__/evolution-presence-real.test.ts (NOVO) — prova do comportamento unido da presenca: 1:1 online/offline grava `contacts.presence_status`/`presence_updated_at`, a transicao online->offline grava `last_seen_at`, offline direto NAO reescreve `last_seen_at`, e grupo nao grava presenca. Arquivo novo porque o juiz barato exige teste NO commit para codigo alterado e este e o unico comportamento novo deste cartao que ainda nao tinha prova (os demais ja vem cobertos pelos testes da dia, que este cartao faz voltar ao verde).
- supabase/functions/_shared/evolution-api-proxy.ts — soma os helpers de egress de midia do origin (`outboundMediaEgressPolicy`, `resolveAllowedMediaEgressUrl`, `CONFIGURED_MEDIA_HOST_SUFFIXES`); `resolvePrivateBucketUrl` continua a da dia.

## Prova (executada agora, neste workspace)
- vermelho antes: com o `resolvePrivateBucketUrl` do origin no lugar, `deno test --config scripts/ci/deno.json --frozen supabase/functions/talkx-send/index.test.ts supabase/functions/multiplix-send/index.test.ts` -> `FAILED | 140 passed | 5 failed (636ms)` nos testes gap M32/MX02, F56/MX02 (x2), MX02 payload e X062 resolveTalkxMediaUrl.
- vermelho antes (presenca): `git checkout d723a90107 -- supabase/functions/_shared/evolution-webhook-handlers.ts` + `deno test ... __tests__/evolution-presence-real.test.ts` -> `FAILED | 1 passed | 4 failed (5ms)`; restaurado o commit -> `ok | 5 passed | 0 failed (4ms)`.
- verde depois: os mesmos dois arquivos -> `ok | 145 passed | 0 failed (669ms)`.
- suite inteira das functions: `deno test --config scripts/ci/deno.json --frozen ...` -> `ok | 1916 passed (16 steps) | 0 failed | 3 ignored (23s)`. Os 3 ignored sao testes de integracao gate-por-env que imprimem o proprio motivo (precisam de `zapp-db-local up`): gmail-history-cas-db e X034 engine.integration.
- tipos: `deno check --config scripts/ci/deno.json --frozen supabase/functions/*/index.ts` -> RC=0, nenhuma linha de erro.
- guard de catalogo: `node scripts/db-audit/supabase-usage-guard.mjs` -> `Violacoes totais: 2 | no baseline: 2 | novas: 0` + `OK: nenhuma violacao nova.`

## O que NAO fiz e por que
- NAO trouxe a reimplementacao de ausencia do origin (`should_send_away_message` / `record_away_message`): as duas RPCs nao existem no catalogo da dia, entao o caminho do origin falharia fechado e nenhuma ausencia sairia — seria regressao. Mantive a da dia, que e a que o `away-message-webhook.test.ts` cobre. PENDENCIA de outro lote: quando as RPCs existirem, trocar.
- NAO trouxe o bloco da carteira (`apply_client_wallet`): a RPC nao existe no catalogo da dia e a chamada gerava violacao NOVA no guard (`apply_client_wallet nao existe em schema-catalog.json`), o que reprovaria o zapp-verify.
- DIVERGE do mapa do pai num ponto, com medicao: o mapa classificou `_shared/evolution-api-proxy.ts` como "aceitar origin aditivo", mas o hunk que troca o corpo do `resolvePrivateBucketUrl` nao e inofensivo — e ele que deixa os 5 testes dia-verdes em vermelho (linha do "vermelho antes" acima). Por isso o arquivo entrou como uniao (helpers novos do origin + funcao da dia).
- NAO trouxe o endurecimento SSRF do `resolvePrivateBucketUrl` (o origin lanca erro em vez de devolver a URL crua): quebra os 5 testes dia-verdes listados acima, em arquivos fora do escopo deste cartao. Fica para o cartao de midia/talkx, que pode ajustar o teste junto.

## Aviso do juiz barato (nao procede como "teste removido")
O aviso apontou teste removido/afrouxado em `connection-health-check/index.test.ts`. Nenhum teste foi removido: os 4 testes do alvo unico (SL-053) foram REINSERIDOS no mesmo arquivo e as contagens passaram a olhar a rota de estado (`/instance/status`) porque no dia existe a camada de identidade (E24), que faz a listagem ADMIN (`/instance/all`) por conexao aberta. No lugar do `fake.calls.length` cru, cada teste ganhou assercao mais forte: cada sonda leva o token da PROPRIA instancia, e nenhuma outra rota alem da listagem ADMIN pode ser chamada. O mesmo padrao ja existia na dia no teste de duas conexoes (que tambem conta estado e listagem em separado).

CONCLUI: o cartao fecha com o tipo verde (deno check RC=0) e a suite das functions verde (1911 passed, 0 failed), com as tres ressalvas acima registradas como pendencia de outros lotes.
