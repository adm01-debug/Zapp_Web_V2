/**
 * RG-02 — a lista de robôs do quadro e o histórico do que eles fizeram.
 *
 * O histórico existe porque as três tabelas de execução (`tarefa_robo_execucoes`,
 * `tarefa_robo_passos`, `tarefa_robo_versoes`) já têm policy de SELECT para
 * `authenticated`: a superfície de leitura foi desenhada para esta tela. Sem ela,
 * um robô que falha 5 vezes vira 'morta' e abre "Tratar robô parado" para o
 * coordenador sem que ninguém consiga ver o passo que quebrou.
 */
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  useExecucoesRobo,
  useModelosAviso,
  usePassosExecucao,
  usePodeConfigurarRobos,
  useRobosTarefa,
} from '../../../hooks/tasks/useRobosTarefa';
import { useRegrasTarefa } from '../../../hooks/tasks/useRegrasTarefa';
import { useTemAvisos } from '../../../hooks/tasks/useAvisosTarefa';
import { ModelosAvisoDialog } from '../avisos/ModelosAvisoDialog';
import type { LinhaRobo, StatusExecucao } from '../../../adapters/supabaseRobosTarefa';
import { RoboFormDialog, ROTULO_ACAO, ROTULO_GATILHO, type ColunaDoQuadro, type RegraDoTime }
  from './RoboFormDialog';

/** Como cada status de execução aparece para quem não é dev. */
export const ROTULO_STATUS: Record<StatusExecucao, string> = {
  pendente: 'na fila',
  ok: 'feito',
  erro: 'vai tentar de novo',
  morta: 'parou (abriu tarefa para o coordenador)',
  ignorada: 'ignorada',
};

/** Uma linha de resumo do robô, para quem lê a lista sem abrir. */
export function resumoDoRobo(r: LinhaRobo): string {
  const partes = [ROTULO_GATILHO[r.gatilho]];
  const cond = Array.isArray(r.condicao)
    ? r.condicao.length
    : Object.values(r.condicao as Record<string, unknown[]>)[0]?.length ?? 0;
  if (cond > 0) partes.push(`${cond > 1 ? `${cond} condições` : '1 condição'}`);
  partes.push(r.acoes.map((a) => ROTULO_ACAO[a.acao]).join(', '));
  return partes.join(' · ');
}

export interface RobosTarefaViewProps {
  /** Quadro à vista. `null` = nenhum quadro escolhido. */
  quadroId: string | null;
  /** Time do quadro, para saber quem configura. */
  timeId: string | null;
  /** Sistema do quadro: vai para `tarefa_robos.sistema`. */
  sistema: string;
  colunas: readonly ColunaDoQuadro[];
  /**
   * Regras do time, para o gatilho `evento`. Omitido, vêm do hook de RG-01 —
   * que devolve lista vazia onde o hospedeiro não registra a capacidade
   * `regras`, e aí o gatilho `evento` fica sem regra para escolher.
   */
  regras?: readonly RegraDoTime[];
}

