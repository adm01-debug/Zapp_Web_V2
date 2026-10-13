Especialista: edgar

## Números do diff
- 4 arquivos no commit: `supabase/functions/_shared/evolution-send.ts` (correção), `supabase/functions/_shared/__tests__/evolution-message-id.test.ts` (teste NOVO, 8 casos), `supabase/functions/message-delivery/index.test.ts` (teste, 2 casos no handler) e `.tmp/relato.md`. Dois deles são arquivos de teste; 10 casos de teste novos no total.

## O que mudou e por quê
- supabase/functions/_shared/evolution-send.ts: `extractMessageId` deixa de olhar só `key.id`/`data.Info.ID` e passa a varrer as formas conhecidas de recibo da Evolution, na ordem: `messageId`, `keyId`, `key` (objeto Baileys ou string), `Info.ID` (GO), `id` genérico, e um nível de aninhamento em `message`/`response`/`data`/`result` (com um segundo nível em `message`, o retry do sendWhatsAppAudio). Null-safe (`null`, primitivo, `{ key: null }` → `undefined`), devolve o primeiro string não-vazio com `trim`. Nome e assinatura exportados preservados (`(data: unknown) => string | undefined`); os chamadores atuais não mudam.
- supabase/functions/_shared/__tests__/evolution-message-id.test.ts (novo): cobre cada forma acima + o envelope GO + null-safety e o caso de falso positivo.
- supabase/functions/message-delivery/index.test.ts: dois testes que chamam o HANDLER REAL com um PostgREST/GoTrue/Evolution sintéticos em `127.0.0.1`. Um prova que o recibo ANINHADO conclui a entrega (200 com `externalId`); o outro é o contraste — recibo SEM id nenhum continua 502. É o contraste que garante que o teste exercita mesmo o ramo do recibo.

## Prova
- vermelho antes (extrator antigo): `deno test ... evolution-message-id.test.ts` → `FAILED | 1 passed | 7 failed` (só o caso GO passava, que o extrator antigo já cobria).
- vermelho antes (integração, extrator antigo): `deno test ... message-delivery/index.test.ts` → o teste do recibo aninhado FALHA (502) e o contraste (sem id) passa.
- verde depois: `deno test --config scripts/ci/deno.json --frozen --allow-net --allow-env --allow-read supabase/functions/_shared/__tests__/evolution-message-id.test.ts supabase/functions/message-delivery/index.test.ts` → `ok | 22 passed | 0 failed`.
- sem regressão nos consumidores do extrator: `supabase/functions/multiplix-send/index.test.ts`, `supabase/functions/talkx-send/index.test.ts`, `supabase/functions/talkx-send/f43-correlation.test.ts` → `ok | 146 passed | 0 failed`; `evolution-connection-state.test.ts` + `evolution-send-instance-token.test.ts` → `ok | 16 passed | 0 failed`.

## Sensibilidade
- O diff não toca `rateLimit`, `service_role` de produção, `requireRole`, `verifyHmac` nem `DELETE`. A única leitura de `service_role` é dentro de TESTE, contra servidor sintético em `127.0.0.1` — nenhuma referência ao projeto/endpoint de produção.
- Nenhuma proteção afrouxada: o ramo sem id continua 502 e falha fechado (provado pelo teste de contraste).
- Para quem chama: `extractMessageId` mantém nome e tipo de retorno; a mudança só AUMENTA o conjunto de respostas de que ele extrai id (nenhum id antes extraído deixa de ser).

## O que NÃO fiz e por quê
- Não alterei `message-delivery/index.ts` (fora dos ARQUIVOS QUE PODE TOCAR): o teste exercita o handler real por HTTP sintético, sem seam novo.
