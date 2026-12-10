import { useState } from 'react';
import { format } from 'date-fns';
import { AlertTriangle, BookCheck, Check, Loader2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  OBJECTION_STATUS_LABELS,
  useObjectionCatalog,
  type ObjectionCatalogStatus,
} from '@/hooks/copilot/useObjectionCatalog';

type Filtro = ObjectionCatalogStatus | 'all';

/**
 * CV-006 / CV-139 — fila de revisão do catálogo de objeções. O comercial aprova ou rejeita
 * o tratamento sugerido pelo vendedor; nada entra no catálogo sem aprovação humana.
 */
export function ObjectionCatalogReview() {
  const [filtro, setFiltro] = useState<Filtro>('pending_review');
  const { entradas, isLoading, isError, refetch, revisando, revisar } = useObjectionCatalog(filtro);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <BookCheck className="w-5 h-5 text-primary" />
          Catálogo de objeções
        </CardTitle>
        <Select value={filtro} onValueChange={(v) => setFiltro(v as Filtro)}>
          <SelectTrigger aria-label="Filtrar por status" className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="pending_review">Pendentes</SelectItem>
            <SelectItem value="approved">Aprovadas</SelectItem>
            <SelectItem value="rejected">Rejeitadas</SelectItem>
            <SelectItem value="all">Todas</SelectItem>
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading && (
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            <Loader2 className="w-4 h-4 motion-safe:animate-spin" /> Carregando sugestões...
          </p>
        )}
        {isError && (
          <p role="alert" className="text-sm text-destructive flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> Não foi possível carregar o catálogo.
            <button type="button" className="font-semibold text-primary hover:underline" onClick={() => { void refetch(); }}>
              Tentar novamente
            </button>
          </p>
        )}
        {!isLoading && !isError && entradas.length === 0 && (
          <EmptyState
            icon={BookCheck}
            title="Nenhuma sugestão"
            description="Os tratamentos propostos pelos vendedores a partir das conversas aparecem aqui para revisão."
            size="sm"
          />
        )}
        <ul className="space-y-2">
          {entradas.map((e) => (
            <li key={e.id} className="rounded-lg border border-border p-3 space-y-2" data-testid="objection-entry">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">
                  {e.objection_type}
                  <span className="text-muted-foreground font-normal"> · {e.submitterName ?? 'Vendedor'} · {format(new Date(e.created_at), 'dd/MM/yyyy')}</span>
                </p>
                <Badge variant={e.status === 'approved' ? 'default' : e.status === 'rejected' ? 'destructive' : 'secondary'}>
                  {OBJECTION_STATUS_LABELS[e.status] ?? e.status}
                </Badge>
              </div>
              <p className="text-sm text-foreground/80 whitespace-pre-wrap">{e.treatment_text}</p>
              {e.status === 'pending_review' && (
                <div className="flex gap-2">
                  <Button type="button" size="sm" disabled={revisando} onClick={() => revisar({ id: e.id, decisao: 'approved' })}>
                    <Check className="w-4 h-4 mr-1" /> Aprovar
                  </Button>
                  <Button type="button" size="sm" variant="outline" disabled={revisando} onClick={() => revisar({ id: e.id, decisao: 'rejected' })}>
                    <X className="w-4 h-4 mr-1" /> Rejeitar
                  </Button>
                </div>
              )}
              {e.reviewed_at && (
                <p className="text-3xs text-muted-foreground">Revisada em {format(new Date(e.reviewed_at), 'dd/MM/yyyy HH:mm')}</p>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
