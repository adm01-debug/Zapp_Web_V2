import { AlertTriangle, MapPin, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { diaLocal, LIMIAR_DEGRADACAO, TETO_MENSAL, useSearchboxUsage } from '@/hooks/system/useSearchboxUsage';

/**
 * E53 — card "Sessões Search Box / 500" no dashboard admin.
 *
 * O consumo do Mapbox Search Box é a única cobrança por uso do produto: 500
 * sessões/mês grátis, depois US$ 3,00 por mil. Antes desta aba o número só saía
 * por SQL (`docs/mapa/USO_SEARCHBOX.md`) ou pelo e-mail de alerta — quando o
 * teto estourava, a conta já estava feita. A tela lê a mesma view do contador
 * (`searchbox_usage_daily`), então mostra o mesmo número da RPC.
 *
 * Falha de leitura NUNCA vira zero: sem dado a tela diz que não conseguiu ler.
 */
function diaBr(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split('-');
  return `${dia}/${mes}/${ano.slice(2)}`;
}

export function SearchboxUsagePanel() {
  const { data, error, loading, refetch, isRefetching, diaDoMes } = useSearchboxUsage();

  if (loading) {
    return (
      <Card>
        <CardHeader><CardTitle className="text-base">Uso do Search Box</CardTitle></CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground" role="status">Lendo o consumo do Search Box…</p>
        </CardContent>
      </Card>
    );
  }

  if (error || !data) {
    return (
      <Card>
        <CardHeader><CardTitle className="text-base">Uso do Search Box</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/5 p-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
            <p className="text-xs text-foreground">
              Não deu para ler o consumo do Search Box{error ? `: ${error.message}` : '.'} Os números ficam
              indisponíveis até a próxima leitura — não são zero.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
            <RefreshCw className={cn('h-3.5 w-3.5 mr-1.5', isRefetching && 'animate-spin')} />Tentar novamente
          </Button>
        </CardContent>
      </Card>
    );
  }

  const percentual = Math.round((data.sessoesMes / TETO_MENSAL) * 100);
  const passouDoLimiar = data.sessoesMes >= LIMIAR_DEGRADACAO;
  const dias = data.rows.length;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
              <MapPin className="h-3.5 w-3.5" />Sessões Search Box no mês
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-semibold tabular-nums">{data.sessoesMes}</span>
              <span className="text-sm text-muted-foreground">/ {TETO_MENSAL}</span>
              <Badge variant={passouDoLimiar ? 'destructive' : 'outline'} className="ml-auto tabular-nums">
                {percentual}% do teto
              </Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {passouDoLimiar
                ? `Acima de ${LIMIAR_DEGRADACAO}: a busca de endereço já usa o modo alternativo.`
                : `A partir de ${LIMIAR_DEGRADACAO} sessões a busca passa sozinha ao modo alternativo.`}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Sessões nos últimos 30 dias</CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-2xl font-semibold tabular-nums">{data.sessoes30d}</span>
            <p className="mt-1 text-xs text-muted-foreground">
              {dias === 0 ? 'Nenhum dia com sessão registrada.' : `${dias} dia(s) com registro.`}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Avisos de teto no mês</CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-2xl font-semibold tabular-nums">{data.degradacoesMes}</span>
            <p className="mt-1 text-xs text-muted-foreground">
              Quantas buscas foram para o modo alternativo neste mês.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Consumo por dia</CardTitle>
        </CardHeader>
        <CardContent>
          {dias === 0 ? (
            <div className="py-8 text-center text-muted-foreground">
              <MapPin className="mx-auto mb-2 h-8 w-8 opacity-30" />
              <p className="text-sm font-medium">Nenhuma sessão do Search Box nos últimos 30 dias</p>
              <p className="mt-1 text-xs">Só aparece dia em que houve busca de endereço.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/30">
                    <th scope="col" className="p-3 text-left font-medium text-muted-foreground">Dia</th>
                    <th scope="col" className="p-3 text-right font-medium text-muted-foreground">Sessões</th>
                    <th scope="col" className="p-3 text-right font-medium text-muted-foreground">Avisos de teto</th>
                    <th scope="col" className="p-3 text-left font-medium text-muted-foreground">Último evento</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr
                      key={r.dia}
                      className={cn(
                        'border-b border-border/30',
                        r.dia >= diaDoMes && 'bg-primary/5',
                      )}
                    >
                      <td className="p-3 text-xs tabular-nums">{diaBr(r.dia)}</td>
                      <td className="p-3 text-right">
                        <Badge variant="outline" className="tabular-nums">{r.sessoes}</Badge>
                      </td>
                      <td className="p-3 text-right text-xs tabular-nums text-muted-foreground">
                        {r.degradacoes > 0 ? r.degradacoes : '-'}
                      </td>
                      <td className="p-3 text-xs text-muted-foreground">
                        {r.ultimoEventoIso ? diaBr(diaLocal(r.ultimoEventoIso)) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}