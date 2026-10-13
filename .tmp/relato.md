Especialista: edgar

## O que mudou e por quê
- supabase/functions/ai-transcribe-audio/index.ts: o handler agora LÊ e GRAVA `messages.transcription`/`transcription_status` com service_role — grava `processing` antes de chamar o provedor e `completed` (com o texto) ou `failed` no erro, nos caminhos de falha (429, 401, 400/fallback, 500) e no `catch` (nada fica preso em `processing`). Antes o Edge só devolvia o texto e quem gravava era o cliente. A gravação fica atrás de `deps.saveTranscription` (padrão = service-role), então o teste roda offline com provedor falso.
- supabase/functions/ai-transcribe-audio/index.ts: idempotência — antes de pagar o provedor o handler carrega (`deps.loadTranscription`) o estado da mensagem; se já existe texto, devolve o mesmo texto (`reused: true`) sem chamar o STT. É o "re-execução não duplica custo" do cartão.
- supabase/functions/ai-transcribe-audio/index.test.ts: casos novos (`Deno.test`, bloco "SL-195b") que chamam o `handleTranscribeAudio` REAL com o provedor falso; provam (1) grava processing→completed com o texto, (2) re-execução reusa e NÃO chama o fetch, (3) 500 do provedor grava failed, (4) 400 (fallback INVALID_AUDIO) grava failed.
- Os literais `await assertMessageVisibleToCaller(` e `await downloadAudio(` do contrato `tests/contracts/ai-endpoints-auth.contract.test.ts` seguem no fonte (a ordem visibilidade → download não mudou).

## Números do diff
- 3 arquivos, 1 de teste, 5 casos de teste novos (contagem do juiz do fechar sobre `dia/2026-10-12...HEAD`): `supabase/functions/ai-transcribe-audio/index.ts`, `supabase/functions/ai-transcribe-audio/index.test.ts` e `.tmp/relato.md` (este relato, arquivo já rastreado na branch — não é código).
- No bloco novo do arquivo de teste há 4 blocos `Deno.test` e 1 helper de apoio (`stubStore`); a contagem de 5 do juiz inclui o helper.

## Prova
- vermelho antes (index.ts sem a correção, com `--no-check`): `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/ai-transcribe-audio/index.test.ts --filter "SL-195b"` → `FAILED | 0 passed | 4 failed | 7 filtered out` (o seam de gravação não existia: nenhuma escrita acontecia e a re-execução voltava a chamar o provedor). Sem `--no-check`, o typecheck também acusa os 2 campos ausentes em `TranscribeAudioDeps`.
- verde depois: mesmo comando sem `--filter` → `ok | 11 passed | 0 failed`
- contrato de auth preservado: `npx vitest run --config vitest.contracts.config.ts tests/contracts/ai-endpoints-auth.contract.test.ts` → `Test Files 1 passed (1); Tests 16 passed (16)`
- `git diff --stat` confere com o título: só a minha área (os dois arquivos do Edge); `.tmp/relato.md` é este relato.

## Critério de pronto
1. "Servidor é a única fonte da transcrição" — DEMONSTRADO no lado servidor: o Edge grava o estado (teste "SL-195b: o SERVIDOR grava o estado (processing → completed)") e, na re-execução, lê o texto do banco em vez de chamar o provedor de novo (teste "re-execução reusa..."). O que FALTA fora do meu escopo: `src/components/inbox/AudioMessagePlayer.tsx:71` ainda escreve `transcription` (1 linha, `src/` é da worker (telas); pedido no comentário do cartão). Sem essa remoção o cliente apenas duplica a mesma escrita, com o mesmo texto.
2. Status persistido — DEMONSTRADO: testes "grava o estado (processing → completed)", "500 do provedor grava failed" e "400 ... também grava failed".
3. `zapp-verify . --rapido` — rodado pelo fechar (ver linha "Verificação rápida" nos FATOS MEDIDOS).

## Pontos
- Ponto k: não procede — o cartão não veio como `[refazer]`. Cobertura do CRITÉRIO DE PRONTO: (1) servidor é a fonte — testes "SL-195b" citados acima; (2) status persistido — os mesmos testes; (3) `zapp-verify` verde — rodado pelo fechar. O 4º item citado no corpo (o cliente Evolution deixar de ser escritor) ficou comentado para a worker (mensageria).

## O que NÃO fiz e por quê
- `src/components/inbox/AudioMessagePlayer.tsx:71`: o cliente ainda grava a transcrição. É da worker (telas) e `src/` está fora dos ARQUIVOS QUE PODE TOCAR — registrei no comentário do cartão a remoção de 1 linha (o componente já lê por realtime, linhas 45-53).
- `supabase/functions/_shared/evolution-webhook-messages.ts:741`: grava `transcription: result.text`, mas o Edge devolve o texto em `data.transcription`; a gravação sai `undefined` e agora é redundante. É da worker (mensageria) — registrado em comentário.
- Nota sobre o FATOS MEDIDOS: a linha "Nenhum arquivo de teste alterado neste cartão" é falso negativo da regex do fechar, que só reconhece testes em `src/` e `tests/` — o teste deste cartão é `supabase/functions/ai-transcribe-audio/index.test.ts` (Deno), e está no commit com prova vermelho→verde acima.
- Sem migration, sem env nova, sem chamada a provedor real: o provedor é falso no teste e o texto persistido é sintético.