export function RobosTarefaView({ quadroId, timeId, sistema, colunas, regras }: RobosTarefaViewProps) {
  const { robos, carregando, erro, salvar, ligar, salvando, alternando, ultimoErro } =
    useRobosTarefa(quadroId);
  const podeConfigurar = usePodeConfigurarRobos(timeId);
  const { modelos } = useModelosAviso();
  const { regras: regrasDoTime } = useRegrasTarefa(timeId, true);
  const regrasParaEvento = regras ?? regrasDoTime;
  const [editando, setEditando] = useState<LinhaRobo | null>(null);
  const [criando, setCriando] = useState(false);
  const [historicoDe, setHistoricoDe] = useState<string | null>(null);
  const [vendoAvisos, setVendoAvisos] = useState(false);
  const temAvisos = useTemAvisos();

  async function confirmarSalvar(rascunho: Parameters<typeof salvar>[0]) {
    const r = await salvar(rascunho);
    if (r.ok) {
      setCriando(false);
      setEditando(null);
    }
  }

  if (carregando) {
    return <p className="p-4 text-sm text-muted-foreground">Carregando robôs…</p>;
  }

  if (erro) {
    return (
      <p role="alert" className="p-4 text-sm text-destructive">
        Não foi possível carregar os robôs deste quadro.
      </p>
    );
  }

  return (
    <section className="flex flex-col gap-3 p-4">
      <header className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Robôs deste quadro</h2>
          <p className="text-sm text-muted-foreground">
            Cada robô observa um acontecimento do quadro e age sozinho na tarefa.
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          {temAvisos && (
            <Button variant="outline" onClick={() => setVendoAvisos(true)}>Modelos de aviso</Button>
          )}
          {podeConfigurar && quadroId && (
            <Button onClick={() => setCriando(true)}>Novo robô</Button>
          )}
        </div>
      </header>

      {temAvisos && modelos.length === 0 && podeConfigurar && (
        <p className="text-sm text-muted-foreground">
          Nenhum modelo de aviso aprovado: a ação “avisar” fica indisponível até o dono aprovar
          um texto em <strong>Modelos de aviso</strong>.
        </p>
      )}

      {ultimoErro && <p role="alert" className="text-sm text-destructive">{ultimoErro}</p>}

      {robos.length === 0 ? (
        <div className="rounded-md border border-dashed p-6 text-center">
          <p className="text-sm font-medium">Nenhum robô neste quadro.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Enquanto não houver robô, nada acontece sozinho: mover, avisar e cobrar continuam
            sendo trabalho de alguém.{' '}
            {quadroId === null
              ? 'Escolha um quadro para ver e configurar os robôs dele.'
              : podeConfigurar
                ? 'Crie o primeiro para o quadro começar a trabalhar sozinho.'
                : 'Quem configura os robôs deste quadro é o coordenador.'}
          </p>
          {podeConfigurar && quadroId && (
            <Button className="mt-3" onClick={() => setCriando(true)}>Criar o primeiro robô</Button>
          )}
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {robos.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-medium">
                    <span className="truncate">{r.nome}</span>
                    {!r.ativo && (
                      <span className="rounded bg-muted px-1.5 py-0.5 text-2xs uppercase text-muted-foreground">
                        desligado
                      </span>
                    )}
                    <span className="text-xs font-normal text-muted-foreground">v{r.versao}</span>
                  </p>
                  <p className="truncate text-sm text-muted-foreground">{resumoDoRobo(r)}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="sm"
                          onClick={() => setHistoricoDe(historicoDe === r.id ? null : r.id)}>
                    {historicoDe === r.id ? 'Fechar histórico' : 'Histórico'}
                  </Button>
                  {podeConfigurar && (
                    <>
                      <Button variant="outline" size="sm" onClick={() => setEditando(r)}>Alterar</Button>
                      <Button variant="ghost" size="sm" disabled={alternando}
                              onClick={() => void ligar(r.id, !r.ativo)}>
                        {r.ativo ? 'Desligar' : 'Ligar'}
                      </Button>
                    </>
                  )}
                </div>
              </div>
              {historicoDe === r.id && <HistoricoDoRobo roboId={r.id} />}
            </li>
          ))}
        </ul>
      )}

      {quadroId && (
        <RoboFormDialog
          robo={editando}
          quadroId={quadroId}
          sistema={sistema}
          colunas={colunas}
          modelos={modelos}
          regras={regrasParaEvento}
          aberto={criando || !!editando}
          salvando={salvando}
          erro={ultimoErro}
          onSalvar={(rascunho) => void confirmarSalvar(rascunho)}
          onFechar={() => { setCriando(false); setEditando(null); }}
        />
      )}

      {temAvisos && (
        <ModelosAvisoDialog sistema={sistema} aberto={vendoAvisos}
                            onFechar={() => setVendoAvisos(false)} />
      )}
    </section>
  );
}

/** As últimas execuções de um robô, com os passos sob demanda. */
function HistoricoDoRobo({ roboId }: { roboId: string }) {
  const { execucoes, carregando, erro } = useExecucoesRobo(roboId);
  const [aberta, setAberta] = useState<string | null>(null);

  if (carregando) return <p className="text-sm text-muted-foreground">Carregando histórico…</p>;
  if (erro) {
    return <p role="alert" className="text-sm text-destructive">Não foi possível ler o histórico.</p>;
  }
  if (execucoes.length === 0) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="robo-sem-execucao">
        Este robô ainda não rodou nenhuma vez.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-1 border-t pt-2" data-testid="robo-historico">
      {execucoes.map((e) => (
        <li key={e.id} className="text-sm">
          <button type="button" className="text-left underline-offset-2 hover:underline"
                  onClick={() => setAberta(aberta === e.id ? null : e.id)}>
            {ROTULO_STATUS[e.status]}
            {e.tentativas > 1 && ` · ${e.tentativas} tentativas`}
            {e.ultimo_erro && ` · ${e.ultimo_erro}`}
          </button>
          {aberta === e.id && <PassosDaExecucao execucaoId={e.id} />}
        </li>
      ))}
    </ul>
  );
}

function PassosDaExecucao({ execucaoId }: { execucaoId: string }) {
  const { passos, carregando } = usePassosExecucao(execucaoId);
  if (carregando) return <p className="pl-4 text-sm text-muted-foreground">Carregando passos…</p>;
  if (passos.length === 0) {
    return <p className="pl-4 text-sm text-muted-foreground">Sem passo registrado.</p>;
  }
  return (
    <ol className="flex flex-col gap-0.5 pl-4 text-sm text-muted-foreground">
      {passos.map((p) => (
        <li key={p.id}>
          {p.ordem + 1}. {p.acao ?? 'passo'} — {p.status}
          {p.erro && `: ${p.erro}`}
        </li>
      ))}
    </ol>
  );
}
