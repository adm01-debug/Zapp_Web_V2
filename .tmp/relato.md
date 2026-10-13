Especialista: Edgar (area-edge-api)

## O que mudou e por quê

O cartão pede o kill switch de voz lido no SERVIDOR em 4 Edges da ElevenLabs:
`elevenlabs-tts`, `elevenlabs-tts-stream`, `elevenlabs-sfx` e `elevenlabs-sts`,
antes de qualquer chamada ao provedor pago.

- `supabase/functions/elevenlabs-tts/index.ts` — passa a ler a chave única
  `ai.capability.voice` (decisão do cartão t_98090b40) e, se a flag não estiver
  ligada, devolve `jsonResponse({ error: { code: "AI_DISABLED", ... } }, 503)`
  antes de `requireEnv("ELEVENLABS_API_KEY")`. Handler extraído para
  `handleElevenLabsTts` atrás de `import.meta.main` (mesmo padrão de
  `elevenlabs-sts`) para o teste poder importá-lo.
- `supabase/functions/elevenlabs-tts-stream/index.ts` — mesma mudança
  (`handleElevenLabsTtsStream`).
- `supabase/functions/elevenlabs-sfx/request.ts` — exporta
  `voiceAiDisabledResponse(req)`: lê a mesma chave e devolve a resposta 503 ou
  `null`. Fica junto do contrato do provedor, que é o que este arquivo guarda.
- `supabase/functions/elevenlabs-sfx/index.ts` — chama `voiceAiDisabledResponse`
  entre o `parseBody` e o `requireEnv`; handler extraído para
  `handleElevenLabsSfx` atrás de `import.meta.main`.
- `supabase/functions/elevenlabs-sts/index.ts` — mesma leitura no topo do `try`,
  antes de `requireEnv`; o handler já era exportado.
- `supabase/functions/*/index.test.ts` (tts, tts-stream, sfx, sts) — 1 teste por
  função que prova: flag desligada → 503 com código `AI_DISABLED`, a leitura foi
  feita na chave `ai.capability.voice`, e ZERO requisição a `api.elevenlabs.io`.
  Em sts o `withFetch` ganhou a rota `enabled: true` no caminho feliz, senão a
  própria leitura da flag passaria a bloquear os testes existentes.
- `supabase/deployment-manifest.json` — regenerado (commit `chore(edge-deploy)`),
  porque as 4 funções passaram a importar `_shared/ai-feature-flags.ts`.

A flag é lida pela MESMA fonte do servidor que o resto da IA já usa e o bloco do
caminho feliz garante que nada foi desligado por engano.

## Prova

- vermelho antes (sem o gate, mesmos testes):
  `deno test ... supabase/functions/{elevenlabs-tts,elevenlabs-tts-stream,elevenlabs-sfx,elevenlabs-sts}/index.test.ts`
  → `error: Error: esperado 503, veio 200` e `FAILED | 14 passed | 4 failed`.
- verde depois (com o gate):
  `deno test ... supabase/functions/{elevenlabs-tts,elevenlabs-tts-stream,elevenlabs-sfx,elevenlabs-sts}/index.test.ts`
  → `ok | 18 passed | 0 failed`.
- manifesto: `node scripts/edge-deploy/generate-manifest.mjs --check`
  → `Edge manifest OK: 81 functions, 161 source files, sha256=20187f8a...`.

## O que NÃO fiz e por quê

- **Não importei `evaluateAiKillSwitch` de `../_shared/ai-kill-switch.ts`** (como o
  corpo do cartão pede): esse módulo NÃO existe na base `dia/2026-10-13` (só em
  commits não integrados de 10/08–10/09). O cartão pai (t_98090b40, tarefa 0)
  achou isso e decidiu consumir `_shared/ai-feature-flags.ts` com a chave única
  `ai.capability.voice`. Usei exatamente esse leitor (`readCapabilityFlag` +
  `aiCapabilityFlagKey`), que já está na base e testado — nenhum mecanismo novo.
- **Não usei `enforceAiCapability`** (o gate pronto de `ai-feature-flags.ts`):
  ele resolve a capacidade pelo mapa `AI_CAPABILITY_BY_FUNCTION`, e as entradas
  das funções ElevenLabs estão no commit `ec829898c` do cartão pai, que AINDA NÃO
  está integrado na base deste workspace. Sem essas entradas o gate seria um
  no-op e o teste não conseguiria provar nada. Além disso o código de erro do
  gate pronto é `AI_CAPABILITY_DISABLED`, e o cartão exige `AI_DISABLED`.
  Consequência registrada: quando o mapa do cartão pai entrar, estas 4 entradas
  ficarão redundantes para estes call sites (migrar para `enforceAiCapability`
  exigiria alinhar o código de erro, arquivo de outro cartão).
- **Não segui "só nestes arquivos":** toquei também
  `supabase/functions/elevenlabs-sfx/index.ts`. O `request.ts` só monta o corpo
  da requisição; quem faz o `fetch` ao provedor é o `index.ts`, então o gate
  sozinho no `request.ts` seria código morto. Mantive a decisão no `request.ts`
  (arquivo citado) e a chamada no `index.ts`.
- **Não mexi em `_shared/ai-feature-flags.ts`** (mapa): é arquivo do cartão pai
  (t_98090b40) e alterá-lo colidiria com a branch dele no integrador.
- **Sem produção:** nenhuma credencial de produção, nenhum deploy, nenhum push.
