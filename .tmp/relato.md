Especialista: edgar

## O que mudou e por quê
- supabase/functions/ai-transcribe-audio/index.ts: o handler agora LÊ e GRAVA `messages.transcription`/`transcription_status` com service_role — grava `processing` antes de chamar o provedor e `completed` (com o texto) ou `failed` no erro, nos três caminhos de falha (429, 401, 400/fallback, 500) e no `catch` (nada fica preso em `processing`). Antes o Edge só devolvia o texto e quem gravava era o cliente. A gravação fica atrás de `deps.saveTranscription` (padrão = service-role), então o teste roda offline.
- supabase/functions/ai-transcribe-audio/index.ts: idempotência — antes de pagar o provedor o handler carrega (`deps.loadTranscription`) o estado da mensagem; se já existe texto, devolve o mesmo texto (`reused: true`) sem chamar o STT. É o "re-execução não duplica custo" do cartão.
- supabase/functions/ai-transcribe-audio/index.test.ts: casos novos (`Deno.test`, bloco "SL-195b") que chamam o `handleTranscribeAudio` REAL com o provedor falso; provam (1) grava processing→completed com o texto, (2) re-execução reusa e NÃO chama o fetch, (3) 500 do provedor grava failed, (4) 400 (fallback INVALID_AUDIO) grava failed.
- Os literais `await assertMessageVisibleToCaller(` e `await downloadAudio(` do contrato `tests/contracts/ai-endpoints-auth.contract.test.ts` seguem no fonte (a ordem visibilidade → download não mudou).

## Prova
- vermelho antes (index.ts sem a correção, com `--no-check`): `deno test ... index.test.ts --filter "SL-195b"` → `FAILED | 0 passed | 4 failed | 7 filtered out` (o seam de gravação não existia: nenhuma escrita acontecia e a re-execução voltava a chamar o provedor). Sem `--no-check`, o typecheck também acusa os 2 campos ausentes em `TranscribeAudioDeps`.
- verde depois: `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/ai-transcribe-audio/index.test.ts` → `ok | 11 passed | 0 failed`
- contrato de auth preservado: `npx vitest run --config vitest.contracts.config.ts tests/contracts/ai-endpoints-auth.contract.test.ts` → `Test Files 1 passed (1); Tests 16 passed (16)`
- `git diff --stat` confere com o título: só a minha área — `supabase/functions/ai-transcribe-audio/index.ts` e `supabase/functions/ai-transcribe-audio/index.test.ts` (1 arquivo de teste, com os casos novos). O commit traz ainda `.tmp/relato.md`, que já é rastreado nesta branch — é este relato, não código.

## Pontos
- Ponto k: não procede — o cartão não veio como `[refazer]`. Os 4 itens do CRITÉRIO DE PRONTO: (1) "servidor é a única fonte" — ATENDIDO NO LADO Edge: é o servidor que grava `processing→completed/failed` (teste 1) e o teste 2 mostra que a re-execução lê do banco em vez de gravar de novo; a remoção da escrita no cliente é 1 linha em `src/` (fora dos ARQUIVOS QUE PODE TOCAR, worker (telas)) e está no comentário do cartão — sem ela o cliente só DUPLICA a mesma escrita (mesmo texto), não corrompe a fonte. (2) grava `processing→completed/failed` (testes 1, 3, 4). (3) re-execução reusa sem pagar de novo (teste 2). (4) o cliente Evolution (`evolution-webhook-messages.ts`) não é mais necessário como escritor — registrado em comentário para a worker (mensageria).

## O que NÃO fiz e por quê
- `src/components/inbox/AudioMessagePlayer.tsx:71`: o cliente ainda grava a transcrição. É da worker (telas) e `src/` está fora dos ARQUIVOS QUE PODE TOCAR — registrei no comentário do cartão a remoção de 1 linha (o componente já lê por realtime, linhas 45-53).
- `supabase/functions/_shared/evolution-webhook-messages.ts:741`: grava `transcription: result.text`, mas o Edge devolve o texto em `data.transcription`; a gravação sai `undefined` e agora é redundante. É da worker (mensageria) — registrado em comentário.
- Sem migration, sem env nova, sem chamada a provedor real: o provedor é falso no teste e o texto persistido é sintético.
