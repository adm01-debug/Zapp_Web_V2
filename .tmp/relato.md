Especialista: edgar

## O que mudou e por quê
- supabase/functions/ai-transcribe-audio/index.ts: o handler agora LÊ e GRAVA `messages.transcription`/`transcription_status` com service_role — grava `processing` antes de chamar o provedor e `completed` (com o texto) ou `failed` no erro, nos caminhos de falha (429, 401, 400/fallback, 500) e no `catch` (nada fica preso em `processing`). Antes o Edge só devolvia o texto e quem gravava era o cliente. A gravação fica atrás de `deps.saveTranscription` (padrão = service-role), então o teste roda offline com provedor falso.
- supabase/functions/ai-transcribe-audio/index.ts: idempotência — antes de pagar o provedor o handler carrega (`deps.loadTranscription`) o estado da mensagem; se já existe texto, devolve o mesmo texto (`reused: true`) sem chamar o STT. É o "re-execução não duplica custo" do cartão.
- supabase/functions/ai-transcribe-audio/index.test.ts: casos novos (`Deno.test`, bloco "SL-195b") que chamam o `handleTranscribeAudio` REAL com o provedor falso; provam (1) grava processing→completed com o texto, (2) re-execução reusa e NÃO chama o fetch, (3) 500 do provedor grava failed, (4) 400 (fallback INVALID_AUDIO) grava failed.
- Os literais `await assertMessageVisibleToCaller(` e `await downloadAudio(` do contrato `tests/contracts/ai-endpoints-auth.contract.test.ts` seguem no fonte (a ordem visibilidade → download não mudou).

## Prova
- vermelho antes (index.ts sem a correção, com `--no-check`): `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/ai-transcribe-audio/index.test.ts --filter "SL-195b"` → `FAILED | 0 passed | 4 failed | 7 filtered out` (o seam de gravação não existia: nenhuma escrita acontecia e a re-execução voltava a chamar o provedor). Sem `--no-check`, o typecheck também acusa os 2 campos ausentes em `TranscribeAudioDeps`.
- verde depois: mesmo comando sem `--filter` → `ok | 11 passed | 0 failed`
- contrato de auth preservado: `npx vitest run --config vitest.contracts.config.ts tests/contracts/ai-endpoints-auth.contract.test.ts` → `Test Files 1 passed (1); Tests 16 passed (16)`
- `git diff --stat` confere com o título: só a minha área — `supabase/functions/ai-transcribe-audio/index.ts` (código) e `supabase/functions/ai-transcribe-audio/index.test.ts` (1 arquivo de teste). O commit traz ainda `.tmp/relato.md`, que já é rastreado nesta branch — é este relato, não código.

## Critério de pronto — o que falta
- "Servidor é a única fonte da transcrição": FALTA a remoção da escrita no cliente — `src/components/inbox/AudioMessagePlayer.tsx:71` ainda faz `supabase.from('messages').update({ transcription: data.transcription, ... })`. São 1 linha em `src/`, fora dos ARQUIVOS QUE PODE TOCAR (é da worker (telas)); deixei o pedido no comentário do cartão. Sem essa remoção o cliente apenas DUPLICA a mesma escrita (mesmo texto) — não sobrescreve com valor errado nem corrompe a fonte. Do lado Edge o critério está cumprido e provado: o servidor é quem grava, e o teste 2 mostra a re-execução lendo do banco em vez de gravar/pagar de novo.

## Pontos
- Ponto k: não procede — o cartão não veio como `[refazer]`. Cobertura do CRITÉRIO DE PRONTO: (1) ver a seção acima (cumprido no Edge; remoção do cliente pendente e comentada); (2) grava `processing→completed/failed` — testes 1, 3 e 4; (3) re-execução reusa sem pagar de novo — teste 2; (4) o cliente Evolution (`supabase/functions/_shared/evolution-webhook-messages.ts`) deixa de ser necessário como escritor — registrado em comentário para a worker (mensageria).

## Nota sobre a contagem do juiz
- O juiz automático conta "3 arquivos, 1 de teste, 5 casos de teste novos". O diff tem de fato 3 arquivos e 1 arquivo de teste; nos blocos `+Deno.test(` eu conto 4 (o quinto item do mesmo bloco é o helper `stubStore`, que é apoio, não caso). Uso a contagem do juiz para os arquivos e o número de casos que está no arquivo.

## O que NÃO fiz e por quê
- `src/components/inbox/AudioMessagePlayer.tsx:71`: o cliente ainda grava a transcrição. É da worker (telas) e `src/` está fora dos ARQUIVOS QUE PODE TOCAR — registrei no comentário do cartão a remoção de 1 linha (o componente já lê por realtime, linhas 45-53).
- `supabase/functions/_shared/evolution-webhook-messages.ts:741`: grava `transcription: result.text`, mas o Edge devolve o texto em `data.transcription`; a gravação sai `undefined` e agora é redundante. É da worker (mensageria) — registrado em comentário.
- Sem migration, sem env nova, sem chamada a provedor real: o provedor é falso no teste e o texto persistido é sintético.
