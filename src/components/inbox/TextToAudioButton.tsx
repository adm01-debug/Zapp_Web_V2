import { SUPABASE_URL } from '@/integrations/supabase/client';
import { edgeAuthHeaders } from '@/lib/edgeAuthHeaders';
import { useState, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { AudioLines, Loader2, Play, Square, Send, Volume2 } from 'lucide-react';
import { toast } from 'sonner';
import { ELEVENLABS_VOICES, type ElevenLabsVoice } from './VoiceSelector';
import { attachMediaVolume } from '@/lib/mediaVolumeElement';

interface TextToAudioButtonProps {
  inputValue: string;
  /** Envio do áudio gerado. Pode ser síncrono ou assíncrono; a falha se sinaliza
   *  LANÇANDO/REJEITANDO ou devolvendo `false` (é assim que a ponte do inbox avisa).
   *  Só o envio confirmado descarta a prévia. */
  onAudioReady: (blob: Blob) => void | boolean | Promise<void | boolean>;
  disabled?: boolean;
  /** IA-126 — texto do toast quando `onAudioReady` aceita o envio. No inbox o
   *  `true` significa só que o envio foi ACEITO (a entrega aparece no status da
   *  bolha), então o inbox passa um texto próprio. Sem a prop fica 'Áudio enviado!',
   *  verdadeiro no Team Chat, onde o `true` já é a mensagem gravada. */
  successToast?: { title: string; description?: string };
}

export function TextToAudioButton({ inputValue, onAudioReady, disabled, successToast }: TextToAudioButtonProps) {
  const [open, setOpen] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState<ElevenLabsVoice | null>(null);
  const [isConverting, setIsConverting] = useState(false);
  const [convertedBlob, setConvertedBlob] = useState<Blob | null>(null);
  const [convertedUrl, setConvertedUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // G6 — a geração é paga e a resposta pode chegar DEPOIS de o popover fechar ou
  // de o operador trocar de voz. Sem abortar, o áudio antigo tocava por baixo do
  // novo. Cada geração tem o seu controller; o anterior é sempre abortado.
  const abortRef = useRef<AbortController | null>(null);

  const cleanup = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    if (convertedUrl) {
      URL.revokeObjectURL(convertedUrl);
    }
    setConvertedUrl(null);
    setConvertedBlob(null);
    setSelectedVoice(null);
  }, [convertedUrl]);

  // Desmontar o botão também cancela a geração em voo.
  useEffect(() => () => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const handleConvert = async (voice: ElevenLabsVoice) => {
    if (!inputValue.trim()) {
      toast.error('Digite uma mensagem primeiro');
      return;
    }

    // Cleanup previous
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (convertedUrl) URL.revokeObjectURL(convertedUrl);
    setConvertedUrl(null);
    setConvertedBlob(null);
    setSelectedVoice(voice);
    setIsConverting(true);

    try {
      const response = await fetch(
        `${SUPABASE_URL}/functions/v1/elevenlabs-tts`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(await edgeAuthHeaders()),
          },
          body: JSON.stringify({
            text: inputValue.trim(),
            voiceId: voice.id,
          }),
          signal: controller.signal,
        }
      );

      if (controller.signal.aborted) return;

      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Erro desconhecido' }));
        throw new Error(err.error || `Erro ${response.status}`);
      }

      const blob = await response.blob();
      // A resposta chegou depois do cancelamento: nada de tocar por baixo.
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      setConvertedBlob(blob);
      setConvertedUrl(url);

      // Auto-play preview
      const audio = new Audio(url);
      audioRef.current = audio;
      // E36 — prévia de TTS é mídia de conversa: respeita o volume global.
      const detachMediaVolume = attachMediaVolume(audio);
      audio.onended = () => { detachMediaVolume(); setIsPlaying(false); };
      audio.onerror = () => {
        detachMediaVolume();
        setIsPlaying(false);
        toast.error('Erro ao reproduzir preview');
      };
      await audio.play();
      setIsPlaying(true);

      toast.success(`Áudio gerado com a voz ${voice.name}!`);
    } catch (error) {
      // Cancelamento (troca de voz ou popover fechado) não é falha: silêncio.
      if (controller.signal.aborted) return;
      const msg = error instanceof Error ? error.message : 'Erro desconhecido';
      toast.error(`Erro ao gerar áudio: ${msg}`);
      setSelectedVoice(null);
    } finally {
      const aindaAtual = abortRef.current === controller;
      if (aindaAtual) abortRef.current = null;
      // Não resetar quando OUTRA geração já assumiu o lugar desta.
      if (aindaAtual || abortRef.current === null) setIsConverting(false);
    }
  };

  const handleSendAudio = async () => {
    if (!convertedBlob || isSending) return;
    setIsSending(true);
    try {
      // #350 — o envio pode ser assíncrono: só fechamos o popover e limpamos a
      // prévia DEPOIS da confirmação. Rejeição e retorno `false` (é assim que a
      // ponte do inbox sinaliza falha) mantêm o áudio em tela para reenvio.
      const enviado = await onAudioReady(convertedBlob);
      if (enviado === false) return;
      setOpen(false);
      cleanup();
      if (successToast?.description) {
        toast.success(successToast.title, { description: successToast.description });
      } else {
        toast.success(successToast?.title ?? 'Áudio enviado!');
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro desconhecido';
      toast.error(`Erro ao enviar áudio: ${msg}`);
    } finally {
      setIsSending(false);
    }
  };

  const togglePlayback = () => {
    if (!audioRef.current || !convertedUrl) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play();
      setIsPlaying(true);
    }
  };

  const hasText = inputValue.trim().length > 0;

  return (
    <Tooltip>
      <Popover open={open} onOpenChange={(v) => { setOpen(v); if (!v) cleanup(); }}>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "w-9 h-9 shrink-0 transition-colors",
                hasText
                  ? "text-primary hover:text-primary hover:bg-primary/10"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              )}
              disabled={disabled || !hasText}
              aria-label="Texto para Áudio (TTS)"
            >
              <AudioLines className="w-[18px] h-[18px]" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="top">Texto para Áudio (TTS)</TooltipContent>
      <PopoverContent
        className="w-[min(300px,calc(100vw_-_1rem))] p-0 bg-popover border-border"
        align="end"
        side="top"
        sideOffset={8}
      >
        {/* Header */}
        <div className="flex items-center gap-2 px-3 py-2.5 border-b border-border">
          <AudioLines className="w-4 h-4 text-primary" />
          <h4 className="text-sm font-semibold text-foreground">Enviar como Áudio</h4>
          <span className="text-3xs text-muted-foreground ml-auto">ElevenLabs</span>
        </div>

        {/* Text preview */}
        <div className="px-3 py-2 border-b border-border bg-muted/30">
          <p className="text-xs text-muted-foreground line-clamp-2">
            "{inputValue.trim().substring(0, 120)}{inputValue.trim().length > 120 ? '...' : ''}"
          </p>
        </div>

        {/* Voice list */}
        <div className="max-h-[240px] overflow-y-auto p-1.5">
          {ELEVENLABS_VOICES.map((voice) => {
            const isSelected = selectedVoice?.id === voice.id;
            const isLoading = isConverting && isSelected;

            return (
              <motion.button
                key={voice.id}
                whileTap={{ scale: 0.98 }}
                onClick={() => !isConverting && handleConvert(voice)}
                disabled={isConverting}
                className={cn(
                  'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-colors text-left',
                  isSelected
                    ? 'bg-primary/10 border border-primary/20'
                    : 'hover:bg-muted/60 border border-transparent',
                  isConverting && !isSelected && 'opacity-50 cursor-not-allowed'
                )}
              >
                <div className={cn(
                  'w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 transition-colors',
                  isSelected ? 'bg-primary/20' : 'bg-muted'
                )}>
                  {isLoading ? (
                    <Loader2 className="w-3.5 h-3.5 text-primary animate-spin" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-muted-foreground" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-medium text-foreground">{voice.name}</span>
                    <span className={cn(
                      'text-[9px] px-1 py-0.5 rounded',
                      voice.gender === 'female'
                        ? 'bg-destructive/10 text-destructive'
                        : 'bg-info/10 text-info'
                    )}>
                      {voice.gender === 'female' ? '♀' : '♂'}
                    </span>
                  </div>
                  <span className="text-2xs text-muted-foreground truncate block">
                    {voice.description}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Footer */}
        <AnimatePresence>
          {convertedUrl && selectedVoice && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="border-t border-border overflow-hidden"
            >
              <div className="flex items-center gap-2 px-3 py-2.5">
                <Button
                  variant="ghost"
                  size="icon"
                  className="w-8 h-8 text-foreground"
                  onClick={togglePlayback}
                  aria-label={isPlaying ? 'Parar prévia' : 'Reproduzir prévia'}
                >
                  {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </Button>
                <span className="text-xs text-muted-foreground flex-1">
                  Voz: <span className="font-medium text-foreground">{selectedVoice.name}</span>
                </span>
                <Button
                  size="sm"
                  className="h-7 text-xs bg-primary hover:bg-primary/90 gap-1"
                  onClick={handleSendAudio}
                  disabled={isSending}
                >
                  <Send className="w-3 h-3" />
                  Enviar Áudio
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </PopoverContent>
      </Popover>
    </Tooltip>
  );
}
