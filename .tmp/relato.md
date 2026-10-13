Especialista: worker (sql) (area-sql-banco)

Cartão t_98090b40 (Task 0 do SL-010b) = A DECISÃO da chave, mais o diff mínimo de mapa/migration. Não implementei o kill switch nas Edges (é dos cartões filhos).

DECISÃO: a família de voz/áudio da ElevenLabs INTEIRA responde à ÚNICA chave `ai.capability.voice` — sem chave por função. Fiel ao §2.1 do docs/ia/IA-009-desligamento-seguro.md (o desenho declara 10 capacidades e `voice` é uma; chave por função seria chave inventada e mataria o botão único "desligar a voz"). Escopo (9): elevenlabs-tts, elevenlabs-tts-stream, elevenlabs-sfx, elevenlabs-sts, elevenlabs-dialogue, elevenlabs-voice-design, voice-changer, elevenlabs-agent-token, elevenlabs-scribe-token (+ voice-agent já mapeado = 10).

DIFF (números reais): 5 arquivos no commit — 1 de código (supabase/functions/_shared/ai-feature-flags.ts), 1 de banco (supabase/migrations/20261013235901_ia009b_kill_switch_voz_chave.sql), 1 de TESTE (supabase/functions/_shared/__tests__/ai-feature-flags.test.ts, 1 caso novo que percorre as 10 funções com 10 asserções), 1 documento (docs/ia/SL-010b-decisao-kill-switch-voz.md) e o próprio relato (.tmp/relato.md).

O QUE MUDOU:
- ai-feature-flags.ts: as 9 funções acrescentadas a `AI_CAPABILITY_BY_FUNCTION` -> "voice" (nenhum valor novo de capacidade; continua 10). É o mapa que `capabilityFlagKeyForFunction()` usa.
- 20261013235901_ia009b_kill_switch_voz_chave.sql: semeia `ai.capability.voice` LIGADA (ON CONFLICT DO NOTHING). Necessária porque a migration do SL-010 (`20261008185923_ia009_kill_switch_de_ia.sql`) NÃO existe nesta base — nenhuma chave `ai.capability.*` estava semeada. Existir a linha faz o desligamento ser um `UPDATE ... SET enabled=false`.

PROVA:
- Vermelho ANTES do mapa: `deno test .../ai-feature-flags.test.ts` => `FAILED | 22 passed | 1 failed` (elevenlabs-tts -> null).
- Verde DEPOIS: mesmo comando => `ok | 23 passed | 0 failed`.
- Migration aplicada no BANCO LOCAL da tarefa (hermes-db-migrar): `select key,enabled` => `ai.capability.voice | t`.
- `zapp-verify . --rapido` => `VERIFY: VERDE SEM BANCO (115s)`, EXIT=0.

RESPOSTA À CONFERÊNCIA DO JUIZ (o aviso NÃO procede): a migration tem UM `INSERT` de linha NOVA, não há `UPDATE` em `feature_flags`. O gatilho `feature_flags_set_updated_at` só regravaria `updated_at` de linhas TOCADAS; nenhuma linha existente é tocada e, quando a chave já existe, o `ON CONFLICT DO NOTHING` não dispara gatilho nenhum. Provei antes/depois no banco local (reativando o MESMO INSERT): saiu `INSERT 0 0` e todas as linhas mantiveram `updated_at` idêntico — inclusive a minha:
  antes:  ai.capability.voice=2026-10-13 13:34:57.71326+00 | crm.integration=13:24:32 | inbox.status-fsm=13:35:01 | inbox.talk-me=13:31:17
  depois: ai.capability.voice=2026-10-13 13:34:57.71326+00 | crm.integration=13:24:32 | inbox.status-fsm=13:35:01 | inbox.talk-me=13:31:17
- Tudo ou nada: um único INSERT (nada parcial).
- Sem oráculo / entrada inválida: N/A (constante, um só caminho).
- Permissão: nenhum GRANT/REVOKE/policy/papel alterado (só o seed).
- Rollback executável no topo da migration (`delete from public.feature_flags where key='ai.capability.voice';`).

ACHADO (não corrigido aqui — é de outro cartão): `_shared/ai-kill-switch.ts` (`evaluateAiKillSwitch`) e a migration do SL-010 NÃO estão na base `dia/2026-10-13`; o mapa que existe e é consumido é `_shared/ai-feature-flags.ts`. Cartões filhos que importam `evaluateAiKillSwitch` não vão resolver esse import até o SL-010 entrar na base. Chave acordada para todos: `ai.capability.voice`.

SAÍDA DA PROVA (fim do relato):
ok | 23 passed | 0 failed (48ms)
VERIFY: VERDE SEM BANCO (115s)
EXIT=0
