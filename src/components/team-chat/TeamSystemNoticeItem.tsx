import { BellRing } from 'lucide-react';
import type { TeamMessage } from '@/hooks/team-chat/teamChatTypes';
import { formatTime, formatDateSep } from './teamChatParts';

/**
 * Aviso de sistema: mensagem sem remetente, gravada só pela porta `aviso-sistema`
 * (nenhum usuário logado consegue inserir sem remetente). Primeira linha = título.
 * Texto puro, sem Markdown: o conteúdo vem de outro sistema.
 */
export function isSystemNotice(msg: Pick<TeamMessage, 'sender_id' | 'message_type'>): boolean {
  return !msg.sender_id && msg.message_type === 'system';
}

export function TeamSystemNoticeItem({ msg, showDate }: { msg: TeamMessage; showDate: boolean }) {
  const [titulo, ...resto] = msg.content.split('\n');
  return (
    <div id={`msg-${msg.id}`} className="scroll-mt-20">
      {showDate && (
        <div className="flex justify-center py-4" role="separator" aria-label={formatDateSep(msg.created_at)}>
          <span className="text-3xs font-bold uppercase tracking-widest text-muted-foreground bg-muted/30 px-4 py-1.5 rounded-full border border-border/10">
            {formatDateSep(msg.created_at)}
          </span>
        </div>
      )}
      <div
        role="article"
        aria-label={`Aviso do sistema às ${formatTime(msg.created_at)}: ${titulo}`}
        className="mx-auto my-2 w-full max-w-[90%] rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-foreground shadow-sm"
      >
        <p className="flex items-center gap-1.5 text-3xs font-bold uppercase tracking-widest text-warning">
          <BellRing className="h-3.5 w-3.5" aria-hidden /> Aviso do sistema
        </p>
        <p className="mt-1 text-sm font-semibold break-words">{titulo}</p>
        <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap break-words">{resto.join('\n')}</p>
        <p className="mt-2 flex justify-between gap-2 text-3xs text-muted-foreground">
          <span>Mensagem automática — respostas não são lidas.</span>
          <span className="tabular-nums">{formatTime(msg.created_at)}</span>
        </p>
      </div>
    </div>
  );
}
