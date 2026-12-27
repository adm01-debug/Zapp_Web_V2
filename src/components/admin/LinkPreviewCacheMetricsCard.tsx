import { AlertCircle, Database, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useLinkPreviewCacheMetrics } from './useLinkPreviewCacheMetrics';

const formatadorDataHora = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const formatadorBytes = new Intl.NumberFormat('pt-BR');

function formatarTamanho(bytes: number): string {
  return `${formatadorBytes.format(Math.round(bytes / 1024))} KB`;
}

/**
 * Status somente leitura do job diário que limpa `link_preview_cache`
 * (`link_preview_cache_metrics`, preenchida pela Edge/cron — sem RPC de
 * alternância aqui, diferente das tarefas da tabela acima).
 */
export function LinkPreviewCacheMetricsCard() {
  const { ultima, vazamento, carregando, erro } = useLinkPreviewCacheMetrics();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Database className="w-5 h-5 text-primary" aria-hidden="true" /> Cache de preview de link
        </CardTitle>
      </CardHeader>
      <CardContent>
        {carregando ? (
          <div role="status" aria-live="polite" className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <p>Carregando métricas do cache…</p>
          </div>
        ) : erro ? (
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-destructive" aria-hidden="true" />
            <p role="alert" className="text-foreground">{erro}</p>
          </div>
        ) : !ultima ? (
          <p className="text-sm text-muted-foreground">Nenhuma execução registrada.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Última limpeza:</span>
              <span className="text-sm font-medium">{formatadorDataHora.format(new Date(ultima.ran_at))}</span>
              {vazamento && <Badge variant="warning">Cache crescendo sem limpar</Badge>}
            </div>
            <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-muted-foreground">Removidos</dt>
                <dd className="font-medium">{ultima.deleted_count}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Restantes</dt>
                <dd className="font-medium">{ultima.remaining_count}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Tamanho da tabela</dt>
                <dd className="font-medium">{formatarTamanho(ultima.table_size_bytes)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Duração</dt>
                <dd className="font-medium">{ultima.duration_ms} ms</dd>
              </div>
            </dl>
            {vazamento && (
              <p className="text-sm text-muted-foreground">
                O cache não zerou nas últimas execuções e só cresceu — o job roda, mas não está limpando. Avise a equipe técnica.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
