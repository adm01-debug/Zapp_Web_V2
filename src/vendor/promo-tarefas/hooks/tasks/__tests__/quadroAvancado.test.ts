import { describe, it, expect, vi } from 'vitest';
import {
  agruparEmRaias, executarLote, gravarFiltrosSalvos, lerFiltrosSalvos, MAX_FILTROS_SALVOS, planejarLote,
  removerFiltroSalvo, salvarFiltro, type ArmazenamentoSimples, type FiltroSalvo,
} from '../quadroAvancado';
import { DEFAULT_FILTERS } from '../workItemFilters';
import { cartao } from './fixturesEquipe';

describe('agruparEmRaias (swimlanes do Kanban do FG)', () => {
  const itens = [
    cartao({ id: '1', assigned_to: 'bia', priority: 'low', time_id: 'compras' }),
    cartao({ id: '2', assigned_to: 'ana', priority: 'urgent', time_id: 'compras' }),
    cartao({ id: '3', assigned_to: '', priority: 'high', time_id: null }),
    cartao({ id: '4', assigned_to: 'ana', priority: 'urgent', time_id: 'design' }),
  ];
  it('none não cria raias', () => {
    expect(agruparEmRaias(itens, 'none')).toBeNull();
  });
  it('por responsável: rótulos pelo mapa, ordem alfabética, "Sem responsável" por último', () => {
    const r = agruparEmRaias(itens, 'responsavel', { ana: 'Ana Souza', bia: 'Bia Lima' })!;
    expect(r.map((x) => x.rotulo)).toEqual(['Ana Souza', 'Bia Lima', 'Sem responsável']);
    expect(r[0].itens.map((i) => i.id)).toEqual(['2', '4']);
  });
  it('por prioridade: da mais urgente para a mais baixa, raia vazia some', () => {
    const r = agruparEmRaias(itens, 'prioridade')!;
    expect(r.map((x) => x.rotulo)).toEqual(['Urgente', 'Alta', 'Baixa']);
  });
  it('por time: "Sem time" por último', () => {
    const r = agruparEmRaias(itens, 'time')!;
    expect(r.map((x) => x.rotulo)).toEqual(['compras', 'design', 'Sem time']);
  });
});

describe('planejarLote (valida tudo antes de mexer em qualquer cartão)', () => {
  const agora = new Date('2026-12-07T13:00:00.000Z');
  it('move vários cartões e carimba cada um', () => {
    const todos = [cartao({ id: 'a' }), cartao({ id: 'b', status: 'backlog' })];
    const r = planejarLote(todos, ['a', 'b'], { tipo: 'mover', para: 'doing' }, agora);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.plano.alteracoes.map((x) => [x.id, x.depois.status, x.depois.started_at])).toEqual([
      ['a', 'doing', agora.toISOString()], ['b', 'doing', agora.toISOString()],
    ]);
  });
  it('uma recusa cancela o lote inteiro e lista quem foi', () => {
    const todos = [cartao({ id: 'a' }), cartao({ id: 'b', status: 'cancelled', title: 'Velha' })];
    const r = planejarLote(todos, ['a', 'b'], { tipo: 'mover', para: 'doing' });
    expect(r).toEqual({ ok: false, recusas: [{ id: 'b', titulo: 'Velha', motivo: 'invalid_transition' }] });
  });
  it('o teto de Fazendo conta os que o próprio lote levou para lá', () => {
    const todos = [
      cartao({ id: 'x', status: 'doing' }),
      ...['a', 'b', 'c'].map((id) => cartao({ id })),
    ];
    const r = planejarLote(todos, ['a', 'b', 'c'], { tipo: 'mover', para: 'doing' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.recusas).toEqual([{ id: 'c', titulo: 'Cotar caneta', motivo: 'wip_full' }]);
  });
  it('concluir em lote respeita o checklist obrigatório', () => {
    const comPendencia = cartao({ id: 'a', status: 'doing', checklist: [{ id: 'i', item: 'x', obrigatorio: true, feito: false }] });
    expect(planejarLote([comPendencia], ['a'], { tipo: 'mover', para: 'done' }))
      .toEqual({ ok: false, recusas: [{ id: 'a', titulo: 'Cotar caneta', motivo: 'checklist_obrigatorio' }] });
  });
  it('Aguardando em lote exige o motivo e o grava', () => {
    const t = [cartao({ id: 'a', status: 'doing' })];
    expect(planejarLote(t, ['a'], { tipo: 'mover', para: 'waiting' }).ok).toBe(false);
    const r = planejarLote(t, ['a'], { tipo: 'mover', para: 'waiting', motivoEspera: ' fornecedor ' });
    expect(r.ok && r.plano.alteracoes[0].depois.waiting_reason).toBe('fornecedor');
  });
  it('delegar e mudar prioridade em lote; campo travado recusa', () => {
    const t = [cartao({ id: 'a' }), cartao({ id: 'b', campos_travados: ['assigned_to', 'priority'] })];
    expect(planejarLote(t, ['a'], { tipo: 'delegar', para: 'bia' })).toMatchObject({ ok: true });
    expect(planejarLote(t, ['a', 'b'], { tipo: 'delegar', para: 'bia' })).toMatchObject({ ok: false, recusas: [{ id: 'b', motivo: 'campo_travado' }] });
    expect(planejarLote(t, ['b'], { tipo: 'prioridade', para: 'high' })).toMatchObject({ ok: false, recusas: [{ motivo: 'campo_travado' }] });
    const p = planejarLote(t, ['a'], { tipo: 'prioridade', para: 'urgent' });
    expect(p.ok && p.plano.alteracoes[0].depois.priority).toBe('urgent');
    expect(planejarLote(t, ['a'], { tipo: 'delegar', para: ' ' })).toMatchObject({ ok: false, recusas: [{ motivo: 'responsavel_invalido' }] });
  });
  it('ids que não existem são ignorados', () => {
    expect(planejarLote([cartao()], ['nao-existe'], { tipo: 'prioridade', para: 'low' })).toEqual({ ok: true, plano: { alteracoes: [] } });
  });
});

