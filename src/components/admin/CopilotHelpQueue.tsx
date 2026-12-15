import { formatDistanceToNowStrict } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlertTriangle, CheckCircle2, LifeBuoy, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { openContactChat } from '@/lib/openContactChat';
import { SALE_STAGE_META, isSaleStage } from '@/data/copilot/sale-stages';
import { useHelpRequestQueue, type HelpRequestRow } from '@/hooks/copilot/useCopilotHelpRequests';

function etapaLabel(etapa: string | null): string | null {
  if (!etapa) return null;
  return isSaleStage(etapa) ? SALE_STAGE_META[etapa].label : etapa;
}

function Linha({ pedido, atendendo, onAtender }: { pedido: HelpRequestRow; atendendo: boolean; onAtender: (id: string) => void }) {
  const etapa = etapaLabel(pedido.etapa);
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between" data-testid="help-request-row">
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-medium truncate">
          {pedido.contactName ?? 'Contato sem nome'}
          <span className="text-muted-foreground font-normal"> · {pedido.sellerName ?? 'Vendedor'}</span>
        </p>
        <p className="text-xs text-muted-foreground">
          Esperando há {formatDistanceToNowStrict(new Date(pedido.createdAt), { locale: ptBR })}
          {etapa && ` · Etapa: ${etapa}`}
          {pedido.temperatura !== null && ` · Temperatura ${pedido.temperatura}`}
        </p>
      </div>
      <div className="flex gap-2 shrink-0">
        <Button type="button" size="sm" variant="outline" onClick={() => openContactChat(pedido.contactId)}>
          Abrir conversa
        </Button>
        <Button type="button" size="sm" disabled={atendendo} onClick={() => onAtender(pedido.id)}>
          Marcar atendido
        </Button>
      </div>
    </li>
  );
}

/** CV-123 — fila de pedidos de ajuda dos vendedores, com o tempo de resposta do supervisor. */
export function CopilotHelpQueue() {
  const { abertos, atendidos, isLoading, isError, refetch, atendendo, marcarAtendido } = useHelpRequestQueue();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <LifeBuoy className="w-5 h-5 text-primary" />
          Pedidos de ajuda
          {abertos.length > 0 && <Badge variant="destructive">{abertos.length}</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading && (
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            <Loader2 className="w-4 h-4 motion-safe:animate-spin" /> Carregando pedidos...
          </p>
        )}
        {isError && (
          <p role="alert" className="text-sm text-destructive flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> Não foi possível carregar os pedidos de ajuda.
            <button type="button" className="font-semibold text-primary hover:underline" onClick={() => { void refetch(); }}>
              Tentar novamente
            </button>
          </p>
        )}
        {!isLoading && !isError && abertos.length === 0 && (
          <EmptyState icon={CheckCircle2} title="Nenhum pedido aberto" description="Quando um vendedor chamar o gestor numa conversa, o pedido aparece aqui." size="sm" />
        )}
        {abertos.length > 0 && (
          <ul className="space-y-2">
            {abertos.map((p) => (
              <Linha key={p.id} pedido={p} atendendo={atendendo} onAtender={marcarAtendido} />
            ))}
          </ul>
        )}

        {atendidos.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Atendidos recentemente</p>
            <ul className="space-y-1" data-testid="help-resolved-list">
              {atendidos.slice(0, 10).map((p) => (
                <li key={p.id} className="text-xs text-muted-foreground flex justify-between gap-2">
                  <span className="truncate">{p.contactName ?? 'Contato sem nome'} · {p.sellerName ?? 'Vendedor'}</span>
                  <span className="shrink-0">{p.respostaMin !== null ? `respondido em ${p.respostaMin} min` : 'respondido'}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
