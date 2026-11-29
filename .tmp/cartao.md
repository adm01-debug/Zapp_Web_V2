Task t_c828749e: [refazer 1] SL-010b IA: kill switch nas Edge ElevenLabs restantes (voz/áudio) fora do IA-009
  status:    running
  assignee:  senior
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_c828749e
  max-retries: 2 (default)
  created:   2026-10-09 11:24 by user
  started:   2026-10-09 23:14

Body:
REFAZER (rodada 1 de 2). A entrega anterior deste trabalho foi RECUSADA e nada entrou.

MOTIVO DA RECUSA: a branch da tarefa andou depois do fechar

O QUE CORRIGIR: Reproduza a falha com `zapp-verify full .`, corrija e feche de novo.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/sl-010b-kill-switch-elevenlabs-26100819465821` (commit 261cdf098) no repositório; no workspace novo, traga os commits com `git cherry-pick` e corrija só o que foi apontado.

PEDIDO ORIGINAL:
Sobrou do SL-010 (t_84610688): o kill switch de IA por flag agora existe no SERVIDOR — `supabase/functions/_shared/ai-kill-switch.ts`, `evaluateAiKillSwitch({ functionName, providerType?, connectionId? })`, lido a cada chamada, fechado por padrão (ausente/falso/erro de leitura = nega), chaves `ai.capability.*` / `ai.provider.*` / `ai.bot.<connectionId>`. Já consumido por: `_shared/ai-generate.ts` (despacho central — cobre ai-auto-tag, ai-enhance-message, ai-suggest-reply, chatbot-l1, voice-agent, ai-conversation-analysis/summary, ai-jobs-worker, classify-emoji/sticker/audio-meme), `ai-proxy`, `ai-transcribe-audio` (providerType 'elevenlabs') e a pausa de bot no `chatbot-l1`. Referência de padrão e de teste: `_shared/ai-kill-switch.test.ts`.

O QUE FALTA (medido: `git grep -ln "api.elevenlabs.io" HEAD -- supabase/functions`): as Edge abaixo falam com a ElevenLabs direto e NÃO passam pelo kill switch, então a chave `ai.capability.voice`/`ai.provider.elevenlabs` não as desliga:
- elevenlabs-tts/index.ts, elevenlabs-tts-stream/index.ts, elevenlabs-sfx/request.ts, elevenlabs-sts/index.ts
- elevenlabs-dialogue/index.ts, elevenlabs-voice-design/index.ts, voice-changer/index.ts
- elevenlabs-agent-token/index.ts, elevenlabs-scribe-token/index.ts (emissão de token: desligar aqui é o que impede a sessão de voz começar)

O QUE FAZER (mesmo padrão do SL-010, sem mecanismo novo): importar `evaluateAiKillSwitch` de `../_shared/ai-kill-switch.ts` e chamar antes de tocar a ElevenLabs (e antes de emitir token), com `{ functionName: '<nome da função>', providerType: 'elevenlabs' }`; no desfecho negado devolver `jsonResponse({ error: { code: 'AI_DISABLED', message } }, 503, req)` — NUNCA `errorResponse` em 5xx (ele troca o corpo por "Internal server error" e o consumidor perde o código). DECISÃO A TOMAR (e registrar no relato): hoje `AI_CAPABILITY_BY_FUNCTION` só tem `voice-agent` → `ai.capability.voice`; definir se a família inteira entra em `voice` (uma chave desliga a voz toda — mais fiel ao §2.1 do desenho) ou se cada função ganha chave própria (mais granular), e alinhar com o que a migration `20261008185923_ia009_kill_switch_de_ia.sql` semeia. Se faltar chave, ela vai em migration nova (nunca aplicada em produção: só o Joaquim).

PROVA: teste Deno por função no padrão de `_shared/ai-kill-switch.test.ts` (vermelho antes: com a flag desligada a chamada ao provedor acontecia; verde depois: zero chamada e 503 AI_DISABLED) e `zapp-verify . --rapido` verde.

FRONTEIRA: `ai-churn-analysis` e `ai-classify-tickets` NÃO consomem provedor (cálculo local) — nada a fazer lá. Não tocar em envio humano, leitura de histórico nem atribuição de conversa (o desligamento é só do efeito automático).

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Comments (2):
  [2026-10-09 11:27] default: [jev-entrada] pré-filtro de ação externa: (aplic|rod|execut|public|sub|deploy|mand|envi|lig|deslig)\w*\b.{0,40}\b(em|na|no|para|pra)\s+(a\s+|o\s+)?produ[cç][aã]o → RETIDO (pede ação fora do repositório local)
  [2026-10-09 11:28] default: [revisor-entrada] [jev-entrada] claude liberou → senior: Trabalho restrito ao repositório local: aplicar o kill switch de IA existente nas Edge ElevenLabs, com testes Deno e possível migration nova, sem editar o ferramental da fábrica nem agir fora da máquina. Por envolver segurança e banco, o perfil é complexo.

Events (51):
  [2026-10-09 23:38] [run 8699] heartbeat
  [2026-10-09 23:39] [run 8699] heartbeat
  [2026-10-09 23:40] [run 8699] crashed {'pid': 12184, 'claimer': 'Joaquim:22272', 'exit_kind': 'nonzero_exit', 'exit_code': 1, 'worker_output': '                                   \x1b[0m\x1b[38;2;255;215;0m \x1b[0m \x1b[38;2;255;215;0m \x1b[0m\x1b[38;2;255;248;220m→ Or resend your message (your conversation history is preserved)\x1b[0m\x1b[38;2;255;248;220m             \x1b[0m\x1b[38;2;255;215;0m \x1b[0m \x1b[38;2;255;215;0m \x1b[0m\x1b[38;2;255;248;220m                                                                              \x1b[0m\x1b[38;2;255;215;0m \x1b[0m \x1b[38;2;255;215;0m  \x1b[0m', 'retry_status': 'ready'}
  [2026-10-09 23:40] [run 8740] claimed {'lock': 'Joaquim:22272', 'expires': 1791600939, 'run_id': 8740}
  [2026-10-09 23:40] [run 8740] spawned {'pid': 7968, 'started_at': '|179160003975'}
  [2026-10-09 23:40] [run 8740] heartbeat
  [2026-10-09 23:41] [run 8740] heartbeat
  [2026-10-09 23:42] [run 8740] heartbeat
  [2026-10-09 23:43] [run 8740] heartbeat
  [2026-10-09 23:44] [run 8740] heartbeat
  [2026-10-09 23:45] [run 8740] heartbeat
  [2026-10-09 23:46] [run 8740] heartbeat
  [2026-10-09 23:48] [run 8740] heartbeat
  [2026-10-09 23:49] [run 8740] heartbeat
  [2026-10-09 23:50] [run 8740] heartbeat
  [2026-10-09 23:51] [run 8740] heartbeat
  [2026-10-09 23:52] [run 8740] heartbeat
  [2026-10-09 23:53] [run 8740] heartbeat
  [2026-10-09 23:54] [run 8740] heartbeat
  [2026-10-09 23:55] [run 8740] heartbeat

Runs (2):
  #8699 crashed      @senior  1554s  2026-10-09 23:14
        ! pid 12184 exited with code 1 Worker's last output: '                                   \x1b[0m\x1b[38;2;255;215;0m \x1b[0m \x1b[38;2;255;215;0m \x1b[0m\x1b[38;2
  #8740 running      @senior  active  2026-10-09 23:40
