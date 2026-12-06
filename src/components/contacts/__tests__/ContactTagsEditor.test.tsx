/**
 * Tags do contato — a ficha agora ESCREVE, não só desenha.
 *
 * Antes: `ContactDetailPanel` mapeava `contact.tags` em selos; não havia campo para incluir
 * nem botão para remover, e o bloco só existia quando já havia tag (sem caminho para a
 * primeira). As RPCs `add_contact_tag`/`remove_contact_tag` existiam no banco e nenhuma tela
 * chamava.
 *
 * Aqui o alvo é o contrato com o banco: quais RPCs são chamadas, com quais argumentos, e que
 * a lista exibida passa a ser o array devolvido pela RPC (não um palpite otimista).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

const mockRpc = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
}));

vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

import { ContactTagsEditor } from '../ContactTagsEditor';

/** Digita no campo "Nova tag" e clica em Adicionar. */
function incluir(texto: string) {
  fireEvent.change(screen.getByLabelText('Nova tag'), { target: { value: texto } });
  fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
}

describe('ContactTagsEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc.mockResolvedValue({ data: [], error: null });
  });

  it('incluir chama add_contact_tag e passa a exibir o array devolvido pelo banco', async () => {
    mockRpc.mockResolvedValue({ data: ['vip', 'novo'], error: null });

    render(<ContactTagsEditor contactId="c1" tags={['vip']} />);
    expect(screen.getByText('vip')).toBeTruthy();

    incluir('novo');

    expect(mockRpc).toHaveBeenCalledWith('add_contact_tag', { p_contact_id: 'c1', p_tag: 'novo' });
    await waitFor(() => expect(screen.getByText('novo')).toBeTruthy());
  });

  it('remover chama remove_contact_tag com a tag do selo', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });

    render(<ContactTagsEditor contactId="c1" tags={['vip']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remover tag vip' }));

    expect(mockRpc).toHaveBeenCalledWith('remove_contact_tag', { p_contact_id: 'c1', p_tag: 'vip' });
    await waitFor(() => expect(screen.getByText('Nenhuma tag neste contato.')).toBeTruthy());
  });

  it('tag vazia não chega ao banco', async () => {
    render(<ContactTagsEditor contactId="c1" tags={[]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));

    expect(mockRpc).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Digite uma tag.'));
  });

  it('42501 do banco vira recado de permissão e a lista não muda', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied' } });

    render(<ContactTagsEditor contactId="c1" tags={['vip']} />);
    incluir('novo');

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'Você não tem permissão para editar as tags deste contato.',
      ),
    );
    expect(screen.getByText('vip')).toBeTruthy();
    expect(screen.queryByText('novo')).toBeNull();
  });

  it('trocar de contato reinicia a lista pelas tags da nova linha', async () => {
    mockRpc.mockResolvedValue({ data: ['vip', 'novo'], error: null });

    const { rerender } = render(<ContactTagsEditor contactId="c1" tags={['vip']} />);
    incluir('novo');
    await waitFor(() => expect(screen.getByText('novo')).toBeTruthy());

    rerender(<ContactTagsEditor contactId="c2" tags={['outra']} />);

    expect(screen.getByText('outra')).toBeTruthy();
    expect(screen.queryByText('novo')).toBeNull();
    expect(screen.queryByText('vip')).toBeNull();
  });

  it('sem permissão de edicção o bloco fica só de leitura', () => {
    render(<ContactTagsEditor contactId="c1" tags={['vip']} podeEditar={false} />);

    expect(screen.getByText('vip')).toBeTruthy();
    expect(screen.queryByLabelText('Nova tag')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remover tag vip' })).toBeNull();
  });
});
