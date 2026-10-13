Especialista: Edgar (area-edge-api)

## O que mudou e por quê
- supabase/functions/elevenlabs-agent-token/index.ts: gate de capacidade de voz lido no SERVIDOR (`ai.capability.voice`, via `_shared/ai-feature-flags.ts`) antes de `requireEnv`/`fetch` à ElevenLabs; handler exportado (`handleElevenLabsAgentToken`) atrás de `import.meta.main`; negado = `jsonResponse({ error: { code: "AI_DISABLED" } }, 503, req)`. Motivo: emitir o token de conversa é o que permite a sessão de voz paga começar — sem o gate, chamar a Edge direto (ou um bundle velho) começava sessão paga mesmo com a flag desligada no cliente.
- supabase/functions/elevenlabs-scribe-token/index.ts: mesmo gate antes de emitir a credencial da transcrição em tempo real.
- supabase/functions/{elevenlabs-agent-token,elevenlabs-scribe-token}/index.test.ts (2 arquivos novos): rodam o handler REAL com o `fetch` global dublado por trecho de URL. O caso flag OFF exige 503 com `code AI_DISABLED` e ZERO chamada a `api.elevenlabs.io`; o caso flag ON exige 200 e exatamente 1 chamada ao provedor.
- supabase/deployment-manifest.json: regenerado (as 2 funções ganharam `_shared/ai-feature-flags.ts` como dependência).

## Prova
- vermelho antes: `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/elevenlabs-agent-token/index.test.ts supabase/functions/elevenlabs-scribe-token/index.test.ts` (com o gate REMOVIDO e o handler exportado) → linha final `FAILED | 2 passed | 2 failed`; erro `Error: esperado 503, veio 200` (o provedor pago era alcançado com a flag desligada).
- verde depois: mesmo comando com o gate → linha final `ok | 4 passed | 0 failed`.

## Desvio do corpo do cartão (registrado)
O corpo pede `evaluateAiKillSwitch` de `../_shared/ai-kill-switch.ts`. Esse módulo NÃO existe na base `dia/2026-10-13` — vive só nas branches de SL-010, ainda não integradas (medido: `git grep` vazio e `git ls-tree` das branches). O mecanismo efetivamente presente e decidido no cartão 0 (t_98090b40) é `_shared/ai-feature-flags.ts` (`readCapabilityFlag` + `aiCapabilityFlagKey`) com a chave única `ai.capability.voice`. Usei esse mecanismo, igual aos cartões irmãos já fechados (t_1266b773 voz/áudio, t_ff9692e4 dialogue/voice-design/voice-changer). Não criei mecanismo novo nem editei o mapa `AI_CAPABILITY_BY_FUNCTION` (evita colisão com o cartão 0).

## Decisão de chave
A família de voz/áudio inteira responde à chave única `ai.capability.voice` (decisão do cartão 0 t_98090b40, fiel ao §2.1 do IA-009). Os dois emissores de token entram nessa mesma chave.

## O que NÃO fiz e por quê
- Não toquei em `_shared/ai-feature-flags.ts` (é do cartão 0) nem no mapa de capacidades.
- Sem migration nova: a chave `ai.capability.voice` já é semeada pelo cartão 0; a AUSÊNCIA de linha vale LIGADA (padrão seguro do módulo), então não é preciso seed aqui.
- Não mexi em auth/rate limit: o gate fica depois da cota e antes de tocar o provedor.

## Sensibilidade
Toca caminho de provedor pago e leitura de flag com service_role. Nada afrouxado: o gate fecha por padrão (flag desligada OU leitura não confiável = NEGA). Caso negado provado — zero chamada a `api.elevenlabs.io`. Sem produção. Para quem chama: a emissão de token passa a devolver 503 `AI_DISABLED` quando a capacidade de voz está desligada.
