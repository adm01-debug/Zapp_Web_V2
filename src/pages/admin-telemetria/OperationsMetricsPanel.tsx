import { useState, type ReactNode } from 'react';
import { Activity, AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatSegundos } from '@/lib/formatDuration';
import {
  JANELAS,
  useMetricasOperacao,
  type BaldeAutenticacao,
  type JanelaMetricas,
} from '@/hooks/admin/useMetricasOperacao';

/**
 * Aba "Operação": envio de mensagens, volume por conexão, espera por fila e falhas
 * de autenticação das conexões do WhatsApp. As três RPCs por trás (`get_send_metrics`,
 * `ops_metrics`, `instance_auth_event_series`) existiam no banco sem tela.
 *
 * Cada bloco carrega e falha sozinho: uma recusa ou erro NUNCA aparece como zero.
 */
const percentual = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`;
const inteiro = (v: number) => v.toLocaleString('pt-BR');

function Bloco({
  titulo, estado, carregando, erro, vazio, children,
}: {
  titulo: string;
  estado: string;
  carregando: boolean;
  erro: string | null;
  vazio: boolean;
  children: ReactNode;
}) {
  return (
    <Card className="border border-border/30 bg-card" data-bloco={estado}>
      <CardContent className="space-y-3 p-4">
        <h3 className="text-sm font-semibold">{titulo}</h3>
        {carregando ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
          </p>
        ) : erro ? (
          <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {erro}
          </p>
        ) : vazio ? (
          <p className="text-sm text-muted-foreground">Nenhum registro neste período.</p>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}

function Numero({ rotulo, valor, alerta }: { rotulo: string; valor: string; alerta?: boolean }) {
  return (
    <div className="rounded-md border border-border/30 p-3">
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className={`text-lg font-semibold ${alerta ? 'text-destructive' : ''}`}>{valor}</p>
    </div>
  );
}

/** Soma da série por instância (a tabela mostra o total do período, não cada balde). */
function totaisPorInstancia(serie: BaldeAutenticacao[]) {
  const mapa = new Map<string, { instancia: string; falhasAutenticacao: number; desconectadas: number; erros: number; total: number }>();
  for (const b of serie) {
    const atual = mapa.get(b.instancia) ?? { instancia: b.instancia, falhasAutenticacao: 0, desconectadas: 0, erros: 0, total: 0 };
    atual.falhasAutenticacao += b.falhasAutenticacao;
    atual.desconectadas += b.desconectadas;
    atual.erros += b.erros;
    atual.total += b.total;
    mapa.set(b.instancia, atual);
  }
  return [...mapa.values()].sort((a, b) => b.falhasAutenticacao - a.falhasAutenticacao || b.total - a.total);
}

const celula = 'px-2 py-1.5 text-right tabular-nums';
const cabecalho = 'px-2 py-1.5 text-right font-medium text-muted-foreground';

export function OperationsMetricsPanel() {
  const [janela, setJanela] = useState<JanelaMetricas>('24h');
  const { envio, operacao, autenticacao, janelaAuth, atualizando, atualizar } = useMetricasOperacao(janela);

  const estado = (b: { carregando: boolean; erro: string | null }) =>
    b.carregando ? 'carregando' : b.erro ? 'falha' : 'dados';

  return (
    <div className="space-y-6" data-metricas-operacao>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Activity className="h-6 w-6 text-primary" />
          <div>
            <h2 className="text-xl font-bold">Operação</h2>
            <p className="text-sm text-muted-foreground">
              Como o envio está saindo, quanto cada conexão movimenta, quanto o cliente espera por fila
              e quais conexões estão falhando ao autenticar.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div role="group" aria-label="Período" className="flex gap-1">
            {JANELAS.map((j) => (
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
          <Button size="sm" variant="outline" onClick={() => void atualizar()} disabled={atualizando} aria-label="Atualizar métricas">
            <RefreshCw className={`h-4 w-4 ${atualizando ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      <Bloco
        titulo="Envio de mensagens (enviadas por atendentes)"
        estado={estado(envio)}
        carregando={envio.carregando}
        erro={envio.erro}
        vazio={envio.dados?.porStatus.total === 0}
      >
        {envio.dados && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Numero rotulo="Mensagens enviadas" valor={inteiro(envio.dados.porStatus.total)} />
              <Numero rotulo="Falharam" valor={`${inteiro(envio.dados.porStatus.falhas)} (${percentual(envio.dados.taxaFalha)})`} alerta={envio.dados.porStatus.falhas > 0} />
              <Numero rotulo="Tentativas por mensagem (média)" valor={envio.dados.mediaTentativas.toFixed(2).replace('.', ',')} />
              <Numero rotulo="Tempo até sair (95% saem em até)" valor={envio.dados.latenciaP95Ms === null ? '—' : formatSegundos(envio.dados.latenciaP95Ms / 1000)} />
            </div>
            <p className="text-xs text-muted-foreground">
              Entregues {inteiro(envio.dados.porStatus.entregues)} · Lidas {inteiro(envio.dados.porStatus.lidas)} ·
              Enviadas {inteiro(envio.dados.porStatus.enviadas)} · Enviando {inteiro(envio.dados.porStatus.enviando)}
            </p>
            {envio.dados.errosFrequentes.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Erros mais frequentes</p>
                <ul className="space-y-0.5 text-sm">
                  {envio.dados.errosFrequentes.map((e) => (
                    <li key={e.codigo} className="flex justify-between gap-4">
                      <span className="font-mono text-xs">{e.codigo}</span>
                      <span className="tabular-nums">{inteiro(e.quantidade)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Bloco>

      <Bloco
        titulo="Volume por conexão"
        estado={estado(operacao)}
        carregando={operacao.carregando}
        erro={operacao.erro}
        vazio={operacao.dados?.conexoes.length === 0}
      >
        {operacao.dados && (
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="px-2 py-1.5 text-left font-medium text-muted-foreground">Conexão</th>
                <th className={cabecalho}>Recebidas</th>
                <th className={cabecalho}>Enviadas</th>
                <th className={cabecalho}>Falhas de envio</th>
              </tr>
            </thead>
            <tbody>
              {operacao.dados.conexoes.map((c) => (
                <tr key={c.conexaoId ?? c.nome} className="border-t border-border/30">
                  <td className="px-2 py-1.5">{c.nome}</td>
                  <td className={celula}>{inteiro(c.entradas)}</td>
                  <td className={celula}>{inteiro(c.saidas)}</td>
                  <td className={`${celula} ${c.falhas > 0 ? 'text-destructive' : ''}`}>{inteiro(c.falhas)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Bloco>

      <Bloco
        titulo="Espera do cliente por fila (até a primeira resposta)"
        estado={estado(operacao)}
        carregando={operacao.carregando}
        erro={operacao.erro}
        vazio={operacao.dados?.filas.length === 0}
      >
        {operacao.dados && (
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="px-2 py-1.5 text-left font-medium text-muted-foreground">Fila</th>
                <th className={cabecalho}>Respondidas</th>
                <th className={cabecalho}>Espera média</th>
                <th className={cabecalho}>95% esperam até</th>
              </tr>
            </thead>
            <tbody>
              {operacao.dados.filas.map((f) => (
                <tr key={f.filaId || f.nome} className="border-t border-border/30">
                  <td className="px-2 py-1.5">{f.nome}</td>
                  <td className={celula}>{inteiro(f.respondidas)}</td>
                  <td className={celula}>{f.esperaMediaSeg === null ? '—' : formatSegundos(f.esperaMediaSeg)}</td>
                  <td className={celula}>{f.esperaP95Seg === null ? '—' : formatSegundos(f.esperaP95Seg)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Bloco>

      <Bloco
        titulo={`Falhas de autenticação das conexões (${janelaAuth === '24h' ? 'últimas 24 horas' : 'últimos 7 dias'})`}
        estado={estado(autenticacao)}
        carregando={autenticacao.carregando}
        erro={autenticacao.erro}
        vazio={autenticacao.dados?.length === 0}
      >
        {autenticacao.dados && (
          <div className="space-y-2">
            {janela === '30d' && (
              <p className="text-xs text-muted-foreground" role="note">
                Esta série não existe para 30 dias; mostrando os últimos 7 dias.
              </p>
            )}
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="px-2 py-1.5 text-left font-medium text-muted-foreground">Instância</th>
                  <th className={cabecalho}>Sem credencial (401/403)</th>
                  <th className={cabecalho}>Desconectada</th>
                  <th className={cabecalho}>Erro / tempo esgotado</th>
                  <th className={cabecalho}>Verificações</th>
                </tr>
              </thead>
              <tbody>
                {totaisPorInstancia(autenticacao.dados).map((i) => (
                  <tr key={i.instancia} className="border-t border-border/30">
                    <td className="px-2 py-1.5">{i.instancia}</td>
                    <td className={`${celula} ${i.falhasAutenticacao > 0 ? 'text-destructive' : ''}`}>{inteiro(i.falhasAutenticacao)}</td>
                    <td className={celula}>{inteiro(i.desconectadas)}</td>
                    <td className={celula}>{inteiro(i.erros)}</td>
                    <td className={celula}>{inteiro(i.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bloco>
    </div>
  );
}
