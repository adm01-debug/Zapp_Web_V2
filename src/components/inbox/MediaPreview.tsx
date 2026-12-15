import { useState, forwardRef, useRef, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { log } from '@/lib/logger';
import {
  X, Download, Play, Pause, FileText, File, FileSpreadsheet,
  FileImage, FileArchive, ExternalLink, Maximize, Loader2, AlertTriangle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { HOVER_REVEAL_TAP } from './hoverActions';
import { getFileCategory, formatFileSize, getFileExtension, WHATSAPP_FILE_TYPES } from '@/utils/whatsappFileTypes';
import { VideoFullscreen } from './VideoFullscreen';
import { useResolvedStorageUrl } from '@/hooks/storage/useResolvedStorageUrl';
import { useMediaElementVolume } from '@/hooks/communication/useMediaElementVolume';
import { useDownloadPermission } from '@/hooks/system/useDownloadPermission';
import { useRecuperarMidia } from '@/hooks/inbox/useRecuperarMidia';
import type { MediaItem } from './media-gallery/mediaUtils';

// ARQ-NP3 (política D2 — arquivo só dentro do ZAPP): o documento abre no
// visualizador interno, não numa aba nova do navegador.
const MediaPreviewDialog = lazy(() =>
  import('./media-gallery/MediaPreviewDialog').then((m) => ({ default: m.MediaPreviewDialog })));

function getFileIcon(fileName: string, mimeType?: string) {
  const extension = getFileExtension(fileName).toLowerCase();
  if (['pdf'].includes(extension)) return <FileText className="w-8 h-8 text-destructive" />;
  if (['doc', 'docx'].includes(extension)) return <FileText className="w-8 h-8 text-info" />;
  if (['xls', 'xlsx'].includes(extension)) return <FileSpreadsheet className="w-8 h-8 text-success" />;
  if (['ppt', 'pptx'].includes(extension)) return <FileText className="w-8 h-8 text-warning" />;
  if (['zip', 'rar', '7z'].includes(extension)) return <FileArchive className="w-8 h-8 text-warning" />;
  if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(extension)) return <FileImage className="w-8 h-8 text-primary" />;
  return <File className="w-8 h-8 text-muted-foreground" />;
}

// Document Preview Component
interface DocumentPreviewProps {
  url: string;
  fileName: string;
  fileSize?: number;
  isSent: boolean;
  /**
   * Id da mensagem. Habilita recuperar o arquivo quando o download falha porque a
   * URL do CDN do WhatsApp venceu (`recover-message-media`); sem ele o cartão
   * continua só avisando do erro, como antes.
   */
  messageId?: string;
}

export function DocumentPreview({ url, fileName, fileSize, isSent, messageId }: DocumentPreviewProps) {
  const [isDownloading, setIsDownloading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  // Download que falha deixa marca na tela: era só um toast que sumia, e o
  // atendente ficava sem saber que o arquivo tem como voltar.
  const [downloadFalhou, setDownloadFalhou] = useState(false);
  // URL permanente devolvida pela recuperação: assume o lugar da vencida e passa
  // pelo mesmo `useResolvedStorageUrl` (bucket privado precisa de assinatura).
  const [urlRecuperada, setUrlRecuperada] = useState('');
  const { canDownload } = useDownloadPermission();
  const extension = getFileExtension(fileName).toUpperCase();
  const fonteAtual = urlRecuperada || url;
  // Resolve signed URL so documents remain accessible when the bucket is private.
  const { url: resolvedUrl, isLoading: isResolvingUrl } = useResolvedStorageUrl(fonteAtual);
  const { recuperar, recuperando } = useRecuperarMidia(messageId);

  const handleRecuperar = async () => {
    const { mediaUrl } = await recuperar();
    // Sem URL nova o aviso fica de pé; o toast do hook já disse o motivo.
    if (!mediaUrl) return;
    setUrlRecuperada(mediaUrl);
    setDownloadFalhou(false);
  };

  const handleDownload = async () => {
    // R2-INB-031: o download de documento obedece ao mesmo controle do perfil que o
    // caminho de imagem (`profiles.can_download`); sem permissão, nem fetch nem anchor.
    if (!canDownload) {
      const { toast: toastFn } = await import('sonner');
      toastFn.error('🔒 Download bloqueado por política de segurança', {
        description: 'O download de arquivos está desabilitado para proteção de dados. Solicite permissão ao administrador.',
      });
      return;
    }
    if (isDownloading || !resolvedUrl) return;
    setIsDownloading(true);
    try {
      const response = await fetch(resolvedUrl, { mode: 'cors' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(objectUrl);
      setDownloadFalhou(false);
      log.debug('File downloaded successfully', { fileName });
    } catch (err) {
      setDownloadFalhou(true);
      log.error('File download failed', err);
      const { toast: toastFn } = await import('sonner');
      toastFn.error('Erro ao baixar arquivo', {
        description: 'Não foi possível baixar o arquivo. Tente novamente.',
      });
    } finally {
      setIsDownloading(false);
    }
  };

  // U2 — o cartão do documento abre no clique; sem papel e sem teclas, abrir era
  // privilégio do mouse (a V3 já faz este caminho). Enter e Espaço abrem; o
  // `preventDefault` do Espaço evita rolar a conversa.
  // ARQ-NP3 — abre no visualizador interno (MediaPreviewDialog), nunca em nova
  // aba do navegador (política D2: arquivo só dentro do ZAPP).
  const handleOpen = () => {
    if (resolvedUrl) setPreviewOpen(true);
  };

  const previewItem: MediaItem = {
    id: fonteAtual,
    url: fonteAtual,
    type: 'document',
    filename: fileName,
    created_at: new Date().toISOString(),
    caption: null,
  };

  return (
    <>
    <motion.div
      whileHover={{ scale: 1.02 }}
      className={cn(
        "flex items-center gap-3 p-3 rounded-lg min-w-[240px] max-w-[300px] cursor-pointer transition-all",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isSent ? "bg-primary-foreground/10 hover:bg-primary-foreground/15" : "bg-muted/50 hover:bg-muted/70 border border-border/30"
      )}
      role="button"
      tabIndex={0}
      aria-label={`Abrir documento ${fileName}`}
      onClick={handleOpen}
      onKeyDown={(e) => {
        // Teclas dos botões internos (ex.: Baixar) não podem abrir o documento junto.
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpen();
        }
      }}
    >
      <div className={cn("flex-shrink-0 w-12 h-12 rounded-lg flex items-center justify-center", isSent ? "bg-primary-foreground/20" : "bg-card")}>
        {getFileIcon(fileName)}
      </div>
      <div className="flex-1 min-w-0">
        <p className={cn("text-sm font-medium truncate", isSent ? "text-primary-foreground" : "text-foreground")}>{fileName}</p>
        <div className={cn("flex items-center gap-2 text-xs", isSent ? "text-primary-foreground/70" : "text-muted-foreground")}>
          <span className="font-medium">{extension}</span>
          {fileSize && (<><span>•</span><span>{formatFileSize(fileSize)}</span></>)}
        </div>
      </div>
      <motion.button
        whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}
        onClick={(e) => { e.stopPropagation(); void handleDownload(); }}
        disabled={isDownloading || isResolvingUrl || !resolvedUrl}
        aria-label={canDownload ? `Baixar ${fileName}` : 'Download bloqueado por política de segurança'}
        title={canDownload ? `Baixar ${fileName}` : 'Download bloqueado por política de segurança'}
        className={cn(
          "flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-colors",
          isSent ? "bg-primary-foreground/20 hover:bg-primary-foreground/30 text-primary-foreground" : "bg-primary/10 hover:bg-primary/20 text-primary",
          !canDownload && "opacity-60 cursor-not-allowed"
        )}
      >
        {isDownloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
      </motion.button>
    </motion.div>
    {/* Download que falhou: a URL do CDN do WhatsApp venceu e nenhum "tentar de
        novo" de URL resolve — o arquivo tem de ser rebaixado da Evolution. */}
    {downloadFalhou && (
      <div role="alert" className="mt-1 flex max-w-[300px] items-center gap-2 px-1">
        <AlertTriangle className="h-4 w-4 flex-shrink-0 text-warning" />
        <span className="text-xs text-muted-foreground">Arquivo indisponível.</span>
        {messageId && (
          <button
            type="button"
            onClick={() => { void handleRecuperar(); }}
            disabled={recuperando}
            className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            {recuperando ? 'Recuperando…' : 'Recuperar arquivo'}
          </button>
        )}
      </div>
    )}
    {previewOpen && (
      <Suspense fallback={null}>
        <MediaPreviewDialog item={previewItem} open={previewOpen} onOpenChange={setPreviewOpen} />
      </Suspense>
    )}
    </>
  );
}

// Video Preview Component
interface VideoPreviewProps {
  url: string;
  caption?: string;
  isSent: boolean;
  /** Habilita recuperar a mídia quando a URL do CDN do WhatsApp venceu. */
  messageId?: string;
}

export const VideoPreview = forwardRef<HTMLDivElement, VideoPreviewProps>(
  function VideoPreview({ url, caption, isSent, messageId }, ref) {
    const [isPlaying, setIsPlaying] = useState(false);
    const [isMuted, setIsMuted] = useState(true);
    const [showFullscreen, setShowFullscreen] = useState(false);
    const [isLoaded, setIsLoaded] = useState(false);
    // Guarda QUAL src falhou (e não um booleano solto): se a re-resolução devolver
    // outra URL, o erro cai sozinho, sem `setState` dentro de efeito.
    const [failedSrc, setFailedSrc] = useState('');
    const [attempt, setAttempt] = useState(0);
    // URL permanente devolvida pela recuperação: substitui a vencida e passa pelo
    // mesmo `useResolvedStorageUrl` do caminho normal.
    const [urlRecuperada, setUrlRecuperada] = useState('');
    const { url: resolvedUrl, isLoading, refresh, error: resolveError } = useResolvedStorageUrl(urlRecuperada || url);
    const { recuperar, recuperando } = useRecuperarMidia(messageId);
    const videoRef = useRef<HTMLVideoElement>(null);
    // E20 — o hover continua mudo (deliberado), mas o elemento passa a carregar o volume
    // global e o mute global: `manageMuted: false` deixa o mute do preview com o
    // componente, e o `muted={isMuted || muted}` garante que mídia muda continue muda.
    const { muted: globalMuted } = useMediaElementVolume(videoRef, { manageMuted: false });

    // "Nada de spinner eterno": o carregamento (ou a resolução da URL) que falha vira
    // estado de erro na tela, com a ação de tentar de novo — o `src` que falhou fica
    // registrado, então uma URL nova (renovada) limpa o erro sozinha.
    const loadFailed = Boolean(resolveError) || (!resolvedUrl && !isLoading) || (Boolean(resolvedUrl) && failedSrc === resolvedUrl);

    const handleVideoError = () => {
      setIsLoaded(false);
      setFailedSrc(resolvedUrl);
      void refresh();
    };

    const handleRetry = () => {
      setFailedSrc('');
      setIsLoaded(false);
      setAttempt((n) => n + 1);
      void refresh();
    };

    // "Tentar de novo" só re-assina a URL do Storage; quando a origem é o CDN do
    // WhatsApp, a URL já venceu e releitura nenhuma resolve. Aqui o arquivo é
    // rebaixado da Evolution e passa a valer como fonte.
    const handleRecuperar = async () => {
      const { mediaUrl } = await recuperar();
      if (!mediaUrl) return;
      setUrlRecuperada(mediaUrl);
      setFailedSrc('');
      setIsLoaded(false);
      setAttempt((n) => n + 1);
    };

    return (
      <div ref={ref}>
        <div className="space-y-2">
          {/* U2 — o quadro do vídeo abre no clique; sem papel e sem teclas, abrir a
              tela cheia era privilégio do mouse. Com o erro de carregamento não há o
              que abrir: aí o contêiner deixa de ser botão em vez de ficar inerte. */}
          <motion.div
            whileHover={{ scale: 1.02 }}
            className="relative rounded-lg overflow-hidden max-w-[300px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            role={loadFailed ? undefined : 'button'}
            tabIndex={loadFailed ? -1 : 0}
            aria-label={loadFailed ? undefined : 'Abrir vídeo em tela cheia'}
            onClick={() => { if (!loadFailed) setShowFullscreen(true); }}
            onKeyDown={(e) => {
              // Controles internos do <video> e botões do aviso não abrem a tela cheia.
              if (e.target !== e.currentTarget || loadFailed) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setShowFullscreen(true);
              }
            }}
          >
            {(!isLoaded || isLoading) && !loadFailed && (
              <div className="absolute inset-0 bg-muted animate-pulse flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
              </div>
            )}
            {loadFailed && (
              <div role="alert" onClick={(e) => e.stopPropagation()} className="absolute inset-0 bg-muted flex flex-col items-center justify-center gap-2 p-3 text-center">
                <AlertTriangle className="w-6 h-6 text-warning" />
                <p className="text-xs text-muted-foreground">Não foi possível carregar o vídeo.</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handleRetry(); }}
                    className="px-3 py-1 rounded-full text-xs font-medium bg-primary/10 hover:bg-primary/20 text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Tentar de novo
                  </button>
                  {messageId && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); void handleRecuperar(); }}
                      disabled={recuperando}
                      className="px-3 py-1 rounded-full text-xs font-medium bg-muted hover:bg-muted/70 text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                    >
                      {recuperando ? 'Recuperando…' : 'Recuperar mídia'}
                    </button>
                  )}
                </div>
              </div>
            )}
            {resolvedUrl && !loadFailed && <video
              ref={videoRef}
              key={`${resolvedUrl}#${attempt}`}
              src={resolvedUrl} className="w-full max-h-[200px] object-cover rounded-lg" muted={isMuted || globalMuted} loop playsInline
              onLoadedData={() => setIsLoaded(true)}
              onError={handleVideoError}
              onMouseEnter={(e) => { e.currentTarget.play(); setIsPlaying(true); }}
              onMouseLeave={(e) => { e.currentTarget.pause(); e.currentTarget.currentTime = 0; setIsPlaying(false); }}
            />}
            <AnimatePresence>
              {!isPlaying && isLoaded && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-background/30 flex items-center justify-center">
                  <div className="w-12 h-12 rounded-full bg-background/90 flex items-center justify-center shadow-lg">
                    <Play className="w-6 h-6 text-primary ml-0.5" />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            {!loadFailed && <button onClick={(e) => { e.stopPropagation(); setShowFullscreen(true); }} className={`absolute top-2 right-2 p-1.5 rounded-full bg-background/50 text-primary-foreground ${HOVER_REVEAL_TAP} transition-opacity hover:bg-background/70`} aria-label="Tela cheia">
              <Maximize className="w-3.5 h-3.5" />
            </button>}
          </motion.div>
          {caption && <p className={cn("text-sm", isSent ? "text-primary-foreground" : "text-foreground")}>{caption}</p>}
        </div>
        <AnimatePresence>
          {showFullscreen && resolvedUrl && <VideoFullscreen url={resolvedUrl} onClose={() => setShowFullscreen(false)} />}
        </AnimatePresence>
      </div>
    );
  }
);