describe('executarLote', () => {
  it('uma falha não impede as outras e todas são contadas', async () => {
    const t = [cartao({ id: 'a' }), cartao({ id: 'b' }), cartao({ id: 'c' })];
    const r = planejarLote(t, ['a', 'b', 'c'], { tipo: 'prioridade', para: 'high' });
    if (!r.ok) throw new Error('plano deveria ser válido');
    const aplicar = vi.fn(async (id: string) => { if (id === 'b') throw new Error('RLS recusou'); });
    expect(await executarLote(r.plano, aplicar)).toEqual({ feitos: ['a', 'c'], falhas: [{ id: 'b', erro: 'RLS recusou' }] });
    expect(aplicar).toHaveBeenCalledTimes(3);
  });
});

describe('filtros salvos', () => {
  const memoria = (inicial: Record<string, string> = {}): ArmazenamentoSimples & { dados: Record<string, string> } => {
    const dados = { ...inicial };
    return { dados, getItem: (k) => dados[k] ?? null, setItem: (k, v) => { dados[k] = v; } };
  };
  let n = 0;
  const id = () => `f${++n}`;

  it('salva com nome, troca pelo mesmo nome (sem diferenciar maiúscula) e remove', () => {
    const a = salvarFiltro([], '  Urgentes da semana ', { ...DEFAULT_FILTERS, prio: 'urgent', due: 'week' }, 'responsavel', id);
    expect(a.ok && a.lista[0]).toMatchObject({ nome: 'Urgentes da semana', raia: 'responsavel', filtros: { prio: 'urgent', due: 'week' } });
    if (!a.ok) return;
    const b = salvarFiltro(a.lista, 'urgentes da SEMANA', DEFAULT_FILTERS, 'none', id);
    expect(b.ok && b.lista).toHaveLength(1);
    expect(b.ok && b.lista[0]).toMatchObject({ id: a.lista[0].id, raia: 'none' });
    expect(removerFiltroSalvo(a.lista, a.lista[0].id)).toEqual([]);
  });
  it('recusa nome vazio e passar do limite', () => {
    expect(salvarFiltro([], '   ', DEFAULT_FILTERS, 'none', id)).toEqual({ ok: false, motivo: 'nome_vazio' });
    const cheia: FiltroSalvo[] = Array.from({ length: MAX_FILTROS_SALVOS }, (_, i) => ({ id: `x${i}`, nome: `f${i}`, filtros: DEFAULT_FILTERS, raia: 'none' }));
    expect(salvarFiltro(cheia, 'novo', DEFAULT_FILTERS, 'none', id)).toEqual({ ok: false, motivo: 'limite' });
    expect(salvarFiltro(cheia, 'F3', DEFAULT_FILTERS, 'none', id).ok).toBe(true); // trocar não conta
  });
  it('grava e lê do armazenamento; filtro antigo ganha os campos novos do padrão', () => {
    const m = memoria();
    const s = salvarFiltro([], 'Meus', { ...DEFAULT_FILTERS, alarm: true }, 'prioridade', id);
    if (!s.ok) throw new Error('x');
    expect(gravarFiltrosSalvos(m, s.lista)).toBe(true);
    expect(lerFiltrosSalvos(m)[0]).toMatchObject({ nome: 'Meus', raia: 'prioridade', filtros: { alarm: true, q: '' } });
    m.dados['promo-tarefas:filtros-salvos'] = JSON.stringify([{ id: 'v', nome: 'Velho', raia: 'none', filtros: { prio: 'high' } }]);
    expect(lerFiltrosSalvos(m)[0].filtros).toEqual({ ...DEFAULT_FILTERS, prio: 'high' });
  });
  it('leitura nunca quebra: sem armazenamento, JSON ruim, não-lista, item torto', () => {
    expect(lerFiltrosSalvos(null)).toEqual([]);
    expect(lerFiltrosSalvos(memoria({ 'promo-tarefas:filtros-salvos': '{{' }))).toEqual([]);
    expect(lerFiltrosSalvos(memoria({ 'promo-tarefas:filtros-salvos': '{"a":1}' }))).toEqual([]);
    expect(lerFiltrosSalvos(memoria({ 'promo-tarefas:filtros-salvos': '[1,{"id":"a"}]' }))).toEqual([]);
    const quebrado: ArmazenamentoSimples = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('cheio'); } };
    expect(lerFiltrosSalvos(quebrado)).toEqual([]);
    expect(gravarFiltrosSalvos(quebrado, [])).toBe(false);
    expect(gravarFiltrosSalvos(null, [])).toBe(false);
  });
});
