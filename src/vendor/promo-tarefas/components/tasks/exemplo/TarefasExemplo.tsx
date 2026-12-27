/**
 * Tela de exemplo das peças do RB-002: quadro (colunas do time, raias e ações em
 * lote), lista e agenda, todos mostrando o prazo em HORAS ÚTEIS. É a vitrine para
 * o sistema que adota o módulo ver as peças juntas; os dados entram por props
 * (o padrão é a demonstração de `dadosDeExemplo.ts`) e os feriados vêm do DP.
 */
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { applyFilters } from '../../../hooks/tasks/workItemAggregates';
import { DEFAULT_FILTERS, type TasksFilters } from '../../../hooks/tasks/workItemFilters';
import { KANBAN_COLUMNS, type WorkItemStatus } from '../../../hooks/tasks/workItem.types';
import { agruparPorColuna, colunasDoQuadro, type ColunaConfig } from '../../../hooks/tasks/colunasPorTime';
import { diaNoFuso, EXPEDIENTE_PADRAO, type FeriadoEntrada } from '../../../hooks/tasks/horasUteis';
import { reguaDoPrazo, rotuloPrazoUtil, statusSla, type SlaStatus } from '../../../hooks/tasks/prazoUtil';
import { progressoChecklist } from '../../../hooks/tasks/checklistObrigatorio';
import { RECURRENCE_LABELS } from '../../../hooks/tasks/recorrencia';
import {
  agruparEmRaias, gravarFiltrosSalvos, lerFiltrosSalvos, planejarLote, removerFiltroSalvo, salvarFiltro,
  type ArmazenamentoSimples, type FiltroSalvo, type RaiaModo, type RecusaLote,
} from '../../../hooks/tasks/quadroAvancado';
import type { WorkItemEquipe } from '../../../hooks/tasks/workItemExtra.types';
import { colunasDeExemplo, itensDeExemplo, NOMES_EXEMPLO } from './dadosDeExemplo';

type Modo = 'quadro' | 'lista' | 'agenda';

export interface TarefasExemploProps {
  /** Relógio da tela (injetável para teste e demonstração). */
  agora?: Date;
  /** Dias sem expediente: a lista da leitura assinada do DP V3 (RB-005). Sem ela, só o fim de semana. */
  feriados?: readonly FeriadoEntrada[];
  itens?: WorkItemEquipe[];
  colunas?: ColunaConfig[];
  /** id da pessoa → nome. */
  nomes?: Record<string, string>;
  armazenamento?: ArmazenamentoSimples | null;
}

const COR: Record<SlaStatus, string> = {
  ok: 'text-muted-foreground',
  warning: 'text-[hsl(var(--warning-text))]',
  critical: 'text-[hsl(var(--destructive-text))]',
};
const ROTULO_SLA: Record<SlaStatus, string> = { ok: 'No prazo', warning: 'Atenção', critical: 'Crítico' };
const ROTULO_RAIA: Record<RaiaModo, string> = { none: 'Sem raias', responsavel: 'Por responsável', prioridade: 'Por prioridade', time: 'Por time' };
const ROTULO_RECUSA: Record<RecusaLote['motivo'], string> = {
  invalid_transition: 'não pode ir para lá a partir do estado atual',
  wip_full: 'Fazendo já está cheio',
  waiting_reason_required: 'falta o motivo da espera',
  checklist_obrigatorio: 'tem item obrigatório pendente no checklist',
  campo_travado: 'campo travado pela regra',
  responsavel_invalido: 'responsável inválido',
};

