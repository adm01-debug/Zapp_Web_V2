-- IA-009 / SL-010 — Sementes das chaves de desligamento da IA (capacidade)
--
-- POR QUE ESTA MIGRATION EXISTE: o gate de IA da main (`_shared/ai-feature-flags.ts`)
-- le `public.feature_flags` por chave e trata AUSENCIA DA LINHA como LIGADO
-- ("sem seed, ausencia e 'o operador nao desligou'"). Consequencia pratica: enquanto a
-- linha nao existe, o operador que desliga a IA com
--   UPDATE public.feature_flags SET enabled = false WHERE key = 'ai.capability.voice';
-- atinge ZERO linhas, NAO recebe erro nenhum, e a IA continua no ar e continuando a
-- custar. O desligamento imediato sem deploy e requisito do cartao (IA-009 secao 2.1).
-- A semente torna cada chave LIGADA (enabled = true) de forma explicita: desligar
-- passa a ser um UPDATE de uma linha, e "ligado" deixa de ser "linha que ninguem criou".
--
-- ESCOPO: exatamente as capacidades que o codigo da main consome hoje
-- (AI_CAPABILITY_BY_FUNCTION + `aiCapabilityFlagKey("voice")`):
--   suggest_reply, enhance_message, summary, conversation_analysis, auto_tag, churn,
--   classify_tickets, transcribe_audio, voice, chatbot_l1.
-- `ai.capability.copilot_live` NAO entra: ja foi semeada DESLIGADA por
-- 20261115010000_copilot_live_motor.sql (custo por mensagem, decisao contraria).
--
-- O que NAO entra aqui, de proposito:
--   1. `ai.provider.*` (secao 2.2 do desenho): a main ainda nao le chave de provedor —
--      semear criaria linha que o operador desliga sem efeito. Vai junto do cartao do
--      kill switch por provedor (SL-010 / IA-039).
--   2. `ai.bot.<connectionId>` (secao 2.3): pausa de UMA conexao; a ausencia nao pausa
--      nada. Criar linha por conexao aqui seria inventar decisao de operacao.
--   3. `classify-*` e `ai-proxy`: fora do gate por decisao explicita do desenho
--      (funcao sem capacidade declarada nao nasce desligada por engano).
--
-- Reversao:
--   DELETE FROM public.feature_flags WHERE key LIKE 'ai.capability.%'
--     AND key <> 'ai.capability.copilot_live';
--   (volta ao estado "ligado por ausencia", sem alterar comportamento)

INSERT INTO public.feature_flags (key, enabled, description)
VALUES
  ('ai.capability.suggest_reply', true, 'IA-009: sugestao de resposta por IA (ai-suggest-reply) habilitada'),
  ('ai.capability.enhance_message', true, 'IA-009: reescrita/melhoria de mensagem por IA (ai-enhance-message) habilitada'),
  ('ai.capability.summary', true, 'IA-009: resumo de conversa por IA (ai-conversation-summary) habilitado'),
  ('ai.capability.conversation_analysis', true, 'IA-009: analise de conversa por IA (ai-conversation-analysis) habilitada'),
  ('ai.capability.auto_tag', true, 'IA-009: etiquetagem automatica por IA (ai-auto-tag) habilitada'),
  ('ai.capability.churn', true, 'IA-009: leitura de churn (ai-churn-analysis; hoje calculo local, sem provedor) habilitada'),
  ('ai.capability.classify_tickets', true, 'IA-009: classificacao de tickets (ai-classify-tickets; hoje calculo local, sem provedor) habilitada'),
  ('ai.capability.transcribe_audio', true, 'IA-009: transcricao de audio por IA (ai-transcribe-audio) habilitada'),
  ('ai.capability.voice', true, 'IA-009/SL-010b: voz e audio da ElevenLabs (voice-agent, elevenlabs-* e voice-changer) habilitados'),
  ('ai.capability.chatbot_l1', true, 'IA-009: bot de nivel 1 (chatbot-l1) habilitado')
ON CONFLICT (key) DO NOTHING;