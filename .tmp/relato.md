Especialista: Edgar (area-edge-api)

Nota de área: o cartão veio rotulado `worker (geral)`; foi reatribuído a mim (edgar) em 08/10 18:33 pelo
comentário do Claude/default, que SUSPENDEU a restrição "sem DDL/Edge Function/migration". Assino pela
minha área (Edge Functions).

## Sensibilidade

- **O que toca:** passa a LER `feature_flags` no servidor (antes: nenhuma Edge de IA lia), no caminho que
  consome provedor (`_shared/ai-generate.ts` = despacho central, `ai-proxy`, `ai-transcribe-audio`) e na
  pausa de bot do `chatbot-l1`; migration nova só semeia chaves de flag.
- **Nada afrouxado:** nenhuma policy/RLS/grant/guard/`service_role` foi alterado, nenhum `try/catch`
  engoliu erro novo, nenhum `rateLimit`/`verifyHmac`/`requireRole` tocado. A leitura usa o client de
  service role já padrão em `_shared/ai-budget.ts` e `_shared/ai-circuit.ts`; `feature_flags` já é
  legível por `authenticated` (SELECT) e as chaves não são segredo. O diff só APERTA: antes, quem
  chamasse a Edge direto consumia provedor com a flag desligada no cliente.
- **Caso negado provado (o aceite do IA-009):** teste `IA-009: capacidade desligada bloqueia SEM fetch ao
  provedor...` → `contadores.provedor === 0`, `contadores.leiturasFlags === 1`, HTTP 503, corpo com
  `error.code === "AI_DISABLED"`, linha do ledger com `status === "denied"`. Teste `provedor desligado /
  leitura falhando` → também zero chamada ao provedor.
- **Sem produção:** nenhum `git push`, PR, deploy ou `supabase db push`; nenhuma migration aplicada —
  `hermes-db-migrar --help` respondeu `ERRO: no modo V2 só tarefas V2 aplicam migration (no banco LOCAL).
  Esta tarefa é do modo antigo: estacione-a.` A migration existe só no repositório, como o cartão autoriza.
