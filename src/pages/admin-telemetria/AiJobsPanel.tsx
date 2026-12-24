import { useState } from 'react';
import { AlertTriangle, Bot, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { JANELAS_FILA_IA, useFilaIa, type JanelaFilaIa } from '@/hooks/admin/useFilaIa';
import { AI_JOB_STATUS_LABELS } from '@/lib/aiJobs/status';

/**
 * Aba "Fila de IA": mostra `public.ai_jobs` pela RPC `ai_jobs_health`.
 *
 * Até esta entrega a tabela tinha RLS habilitada e NENHUMA policy, com SELECT só
 * para service_role: 18.541 execuções falhadas (76% da janela de 7 dias) sem
 * nenhuma tela e sem ninguém conseguir ler. Esta aba é o único caminho de leitura
 * para admin/supervisor.
 */
const inteiro = (v: number) => v.toLocaleString('pt-BR');
const percentual = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`;
const quando = (v: string | null) => (v ? new Date(v).toLocaleString('pt-BR') : '—');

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

export function AiJobsPanel() {
  const [janela, setJanela] = useState<JanelaFilaIa>('7d');
  const { dados, carregando, erro, atualizando, atualizar } = useFilaIa(janela);

  const estado = carregando ? 'carregando' : erro ? 'falha' : dados ? 'dados' : 'vazio';

  return (
    <div className="space-y-6" data-fila-ia={estado}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Bot className="h-6 w-6 text-primary" />
          <div>
            <h2 className="text-xl font-bold">Fila de IA do copiloto</h2>
            <p className="text-sm text-muted-foreground">
              Quantas sugestões de IA o sistema tentou gerar, quantas deram certo e, quando dão
              errado, o motivo. Também mostra o que está parado na fila agora.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div role="group" aria-label="Período" className="flex gap-1">
            {JANELAS_FILA_IA.map((j) => (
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
          <Button size="sm" variant="outline" onClick={() => void atualizar()} disabled={atualizando} aria-label="Atualizar fila de IA">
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
              {dados.totais.total === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma execução de IA neste período.</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <Numero rotulo="Tentativas" valor={inteiro(dados.totais.total)} />
                    <Numero rotulo="Deram certo" valor={inteiro(dados.totais.concluidas)} />
                    <Numero
                      rotulo="Falharam"
                      valor={dados.taxaFalha === null ? inteiro(dados.totais.falhas) : `${inteiro(dados.totais.falhas)} (${percentual(dados.taxaFalha)})`}
                      alerta={dados.totais.falhas > 0}
                    />
                    <Numero rotulo={AI_JOB_STATUS_LABELS.outcome_unknown} valor={inteiro(dados.totais.semDesfecho)} alerta={dados.totais.semDesfecho > 0} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {AI_JOB_STATUS_LABELS.partial} {inteiro(dados.totais.parcial)} · {AI_JOB_STATUS_LABELS.cancelled} {inteiro(dados.totais.canceladas)} ·
                    Desde {quando(dados.desde)}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="border border-border/30 bg-card">
            <CardContent className="space-y-3 p-4">
              <h3 className="text-sm font-semibold">Por que falhou</h3>
              {dados.falhasPorCodigo.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma falha neste período.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className="px-2 py-1.5 text-left font-medium text-muted-foreground">Motivo</th>
                      <th className="px-2 py-1.5 text-left font-medium text-muted-foreground">Onde</th>
                      <th className={cabecalho}>Vezes</th>
                      <th className="px-2 py-1.5 text-right font-medium text-muted-foreground">Última</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dados.falhasPorCodigo.map((f) => (
                      <tr key={`${f.codigo}-${f.funcao}-${f.tipo}`} className="border-t border-border/30">
                        <td className="px-2 py-1.5 font-mono text-xs">{f.codigo}</td>
                        <td className="px-2 py-1.5 text-xs text-muted-foreground">{f.funcao} · {f.tipo}</td>
                        <td className={celula}>{inteiro(f.quantidade)}</td>
                        <td className="px-2 py-1.5 text-right text-xs text-muted-foreground">{quando(f.ultima)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>

          <Card className="border border-border/30 bg-card">
            <CardContent className="space-y-3 p-4">
              <h3 className="text-sm font-semibold">Parado na fila agora</h3>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Numero rotulo="Esperando" valor={inteiro(dados.fila.naFila)} />
                <Numero rotulo="Prontas para rodar" valor={inteiro(dados.fila.prontasAgora)} />
                <Numero rotulo="Travadas (sem retomar)" valor={inteiro(dados.fila.travadas)} alerta={dados.fila.travadas > 0} />
                <Numero rotulo="Passaram do prazo" valor={inteiro(dados.fila.vencidas)} alerta={dados.fila.vencidas > 0} />
              </div>
              <p className="text-xs text-muted-foreground">
                {dados.fila.naFila === 0
                  ? 'Nada parado na fila.'
                  : `A mais antiga está esperando desde ${quando(dados.fila.maisAntigaEm)}.`}
              </p>
            </CardContent>
          </Card>

          {dados.falhasRecentes.length > 0 && (
            <Card className="border border-border/30 bg-card">
              <CardContent className="space-y-3 p-4">
                <h3 className="text-sm font-semibold">Últimas falhas</h3>
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className="px-2 py-1.5 text-left font-medium text-muted-foreground">Quando</th>
                      <th className="px-2 py-1.5 text-left font-medium text-muted-foreground">Motivo</th>
                      <th className="px-2 py-1.5 text-left font-medium text-muted-foreground">Onde</th>
                      <th className={cabecalho}>Tentativas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dados.falhasRecentes.map((f) => (
                      <tr key={f.id} className="border-t border-border/30">
                        <td className="px-2 py-1.5 text-xs text-muted-foreground">{quando(f.criadaEm)}</td>
                        <td className="px-2 py-1.5 font-mono text-xs">{f.codigo}</td>
                        <td className="px-2 py-1.5 text-xs text-muted-foreground">{f.funcao} · {f.tipo}</td>
                        <td className={celula}>{f.tentativas} de {f.tentativasMax}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-xs text-muted-foreground">
                  O conteúdo que a IA estava processando não aparece aqui de propósito.
                </p>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