// Sticker Preview
interface StickerPreviewProps { url: string; isSent: boolean; }

export function StickerPreview({ url, isSent }: StickerPreviewProps) {
  const [isLoaded, setIsLoaded] = useState(false);
  return (
    <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }} className="relative">
      {!isLoaded && <div className="w-[120px] h-[120px] bg-muted animate-pulse rounded-lg" />}
      <motion.img src={url} alt="Figurinha" onLoad={() => setIsLoaded(true)} whileHover={{ scale: 1.1 }} className={cn("max-w-[120px] max-h-[120px] object-contain", !isLoaded && "hidden")} />
    </motion.div>
  );
}

// Combined Media Message Component
interface MediaMessageProps { type: 'video' | 'document' | 'sticker'; url: string; fileName?: string; fileSize?: number; caption?: string; isSent: boolean; }

export function MediaMessage({ type, url, fileName, fileSize, caption, isSent }: MediaMessageProps) {
  switch (type) {
    case 'video': return <VideoPreview url={url} caption={caption} isSent={isSent} />;
    case 'document': return <DocumentPreview url={url} fileName={fileName || 'document'} fileSize={fileSize} isSent={isSent} />;
    case 'sticker': return <StickerPreview url={url} isSent={isSent} />;
    default: return null;
  }
}
