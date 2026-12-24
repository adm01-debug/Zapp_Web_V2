import { useVoiceAgent, type VoiceAgentAction } from '@/hooks/communication/useVoiceAgent';
import { VoiceSearchOverlay } from './VoiceSearchOverlay';
import { VoiceWriteConfirm } from './VoiceWriteConfirm';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onAction?: (action: VoiceAgentAction) => void;
  onError?: (msg: string) => void;
}

function VoiceSearchOverlayConnected({ isOpen, onClose, onAction, onError }: Props) {
  const voice = useVoiceAgent({ onAction, onError });

  return (
    <>
      {/* Confirmação das 2 ações que gravam: transcrição nunca grava sozinha. */}
      <VoiceWriteConfirm
        pendente={voice.escritaPendente}
        gravando={voice.gravandoEscrita}
        onConfirm={() => { void voice.confirmarEscrita(); }}
        onCancel={voice.cancelarEscrita}
      />
      <VoiceSearchOverlay
        isOpen={isOpen}
        phase={voice.phase}
        partialTranscript={voice.partialTranscript}
        finalTranscript={voice.finalTranscript}
        agentResponse={voice.agentResponse}
        error={voice.error}
        ttsIssue={voice.ttsIssue}
        onRetrySpeak={() => { void voice.replayResponse(); }}
        onClose={() => { onClose(); voice.reset(); }}
        onStartListening={voice.startListening}
        onStopListening={voice.stopListening}
        onStopSpeaking={voice.stopSpeaking}
      />
    </>
  );
}

export default VoiceSearchOverlayConnected;
