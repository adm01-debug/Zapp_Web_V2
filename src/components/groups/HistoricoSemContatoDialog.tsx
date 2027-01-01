import { Fragment, useState } from 'react';
import { isSameDay } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { HistoricoBubble } from '@/components/inbox/chat/HistoricoBubble';
import { formatDateSeparator } from '@/components/inbox/chat/messageUtils';
import { useConversasSemContato, useMensagensSemContato, type ConversaSemContato, type ListaDoHistorico } from '@/hooks/groups/useHistoricoSemContato';
import { cn } from '@/lib/utils';

const titulo = (c: ConversaSemContato) => c.nome?.trim() || c.telefone || 'Sem nome';
const semRef = () => undefined;
const TEXTOS: Record<ListaDoHistorico, { titulo: string; descricao: string }> = {
  'sem-contato': { titulo: 'Histórico do WhaTicket sem contato', descricao: 'Grupos e conversas sem número válido. Só leitura. O WhaTicket não informa qual participante do grupo escreveu.' },
  'outro-numero': { titulo: 'Histórico de outro WhatsApp', descricao: 'Conversas de um número que não é o da empresa. Só leitura, e fora das conversas da empresa.' },
};

function Conversa({ conversa, lista }: { conversa: ConversaSemContato; lista: ListaDoHistorico }) {
  const { data: mensagens = [], isLoading, isError, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = useMensagensSemContato(conversa.id, lista);
  if (isLoading) return <p className="p-4 text-sm text-muted-foreground">Carregando mensagens...</p>;
  if (isError && mensagens.length === 0) {
    return <div className="p-4 text-sm">Não foi possível carregar. <Button variant="link" onClick={() => void refetch()}>Tentar de novo</Button></div>;
  }
  if (mensagens.length === 0) return <p className="p-4 text-sm text-muted-foreground">Nenhuma mensagem nesta conversa.</p>;
  return (
    <div className="space-y-2 p-3">
      {lista === 'outro-numero' && (
        <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs font-medium">WhatsApp de {conversa.motivo}. Não é o da empresa.</p>
      )}
      {hasNextPage && (
        <div className="text-center">
          <Button variant="outline" size="sm" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
            {isFetchingNextPage ? 'Carregando...' : 'Mensagens anteriores'}
          </Button>
        </div>
      )}
      {mensagens.map((m, i) => (
        <Fragment key={m.id}>
          {(i === 0 || !isSameDay(m.timestamp, mensagens[i - 1].timestamp)) && (
            <p className="py-1 text-center text-xs text-muted-foreground">{formatDateSeparator(m.timestamp)}</p>
          )}
          <HistoricoBubble message={m} mostrarNome contactName={conversa.grupo ? 'Participante do grupo' : titulo(conversa)} ladoDeCa={lista === 'outro-numero' ? conversa.motivo ?? undefined : undefined} registerRef={semRef} />
        </Fragment>
      ))}
    </div>
  );
}

/** Histórico do WhaTicket que não pertence a nenhum contato: sem isto ficaria guardado e invisível. */
export function HistoricoSemContatoDialog({ open, onOpenChange, lista = 'sem-contato' }: { open: boolean; onOpenChange: (open: boolean) => void; lista?: ListaDoHistorico }) {
  const { data: conversas = [], isLoading, isError, refetch } = useConversasSemContato(open, lista);
  const [filtro, setFiltro] = useState('');
  const [aberta, setAberta] = useState<ConversaSemContato | null>(null);
  const termo = filtro.trim().toLowerCase();
  const visiveis = termo ? conversas.filter((c) => `${titulo(c)} ${c.telefone}`.toLowerCase().includes(termo)) : conversas;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>{TEXTOS[lista].titulo}</DialogTitle>
          <DialogDescription>{TEXTOS[lista].descricao}</DialogDescription>
        </DialogHeader>
        <div className="grid h-[65vh] gap-3 sm:grid-cols-[18rem_1fr]">
          <div className="flex min-h-0 flex-col gap-2">
            <Input aria-label="Filtrar conversas" placeholder="Filtrar por nome ou número" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
            <div className="min-h-0 flex-1 overflow-y-auto">
              {isLoading && <p className="p-2 text-sm text-muted-foreground">Carregando...</p>}
              {isError && <Button variant="link" onClick={() => void refetch()}>Não carregou. Tentar de novo</Button>}
              {!isLoading && !isError && visiveis.length === 0 && <p className="p-2 text-sm text-muted-foreground">Nenhuma conversa.</p>}
              {visiveis.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={aberta?.id === c.id}
                  onClick={() => setAberta(c)}
                  className={cn('w-full rounded-md px-2 py-1.5 text-left hover:bg-muted', aberta?.id === c.id && 'bg-muted')}
                >
                  <span className="block truncate text-sm font-medium">{titulo(c)}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {c.grupo ? 'Grupo' : lista === 'sem-contato' ? c.motivo : 'Pessoa'}{lista === 'outro-numero' && ` · WhatsApp de ${c.motivo}`} · {c.mensagens} mensagens{c.ultima ? ` · ${new Date(c.ultima).toLocaleDateString('pt-BR')}` : ''}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 overflow-y-auto rounded-md border">
            {aberta ? <Conversa key={aberta.id} conversa={aberta} lista={lista} /> : <p className="p-4 text-sm text-muted-foreground">Escolha uma conversa.</p>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
