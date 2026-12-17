import { AtSign } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useTeamMentions, type TeamMention } from '@/hooks/team-chat/useTeamMentions';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Abre a conversa da menção escolhida. */
  onSelect: (conversationId: string) => void;
}

function quando(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return formatDistanceToNow(d, { addSuffix: true, locale: ptBR });
}

function Linha({ mencao, onSelect }: { mencao: TeamMention; onSelect: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(mencao.conversationId)}
      className="w-full text-left rounded-lg border border-border/40 p-3 hover:bg-muted/40 transition-colors"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium truncate">{mencao.senderName}</span>
        <span className="text-xs text-muted-foreground shrink-0">{quando(mencao.createdAt)}</span>
      </div>
      <p className="text-xs text-muted-foreground truncate">em {mencao.conversationName}</p>
      {mencao.trecho
        ? <p className="text-sm mt-1 line-clamp-2">{mencao.trecho}</p>
        : <p className="text-sm mt-1 italic text-muted-foreground">Mensagem sem texto</p>}
    </button>
  );
}

/**
 * Lista as menções ao usuário logado (TC-79). Até esta tela a tabela
 * `team_message_mentions` só era escrita: o aviso passava uma vez pelo sino e depois não havia
 * onde reencontrar quem chamou você, em qual conversa.
 */
export function TeamMentionsDialog({ open, onOpenChange, onSelect }: Props) {
  const { data: mencoes = [], isLoading, error } = useTeamMentions(open);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><AtSign className="w-4 h-4" />Menções a você</DialogTitle>
          <DialogDescription>Mensagens do chat da equipe em que alguém marcou o seu nome.</DialogDescription>
        </DialogHeader>

        <div className="space-y-2 max-h-[60vh] overflow-y-auto">
          {isLoading && (
            <>
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </>
          )}
          {!isLoading && error && (
            <p className="text-sm text-destructive">Não foi possível carregar as menções.</p>
          )}
          {!isLoading && !error && mencoes.length === 0 && (
            <p className="text-sm text-muted-foreground flex items-center gap-2">
              Ninguém marcou o seu nome ainda.
            </p>
          )}
          {!isLoading && !error && mencoes.map(mencao => (
            <Linha
              key={mencao.id}
              mencao={mencao}
              onSelect={(id) => { onSelect(id); onOpenChange(false); }}
            />
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
