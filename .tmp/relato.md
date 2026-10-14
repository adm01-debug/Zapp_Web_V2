Especialista: edgar

## Sensibilidade
- Toca autorização (matriz `classifyEvolutionAction` / `READ_ACTIONS`) e exposição de
  credencial do provedor. NENHUMA proteção afrouxada: em vez de mascarar as 15 leituras
  de integração, elas saíram do handler — fora dos três conjuntos caem em `control`
  (deny by default). Caso NEGADO provado pelo teste "PL-01: as 15 leituras de integração
  caem no 404 do handler (zero I/O)" (admin autenticado → 404, sem I/O) e pela matriz
  exaustiva (toda ação do handler em exatamente um conjunto).
- Sem referência ao banco/endpoint de produção: os testes usam o fake local
  (`createFakeEvolution`, 127.0.0.1) e um servidor 127.0.0.1 efêmero no teste de máscara.
- O que muda para quem chama: nenhum consumidor chamava as 15 ações (grep em `src/` não
  achou chamador); `get-settings`/`get-webhook` seguem 200, agora com os campos de
  credencial (`apiKey`, `openAiApiKey`, `token`, `secret`, `password`) em `***`.

## O que mudou e por quê
- `supabase/functions/evolution-api/index.ts`: removidas as 15 leituras de integração
  (`get-chatwoot`, `get-typebot`, `typebot-sessions`, `get-openai`, `get-dify`,
  `get-flowise`, `get-evolution-bot`, `get-rabbitmq`, `get-sqs`, `get-proxy`, `get-evoai`,
  `get-n8n`, `get-kafka`, `get-nats`, `get-pusher`) — cada uma repassava a resposta crua
  do provedor, que traz a credencial da integração em claro. `get-settings`/`get-webhook`
  passaram a responder por um `maskedProxy` que aplica `maskSecretFields` antes de sair
  ao chamador.
- `supabase/functions/_shared/evolution-control-authz.ts`: as 15 saíram de
  `READ_ACTIONS`; nova `maskSecretFields` (máscara recursiva por NOME de campo).
- `supabase/functions/_shared/__tests__/evolution-control-authz.test.ts`: teste das 15 em
  `control` + teste de `maskSecretFields`; piso de sanidade `>100` → `>90`.
- `supabase/functions/evolution-api/index.test.ts`: teste do 404 das 15 (zero I/O) e teste
  de mascaramento ponta a ponta do `get-settings`; piso de sanidade `>100` → `>90`.

## Prova
- verde depois: `deno test --config scripts/ci/deno.json --allow-read --allow-env --allow-net=127.0.0.1 supabase/functions/_shared/__tests__/evolution-control-authz.test.ts supabase/functions/evolution-api/index.test.ts` → `ok | 40 passed | 0 failed`

## Ponto do juiz barato (afrouxamento de teste)
- O piso de sanidade dos dois testes de exaustividade caiu de `>100` para `>90` porque o
  handler perdeu 15 ações (base nova ~98). No MESMO commit a ausência das 15 no handler e
  em TODOS os conjuntos virou asserção explícita (`get-chatwoot`…`get-pusher` não podem
  voltar) — o guarda ficou MAIS forte, não mais fraco.
- `typebot-sessions` saiu da lista de `READ_ACTIONS` do teste porque a ação deixou de
  existir no handler; mantê-la faria a exaustividade (bijecção) falhar.

## Verificação `zapp-verify . --rapido` (Critério 4) — VERDE
- `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (21s)`; passos: `OK db_guard`,
  `OK tipos 17s`, `OK lint 3s`, `OK migrations 1s`. Log `.tmp/verify4.log`.
- O passo `tipos` deste portão cobre SÓ os projetos `tsconfig.app` (include `src`),
  `tsconfig.node` (`vite.config.ts`) e `tsconfig.e2e` (`e2e`, `playwright.config.ts`);
  `supabase/functions/**` não pertence a nenhum — quem tipa a Edge é o `deno test` (verde).
- Antes disto, duas execuções deram VERMELHO **só por OOM** da máquina (load ~140, ~1,4 GiB
  livres): `tsc` morto com exit 137 em `app` — a própria ferramenta grafa "falha de execução,
  NÃO é aprovação". Rodado numa janela livre, fechou verde: o vermelho era ambiente, não o diff.
- O primeiro verde pegou `lint` vermelho: 1 `any` escrito à mão no teste
  (`.../evolution-control-authz.test.ts:103`, `as Record<string, any>`), barrado pelo ratchet
  de lint. Corrigido com cast tipado no commit `3680adfc6b`, e a verificação foi refeita verde.

## FATOS MEDIDOS (juiz adversarial)
- Commit: 5 arquivos (2 de teste). Casos de teste NOVOS: 4 (`+Deno.test` no diff) —
  `PL-01 - leituras de integração removidas caem em control`, `PL-01 - maskSecretFields`,
  `PL-01: as 15 leituras de integração caem no 404 do handler (zero I/O)`,
  `PL-01: get-settings sai com a credencial mascarada e preserva o resto`. Além disso,
  3 asserções foram ADICIONADAS no teste unitário (`lista[0].secret`, `authorization`).
- "Nenhum chamador do front quebra": `npx vitest run
  src/hooks/evolution/__tests__/useEvolutionMessaging.test.ts` → `Test Files 1 passed |
  Tests 53 passed | 1 expected fail | 1 todo`. O `git grep` das 15 ações em `src/` só
  encontra `ACTIONS_OF_THE_ROUTER`, um snapshot LOCAL do teste do front (não lê o handler
  e não compara com ele), por isso nada quebra; NÃO toquei em `src/` (fora da minha área).
- Teste que "sumiu": a única linha de teste removida é `"typebot-sessions"` da lista de
  leitura do teste de classificação — a ação deixou de existir no handler, então mantê-la
  faria o teste exigir classificação de uma ação inexistente. Não é afrouxamento.

## Resposta ao juiz adversarial (Critério 1 — máscara e leituras de instância)
- A máscara agora casa também `auth` — cobre o header `authorization` (Bearer/apikey
  do webhook), além de key/token/secret/password. Prova: assert `authorization → ***`
  no teste unitário de `maskSecretFields` e no teste ponta a ponta.
- `instance-info` e `list-instances` (leituras de INSTÂNCIA que também podem espelhar
  apikey/token) passaram a responder pelo mesmo `maskedProxy`. Prova: o teste ponta a
  ponta itera as 4 leituras (`get-settings`, `get-webhook`, `instance-info`,
  `list-instances`) com um provedor falso que devolve segredos e afirma que cada
  campo de credencial sai como `***`, preservando os campos não-secretos.

## O que NÃO fiz e por quê
- Não mexi em `src/` nem em outros módulos: nenhum chamador das 15 ações existe lá.
- Não regenerei manifesto nem toquei em arquivo fora dos citados.