function formatarDiaHora(iso: string, fuso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}
function formatarHora(iso: string, fuso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export function TarefasExemplo({
  agora: agoraProp, feriados, itens: itensProp, colunas: colunasProp, nomes = NOMES_EXEMPLO, armazenamento = null,
}: TarefasExemploProps) {
  const agora = useMemo(() => agoraProp ?? new Date(), [agoraProp]);
  const fuso = EXPEDIENTE_PADRAO.fuso;
  const [itens, setItens] = useState<WorkItemEquipe[]>(() => itensProp ?? itensDeExemplo(agora, feriados));
  const colunas = useMemo(() => {
    const todas = colunasProp ?? colunasDeExemplo();
    return colunasDoQuadro(todas, todas[0]?.quadro_id ?? '');
  }, [colunasProp]);
  const [modo, setModo] = useState<Modo>('quadro');
  const [raia, setRaia] = useState<RaiaModo>('none');
  const [filtros, setFiltros] = useState<TasksFilters>(DEFAULT_FILTERS);
  const [salvos, setSalvos] = useState<FiltroSalvo[]>(() => lerFiltrosSalvos(armazenamento));
  const [nomeFiltro, setNomeFiltro] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());

  const opcoes = { feriados };
  const visiveis = useMemo(() => {
    const ids = new Set(applyFilters(itens, filtros, agora).map((i) => i.id));
    return itens.filter((i) => ids.has(i.id));
  }, [itens, filtros, agora]);

  const alternarSelecao = (id: string) =>
    setSelecionados((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const aplicarLote = (acao: Parameters<typeof planejarLote>[2]) => {
    const r = planejarLote(itens, [...selecionados], acao, agora);
    if (!r.ok) {
      setAviso(`Nada foi alterado: ${r.recusas.map((x) => `"${x.titulo}" ${ROTULO_RECUSA[x.motivo]}`).join('; ')}.`);
      return;
    }
    const novos = new Map(r.plano.alteracoes.map((a) => [a.id, a.depois]));
    setItens((atual) => atual.map((i) => novos.get(i.id) ?? i));
    setSelecionados(new Set());
    setAviso(`${r.plano.alteracoes.length} tarefa(s) atualizada(s).`);
  };

  const salvarFiltroAtual = () => {
    const r = salvarFiltro(salvos, nomeFiltro, filtros, raia, () => crypto.randomUUID());
    if (!r.ok) { setAviso(r.motivo === 'nome_vazio' ? 'Dê um nome ao filtro.' : 'Limite de filtros salvos atingido.'); return; }
    setSalvos(r.lista);
    gravarFiltrosSalvos(armazenamento, r.lista);
    setNomeFiltro('');
    setAviso(null);
  };

  // Função (e não componente interno): um componente declarado aqui seria recriado a cada render e perderia o foco.
  const cartao = (item: WorkItemEquipe) => {
    const sla = statusSla({ status: item.status, criadaEm: item.created_at, prazo: item.due_date, agora, ...opcoes });
    const prog = progressoChecklist(item.checklist);
    return (
      <li key={item.id} className="rounded-lg border bg-card p-3 text-sm" data-testid={`cartao-${item.id}`} data-sla={sla}>
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={selecionados.has(item.id)} onChange={() => alternarSelecao(item.id)} aria-label={`Selecionar ${item.title}`} />
          <span className="font-medium">{item.title}</span>
        </label>
        <p className="mt-1 text-xs text-muted-foreground">{nomes[item.assigned_to] ?? 'Sem responsável'}</p>
        {item.due_date && item.status !== 'done' && (
          <p className={`mt-1 text-xs font-medium ${COR[sla]}`}>
            {formatarDiaHora(item.due_date, fuso)} · {rotuloPrazoUtil(item.due_date, agora, opcoes)} · {ROTULO_SLA[sla]}
          </p>
        )}
        {prog.total > 0 && (
          <p className="mt-1 text-xs text-muted-foreground">
            Checklist {prog.feitos}/{prog.total}{prog.obrigatoriosPendentes > 0 ? ` · ${prog.obrigatoriosPendentes} obrigatório(s) pendente(s)` : ''}
          </p>
        )}
        {item.recurrence_rule && <p className="mt-1 text-xs text-muted-foreground">Recorrência: {RECURRENCE_LABELS[item.recurrence_rule]}</p>}
      </li>
    );
  };

  const quadro = (lista: WorkItemEquipe[]) => {
    const { porColuna } = agruparPorColuna(lista, colunas);
    return (
      <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.max(colunas.length, 1)}, minmax(0, 1fr))` }}>
        {colunas.map((c) => (
          <section key={c.id} aria-label={c.nome} className="rounded-lg bg-muted/40 p-2">
            <h3 className="mb-2 text-xs font-semibold uppercase">
              {c.nome} <span className="text-muted-foreground">{porColuna[c.id].length}{c.limite_cartoes ? `/${c.limite_cartoes}` : ''}</span>
            </h3>
            <ul className="space-y-2">{porColuna[c.id].map(cartao)}</ul>
          </section>
        ))}
      </div>
    );
  };

  const raias = agruparEmRaias(visiveis, raia, nomes);
  const comPrazo = [...visiveis].sort((a, b) => (a.due_date ?? '9').localeCompare(b.due_date ?? '9'));
  const dias = new Map<string, WorkItemEquipe[]>();
  for (const i of comPrazo) {
    const k = i.due_date ? diaNoFuso(i.due_date, fuso) : 'sem-prazo';
    dias.set(k, [...(dias.get(k) ?? []), i]);
  }
  const estado = (s: WorkItemStatus) => KANBAN_COLUMNS.find((c) => c.status === s)?.label ?? s;

  return (
    <div className="space-y-4 p-4" data-testid="tarefas-exemplo">
      <div className="flex flex-wrap items-center gap-2">
        {(['quadro', 'lista', 'agenda'] as Modo[]).map((m) => (
          <Button key={m} size="sm" variant={modo === m ? 'default' : 'outline'} aria-pressed={modo === m} onClick={() => setModo(m)}>
            {m === 'quadro' ? 'Quadro' : m === 'lista' ? 'Lista' : 'Agenda'}
          </Button>
        ))}
        <label className="ml-2 text-xs">
          Prioridade{' '}
          <select aria-label="Prioridade" value={filtros.prio} onChange={(e) => setFiltros({ ...filtros, prio: e.target.value as TasksFilters['prio'] })}>
            <option value="all">Todas</option><option value="urgent">Urgente</option><option value="high">Alta</option>
            <option value="medium">Média</option><option value="low">Baixa</option>
          </select>
        </label>
        {modo === 'quadro' && (
          <label className="text-xs">
            Raias{' '}
            <select aria-label="Raias" value={raia} onChange={(e) => setRaia(e.target.value as RaiaModo)}>
              {(Object.keys(ROTULO_RAIA) as RaiaModo[]).map((r) => <option key={r} value={r}>{ROTULO_RAIA[r]}</option>)}
            </select>
          </label>
        )}
        <input value={nomeFiltro} onChange={(e) => setNomeFiltro(e.target.value)} placeholder="Nome do filtro" aria-label="Nome do filtro" className="rounded border px-2 py-1 text-xs" />
        <Button size="sm" variant="outline" onClick={salvarFiltroAtual}>Salvar filtro</Button>
      </div>

      {salvos.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Filtros salvos">
          {salvos.map((f) => (
            <li key={f.id} className="flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs">
              <button type="button" onClick={() => { setFiltros(f.filtros); setRaia(f.raia); }}>{f.nome}</button>
              <button type="button" aria-label={`Remover filtro ${f.nome}`} onClick={() => { const l = removerFiltroSalvo(salvos, f.id); setSalvos(l); gravarFiltrosSalvos(armazenamento, l); }}>×</button>
            </li>
          ))}
        </ul>
      )}

      {selecionados.size > 0 && (
        <div role="toolbar" aria-label="Ações em lote" className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2 text-xs">
          <strong>{selecionados.size} selecionada(s)</strong>
          {(['todo', 'doing', 'done'] as WorkItemStatus[]).map((s) => (
            <Button key={s} size="sm" variant="outline" onClick={() => aplicarLote({ tipo: 'mover', para: s })}>Mover para {estado(s)}</Button>
          ))}
          <Button size="sm" variant="outline" onClick={() => aplicarLote({ tipo: 'delegar', para: 'caio' })}>Delegar para {nomes.caio ?? 'caio'}</Button>
          <Button size="sm" variant="ghost" onClick={() => setSelecionados(new Set())}>Limpar seleção</Button>
        </div>
      )}
      {aviso && <p role="status" className="text-xs">{aviso}</p>}

      {modo === 'quadro' && (raias
        ? raias.map((r) => <section key={r.id} aria-label={`Raia ${r.rotulo}`}><h2 className="mb-1 text-sm font-semibold">{r.rotulo} ({r.itens.length})</h2>{quadro(r.itens)}</section>)
        : quadro(visiveis))}

      {modo === 'lista' && (
        <table className="w-full text-left text-sm">
          <thead><tr><th scope="col">Tarefa</th><th scope="col">Responsável</th><th scope="col">Estado</th><th scope="col">Prazo (horas úteis)</th><th scope="col">Régua</th></tr></thead>
          <tbody>
            {comPrazo.map((i) => {
              const sla = statusSla({ status: i.status, criadaEm: i.created_at, prazo: i.due_date, agora, ...opcoes });
              return (
                <tr key={i.id} data-testid={`linha-${i.id}`} data-sla={sla}>
                  <td>{i.title}</td><td>{nomes[i.assigned_to] ?? '—'}</td><td>{estado(i.status)}</td>
                  <td className={COR[sla]}>{i.status === 'done' ? '—' : rotuloPrazoUtil(i.due_date, agora, opcoes)}</td>
                  <td>{i.status === 'done' ? '—' : reguaDoPrazo(i.due_date, agora, fuso).rotulo}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {modo === 'agenda' && (
        <div className="space-y-3">
          {[...dias.entries()].map(([dia, lista]) => (
            <section key={dia} aria-label={dia === 'sem-prazo' ? 'Sem prazo' : `Dia ${dia}`}>
              <h2 className="text-sm font-semibold">{dia === 'sem-prazo' ? 'Sem prazo' : new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'long', day: '2-digit', month: 'long' }).format(new Date(`${dia}T00:00:00Z`))}</h2>
              <ul className="space-y-1">
                {lista.map((i) => (
                  <li key={i.id} className="text-sm" data-testid={`agenda-${i.id}`}>
                    {i.due_date && <span className="mr-2 font-mono text-xs">{formatarHora(i.due_date, fuso)}</span>}
                    {i.title}
                    {i.due_date && i.status !== 'done' && <span className="ml-2 text-xs text-muted-foreground">{rotuloPrazoUtil(i.due_date, agora, opcoes)}</span>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
