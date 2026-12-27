import type { EscritaPendente } from './acaoDeEscritaDeVoz';

export interface VoiceAgentAction {
  action: "search" | "filter" | "navigate" | "sort" | "clear" | "answer";
  response: string;
  data?: {
    query?: string;
    route?: string;
    sortBy?: string;
    /**
     * Fonte de `voice-copilot-action` que depende da conversa aberta na tela.
     * Só as duas de conversa chegam aqui: as outras seis o `voice-agent`
     * resolve no servidor e não publica (`_shared/voice-consulta.ts`).
     */
    consult?: 'get_conversation_summary' | 'search_files_in_conversation';
    /**
     * Ação que ESCREVE na conversa aberta. Nunca executa sozinha: vira uma
     * pergunta na tela e só grava no "confirmar" (`acaoDeEscritaDeVoz.ts`).
     * O destino (agente ou texto da nota) vem em `query`.
     */
    write?: 'assign_conversation' | 'create_note';
    filters?: {
      sentiment?: string;
      assigned?: boolean;
      unread?: boolean;
      contactType?: string;
      category?: string;
      status?: string;
    };
  };
}

export type VoiceAgentPhase = "idle" | "booting" | "listening" | "processing" | "speaking" | "error";

/**
 * Estado da fala da resposta: vazio quando nada falhou, `autoplay-blocked` quando o
 * navegador recusou o `play()` (Safari/iOS) e `playback-failed` quando o TTS não pôde
 * ser tocado. O texto em pt-BR e o rótulo da ação ficam na tela (componente), não aqui.
 */
export type VoiceTtsIssue = '' | 'autoplay-blocked' | 'playback-failed';

export interface UseVoiceAgentOptions {
  onAction?: (action: VoiceAgentAction) => void;
  onError?: (error: string) => void;
}

export interface UseVoiceAgentReturn {
  phase: VoiceAgentPhase;
  partialTranscript: string;
  finalTranscript: string;
  agentResponse: string;
  error: string;
  ttsIssue: VoiceTtsIssue;
  startListening: () => Promise<void>;
  stopListening: () => void;
  stopSpeaking: () => void;
  replayResponse: () => Promise<void>;
  reset: () => void;
  /**
   * Ação de escrita entendida e AGUARDANDO confirmação. Enquanto está aqui,
   * nada foi gravado — a gravação é o `confirmarEscrita`.
   */
  escritaPendente: EscritaPendente | null;
  /** `true` entre o clique em Confirmar e o desfecho da gravação. */
  gravandoEscrita: boolean;
  confirmarEscrita: () => Promise<void>;
  cancelarEscrita: () => void;
}
