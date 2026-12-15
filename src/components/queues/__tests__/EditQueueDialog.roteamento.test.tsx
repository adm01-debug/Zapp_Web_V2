/**
 * DIST-CFG / PAR-077 — o roteador por fila (queue_pick_agent: distribuição,
 * sticky, limite por atendente, transbordo e pausa) só era configurável por SQL.
 * Aqui o EditQueueDialog e o CreateQueueDialog REAIS gravam esses campos.
 */
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { EditQueueDialog, type EditableQueue } from '@/components/queues/EditQueueDialog';
import { CreateQueueDialog } from '@/components/queues/CreateQueueDialog';

// jsdom não implementa captura de ponteiro nem scrollIntoView, usados pelo Radix Select.
beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  Element.prototype.scrollIntoView = () => {};
});

const BASE: EditableQueue = {
  id: 'q1', name: 'Suporte', description: null, color: '#3B82F6', max_wait_time_minutes: 30,
};
const FILAS = [
  { id: 'q1', name: 'Suporte' },
  { id: 'q2', name: 'Comercial' },
  { id: 'q3', name: 'Financeiro' },
];

function renderEdit(queue: EditableQueue, availableQueues: typeof FILAS | null | undefined = FILAS) {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  render(
    <EditQueueDialog open onOpenChange={() => {}} queue={queue} onSubmit={onSubmit} availableQueues={availableQueues} />
  );
  return onSubmit;
}

function escolher(label: string, opcao: string) {
  fireEvent.pointerDown(screen.getByLabelText(label), { button: 0, ctrlKey: false, pointerType: 'mouse' });
  fireEvent.click(screen.getByRole('option', { name: opcao }));
}

function salvar() {
  fireEvent.click(screen.getByRole('button', { name: 'Salvar Alterações' }));
}

describe('EditQueueDialog — roteamento da fila', () => {
  it('envia os 5 campos de roteamento alterados', async () => {
    const onSubmit = renderEdit(BASE);

    escolher('Método de distribuição', 'Rodízio (round-robin)');
    fireEvent.click(screen.getByLabelText('Manter o último atendente do contato'));
    fireEvent.change(screen.getByLabelText('Limite de conversas por atendente'), { target: { value: '5' } });
    escolher('Fila de transbordo', 'Comercial');
    fireEvent.click(screen.getByLabelText('Pausar distribuição automática'));
    salvar();

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith('q1', expect.objectContaining({
        distribution: 'round_robin',
        sticky_enabled: true,
        max_per_agent: 5,
        overflow_queue_id: 'q2',
        paused: true,
      }))
    );
  });

  it('fila sem os campos novos usa os padrões e não regrava roteamento que não mudou', async () => {
    const onSubmit = renderEdit(BASE);

    expect(screen.getByLabelText('Método de distribuição')).toHaveTextContent('Menos ocupado (padrão)');
    expect(screen.getByLabelText('Limite de conversas por atendente')).toHaveValue(null);
    salvar();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const [, updates] = onSubmit.mock.calls[0];
    for (const campo of ['distribution', 'sticky_enabled', 'max_per_agent', 'overflow_queue_id', 'paused']) {
      expect(updates).not.toHaveProperty(campo);
    }
  });

  it('limite vazio vira null e "Nenhuma" limpa o transbordo', async () => {
    const onSubmit = renderEdit({ ...BASE, max_per_agent: 3, overflow_queue_id: 'q2', distribution: 'skill' });

    expect(screen.getByLabelText('Limite de conversas por atendente')).toHaveValue(3);
    expect(screen.getByLabelText('Fila de transbordo')).toHaveTextContent('Comercial');
    fireEvent.change(screen.getByLabelText('Limite de conversas por atendente'), { target: { value: '' } });
    escolher('Fila de transbordo', 'Nenhuma');
    salvar();

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith('q1', expect.objectContaining({ max_per_agent: null, overflow_queue_id: null }))
    );
    expect(onSubmit.mock.calls[0][1]).not.toHaveProperty('distribution');
  });

  it('limite 0 não submete e mostra o erro', () => {
    const onSubmit = renderEdit(BASE);

    fireEvent.change(screen.getByLabelText('Limite de conversas por atendente'), { target: { value: '0' } });
    expect(screen.getByText('Use um número inteiro a partir de 1, ou deixe vazio.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar Alterações' })).toBeDisabled();
    fireEvent.submit(screen.getByLabelText('Nome').closest('form') as HTMLFormElement);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('a própria fila não aparece como opção de transbordo', () => {
    renderEdit(BASE);

    fireEvent.pointerDown(screen.getByLabelText('Fila de transbordo'), { button: 0, ctrlKey: false, pointerType: 'mouse' });
    const lista = screen.getByRole('listbox');
    expect(within(lista).getByRole('option', { name: 'Comercial' })).toBeInTheDocument();
    expect(within(lista).getByRole('option', { name: 'Financeiro' })).toBeInTheDocument();
    expect(within(lista).queryByRole('option', { name: 'Suporte' })).not.toBeInTheDocument();
  });

  it('pausa alterna de volta: desligar a pausa de uma fila pausada envia paused=false', async () => {
    const onSubmit = renderEdit({ ...BASE, paused: true });

    expect(screen.getByLabelText('Pausar distribuição automática')).toBeChecked();
    fireEvent.click(screen.getByLabelText('Pausar distribuição automática'));
    salvar();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('q1', expect.objectContaining({ paused: false })));
  });

  it('falha ao carregar as filas bloqueia o transbordo e avisa, mantendo o valor atual', async () => {
    const onSubmit = renderEdit({ ...BASE, overflow_queue_id: 'q2' }, null);

    expect(screen.getByLabelText('Fila de transbordo')).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar as filas');
    salvar();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][1]).not.toHaveProperty('overflow_queue_id');
  });

  it('enquanto as filas carregam, mostra "Carregando filas..."', () => {
    render(<EditQueueDialog open onOpenChange={() => {}} queue={BASE} onSubmit={vi.fn()} />);
    expect(screen.getByText('Carregando filas...')).toBeInTheDocument();
    expect(screen.getByLabelText('Fila de transbordo')).toBeDisabled();
  });
});

describe('CreateQueueDialog — método de distribuição', () => {
  it('envia a distribuição escolhida (padrão menos ocupado)', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<CreateQueueDialog open onOpenChange={() => {}} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Pós-venda' } });
    expect(screen.getByLabelText('Método de distribuição')).toHaveTextContent('Menos ocupado (padrão)');
    escolher('Método de distribuição', 'Por habilidade');
    expect(screen.getByText(/Sem habilidades cadastradas na fila, funciona como "menos ocupado"/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Criar Fila' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Pós-venda', distribution: 'skill' }))
    );
  });
});
