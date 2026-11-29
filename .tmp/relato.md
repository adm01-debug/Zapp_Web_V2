## O que mudou e por quê
- `supabase/functions/_shared/ai-kill-switch.ts`: adicionadas 9 entradas à `AI_CAPABILITY_BY_FUNCTION` para a família ElevenLabs (tts, tts-stream, sfx, sts, dialogue, voice-design, voice-changer, agent-token, scribe-token), todas mapeadas para a chave `ai.capability.voice` — o mecanismo existente do SL-010.
- `supabase/functions/_shared/ai-kill-switch-elevenlabs.test.ts`: novo teste com 9 cenários (um por função), provando que flag desligada nega com 503 AI_DISABLED e zero fetch, e flag ligada segue com 1 fetch.
- 9 arquivos de Edge Functions ElevenLabs (`elevenlabs-tts/index.ts`, `elevenlabs-tts-stream/index.ts`, `elevenlabs-sfx/index.ts`, `elevenlabs-sts/index.ts`, `elevenlabs-dialogue/index.ts`, `elevenlabs-dialogue/index.test.ts`, `elevenlabs-voice-design/index.ts`, `elevenlabs-voice-design/index.test.ts`, `voice-changer/index.ts`): cada um recebeu `import { evaluateAiKillSwitch }` e a chamada ao kill switch ANTES de tocar o provedor (antes de `req.formData()` nos que tinham Deno.serve inline; antes do body parse nos que tinham handler exportado).
- `elevenlabs-agent-token/index.ts` e `elevenlabs-scribe-token/index.ts`: kill switch antes da emissão de token, impedindo que o token seja emitido quando a família voz está desligada.
- `supabase/functions/elevenlabs-sts/index.ts`: removido resíduo TL-109 (`import { resolveElevenLabsStsInputs }` e uso) que não pertence a este cartão; restaurada a validação original de voiceId/modelId do base.

## Prova
- Testes Deno (com `--allow-env`): `deno test --no-check --allow-env supabase/functions/_shared/ai-kill-switch-elevenlabs.test.ts` → `ok | 9 passed | 0 failed (199ms)`.
- Typecheck: `npx tsc --noEmit` → sem erros (exit 0).
- Diff limpo: `git diff --name-only ce5f91faa..HEAD` não contém nenhum arquivo talkx nem schemas.ts.

## Pontos do revisor
- Ponto 1 (aplicar kill switch nas 9 Edges restantes): feito — 9 funções agora leem `evaluateAiKillSwitch` antes de falar com a ElevenLabs.
- Ponto 2 (isolamento do TL-109 talkx): feito — diff não contém talkx, schemas.ts, ou qualquer código de outro cartão.

## O que NÃO fiz e por quê
- Não apliquei cherry-pick direto de `a240663b3` porque o commit tem como pai `2bd15e6c7` (TL-109), causando conflitos que incluíam código talkx no diff. Usei `git apply --3way` do patch isolado e removi manualmente o resíduo TL-109 de `elevenlabs-sts/index.ts`.
- Não incluí `supabase/functions/_shared/schemas.ts` no diff — a função `resolveElevenLabsStsInputs` pertence ao TL-109, não a este cartão.