/**
 * IA-094 — promessa salva → rascunho de tarefa.
 *
 * O que fica provado: o insert leva `client_task_id` DETERMINÍSTICO da promessa
 * (mesma chave em toda montagem, independente do título editado), e o segundo
 * envio que bate no índice único (23505) vira "já existe" — sem toast de
 * erro e sem segunda tarefa.
 */
import {
  supabaseMock as h,
  makeQueryClient,
  resetSupabaseMock,
  setWriteResult,
} from '@/test/mocks/tarefas';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { PromessaTarefaRascunho } from '../PromessaTarefaRascunho';
import { promiseTaskKey } from '@/lib/tasks/promiseTaskKey';
import { TAREFA_CRIADA_TOAST_ID } from '@/hooks/tasks/useMyWorkItems';

function montar(onClose = vi.fn()) {
  const qc = makeQueryClient();
  render(
    <QueryClientProvider client={qc}>
      <PromessaTarefaRascunho contactId="c1" promessa="Enviar amostra até sexta" onClose={onClose} />
    </QueryClientProvider>,
  );
  return onClose;
}

describe('PromessaTarefaRascunho (IA-094)', () => {
  beforeEach(resetSupabaseMock);

  it('cria a tarefa com o texto da promessa e a chave determinística', async () => {
    setWriteResult({ data: { id: 't1' }, error: null });
    const onClose = montar();

    expect(screen.getByLabelText('Título da tarefa')).toHaveValue('Enviar amostra até sexta');
    fireEvent.click(screen.getByRole('button', { name: 'Criar' }));

    await waitFor(() => expect(h.insert).toHaveBeenCalledTimes(1));
    const chave = await promiseTaskKey('c1', 'Enviar amostra até sexta');
    expect(chave).not.toBeNull();
    expect(h.insert.mock.calls[0][0]).toMatchObject({
      title: 'Enviar amostra até sexta',
      contact_id: 'c1',
      client_task_id: chave,
      due_date: null,
    });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('título editado não muda a chave: ela é da promessa', async () => {
    setWriteResult({ data: { id: 't1' }, error: null });
    montar();

    fireEvent.change(screen.getByLabelText('Título da tarefa'), { target: { value: 'Separar amostra' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar' }));

    await waitFor(() => expect(h.insert).toHaveBeenCalledTimes(1));
    expect(h.insert.mock.calls[0][0]).toMatchObject({
      title: 'Separar amostra',
      client_task_id: await promiseTaskKey('c1', 'Enviar amostra até sexta'),
    });
  });

  it('segundo envio da mesma promessa (23505) avisa que já existe, sem erro', async () => {
    setWriteResult({ data: null, error: { code: '23505', message: 'duplicate key' } });
    const onClose = montar();

    fireEvent.click(screen.getByRole('button', { name: 'Criar' }));

    await waitFor(() =>
      expect(h.toast.info).toHaveBeenCalledWith('Já existe uma tarefa desta promessa (pode ter sido cancelada)', { id: TAREFA_CRIADA_TOAST_ID }),
    );
    expect(h.toast.error).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('erro de verdade mantém o rascunho aberto (o hook já avisou)', async () => {
    setWriteResult({ data: null, error: { code: '42501', message: 'RLS' } });
    const onClose = montar();

    fireEvent.click(screen.getByRole('button', { name: 'Criar' }));

    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith('Erro ao criar tarefa'));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Criar' })).toBeEnabled();
  });
});
