Especialista: Edgar (area-edge-api)

## O que mudou e por quê
- `supabase/functions/_shared/ai-feature-flags.ts`: a família de voz/áudio da ElevenLabs
  mapeada para a chave única `ai.capability.voice` (as 3 funções deste cartão:
  `elevenlabs-dialogue`, `elevenlabs-voice-design`, `voice-changer`) — decisão SL-010b
  (cartão de decisão t_98090b40: uma chave por família, sem chave nova).
- `supabase/functions/elevenlabs-dialogue/index.ts`, `elevenlabs-voice-design/index.ts`,
  `voice-changer/index.ts`: passam a chamar `enforceAiCapability({ functionName, req })`
  DEPOIS do `requireAuth` e ANTES do `enforceRateLimit` e de qualquer `fetch` ao provedor.
  Capacidade desligada → 503 e nada de rate limit nem de provedor; leitura não confiável
  fecha (fail-closed) — é o mecanismo de kill switch de IA JÁ existente na base.
- `voice-changer/index.ts`: o handler virou `export async function handleVoiceChanger` com
  `Deno.serve` sob `import.meta.main`, para poder ser testado (as demais funções da família
  já exportam o handler).
- Testes: novo bloco `IA-009/SL-010b` em `elevenlabs-dialogue/index.test.ts` e
  `elevenlabs-voice-design/index.test.ts`; arquivo novo `voice-changer/index.test.ts`.

## Prova
- Entrega: 8 arquivos no commit (3 de teste), 5 casos de teste novos — `elevenlabs-dialogue`
  1, `elevenlabs-voice-design` 1, `voice-changer` 3 (flag-off / flag-on / sem-bearer).
- Um teste Deno POR FUNÇÃO, no padrão dos testes de Edge desta família (handler importado,
  `fetch` global stubado). O arquivo que o critério cita, `_shared/ai-kill-switch.test.ts`,
  NÃO existe na base pelo mesmo motivo do módulo (é do SL-010, ainda não integrado); por isso
  o teste ficou ao lado de cada função e o caso de flag desligada é o caso negado provado.
- vermelho antes (código SEM o gate, `git stash` das 3 Edge):
  `deno test ... elevenlabs-dialogue/index.test.ts elevenlabs-voice-design/index.test.ts` →
  `error: Error: capacidade desligada deveria recusar com 503, veio 200`
  `deno test ... voice-changer/index.test.ts` →
  `error: Error: capacidade desligada deveria recusar com 503, veio 200`
  (com a capacidade DESLIGADA o código antigo chamava a ElevenLabs e devolvia 200).
- verde depois (código COM o gate):
  `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 \
   elevenlabs-dialogue/index.test.ts elevenlabs-voice-design/index.test.ts voice-changer/index.test.ts \
   _shared/__tests__/ai-feature-flags.test.ts` → `ok | 46 passed | 0 failed (659ms)`.

## Sensibilidade
- Toca a chave de capacidade de IA (`ai.capability.voice`) e o caminho de recusa (503) de 3
  Edge pagas. Nada foi afrouxado: o gate fica ANTES do rate limit e ANTES do provedor; leitura
  de flag indisponível → BLOQUEIA (fail-closed), provado no log do teste
  `motivo: falha_de_leitura`. Caso negado provado: flag DESLIGADA → 503, ZERO chamada a
  `api.elevenlabs.io` e ZERO `consume_rate_limit`. Sem produção, sem motivo de deploy novo.

## O que NÃO fiz e por quê (divergência do enunciado do cartão)
- O cartão pede `import { evaluateAiKillSwitch } from "../_shared/ai-kill-switch.ts"`.
  Esse módulo NÃO existe na base (`dia/2026-10-13`) — é entregável do SL-010, ainda não
  integrado, como o handoff do cartão pai (t_98090b40) já registrou. O cartão também diz
  "NÃO criar mecanismo novo". Então usei o mecanismo de kill switch JÁ EXISTENTE:
  `enforceAiCapability` de `_shared/ai-feature-flags.ts` (o mesmo que SL-009 pôs e que o
  `ai-auth.ts`/`ai-guards.ts` já consomem). Por isso o corpo da recusa é
  `{ code: "AI_CAPABILITY_DISABLED" }` (503) do mecanismo real — não o `AI_DISABLED` que o
  enunciado descrevia para a API inexistente. Não inventei um segundo kill switch.
- **hotspot:** `supabase/functions/_shared/ai-feature-flags.ts` — o branch do cartão pai
  (SL-010b, `v2/kill-switch-voz-mapeamento-*`, commit `ec829898c4`) mapeia as 9 Edge da
  família nesse mesmo arquivo. Esta entrega adiciona só as 3 funções do meu escopo; no merge
  o integrador deve ficar com o mapa completo do pai (o meu é subconjunto dele).

## O que NÃO fiz e por quê (fora de escopo)
- Não mexi no manifesto de deploy (`chore(edge-deploy)`), conforme o cartão; o manifesto lista
  funções, não arquivos de teste, e não há função nova.
