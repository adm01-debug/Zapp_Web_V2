import { useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Mic, Play, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useMultiplixVoices } from '@/hooks/integrations/useMultiplixVoices';

/**
 * Vozes do Multiplix (F64/F65): quais vozes este operador pode usar e quais áudios já foram
 * gerados, com a prévia assinada pela edge.
 *
 * A edge `multiplix-voices` existia inteira — grants por papel/perfil, revogação nas duas
 * pontas, bucket privado, invalidação de ativo — e **nenhuma tela a chamava**: ninguém
 * conseguia nem ver para quais vozes tem permissão. Cadastrar voz e conceder grant continua
 * sendo escrita de `service_role` (ver `docs/pendencias/objetos-de-banco-sem-tela.md`).
 */

/** Duração em segundos, arredondada, do jeito que o operador lê. */
function duracao(ms: number | null): string {
  if (ms === null || ms <= 0) return '—';
  const segundos = Math.round(ms / 1000);
  return segundos < 60 ? `${segundos}s` : `${Math.floor(segundos / 60)}min ${segundos % 60}s`;
}

export function MultiplixVoicesPanel() {
  const { vozes, ativos, loading, isError, erro, refetch, isRefetching, assinarAtivo, assinando } =
    useMultiplixVoices();
  const [tocando, setTocando] = useState<string | null>(null);

  const estado = loading
    ? 'carregando'
    : isError
      ? 'falha'
      : vozes.length === 0 && ativos.length === 0
        ? 'vazio'
        : 'dados';

  async function ouvir(assetId: string) {
    setTocando(assetId);
    try {
      const url = await assinarAtivo(assetId);
      const audio = new Audio(url);
      await audio.play();
    } catch (falha) {
      toast.error(falha instanceof Error ? falha.message : 'Não foi possível tocar o áudio.');
    } finally {
      setTocando(null);
    }
  }

  return (
    <Card data-multiplix-voices={estado}>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Mic className="h-5 w-5 text-primary" aria-hidden="true" />
            <div>
              <CardTitle className="text-base">Vozes liberadas para você</CardTitle>
              <CardDescription className="text-xs">
                Vozes que a sua permissão alcança e os áudios já gerados. Áudio invalidado precisa
                ser gerado de novo antes de enviar.
              </CardDescription>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isRefetching}>
            <RefreshCw
              className={isRefetching ? 'h-3.5 w-3.5 mr-1.5 animate-spin' : 'h-3.5 w-3.5 mr-1.5'}
              aria-hidden="true"
            />
            Atualizar
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {loading && <p className="text-sm text-muted-foreground">Lendo as vozes…</p>}

        {!loading && isError && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
            <p className="text-sm text-foreground">{erro ?? 'A leitura das vozes falhou.'}</p>
          </div>
        )}

        {!loading && !isError && estado === 'vazio' && (
          <div className="flex items-center gap-2 rounded-xl border border-border/40 bg-muted/30 p-3">
            <Mic className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">
              Nenhuma voz liberada para você. Peça a liberação a um administrador.
            </p>
          </div>
        )}

        {!loading && !isError && vozes.length > 0 && (
          <div className="flex flex-wrap gap-2" data-vozes={String(vozes.length)}>
            {vozes.map((voz) => (
              <Badge key={voz.voiceId} variant="secondary" className="text-xs">
                {voz.titular}
                {voz.origem ? <span className="ml-1 text-muted-foreground">· {voz.origem}</span> : null}
              </Badge>
            ))}
          </div>
        )}

        {!loading && !isError && ativos.length > 0 && (
          <ul className="space-y-2" data-ativos={String(ativos.length)}>
            {ativos.map((ativo) => (
              <li
                key={ativo.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border/40 p-2.5"
                data-ativo={ativo.invalidado ? 'invalidado' : 'valido'}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{ativo.voiceId}</p>
                  <p className="text-2xs text-muted-foreground">
                    {duracao(ativo.duracaoMs)}
                    {ativo.modelo ? ` · ${ativo.modelo}` : ''}
                    {ativo.caracteres !== null ? ` · ${ativo.caracteres} caracteres` : ''}
                  </p>
                </div>
                {ativo.invalidado ? (
                  <Badge variant="outline" className="shrink-0 text-xs">
                    precisa gerar de novo
                  </Badge>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="shrink-0"
                    disabled={assinando && tocando === ativo.id}
                    onClick={() => void ouvir(ativo.id)}
                  >
                    <Play className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                    {assinando && tocando === ativo.id ? 'Abrindo…' : 'Ouvir'}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
