/**
 * Plano 200, A-04 — perda com motivo obrigatório.
 *
 * Fonte em memória com `motivosCancelamento` e `listarCanceladas` (a da tabela
 * `tarefas` tem; a do Zapp não): "Cancelar" abre a lista fechada do quadro, o
 * motivo vai no patch e a coluna "Perdido / Cancelado" mostra o motivo no cartão.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';
import { registrarAdaptadorTarefas, type FonteDeTarefas, type LinhaTarefa, type PatchTarefa } from '../../../adapter';
import { TasksModule } from '../TasksModule';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }));
vi.mock('../../../lib/undoToast', () => ({ undoToast: vi.fn() }));

const linha = (over: Partial<LinhaTarefa>): LinhaTarefa => ({
  id: 'x', title: 'x', description: null, status: 'todo', priority: 'medium', due_date: null, remind_at: null,
  notified_at: null, waiting_reason: null, position: 0, started_at: null, status_changed_at: '2026-12-13T00:00:00Z',
  completed_at: null, contact_id: null, created_by: 'ana', assigned_to: 'ana', created_at: '2026-12-13T00:00:00Z',
  updated_at: '2026-12-13T00:00:00Z', ...over,
});

let atualizar: ReturnType<typeof vi.fn<(id: string, patch: PatchTarefa) => Promise<void>>>;
let motivos: ReturnType<typeof vi.fn<(quadroId: string | null) => Promise<string[]>>>;

function registrar(comMotivos: boolean) {
  atualizar = vi.fn(async () => {});
  motivos = vi.fn(async () => ['Valor', 'Prazo', 'Atendimento', 'Desistiu']);
  const fonte: FonteDeTarefas = {
    listar: vi.fn(async () => [linha({ id: 't1', title: 'Orçar brindes ACME' })]),
    listarParaBadge: vi.fn(async () => []),
    inserir: vi.fn(async () => 'novo'),
    atualizar,
    atualizarContando: vi.fn(async () => 1),
    gravarPosicoes: vi.fn(async () => {}),
    assinarMudancas: vi.fn(() => () => {}),
    ...(comMotivos ? {
      motivosCancelamento: motivos,
      listarCanceladas: vi.fn(async () => [
        linha({ id: 'p1', title: 'Kit Sicoob', status: 'cancelled', completed_at: '2026-12-10T00:00:00Z', motivo_cancelamento: 'Valor' }),
      ]),
    } : {}),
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

async function cancelarPeloTeclado(titulo: string) {
  const card = (await screen.findByText(titulo)).closest('[data-testid="work-item-card"]') as HTMLElement;
  fireEvent.keyDown(card, { key: 'Delete' });
}

beforeEach(() => {
  localStorage.setItem('tasks-mode', 'board');
  window.history.replaceState(null, '', '/tarefas');
});
afterEach(() => { cleanup(); localStorage.clear(); });

describe('A-04 — cancelar pede o motivo da lista fechada', () => {
  it('abre a lista; sem escolher não cancela; escolhido, o motivo vai no patch', async () => {
    registrar(true);
    renderModulo();
    await cancelarPeloTeclado('Orçar brindes ACME');
    const dialogo = await screen.findByTestId('cancelar-tarefa-dialog');
    const opcoes = await within(dialogo).findAllByTestId('cancelar-motivo');
    expect(opcoes.map((o) => (o as HTMLInputElement).value)).toEqual(['Valor', 'Prazo', 'Atendimento', 'Desistiu']);
    expect(motivos).toHaveBeenCalledWith(null);
    const confirmar = within(dialogo).getByTestId('cancelar-confirmar') as HTMLButtonElement;
    expect(confirmar.disabled).toBe(true);
    expect(atualizar).not.toHaveBeenCalled();
    fireEvent.click(opcoes[1]);
    expect(confirmar.disabled).toBe(false);
    fireEvent.click(confirmar);
    await waitFor(() => expect(atualizar).toHaveBeenCalledTimes(1));
    expect(atualizar.mock.calls[0][0]).toBe('t1');
    expect(atualizar.mock.calls[0][1]).toMatchObject({ status: 'cancelled', motivo_cancelamento: 'Prazo' });
  });

  it('"Voltar" fecha sem cancelar', async () => {
    registrar(true);
    renderModulo();
    await cancelarPeloTeclado('Orçar brindes ACME');
    fireEvent.click(await screen.findByText('Voltar'));
    await waitFor(() => expect(screen.queryByTestId('cancelar-tarefa-dialog')).toBeNull());
    expect(atualizar).not.toHaveBeenCalled();
  });

  it('coluna "Perdido / Cancelado" recolhida mostra os últimos 30 dias com o motivo', async () => {
    registrar(true);
    renderModulo();
    const toggle = await screen.findByTestId('board-perdidos-toggle');
    await waitFor(() => expect(toggle.textContent).toContain('(1)'));
    expect(screen.queryByText('Kit Sicoob')).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByText('Kit Sicoob')).toBeTruthy();
    expect(screen.getByTestId('board-perdido-motivo').textContent).toBe('Valor');
  });

  it('fonte sem motivos (Zapp): cancela direto, sem diálogo nem coluna de perdidos, e sem a chave nova no patch', async () => {
    registrar(false);
    renderModulo();
    await cancelarPeloTeclado('Orçar brindes ACME');
    await waitFor(() => expect(atualizar).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('cancelar-tarefa-dialog')).toBeNull();
    expect(screen.queryByTestId('board-perdidos')).toBeNull();
    expect('motivo_cancelamento' in atualizar.mock.calls[0][1]).toBe(false);
  });
});
