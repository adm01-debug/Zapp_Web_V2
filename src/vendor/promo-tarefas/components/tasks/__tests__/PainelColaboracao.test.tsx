/**
 * Plano 200, A-06 — seções do painel: Resultado, Tempo, Checklist, Comentários
 * com @menção, Anexos e Histórico. Fonte com `painel` em memória.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { registrarAdaptadorTarefas, type DadosDoPainel, type FonteDeTarefas, type FonteDoPainel } from '../../../adapter';
import { PainelColaboracao, descreverEvento, formatarMinutos } from '../shared/sheet/PainelColaboracao';

const DADOS: DadosDoPainel = {
  checklist: [{ id: 'i1', item: 'Conferir NF', obrigatorio: true, feito: false, posicao: 0 }],
  comentarios: [{ id: 'c1', autor_id: 'carla', texto: 'Vê o boleto', mencoes: [], criado_em: '2026-12-13T10:00:00Z' }],
  anexos: [{ id: 'a1', nome: 'boleto.pdf', tipo: 'application/pdf', tamanho_bytes: 2 * 1024 * 1024, hash_sha256: 'a'.repeat(64), enviado_por_id: 'ana', criado_em: '2026-12-13T10:00:00Z' }],
  historico: [
    { seq: 3, tipo: 'tarefa.atualizada', autor_id: 'ana', dados: { status: 'doing', cronometro: 'iniciado' }, criado_em: '2026-12-13T11:00:00Z' },
    { seq: 1, tipo: 'tarefa.criada', autor_id: null, dados: { status: 'todo' }, criado_em: '2026-12-13T09:00:00Z' },
  ],
  resultado: null,
  estimativa_minutos: 90,
  tempo_gasto_minutos: 65,
  cronometro_iniciado_em: null,
};

let painel: { [K in keyof FonteDoPainel]-?: ReturnType<typeof vi.fn> };

function registrar() {
  painel = {
    carregar: vi.fn(async () => DADOS),
    adicionarItem: vi.fn(async () => {}),
    marcarItem: vi.fn(async () => {}),
    comentar: vi.fn(async () => {}),
    anexar: vi.fn(async () => {}),
    salvarResultado: vi.fn(async () => {}),
    salvarEstimativa: vi.fn(async () => {}),
    cronometro: vi.fn(async () => {}),
    listarColegas: vi.fn(async () => [{ id: 'carla', nome: 'Carla Souza' }, { id: 'ana', nome: 'Ana Lima' }]),
  };
  const fonte = { painel } as unknown as FonteDeTarefas;
  registrarAdaptadorTarefas({ fonte, useUsuarioId: () => 'ana' });
}

function renderPainel(fechada = false) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={qc}><PainelColaboracao tarefaId="t1" fechada={fechada} /></QueryClientProvider>);
}

beforeEach(registrar);
afterEach(cleanup);

describe('A-06 — painel da tarefa', () => {
  it('mostra as seis seções com o que o banco devolveu', async () => {
    renderPainel();
    expect(await screen.findByTestId('painel-colaboracao')).toBeTruthy();
    for (const s of ['Resultado', 'Tempo', 'Checklist', 'Comentários', 'Anexos', 'Histórico']) {
      expect(screen.getByRole('region', { name: s })).toBeTruthy();
    }
    expect(screen.getByTestId('painel-tempo').textContent).toContain('Gasto: 1 h 05 min de 1 h 30 min estimados');
    expect(screen.getByText('Conferir NF')).toBeTruthy();
    expect(screen.getByTestId('painel-comentarios').textContent).toContain('Carla Souza: Vê o boleto');
    expect(screen.getByTestId('painel-anexos').textContent).toContain('boleto.pdf · 2 MB');
    await waitFor(() => expect(screen.getByTestId('painel-historico').textContent).toContain('Cronômetro iniciado · Ana Lima'));
    const hist = screen.getByTestId('painel-historico').textContent ?? '';
    expect(hist).toContain('Tarefa criada · regra');
  });

  it('comentário com @Nome manda a menção; resultado e estimativa salvam', async () => {
    renderPainel();
    await screen.findByTestId('painel-colaboracao');
    await waitFor(() => expect(painel.listarColegas).toHaveBeenCalled());
    fireEvent.change(screen.getByTestId('painel-comentario'), { target: { value: '@carla souza pode pagar?' } });
    fireEvent.click(screen.getByTestId('painel-comentar'));
    await waitFor(() => expect(painel.comentar).toHaveBeenCalledWith('t1', 'ana', '@carla souza pode pagar?', ['carla']));

    fireEvent.change(screen.getByTestId('painel-resultado'), { target: { value: 'Pago no Itaú' } });
    fireEvent.click(screen.getByTestId('painel-salvar-resultado'));
    await waitFor(() => expect(painel.salvarResultado).toHaveBeenCalledWith('t1', 'Pago no Itaú'));

    fireEvent.change(screen.getByTestId('painel-estimativa'), { target: { value: '120' } });
    fireEvent.click(screen.getByTestId('painel-salvar-estimativa'));
    await waitFor(() => expect(painel.salvarEstimativa).toHaveBeenCalledWith('t1', 120));
  });

  it('cronômetro inicia e lança minutos; checklist marca com o autor', async () => {
    renderPainel();
    await screen.findByTestId('painel-colaboracao');
    fireEvent.click(screen.getByTestId('painel-cronometro'));
    await waitFor(() => expect(painel.cronometro).toHaveBeenCalledWith('t1', 'iniciar'));
    fireEvent.change(screen.getByTestId('painel-lancar-minutos'), { target: { value: '15' } });
    fireEvent.click(screen.getByTestId('painel-lancar'));
    await waitFor(() => expect(painel.cronometro).toHaveBeenCalledWith('t1', 'lancar', 15));
    fireEvent.click(screen.getByRole('checkbox'));
    await waitFor(() => expect(painel.marcarItem).toHaveBeenCalledWith('i1', true, 'ana'));
  });

  it('arquivo acima de 25 MB nem sobe; o de tamanho certo vai para anexar', async () => {
    renderPainel();
    await screen.findByTestId('painel-colaboracao');
    const input = screen.getByTestId('painel-anexo') as HTMLInputElement;
    const grande = new File(['x'], 'grande.zip');
    Object.defineProperty(grande, 'size', { value: 26 * 1024 * 1024 });
    fireEvent.change(input, { target: { files: [grande] } });
    expect((await screen.findByTestId('painel-erro')).textContent).toContain('25 MB');
    expect(painel.anexar).not.toHaveBeenCalled();
    const ok = new File(['conteudo'], 'nota.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [ok] } });
    await waitFor(() => expect(painel.anexar).toHaveBeenCalledWith('t1', 'ana', ok));
  });

  it('erro do banco aparece em português (sem permissão)', async () => {
    painel.cronometro.mockRejectedValueOnce(Object.assign(new Error('x'), { code: '42501' }));
    renderPainel();
    await screen.findByTestId('painel-colaboracao');
    fireEvent.click(screen.getByTestId('painel-cronometro'));
    expect((await screen.findByTestId('painel-erro')).textContent).toBe('Você não pode mudar esta tarefa.');
  });

  it('tarefa fechada: sem anexar, sem novo item e sem iniciar o cronômetro', async () => {
    renderPainel(true);
    await screen.findByTestId('painel-colaboracao');
    expect(screen.queryByTestId('painel-anexo')).toBeNull();
    expect(screen.queryByTestId('painel-novo-item')).toBeNull();
    expect((screen.getByTestId('painel-cronometro') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('A-06 — textos do histórico', () => {
  it('motivo, resultado, cronômetro e tempo lançado', () => {
    const ev = (tipo: string, dados: Record<string, unknown>) => ({ seq: 1, tipo, autor_id: null, dados, criado_em: '' });
    expect(descreverEvento(ev('tarefa.cancelada', { motivo_cancelamento: 'Valor' }))).toBe('Cancelada: Valor');
    expect(descreverEvento(ev('tarefa.concluida', { resultado: 'Pago' }))).toBe('Concluída: Pago');
    expect(descreverEvento(ev('tarefa.atualizada', { cronometro: 'pausado', tempo_gasto_minutos: 25 }))).toBe('Cronômetro pausado (total 25 min)');
    expect(descreverEvento(ev('tarefa.atualizada', { tempo_gasto_minutos: 70 }))).toBe('Tempo lançado (total 1 h 10 min)');
    expect(descreverEvento(ev('tarefa.atualizada', { status: 'waiting' }))).toBe('Atualizada (Aguardando)');
    expect(formatarMinutos(0)).toBe('0 min');
  });
});
