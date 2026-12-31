import { lazy, Suspense } from 'react';
import { Archive, FileX2, StickyNote } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Message } from '@/types/chat';
import { AudioMessagePlayer } from '../AudioMessagePlayer';
import { MessageImage } from '../ImagePreview';
import { DocumentPreview, VideoPreview } from '../MediaPreview';
import { HighlightedText } from './HighlightedText';
import { formatMessageTime } from './messageUtils';

const LocationMessageDisplay = lazy(() => import('../LocationMessage').then((m) => ({ default: m.LocationMessageDisplay })));

interface HistoricoBubbleProps {
  message: Message;
  mostrarNome: boolean;
  contactName?: string;
  searchQuery?: string;
  destacada?: boolean;
  registerRef: (el: HTMLDivElement | null) => void;
}

function Midia({ message, isSent }: { message: Message; isSent: boolean }) {
  const { mediaUrl: url, historico } = message;
  if (message.type === 'location' && message.location) {
    return (
      <Suspense fallback={<div className="h-32 w-full animate-pulse rounded-lg bg-muted" />}>
        <LocationMessageDisplay location={message.location} isSent={isSent} />
      </Suspense>
    );
  }
  if (!url) return null;
  // Sem `messageId`: recuperar mídia vencida é da conversa atual; aqui o arquivo já é nosso.
  switch (message.type) {
    case 'image': return <MessageImage src={url} />;
    case 'sticker': return <MessageImage src={url} alt="Figurinha" />;
    case 'video': return <VideoPreview url={url} isSent={isSent} />;
    case 'audio': return <AudioMessagePlayer audioUrl={url} messageId={message.id} isSent={isSent} semTranscricao />;
    default: return <DocumentPreview url={url} fileName={historico?.nomeArquivo ?? 'documento'} fileSize={historico?.bytes ?? undefined} isSent={isSent} />;
  }
}

/** Mensagem do histórico do WhaTicket: só leitura, sem responder, reagir ou encaminhar. */
export function HistoricoBubble({ message, mostrarNome, contactName, searchQuery, destacada, registerRef }: HistoricoBubbleProps) {
  const h = message.historico;
  if (!h) return null;
  const isSent = message.sender === 'agent';
  return (
    <div ref={registerRef} data-testid="historico-message" className={cn('flex', isSent ? 'justify-end' : 'justify-start')}>
      <div className="max-w-[68%] space-y-0.5">
        {mostrarNome && (
          <span className={cn('mx-1 block text-2xs font-semibold text-muted-foreground', isSent && 'text-right')}>
            {isSent ? h.atendente : contactName || 'Contato'}
          </span>
        )}
        <div
          className={cn(
            'rounded-2xl border px-3.5 py-2 text-foreground',
            h.nota ? 'border-warning/40 bg-warning/10' : isSent ? 'border-primary/20 bg-primary/10' : 'border-border/40 bg-muted/60',
            destacada && 'ring-2 ring-[hsl(var(--warning))]',
          )}
        >
          {h.nota && (
            <span className="mb-1 flex items-center gap-1 text-2xs font-semibold">
              <StickyNote className="h-3 w-3" aria-hidden="true" /> Nota interna
            </span>
          )}
          <Midia message={message} isSent={isSent} />
          {h.aviso && (
            <span className="flex items-center gap-1.5 text-xs italic text-muted-foreground">
              <FileX2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {h.aviso}
            </span>
          )}
          {h.texto && (
            <p className="chat-message-text whitespace-pre-wrap break-words leading-[1.45]">
              {searchQuery && destacada ? <HighlightedText text={h.texto} query={searchQuery} /> : h.texto}
            </p>
          )}
          <div className="mt-0.5 flex items-center justify-end gap-1.5 text-2xs text-muted-foreground">
            {h.apagada && <span className="italic">apagada no WhatsApp</span>}
            {h.possivelRepetida && <span className="italic">possível repetida</span>}
            <span title="Histórico WhaTicket" className="inline-flex">
              <Archive className="h-3 w-3" aria-hidden="true" />
              <span className="sr-only">Histórico WhaTicket</span>
            </span>
            <span className="font-medium">{formatMessageTime(message.timestamp)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
