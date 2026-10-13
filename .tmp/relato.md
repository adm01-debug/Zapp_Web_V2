Especialista: Edgar (area-edge-api)

## Sensibilidade (o diff toca `rateLimit`)
(a) O que toca: sai o contador EM MEMÓRIA por IP (`checkRateLimit("<fn>:" + ip)`) das quatro
edges de IA, e as respostas 429 de `enforceAiGuards` passam para pt-BR.
(b) Nenhuma proteção afrouxada: o limite POR USUÁRIO segue sendo o autoritativo (pré-filtro
local por usuário + contador compartilhado e atômico em `edge_rate_limits` via
`ai_rate_limit_hit` + cota diária em `ai_usage_logs`, o IA-043 de `enforceAiGuards`). O que
saiu era um SEGUNDO contador, por IP e por isolate: zerava no cold start e fazia colegas
atrás do mesmo NAT dividirem a cota sem proteger por usuário.
(c) Caso NEGADO provado: o teste de runtime chama `enforceAiGuards` duas vezes com o MESMO
usuário e sem trocar de IP — o segundo envio volta 429 com mensagem em português.
(d) Sem produção: os testes rodam com `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` falsas e
`fetch` stubado; nenhuma referência ao ref/endpoint de produção.

## O que mudou e por quê
- `ai-conversation-analysis/index.ts`, `ai-conversation-summary/index.ts`,
  `ai-suggest-reply/index.ts`, `ai-proxy/index.ts`: removido o bloco `checkRateLimit` por IP e
  os imports `checkRateLimit`/`getClientIP` — o limite por usuário já vinha de
  `enforceAiGuards`; mantê-los dividia a cota por IP (defeito do cartão).
- `_shared/ai-guards.ts`: as respostas 429 do guard passaram para pt-BR
  ("Limite de IA por usuário excedido (N/min)…" e "Cota diária de IA excedida (N/dia)…").
- `ai-suggest-reply/index.ts`: o 429 e o 402 vindos do provedor também em pt-BR.
- Etiquetas: `ai-conversation-analysis/index.ts` — projeção do contato sem `tags` e linha
  "Tags:" do contexto do prompt removidas. `ai-conversation-summary/index.ts` +
  `contact-context.ts` — projeção sem `tags`, campo `tags` de `SummaryContactFields` e linha
  "Tags:" do prompt do resumo removidos. `ai-conversation-summary/contact-context.test.ts`:
  teste de rótulos atualizado (sem etiquetas) + teste novo que nega "Tags:" no prompt.
- Testes novos: `ai-conversation-analysis/limite-por-usuario.test.ts` (fiação das quatro
  edges pela guarda por usuário + runtime do 429 pt-BR) e
  `ai-conversation-analysis/sem-tags-no-prompt.test.ts` (nenhuma das quatro edges nem o
  `contact-context.ts` menciona etiquetas).

## Prova (números reais no bloco FATOS MEDIDOS do fechar)
Fatos do diff: 10 arquivos alterados, 3 de teste, 6 casos de teste novos.
- vermelho antes: com os fontes voltados para HEAD~1 e os testes novos/alterados no topo,
  `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read <testes de
  limite, de etiquetas e do resumo>` FALHOU (fiação por IP ainda presente, 429 em inglês,
  etiquetas ainda lidas); as fontes foram restauradas em seguida e a árvore ficou limpa.
- verde depois: `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read
  supabase/functions/ai-conversation-analysis/limite-por-usuario.test.ts
  supabase/functions/ai-conversation-analysis/sem-tags-no-prompt.test.ts
  supabase/functions/ai-conversation-summary/contact-context.test.ts` → `ok … 0 failed`.
- regressão das edges tocadas: `deno test --config scripts/ci/deno.json --frozen
  --allow-env --allow-read supabase/functions/ai-proxy/index.test.ts
  supabase/functions/ai-suggest-reply/index.test.ts
  supabase/functions/_shared/__tests__/ai-quota-acao-calculada.test.ts` → `ok … 0 failed`.

## O que NÃO fiz e por quê
- Não adicionei um `enforceRateLimit(userId)` novo: o limite por usuário já existe e é mais
  forte (contador compartilhado + cota diária) — só relatei e reaproveitei, como o cartão pede.
- Não mexi em `supabase/deployment-manifest.json` (derivado; é o integrador que regenera).
- `_shared/ai-conversation-pipeline.ts` mantém um 429 passthrough do provedor em inglês; esse
  arquivo está fora do meu escopo (o cartão só permite o limitador em `_shared/`) — fica
  registrado como achado, sem mudança.
- O caminho de diagnóstico do `ai-proxy` (`test:true`) continua fora do `enforceAiGuards` por
  decisão do IA-040 e é barrado por papel (admin/supervisor, fail-closed) antes daqui.
