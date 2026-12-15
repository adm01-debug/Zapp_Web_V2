import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Volume2, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useReparoAudios, LOTE_PADRAO } from '@/hooks/admin/useReparoAudios';

/**
 * Aba "Áudios recebidos": aciona a edge `recover-corrupted-audios`, que existia
 * deployada e sem nenhuma tela — nenhum admin conseguia rodar o reparo.
 *
 * A tela separa os dois modos da função porque a diferença é o que o clique faz:
 * conferir não altera nada; reparar regrava no servidor o áudio corrompido do
 * lote (o áudio bom é contado como intacto e não é tocado). Por isso o reparo
 * pede confirmação antes de sair.
 */
export function AudioRepairPanel() {
  const { conferir, reparar, rodando, resultado, erro } = useReparoAudios();
  const [offset, setOffset] = useState(0);
  const [lote, setLote] = useState(LOTE_PADRAO);
  const [confirmando, setConfirmando] = useState(false);

  const estado = rodando ? 'rodando' : erro ? 'falha' : resultado ? 'dados' : 'vazio';

  const executarReparo = async () => {
    setConfirmando(false);
    await reparar(offset, lote);
  };

  return (
    <div className="space-y-6" data-reparo-audios={estado}>
      <div className="flex items-center gap-3">
        <Volume2 className="h-6 w-6 text-primary" />
        <div>
          <h2 className="text-xl font-bold">Áudios recebidos</h2>
          <p className="text-sm text-muted-foreground">
            Procura áudio de contato que ficou corrompido no servidor e baixa de novo o original
            do WhatsApp. Áudio que está bom é contado como intacto e não é alterado.
          </p>
        </div>
      </div>

      <Card className="border border-border/30 bg-card">
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Começar a partir do áudio
              <input
                type="number"
                min={0}
                step={1}
                value={offset}
                onChange={(e) => setOffset(Math.max(0, Math.trunc(Number(e.target.value) || 0)))}
                disabled={rodando}
                aria-label="Começar a partir do áudio"
                className="w-32 rounded-md border border-input bg-background px-3 py-1.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Quantos por vez
              <input
                type="number"
                min={1}
                max={50}
                step={1}
                value={lote}
                onChange={(e) => setLote(Math.min(50, Math.max(1, Math.trunc(Number(e.target.value) || 1))))}
                disabled={rodando}
                aria-label="Quantos por vez"
                className="w-28 rounded-md border border-input bg-background px-3 py-1.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => void conferir(offset, lote)} disabled={rodando}>
                {rodando ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                Conferir lote
              </Button>
              {!confirmando ? (
                <Button size="sm" onClick={() => setConfirmando(true)} disabled={rodando}>
                  <Wrench className="mr-1.5 h-3.5 w-3.5" />
                  Reparar lote
                </Button>
              ) : (
                <>
                  <Button size="sm" onClick={() => void executarReparo()} disabled={rodando}>
                    Confirmar reparo
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirmando(false)} disabled={rodando}>
                    Cancelar
                  </Button>
                </>
              )}
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            {confirmando
              ? 'Isso regrava no servidor os áudios corrompidos deste lote e não tem desfazer. Conferir antes não altera nada.'
              : 'Conferir mostra o que o lote pegaria, sem alterar nada.'}
          </p>
        </CardContent>
      </Card>

      {rodando && <p className="text-sm text-muted-foreground">Falando com o servidor…</p>}

      {!rodando && erro && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3">
          <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
          <p className="text-sm text-foreground">{erro}</p>
        </div>
      )}

      {!rodando && !erro && resultado?.modo === 'fim' && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-border/40 bg-muted/30 p-3">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
          <p className="text-sm text-foreground">
            Não há mais áudio a partir do número {resultado.offset}: a fila terminou aqui.
          </p>
        </div>
      )}

      {!rodando && !erro && resultado?.modo === 'conferencia' && (
        <div role="status" className="space-y-2 rounded-xl border border-border/40 bg-muted/30 p-3">
          <p className="text-sm text-foreground">
            Este lote pega <strong>{resultado.lote}</strong> áudio(s), a partir do número {resultado.offset}. Nada foi alterado.
          </p>
          {resultado.instancias.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Conexão de origem: {resultado.instancias.join(', ')}.
            </p>
          )}
          {resultado.amostra.length > 0 && (
            <p className="text-xs text-muted-foreground">Amostra: {resultado.amostra.join(', ')}.</p>
          )}
        </div>
      )}

      {!rodando && !erro && resultado?.modo === 'execucao' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Indicador titulo="Recuperados" valor={resultado.recuperados} />
            <Indicador titulo="Já estavam bons" valor={resultado.intactos} />
            <Indicador titulo="Não deu" valor={resultado.falhas} alerta />
          </div>
          <p className="text-sm text-muted-foreground">
            Lote de {resultado.lote} a partir do número {resultado.offset}.
          </p>
          {resultado.falhas > 0 && resultado.erros.length > 0 && (
            <div role="status" className="space-y-1 rounded-xl border border-warning/40 bg-warning/5 p-3">
              <p className="text-sm text-foreground">Motivo das que não deram:</p>
              <ul className="list-inside list-disc space-y-0.5 text-xs text-muted-foreground">
                {resultado.erros.map((motivo) => (
                  <li key={motivo}>{motivo}</li>
                ))}
              </ul>
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => { setOffset(resultado.proximoOffset); setConfirmando(false); }}
          >
            Ir para o próximo lote (a partir de {resultado.proximoOffset})
          </Button>
        </div>
      )}

      {!rodando && !erro && !resultado && (
        <p className="text-sm text-muted-foreground">
          Nenhuma conferência feita ainda. Comece por "Conferir lote".
        </p>
      )}
    </div>
  );
}

function Indicador({ titulo, valor, alerta = false }: { titulo: string; valor: number; alerta?: boolean }) {
  return (
    <Card className="border border-border/30 bg-card">
      <CardContent className="space-y-1 p-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{titulo}</p>
        <p className={alerta && valor > 0 ? 'text-2xl font-bold text-destructive' : 'text-2xl font-bold text-foreground'}>
          {valor}
        </p>
      </CardContent>
    </Card>
  );
}
