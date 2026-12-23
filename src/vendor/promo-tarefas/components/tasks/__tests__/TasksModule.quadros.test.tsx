/**
 * Plano 200, A-03 — a tela principal usa os quadros e as colunas do time.
 *
 * Fonte em memória com `listarQuadros` (a da tabela `tarefas` tem; a do Zapp não):
 * o modo Quadro ganha o seletor, mostra as colunas do quadro à vista e só os
 * cartões dele; trocar de quadro troca colunas e cartões e vai para a URL.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';
import { registrarAdaptadorTarefas, type FonteDeTarefas, type LinhaTarefa } from '../../../adapter';
import type { ConfigQuadros } from '../../../hooks/tasks/colunasPorTime';
import { TasksModule } from '../TasksModule';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }));

const linha = (over: Partial<LinhaTarefa>): LinhaTarefa => ({
  id: 'x', title: 'x', description: null, status: 'todo', priority: 'medium', due_date: null, remind_at: null,
  notified_at: null, waiting_reason: null, position: 0, started_at: null, status_changed_at: '2026-12-13T00:00:00Z',
  completed_at: null, contact_id: null, created_by: 'ana', assigned_to: 'ana', created_at: '2026-12-13T00:00:00Z',
  updated_at: '2026-12-13T00:00:00Z', ...over,
});

const CONFIG: ConfigQuadros = {
  quadros: [
    { id: 'q-fat', sistema: 'finance', time_id: 'financeiro', nome: 'Faturamento', ativo: true, slug: 'faturamento', posicao: 2 },
    { id: 'q-pagar', sistema: 'finance', time_id: 'financeiro', nome: 'Contas a Pagar', ativo: true, slug: 'contas-a-pagar', posicao: 0, limite_por_pessoa: null },
    { id: 'q-receber', sistema: 'finance', time_id: 'financeiro', nome: 'Contas a Receber', ativo: true, slug: 'contas-a-receber', posicao: 1 },
  ],
  colunas: [
    { id: 'c-pagar-hoje', quadro_id: 'q-pagar', nome: 'Para pagar hoje', status: 'todo', posicao: 0, limite_cartoes: null, ativo: true },
    { id: 'c-pagando', quadro_id: 'q-pagar', nome: 'Pagando', status: 'doing', posicao: 1, limite_cartoes: 5, ativo: true },
    { id: 'c-cobrar', quadro_id: 'q-receber', nome: 'Cobrar', status: 'todo', posicao: 0, limite_cartoes: null, ativo: true },
    { id: 'c-cobrado', quadro_id: 'q-receber', nome: 'Cobrado', status: 'done', posicao: 1, limite_cartoes: null, ativo: true },
  ],
};

const LINHAS = [
  linha({ id: 't-pagar', title: 'Pagar Gráfica X', quadro_id: 'q-pagar', coluna_id: 'c-pagar-hoje' }),
  linha({ id: 't-receber', title: 'Cobrar ACME', quadro_id: 'q-receber', coluna_id: 'c-cobrar' }),
  linha({ id: 't-pessoal', title: 'Ligar para o banco', status: 'backlog' }),
];

function registrar(comQuadros: boolean) {
  const listarQuadros = vi.fn(async (): Promise<ConfigQuadros> => CONFIG);
  const fonte: FonteDeTarefas = {
    listar: vi.fn(async () => LINHAS),
    listarParaBadge: vi.fn(async () => []),
    inserir: vi.fn(async () => 'novo'),
    atualizar: vi.fn(async () => {}),
    atualizarContando: vi.fn(async () => 1),
    gravarPosicoes: vi.fn(async () => {}),
    assinarMudancas: vi.fn(() => () => {}),
    ...(comQuadros ? { listarQuadros } : {}),
  };
  registrarAdaptadorTarefas({ fonte, useUsuarioId: () => 'ana' });
}

function renderModulo() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <MemoryRouter>
      <TooltipProvider>
        <QueryClientProvider client={qc}>
          <TasksModule />
        </QueryClientProvider>
      </TooltipProvider>
    </MemoryRouter>,
  );
}

const colunasNaTela = () =>
  Array.from(document.querySelectorAll('[data-coluna-id]')).map((el) => el.getAttribute('data-coluna-id'));

beforeEach(() => {
  localStorage.setItem('tasks-mode', 'board');
  window.history.replaceState(null, '', '/tarefas');
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('A-03 — seletor de quadro no modo Quadro', () => {
  it('lista os 3 quadros do time na ordem e abre o 1º com as colunas e os cartões dele', async () => {
    registrar(true);
    renderModulo();
    const select = await screen.findByTestId('board-quadro-select');
    const opcoes = within(select).getAllByRole('option').map((o) => o.textContent);
    expect(opcoes).toEqual(['Contas a Pagar', 'Contas a Receber', 'Faturamento', 'Minhas tarefas sem quadro']);
    await waitFor(() => expect(colunasNaTela()).toEqual(['c-pagar-hoje', 'c-pagando']));
    expect(screen.getByText('Pagar Gráfica X')).toBeTruthy();
    expect(screen.queryByText('Cobrar ACME')).toBeNull();
    expect(screen.queryByText('Ligar para o banco')).toBeNull();
  });

  it('trocar de quadro troca colunas e cartões e grava ?quadro=<slug> na URL', async () => {
    registrar(true);
    renderModulo();
    const select = await screen.findByTestId('board-quadro-select');
    fireEvent.change(select, { target: { value: 'contas-a-receber' } });
    await waitFor(() => expect(colunasNaTela()).toEqual(['c-cobrar', 'c-cobrado']));
    expect(screen.getByText('Cobrar ACME')).toBeTruthy();
    expect(screen.queryByText('Pagar Gráfica X')).toBeNull();
    expect(new URLSearchParams(window.location.search).get('quadro')).toBe('contas-a-receber');
  });

  it('?quadro= na URL abre aquele quadro; "Minhas tarefas sem quadro" mostra as pessoais nas 5 colunas padrão', async () => {
    window.history.replaceState(null, '', '/tarefas?quadro=contas-a-receber');
    registrar(true);
    renderModulo();
    await waitFor(() => expect(colunasNaTela()).toEqual(['c-cobrar', 'c-cobrado']));
    fireEvent.change(screen.getByTestId('board-quadro-select'), { target: { value: 'pessoal' } });
    await waitFor(() => expect(colunasNaTela()).toEqual(['backlog', 'todo', 'doing', 'waiting', 'done']));
    expect(screen.getByText('Ligar para o banco')).toBeTruthy();
    expect(screen.queryByText('Cobrar ACME')).toBeNull();
  });

  it('fonte sem listarQuadros (Zapp): sem seletor, 5 colunas padrão e todos os cartões, como antes', async () => {
    registrar(false);
    renderModulo();
    await waitFor(() => expect(screen.getByText('Ligar para o banco')).toBeTruthy());
    expect(screen.queryByTestId('board-quadro-select')).toBeNull();
    expect(colunasNaTela()).toEqual(['backlog', 'todo', 'doing', 'waiting', 'done']);
    expect(screen.getByText('Pagar Gráfica X')).toBeTruthy();
  });
});
