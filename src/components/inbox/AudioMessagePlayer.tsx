import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Pause, Loader2, FileText, Volume2, RefreshCw, Sparkles, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/ui/use-toast';
import { cn } from '@/lib/utils';
import { log } from '@/lib/logger';
import { useAudioPlayer } from '@/hooks/communication/useAudioPlayer';
import { MediaVolumeControl } from './MediaVolumeControl';

interface AudioMessagePlayerProps {
  audioUrl: string;
  messageId: string;
  isSent: boolean;
  existingTranscription?: string | null;
  transcriptionStatus?: string | null;
  /** Áudio que não é linha de `messages` (histórico): o servidor não tem onde gravar a transcrição. */
  semTranscricao?: boolean;
}

export function AudioMessagePlayer({ audioUrl, messageId, isSent, existingTranscription, transcriptionStatus: initialStatus, semTranscricao }: AudioMessagePlayerProps) {
  const [transcription, setTranscription] = useState<string | null>(existingTranscription || null);
  const [transcriptionStatus, setTranscriptionStatus] = useState<string>(initialStatus || 'pending');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [showTranscription, setShowTranscription] = useState(!!existingTranscription);
  const isMountedRef = useRef(true);
  // E16 — escopo dos atalhos: ↑/↓ e `M` valem com o foco em qualquer parte do player
  // (botão de play, barra de progresso, ...), não só no botão do volume.
  const playerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  const {
    audioRef, resolvedUrl, isPlaying, isLoading, hasError,
    playbackRate, progress, waveformHeights,
    currentTime, duration,
    togglePlay, handleSeek, cycleSpeed, formatTime, resolveAudioUrl,
  } = useAudioPlayer({ audioUrl, messageId });

  // P1-9: a transcrição chega pela MESMA linha da mensagem que `useMessages` já
  // recebe no canal da conversa (UPDATE → mapMessageRowToMessage → props). Antes
  // cada bolha de áudio abria o seu próprio canal realtime — numa lista
  // virtualizada isso criava e derrubava canais a cada rolagem.
  // Ajuste de estado durante o render quando a prop muda (padrão do React para
  // "estado derivado de props"): o valor do servidor prevalece sobre o local.
  const [prevStatusProp, setPrevStatusProp] = useState(initialStatus);
  if (initialStatus !== prevStatusProp) {
    setPrevStatusProp(initialStatus);
    if (initialStatus) setTranscriptionStatus(initialStatus);
  }
  const [prevTranscriptionProp, setPrevTranscriptionProp] = useState(existingTranscription);
  if (existingTranscription !== prevTranscriptionProp) {
    setPrevTranscriptionProp(existingTranscription);
    if (existingTranscription) {
      setTranscription(existingTranscription);
      setShowTranscription(true);
    }
  }

  const handleTranscribe = async () => {
    if (isTranscribing || transcriptionStatus === 'processing') return;
    setIsTranscribing(true); setTranscriptionStatus('processing'); setShowTranscription(true);
    try {
      const freshUrl = await resolveAudioUrl(audioUrl);
      // PE-55/PD-64: o servidor é a ÚNICA fonte. A Edge `ai-transcribe-audio` grava
      // `transcription`/`transcription_status` com service_role (processing →
      // completed/failed) e reusa o texto em re-execução; o cliente só INVOCA e LÊ
      // (a linha da mensagem chega pelo realtime da conversa, via props) — daqui não sai escrita.
      const { data, error } = await supabase.functions.invoke('ai-transcribe-audio', { body: { audioUrl: freshUrl, messageId } });
      if (error) throw error;
      if (!isMountedRef.current) return;
      if (data?.fallback) {
        setTranscriptionStatus('failed');
        toast({ title: 'Áudio não suportado', description: data.errorMessage || 'Não foi possível transcrever.', variant: 'destructive' });
        return;
      }
      const text = typeof data?.transcription === 'string' ? data.transcription.trim() : '';
      if (text) {
        setTranscription(text);
        setTranscriptionStatus('completed');
      } else {
        // Resposta sem erro e sem texto não é sucesso silencioso: sem isto o player
        // ficaria preso em "Transcrevendo..." para sempre. Falha visível.
        setTranscriptionStatus('failed');
        toast({ title: 'Erro na transcrição', description: 'Não foi possível transcrever o áudio.', variant: 'destructive' });
      }
    } catch (error) {
      log.error('Transcription error:', error);
      // Uma nova falha não apaga a transcrição já conhecida (estado verdadeiro).
      if (isMountedRef.current) setTranscriptionStatus('failed');
      toast({ title: 'Erro na transcrição', description: 'Não foi possível transcrever o áudio.', variant: 'destructive' });
    } finally { if (isMountedRef.current) setIsTranscribing(false); }
  };

  const handleSeekKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    const step = e.key === 'ArrowRight' ? 5 : e.key === 'ArrowLeft' ? -5 : 0;
    if (!audio || !duration || !step) return;
    e.preventDefault();
    audio.currentTime = Math.min(duration, Math.max(0, audio.currentTime + step));
  };

  const isProcessing = transcriptionStatus === 'processing' || isTranscribing;

  const getStatusIndicator = () => {
    switch (transcriptionStatus) {
      case 'processing':
        return (
          <motion.div role="status" aria-live="polite" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className={cn('flex items-center gap-1.5 px-2 py-1 rounded-full text-3xs font-medium', isSent ? 'border border-primary/40 text-primary' : 'bg-primary/10 text-primary')}>
            <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}><Sparkles className="w-3 h-3" /></motion.div>
            <span>Transcrevendo...</span>
          </motion.div>
        );
      case 'completed':
        return transcription ? (
          <motion.div role="status" aria-live="polite" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className={cn('flex items-center gap-1 px-2 py-1 rounded-full text-3xs font-medium', isSent ? 'bg-success/20 text-success' : 'bg-success/10 text-success')}>
            <CheckCircle2 className="w-3 h-3" /><span>Transcrito</span>
          </motion.div>
        ) : null;
      case 'failed':
        return (
          <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}>
            <button type="button" aria-label="Tentar transcrever novamente" onClick={handleTranscribe} className={cn('flex items-center gap-1 px-2 py-1 rounded-full text-3xs font-medium cursor-pointer', isSent ? 'bg-destructive/20 text-destructive' : 'bg-destructive/10 text-destructive')}>
              <AlertCircle className="w-3 h-3" /><span>Falhou - Tentar novamente</span>
            </button>
          </motion.div>
        );
      case 'unavailable':
        // Nenhum provedor de transcrição podia atender. Sem este caso o `default` devolvia `null` e o operador via
        // um áudio SEM nenhum selo — pior que "Falhou", porque não dizia nada.
        // Não é botão: tentar de novo não muda nada até um provedor voltar.
        return (
          <motion.div role="status" aria-live="polite" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className={cn('flex items-center gap-1 px-2 py-1 rounded-full text-3xs font-medium', isSent ? 'bg-muted text-muted-foreground' : 'bg-muted/60 text-muted-foreground')}>
            <AlertCircle className="w-3 h-3" /><span>Transcrição indisponível</span>
          </motion.div>
        );
      case 'rejected':
        // O provedor barrou o conteúdo deste áudio: ninguém o repete sozinho.
        return (
          <motion.div role="status" aria-live="polite" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className={cn('flex items-center gap-1 px-2 py-1 rounded-full text-3xs font-medium', isSent ? 'bg-muted text-muted-foreground' : 'bg-muted/60 text-muted-foreground')}>
            <AlertCircle className="w-3 h-3" /><span>Áudio não aceito para transcrição</span>
          </motion.div>
        );
      default: return null;
    }
  };

  return (
    <div className="space-y-2" ref={playerRef}>
      <audio ref={audioRef} src={resolvedUrl || undefined} preload="metadata" crossOrigin="anonymous" />
      <div className={cn('flex items-center gap-3 p-2 rounded-lg min-w-[200px]', isSent ? 'bg-primary-foreground' : 'bg-muted/50')}>
        <motion.div whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}>
          <Button variant="ghost" size="icon" aria-label={hasError ? 'Reproduzir áudio novamente' : isLoading ? 'Carregando áudio' : isPlaying ? 'Pausar áudio' : 'Reproduzir áudio'} className={cn('w-10 h-10 rounded-full [@media(pointer:coarse)]:min-w-[44px] [@media(pointer:coarse)]:min-h-[44px]', hasError ? 'bg-destructive/10 hover:bg-destructive/20 text-destructive' : 'bg-primary/10 hover:bg-primary/20 text-primary')} onClick={togglePlay} disabled={isLoading}>
            {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : hasError ? <RefreshCw className="w-5 h-5" /> : isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
          </Button>
        </motion.div>
        <div className="flex-1 space-y-1">
          <div
            className="relative h-8 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            role="slider"
            tabIndex={0}
            aria-label="Posição do áudio"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration || 0)}
            aria-valuenow={Math.round(currentTime)}
            aria-valuetext={`${formatTime(currentTime)} de ${duration ? formatTime(duration) : '--:--'}`}
            onClick={handleSeek}
            onKeyDown={handleSeekKeyDown}
          >
            <div className="absolute inset-y-0 left-0 right-0 flex items-center gap-[2px]">
              {waveformHeights.map((height, i) => {
                const isActive = (i / 30) * 100 <= progress;
                return (
                  <motion.div key={i} initial={{ scaleY: 0.5 }} animate={{ scaleY: isPlaying && isActive ? [0.6, 1, 0.6] : 1 }}
                    transition={{ duration: 0.5, repeat: isPlaying && isActive ? Infinity : 0, delay: i * 0.02 }}
                    className={cn('flex-1 rounded-full transition-colors', hasError ? 'bg-destructive/30' : isActive ? 'bg-primary' : (isSent ? 'bg-primary/60' : 'bg-muted-foreground/30'))}
                    style={{ height: `${height}%` }} />
                );
              })}
            </div>
          </div>
          <div className={cn('flex justify-between text-3xs', hasError ? 'text-destructive' : isSent ? 'text-primary' : 'text-muted-foreground')}>
            {hasError ? <span>Erro ao carregar — toque para tentar</span> : <><span>{formatTime(currentTime)}</span><span>{duration ? formatTime(duration) : '--:--'}</span></>}
          </div>
        </div>
        <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
          <button onClick={cycleSpeed} className={cn('h-6 px-1.5 rounded-full text-3xs font-semibold transition-colors', playbackRate < 1 ? 'bg-destructive/20 hover:bg-destructive/30 text-destructive' : 'bg-primary/10 hover:bg-primary/20 text-primary')} title="Velocidade">{playbackRate}x</button>
        </motion.div>
        <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
          {/* E14 — volume das mídias entre a velocidade e a transcrição; as cores seguem
              as variantes do balão (enviado usa primary-foreground, recebido usa primary). */}
          <MediaVolumeControl
            variant="bubble"
            playerRef={playerRef}
            className={isSent ? 'text-primary hover:text-primary/80' : 'text-muted-foreground hover:text-primary'}
          />
        </motion.div>
        <motion.div whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}>
          {!semTranscricao && (<Button variant="ghost" size="icon" className={cn('w-8 h-8 relative', showTranscription && transcription ? 'text-primary' : (isSent ? 'text-primary' : 'text-muted-foreground'))}
            aria-label={transcription ? 'Mostrar/ocultar transcrição' : 'Transcrever áudio'}
            aria-expanded={transcription ? showTranscription : undefined}
            onClick={() => { if (!transcription && !isProcessing) void handleTranscribe(); else setShowTranscription(!showTranscription); }} disabled={isProcessing} title={transcription ? 'Mostrar/ocultar transcrição' : 'Transcrever áudio'}>
            {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            {transcription && !showTranscription && <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-success" />}
          </Button>)}
        </motion.div>
      </div>

      <AnimatePresence>
        {(transcriptionStatus === 'processing' || transcriptionStatus === 'failed' || transcriptionStatus === 'completed' || transcriptionStatus === 'unavailable' || transcriptionStatus === 'rejected') && (
          <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }}>{getStatusIndicator()}</motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showTranscription && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.2 }}
            className={cn('rounded-lg p-3 text-xs border', isSent ? 'border-primary/30 text-primary' : 'bg-muted/50 border-border/30 text-foreground/80')}>
            {isProcessing ? (
              <div className="flex items-center gap-2">
                <motion.div animate={{ rotate: 360 }} transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}><Sparkles className="w-4 h-4 text-primary" /></motion.div>
                <div className="flex-1"><p className="font-medium">Transcrevendo áudio...</p><p className="text-3xs opacity-60 mt-0.5">A IA está convertendo o áudio em texto</p></div>
                <motion.div className="flex gap-1" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  {[0, 1, 2].map((i) => <motion.div key={i} className={cn('w-1.5 h-1.5 rounded-full', isSent ? 'bg-primary' : 'bg-primary/50')} animate={{ scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }} />)}
                </motion.div>
              </div>
            ) : transcription ? (
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-3xs opacity-60 mb-1"><Volume2 className="w-3 h-3" /><span>Transcrição</span><CheckCircle2 className="w-3 h-3 text-success ml-auto" /></div>
                <p className="leading-relaxed italic">"{transcription}"</p>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <span className="opacity-60">Transcrição não disponível</span>
                <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={handleTranscribe}><RefreshCw className="w-3 h-3 mr-1" />Tentar novamente</Button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
