Especialista: worker (testes) (area-testes-do-produto)

## O que mudou e por quê
- `src/hooks/inbox/__tests__/useRealtimeInbox.fallbackContato.test.tsx` (novo): cobre o fallback do contato selecionado (ponto 1) — conversa do cache quando o contato está na lista; busca em `contacts` por id e conversa sintética (`messages: []`, `unreadCount: 0`, `lastMessage` nulo) quando não está; o erro do lookup não vira conversa; sem contato selecionado não consulta o banco.
- `src/hooks/voice/__tests__/playTtsAudio.fatiamento.test.ts` (novo): cobre o fatiamento do TTS e o `playTtsAudio` (pontos 2 e 5) — texto normalizado, palavra sem separador cortada no teto de 220, frase longa separada na vírgula, pré-busca do próximo pedaço antes de o atual terminar, ordem de reprodução, fallback para `speechSynthesis` (erro 500 e chave 403) e autoplay bloqueado sem cair para a fala do navegador.
- `src/hooks/voice/__tests__/logVoiceCommand.test.ts` (novo): cobre `logVoiceCommand` (ponto 3) — corpo e headers do POST para `voice_command_logs`, defaults `success=true`/`data={}`, sem usuário não grava, e fire-and-forget que não rejeita se o fetch falhar.
- `src/hooks/voice/__tests__/processTranscript.test.ts` (novo): cobre `processVoiceTranscript` (ponto 4) — contrato do POST para a edge `voice-agent` (url, método, headers, corpo, `AbortSignal`), default `answer`/`Desculpe, não entendi.` quando falta `action`, e rejeição com status + trecho do corpo em resposta não-ok.

## Prova
- vermelho antes (mutação na produção, depois revertida):
  - `npx vitest run .../useRealtimeInbox.fallbackContato.test.tsx` com `if (data) setSelectedContactFallback(...)` neutralizado → `Tests 1 failed | 3 passed (4)` (expected "c1", received undefined)
  - `npx vitest run .../playTtsAudio.fatiamento.test.ts` com `TTS_CHUNK_MAX_LENGTH = 100000` → `Tests 3 failed | 5 passed (8)`
  - `npx vitest run .../logVoiceCommand.test.ts .../processTranscript.test.ts` com `if (!user)` invertido e a string default trocada → `Tests 4 failed | 4 passed (8)`
- verde depois (uma rodada, os quatro arquivos juntos):
  - `npx vitest run <os 4 arquivos>` → `Test Files 4 passed (4); Tests 20 passed (20)`
- por arquivo, verde: fallbackContato `4 passed`; playTtsAudio.fatiamento `8 passed`; logVoiceCommand `4 passed`; processTranscript `4 passed`.
- mutações revertidas com `git checkout --`; `git status --short` limpo (só os 4 arquivos de teste novos).

## O que NÃO fiz e por quê
- Nenhum código de produção foi alterado (o diff tem só os 4 arquivos de teste).
- `splitTextIntoTtsChunks` / `splitLongTtsSegment` não são exportados e o cartão proíbe alterar produção: o fatiamento é provado pelo comportamento OBSERVÁVEL da função real `playTtsAudio` — o corpo de cada POST para `elevenlabs-tts-stream` é exatamente o texto de cada pedaço, na ordem.
- `onAutoplayBlocked` é emitido duas vezes no caminho de autoplay bloqueado (dentro de `playObjectUrl` e no catch do laço). Não é defeito para os consumidores atuais (`useAnalysisTts`/`useSummaryTts` só fazem `setState(true)`, idempotente); registrado com `kanban_comment` e o teste afirma o contrato que importa: `onError('AUTOPLAY_BLOCKED')` uma vez e nenhuma fala do navegador.
