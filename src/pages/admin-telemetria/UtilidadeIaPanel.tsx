import { useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { JANELAS_UTILIDADE_IA, useUtilidadeIa, type JanelaUtilidadeIa } from '@/hooks/admin/useUtilidadeIa';

/**
 * Aba "Utilidade da IA": responde se a sugestão de resposta foi usada ou jogada
 * fora, pela RPC `ai_utility_health` (IA-060).
 *
 * Antes desta aba só existia `copilot_feedback`, que enxerga o que já foi aceito
 * e enviado. "Gerou e descartou" não ficava registrado: sem esta tela ninguém
 * sabia se a IA não ajuda ou se nem foi aberta, nem qual motivo levou ao descarte.
 */
const inteiro = (v: number) => v.toLocaleString('pt-BR');
const percentual = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`;
const quando = (v: string | null) => (v ? new Date(v).toLocaleString('pt-BR') : '—');

const MOTIVO: Record<string, string> = {
  fechou: 'Fechou o painel',
  regerou: 'Pediu outra geração',
  trocou_contato: 'Trocou de conversa',
  desmontou: 'Saiu da tela',
  outro: 'Outro motivo',
};

const durar = (ms: number | null) =>
  ms === null ? '—' : ms >= 1000 ? `${(ms / 1000).toFixed(1).replace('.', ',')} s` : `${inteiro(ms)} ms`;

const celula = 'px-2 py-1.5 text-right tabular-nums';
const cabecalho = 'px-2 py-1.5 text-right font-medium text-muted-foreground';

function Numero({ rotulo, valor, alerta }: { rotulo: string; valor: string; alerta?: boolean }) {
  return (
    <div className={`rounded-md border p-3 ${alerta ? 'border-destructive/40 bg-destructive/5' : 'border-border/30'}`}>
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className={`text-lg font-semibold tabular-nums ${alerta ? 'text-destructive' : ''}`}>{valor}</p>
    </div>
  );
}

export function UtilidadeIaPanel() {
  const [janela, setJanela] = useState<JanelaUtilidadeIa>('7d');
  const { dados, carregando, erro, atualizando, atualizar } = useUtilidadeIa(janela);

  const estado = carregando ? 'carregando' : erro ? 'falha' : dados ? 'dados' : 'vazio';

  return (
    <div className="space-y-6" data-utilidade-ia={estado}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Sparkles className="h-6 w-6 text-primary" />
          <div>
            <h2 className="text-xl font-bold">Utilidade das sugestões de IA</h2>
            <p className="text-sm text-muted-foreground">
              De cada sugestão de resposta gerada, quantas o atendente usou e quantas jogou fora —
              e por qual motivo. Também mostra quanto do texto enviado saiu igual à sugestão.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div role="group" aria-label="Período" className="flex gap-1">
            {JANELAS_UTILIDADE_IA.map((j) => (
              <Button
                key={j.valor}
                size="sm"
                variant={janela === j.valor ? 'default' : 'outline'}
                aria-pressed={janela === j.valor}
                onClick={() => setJanela(j.valor)}
              >
                {j.rotulo}
              </Button>
            ))}
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void atualizar()}
            disabled={atualizando}
            aria-label="Atualizar utilidade da IA"
          >
            <RefreshCw className={`h-4 w-4 ${atualizando ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {carregando && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
        </p>
      )}

      {erro && !carregando && (
        <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {erro}
        </p>
      )}

      {dados && !erro && !carregando && (
        <>
          <Card className="border border-border/30 bg-card">
            <CardContent className="space-y-4 p-4">
              <h3 className="text-sm font-semibold">No período escolhido</h3>
              {dados.sugeridas.geradas === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhuma sugestão de IA gerada neste período.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <Numero rotulo="Gerações" valor={inteiro(dados.sugeridas.geradas)} />
                    <Numero
                      rotulo="Aceitas"
                      valor={
                        dados.sugeridas.taxaAceitacao === null
                          ? inteiro(dados.sugeridas.aceitas)
                          : `${inteiro(dados.sugeridas.aceitas)} (${percentual(dados.sugeridas.taxaAceitacao)})`
                      }
                    />
                    <Numero rotulo="Descartadas" valor={inteiro(dados.sugeridas.descartadas)} alerta={dados.sugeridas.descartadas > 0} />
                    <Numero
                      rotulo="Sem decisão registrada"
                      valor={inteiro(dados.sugeridas.semDecisao)}
                      alerta={dados.sugeridas.semDecisao > 0}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {inteiro(dados.sugeridas.oferecidas)} sugestões oferecidas no total · tempo médio até usar{' '}
                    {durar(dados.sugeridas.tempoMedioAceiteMs)} · desde {quando(dados.desde)}
                  </p>
                </>
              )}
              <p className="text-xs text-muted-foreground">
                O registro começa a contar a partir da publicação desta versão; períodos anteriores
                mostram zero mesmo que a IA já estivesse em uso.
              </p>
            </CardContent>
          </Card>

          <Card className="border border-border/30 bg-card">
            <CardContent className="space-y-3 p-4">
              <h3 className="text-sm font-semibold">Por que foi descartada</h3>
              {dados.motivosDeDescarte.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma sugestão descartada neste período.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className="px-2 py-1.5 text-left font-medium text-muted-foreground">Motivo</th>
                      <th className={cabecalho}>Vezes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dados.motivosDeDescarte.map((m) => (
                      <tr key={m.motivo} className="border-t border-border/30">
                        <td className="px-2 py-1.5">{MOTIVO[m.motivo] ?? m.motivo}</td>
                        <td className={celula}>{inteiro(m.quantidade)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>

          <Card className="border border-border/30 bg-card">
            <CardContent className="space-y-3 p-4">
              <h3 className="text-sm font-semibold">Do que foi de fato enviado</h3>
              {dados.enviadas.total === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhuma mensagem enviada a partir de sugestão de IA neste período.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <Numero rotulo="Enviadas com origem IA" valor={inteiro(dados.enviadas.total)} />
                    <Numero
                      rotulo="Sem edição"
                      valor={
                        dados.enviadas.taxaSemEdicao === null
                          ? inteiro(dados.enviadas.semEdicao)
                          : `${inteiro(dados.enviadas.semEdicao)} (${percentual(dados.enviadas.taxaSemEdicao)})`
                      }
                    />
                    <Numero rotulo="Editadas de leve" valor={inteiro(dados.enviadas.edicaoLeve)} />
                    <Numero rotulo="Editadas muito" valor={inteiro(dados.enviadas.edicaoPesada)} alerta={dados.enviadas.edicaoPesada > 0} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Sugestão que sai igual à enviada é o sinal mais forte de que a IA acertou. Joinhas:
                    {' '}{inteiro(dados.joinhas.positivo)} positivo(s) e {inteiro(dados.joinhas.negativo)} negativo(s).
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <p className="text-xs text-muted-foreground">
            Nenhum texto de sugestão ou de conversa aparece aqui de propósito — só contagens.
          </p>
        </>
      )}
    </div>
  );
}