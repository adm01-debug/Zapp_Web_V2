/**
 * Prova de tela da seção "Campos personalizados" do painel do contato.
 *
 * O hook `useContactCustomFields` é o real; o único mock é o `ContactService`
 * (a rede), então upsert/delete e a checagem de "delete que afetou 0 linhas"
 * são os de produção.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { Accordion } from '@/components/ui/accordion';

const svc = vi.hoisted(() => ({
  fetchCustomFields: vi.fn(),
  upsertCustomField: vi.fn(),
  deleteCustomField: vi.fn(),
}));
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('@/services/contact.service', () => ({ ContactService: svc }));
vi.mock('@/lib/logger', () => ({ log: { error: vi.fn(), info: vi.fn(), warn: vi.fn(), debug: vi.fn() } }));
vi.mock('sonner', () => ({ toast: toastMock }));

import { ContactCustomFieldsSection } from '../ContactCustomFieldsSection';

const campo = (id: string, field_name: string, field_value: string | null) => ({
  id, contact_id: 'c1', field_name, field_value, field_type: 'text',
  created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z',
});

function renderAberta() {
  return render(
    <Accordion type="multiple" value={['campos']}>
      <ContactCustomFieldsSection contactId="c1" index={9} />
    </Accordion>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  svc.fetchCustomFields.mockResolvedValue({ data: [], error: null });
  svc.upsertCustomField.mockResolvedValue({ error: null });
  svc.deleteCustomField.mockResolvedValue({ data: [{ id: 'f1' }], error: null });
});

describe('ContactCustomFieldsSection', () => {
  it('seção fechada não lê o banco', () => {
    render(
      <Accordion type="multiple" value={[]}>
        <ContactCustomFieldsSection contactId="c1" index={9} />
      </Accordion>,
    );
    expect(screen.getByText('Campos personalizados')).toBeInTheDocument();
    expect(svc.fetchCustomFields).not.toHaveBeenCalled();
  });

  it('lista os campos do contato', async () => {
    svc.fetchCustomFields.mockResolvedValue({ data: [campo('f1', 'cargo', 'Diretor'), campo('f2', 'aniversario', '10/05')], error: null });
    renderAberta();
    const lista = await screen.findByTestId('campos-lista');
    expect(within(lista).getByText('cargo')).toBeInTheDocument();
    expect(within(lista).getByText('Diretor')).toBeInTheDocument();
    expect(within(lista).getByText('aniversario')).toBeInTheDocument();
    expect(svc.fetchCustomFields).toHaveBeenCalledWith('c1');
  });

  it('sem campos mostra o vazio', async () => {
    renderAberta();
    expect(await screen.findByTestId('sidebar-empty-campos-vazio')).toHaveTextContent('Nenhum campo personalizado');
  });

  it('falha de leitura mostra erro e "Tentar de novo" relê', async () => {
    svc.fetchCustomFields.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
    renderAberta();
    expect(await screen.findByTestId('campos-erro')).toBeInTheDocument();
    expect(screen.queryByText('Adicionar campo')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    expect(await screen.findByTestId('sidebar-empty-campos-vazio')).toBeInTheDocument();
    expect(svc.fetchCustomFields).toHaveBeenCalledTimes(2);
  });

  it('adicionar grava com nome sem espaços e tipo text', async () => {
    renderAberta();
    fireEvent.click(await screen.findByRole('button', { name: /Adicionar campo/ }));
    fireEvent.change(screen.getByLabelText('Nome do campo'), { target: { value: '  cargo ' } });
    fireEvent.change(screen.getByLabelText('Valor'), { target: { value: 'Diretor' } });
    svc.fetchCustomFields.mockResolvedValue({ data: [campo('f1', 'cargo', 'Diretor')], error: null });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(svc.upsertCustomField).toHaveBeenCalledWith({
      contact_id: 'c1', field_name: 'cargo', field_value: 'Diretor', field_type: 'text',
    }));
    expect(await screen.findByText('Diretor')).toBeInTheDocument();
    expect(toastMock.success).toHaveBeenCalledWith('Campo adicionado');
  });

  it('nome vazio ou com { } | não salva', async () => {
    renderAberta();
    fireEvent.click(await screen.findByRole('button', { name: /Adicionar campo/ }));
    const salvar = screen.getByRole('button', { name: 'Salvar' });
    expect(salvar).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Nome do campo'), { target: { value: 'a|b' } });
    expect(salvar).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('não pode ter');
  });

  it('nome reservado do Talk X avisa sem bloquear', async () => {
    renderAberta();
    fireEvent.click(await screen.findByRole('button', { name: /Adicionar campo/ }));
    fireEvent.change(screen.getByLabelText('Nome do campo'), { target: { value: 'Empresa' } });
    expect(screen.getByText(/já é uma variável do Talk X/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled();
  });

  it('erro ao salvar mostra toast e mantém o formulário', async () => {
    svc.upsertCustomField.mockResolvedValue({ error: { message: 'permission denied for table contact_custom_fields' } });
    renderAberta();
    fireEvent.click(await screen.findByRole('button', { name: /Adicionar campo/ }));
    fireEvent.change(screen.getByLabelText('Nome do campo'), { target: { value: 'cargo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith('permission denied for table contact_custom_fields'));
    expect(screen.getByTestId('campos-form')).toBeInTheDocument();
  });

  it('editar mantém o nome travado e grava o novo valor', async () => {
    svc.fetchCustomFields.mockResolvedValue({ data: [campo('f1', 'cargo', 'Diretor')], error: null });
    renderAberta();
    fireEvent.click(await screen.findByRole('button', { name: 'Editar cargo' }));
    const nome = screen.getByLabelText('Nome do campo');
    expect(nome).toHaveValue('cargo');
    expect(nome).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Valor'), { target: { value: 'CEO' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(svc.upsertCustomField).toHaveBeenCalledWith({
      contact_id: 'c1', field_name: 'cargo', field_value: 'CEO', field_type: 'text',
    }));
    expect(toastMock.success).toHaveBeenCalledWith('Campo atualizado');
  });

  it('remover pede confirmação e apaga', async () => {
    svc.fetchCustomFields.mockResolvedValue({ data: [campo('f1', 'cargo', 'Diretor')], error: null });
    renderAberta();
    fireEvent.click(await screen.findByRole('button', { name: 'Remover cargo' }));
    expect(svc.deleteCustomField).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Remover' }));
    await waitFor(() => expect(svc.deleteCustomField).toHaveBeenCalledWith('f1'));
    await waitFor(() => expect(screen.queryByText('Diretor')).not.toBeInTheDocument());
    expect(toastMock.success).toHaveBeenCalledWith('Campo removido');
  });

  it('delete que afeta 0 linhas (RLS) avisa e o campo continua na lista', async () => {
    svc.fetchCustomFields.mockResolvedValue({ data: [campo('f1', 'cargo', 'Diretor')], error: null });
    svc.deleteCustomField.mockResolvedValue({ data: [], error: null });
    renderAberta();
    fireEvent.click(await screen.findByRole('button', { name: 'Remover cargo' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remover' }));
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith(expect.stringContaining('Nada foi removido')));
    expect(screen.getByText('Diretor')).toBeInTheDocument();
  });
});