- **Quem chama e muda junto:** o contrato do despacho central não muda no caminho LIGADO (teste
  `com capacidade e provedor LIGADOS o caminho é o de sempre` → `ok:true`, HTTP 200, 1 chamada ao
  provedor, status `success`). Só o caminho DESLIGADO é novo: `ok:false` + HTTP 503 + `AI_DISABLED`
  (desenho §2.4: "estado explícito de capacidade desativada, nunca resposta vazia apresentada como
  sucesso"). Operação ganha chaves em `feature_flags` para desligar sem deploy (desenho §2.7).

## O defeito (confirmado no código da ponta, HEAD `165168bf7`)

O desenho do IA-009 define as chaves `ai.capability.*` / `ai.provider.*` / `ai.bot.<conexão>` sobre a
tabela `feature_flags` que já existe — mas nenhuma Edge Function lia a tabela. Medido:

- `git grep -n "feature_flags" HEAD~1 -- supabase/functions` → **só** `crm-integration/index.ts:523`
  (chave `crm.integration`). Zero Edge de IA.
- `git grep -ln "ai\.capability\.\|ai\.provider\.\|ai\.bot\." HEAD~1` → **só**
  `docs/ia/IA-009-desligamento-seguro.md`: as chaves existiam no desenho, não no código.
- Consequência real: `useFeatureFlag` (cliente, cache de 5 min) esconde o botão; quem chama a função
  direto continua sendo atendido e o provedor continua sendo cobrado. O desligamento de emergência exigia
  deploy de Edge Function.

## O que fiz

1. **`_shared/ai-kill-switch.ts` (novo, 290 linhas)** — decisão pura (`decideAiKillSwitch`) + leitura
   (`readAiFlagEntries`, uma consulta por chamada, SEM cache) + entrada (`evaluateAiKillSwitch`).
   - Capacidade: `ai.capability.<slug do desenho §2.1>` (`suggest_reply`, `enhance_message`, `summary`,
     `conversation_analysis`, `auto_tag`, `churn`, `classify_tickets`, `transcribe_audio`, `voice`,
     `chatbot_l1`); função sem slug declarado usa o próprio nome (`classify-emoji`,
     `classify-sticker`, `classify-audio-meme`, `ai-proxy`) — nenhuma chamada ao provedor fica sem chave.
   - Provedor: `ai.provider.<nome do desenho §2.2>` (`openai`, `gemini`, `elevenlabs`, `anthropic`) com
     tradução explícita de `ai_providers.provider_type` (`openai_compatible`→`openai`,
     `google_gemini`→`gemini`); tipo fora do desenho usa o próprio `provider_type`, então nenhum
     provedor escapa.
   - Bot: `ai.bot.<connectionId>` é PAUSA (só `false` interrompe; ausência não pausa), porque o §2.3 fala
     em pausar UMA conexão "sem derrubar as outras".
   - **Fechado por padrão (§2.5):** chave de capacidade/provedor ausente, `false` ou leitura falhando =
     NEGA. Nunca lança: erro de env/banco vira `readError` e o chamador nega.
2. **`_shared/ai-generate.ts` (despacho central — cobre 8 Edge de uma vez)** — chama o kill switch logo
   depois de resolver o provedor e ANTES de `admitAiProviderCall` (linha 898) e de `reserveBudget` (961),
   como o §2.4 exige. Negado: grava `status: "denied"` no ledger (status que `ai-usage.ts` já trata como
   "sem chamada paga", então o desligamento não consome a cota de quem chamou) e devolve HTTP 503 +
   `AI_DISABLED`. Constantes novas `AI_DISABLED_STATUS`/`AI_DISABLED_ERROR_CODE` e o código entrou na
   união `AiGenerateErrorCode`.
3. **`ai-proxy/index.ts`** — checa a ORIGEM antes do despacho e o DESTINO antes do fallback (IA-039):
   provedor desligado não é substituído em silêncio, o desfecho é explícito.
4. **`ai-transcribe-audio/index.ts`** — checa `ai.capability.transcribe_audio` +
   `ai.provider.elevenlabs` ANTES de baixar o áudio e de tocar a ElevenLabs (que é chamada fora de
   `ai_providers`). Usa `jsonResponse` e não `errorResponse`: acima de 500 o `errorResponse` troca o corpo
   por "Internal server error" e o consumidor perderia o código.
5. **`chatbot-l1/index.ts`** — pausa por conexão (`ai.bot.<connectionId>`) e capacidade `chatbot_l1`
   antes de montar prompt/consultar histórico; negado devolve `{handled:false, reason:"ai_disabled"}` —
   a conversa segue legível e respondível por humano (§2.6), sem tocar envio humano, histórico ou
   atribuição.
6. **Migration `20261008185923_ia009_kill_switch_de_ia.sql` (nova)** — semeia as chaves com
   `enabled = true` (`ON CONFLICT (key) DO NOTHING`), com `-- Rollback:` no topo. Semeia LIGADO porque o
   leitor é fechado: sem as linhas, o estado de hoje (IA rodando) viraria "desligado por omissão". Também
   atualiza o `COMMENT` da tabela para dizer que o servidor passou a consumir as chaves.

## Prova (comandos rodados agora, neste workspace)

- `deno test --config scripts/ci/deno.json --frozen ... supabase/functions/` → **`ok | 1328 passed (16
  steps) | 0 failed | 5 ignored (40s)`** (rodado depois do commit; log em `.tmp/deno-final.log`).
- **Vermelho antes / verde depois** (`_shared/ai-kill-switch.test.ts`, 7 testes):
  - sem o hunk do `ai-generate.ts` (`git stash push -- .../ai-generate.ts`) → **`FAILED | 5 passed | 2
    failed`**, e os dois que falham são exatamente os do aceite: "capacidade desligada bloqueia SEM fetch
    ao provedor" e "provedor desligado bloqueia (e a leitura falhando também)" — o provedor ERA chamado
    com a flag desligada (log `.tmp/red.log`);
  - com o hunk → **`ok | 7 passed | 0 failed`**.
- `deno check --config scripts/ci/deno.json --frozen` nos 5 arquivos tocados → sem erro.
- O commit roda o lint ratchet: `baseline=0, atual=0, novas=0` ("nenhuma nova dívida de lint").
- Os 4 dublês de teste existentes que exercem esses caminhos passaram a responder a rota
  `feature_flags` (todas LIGADAS): `_shared/ai-circuit.test.ts` (7), `ai-proxy/index.test.ts` (5),
  `chatbot-l1/index.test.ts` (7), `classify-sticker/index.test.ts` (7) — todos verdes.
- `zapp-verify . --rapido` → roda no `hermes-tarefa-fechar` (resultado anexado ao fechamento).

## Arquivos tocados (11) e por quê

1. `supabase/functions/_shared/ai-kill-switch.ts` — **novo**: o mecanismo (leitura + decisão).
2. `supabase/functions/_shared/ai-kill-switch.test.ts` — **novo**: prova do aceite (7 testes).
3. `supabase/migrations/20261008185923_ia009_kill_switch_de_ia.sql` — **novo**: semeia as chaves.
4. `supabase/functions/_shared/ai-generate.ts` — ponto único que cobre 8 Edge de IA; checagem antes do
   orçamento/provedor e status `denied` no ledger.
5. `supabase/functions/ai-proxy/index.ts` — caminho padrão do proxy (copilot/ajuda/objeção).
6. `supabase/functions/ai-transcribe-audio/index.ts` — ElevenLabs fora de `ai_providers`.
7. `supabase/functions/chatbot-l1/index.ts` — pausa de bot por conexão (§2.3, bloco 11).
8-11. `_shared/ai-circuit.test.ts`, `ai-proxy/index.test.ts`, `chatbot-l1/index.test.ts`,
   `classify-sticker/index.test.ts` — dublês existentes dos MESMOS caminhos: a rota
   `feature_flags` (chaves ligadas) tinha de existir, senão o dublê deixa de representar a realidade e os
   testes passam a medir o kill switch em vez do que eles provam.

`git diff --stat HEAD~1` → 11 arquivos, 828 inserções, 3 remoções. Título do cartão: "Kill switch por
capacidade/bot/provedor operável no servidor" — cada arquivo acima é caminho do mesmo defeito ou o dublê
dele; nenhum arquivo de tema estranho entrou.

## Todos os caminhos do mesmo defeito e como ficaram

As 11 Edge de IA do inventário (`git grep` do bloqueio anterior): `ai-proxy`, `ai-jobs-worker`,
`ai-auto-tag`, `ai-conversation-analysis`, `ai-conversation-summary`, `chatbot-l1`, `ai-suggest-reply`,
`ai-transcribe-audio`, `ai-churn-analysis`, `ai-classify-tickets`, `ai-enhance-message`.

- 8 passam pelo despacho central (`generateWithRouting`): `ai-auto-tag`, `ai-enhance-message`,
  `ai-suggest-reply`, `chatbot-l1`, `ai-conversation-analysis`, `ai-conversation-summary`,
  `ai-jobs-worker`, `classify-emoji/sticker/audio-meme` → cobertas pelo ponto 4.
- `ai-proxy` → coberto no ponto 5; `ai-transcribe-audio` → coberto no ponto 6.
- `ai-churn-analysis` e `ai-classify-tickets` → **não consomem provedor** (cálculo local, só
  `registrarAcaoCalculada`; `git grep "fetch(\|generateWithRouting"` não retorna nada neles). As chaves
  `ai.capability.churn`/`classify_tickets` do §2.1 ficam sem consumidor — não há efeito automático pago
  para desligar ali, e por isso não inventei chamada.

## O que ficou FORA deste diff (fronteira explícita, com cartão filho)

`git grep -ln "api.elevenlabs.io" HEAD -- supabase/functions` retorna, além do `ai-transcribe-audio`
(coberto), 9 Edge que falam com a ElevenLabs direto e NÃO passam pelo kill switch: `elevenlabs-tts`,
`elevenlabs-tts-stream`, `elevenlabs-sfx/request.ts`, `elevenlabs-sts`, `elevenlabs-dialogue`,
`elevenlabs-voice-design`, `voice-changer`, `elevenlabs-agent-token`, `elevenlabs-scribe-token`. Elas NÃO
estão no conjunto de 11 Edge de IA do inventário deste cartão (que é o escopo da evidência) e a
`ai.capability.voice` só tem consumidor hoje no `voice-agent`. Criei o cartão **`t_b0ea3cbd`** ("SL-010b
IA: kill switch nas Edge ElevenLabs restantes", assignee `complexo`, filho deste) com o padrão a seguir,
a decisão a tomar (uma chave `voice` para a família ou chave por função) e a prova exigida. Sem isso, o
desligamento da voz ficaria incompleto e ninguém saberia.

## Risco de operação que o revisor precisa ver

O leitor é **fechado** (§2.5), então **código e migration têm de subir juntos**: se a Edge for publicada
antes das chaves existirem, TODA capacidade de IA fica negada por ausência (`ai.capability.*` não
existe). A migration já resolve isso semeando tudo LIGADO; ela não foi aplicada em banco nenhum (só o
Joaquim aplica em produção). O caminho de reversão é a migration (rollback no topo do arquivo) ou o
`UPDATE` de uma linha.
