import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TalkXCrm360UniversePreview } from '../TalkXCrm360UniversePreview';
import { maskPhone } from '@/hooks/integrations/useTalkXCrm360Universe';

const h = vi.hoisted(() => ({ rpc: vi.fn(), inFn: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (...a: unknown[]) => h.rpc(...a),
    from: () => ({ select: () => ({ in: (...a: unknown[]) => h.inFn(...a) }) }),
  },
}));

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return React.createElement(QueryClientProvider, { client: qc }, children);
}

const row = (id: string, name: string) => ({ id, name, phone: '5511999990000', company: 'Acme' });
const abrir = () => fireEvent.click(screen.getByRole('button', { name: /Ver contatos do CRM 360°/ }));

describe('TalkXCrm360UniversePreview', () => {
  beforeEach(() => {
    h.rpc.mockReset();
    h.inFn.mockReset();
  });

  it('não renderiza com outra origem nem sem universo', () => {
    const { container, rerender } = render(<TalkXCrm360UniversePreview audienceSource="contacts" total={10} />, { wrapper });
    expect(container).toBeEmptyDOMElement();
    rerender(<TalkXCrm360UniversePreview audienceSource="crm360" total={0} />);
    expect(container).toBeEmptyDOMElement();
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it('fechado não consulta; aberto mostra loading e depois a lista com telefone mascarado', async () => {
    h.rpc.mockResolvedValue({ data: { ids: ['a'], has_more: false, next_after: null }, error: null });
    h.inFn.mockResolvedValue({ data: [row('a', 'Maria')], error: null });
    render(<TalkXCrm360UniversePreview audienceSource="crm360" total={1} />, { wrapper });
    expect(h.rpc).not.toHaveBeenCalled();

    abrir();
    expect(document.querySelector('[data-talkx-query="loading"]')).not.toBeNull();
    expect(await screen.findByText('Maria')).toBeTruthy();
    expect(screen.getByText('5511•••••0000')).toBeTruthy();
    expect(screen.queryByText('5511999990000')).toBeNull();
    expect(screen.getByText('Acme')).toBeTruthy();
    expect(screen.getByText(/o total elegível é calculado ao congelar o público/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).toBeNull();
  });

  it('vazio: mostra a mensagem específica', async () => {
    h.rpc.mockResolvedValue({ data: { ids: [], has_more: false, next_after: null }, error: null });
    render(<TalkXCrm360UniversePreview audienceSource="crm360" total={3} />, { wrapper });
    abrir();
    expect(await screen.findByText('Nenhum contato vinculado elegível')).toBeTruthy();
  });

  it('erro: mostra falha com retry que refaz a consulta', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    render(<TalkXCrm360UniversePreview audienceSource="crm360" total={3} />, { wrapper });
    abrir();
    expect(await screen.findByText(/Não foi possível carregar o universo CRM 360°/)).toBeTruthy();

    const chamadasComErro = h.rpc.mock.calls.length;
    h.rpc.mockResolvedValue({ data: { ids: ['a'], has_more: false, next_after: null }, error: null });
    h.inFn.mockResolvedValue({ data: [row('a', 'Maria')], error: null });
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/ }));
    expect(await screen.findByText('Maria')).toBeTruthy();
    expect(h.rpc.mock.calls.length).toBeGreaterThan(chamadasComErro);
  });

  it('42501: mensagem de permissão específica, sem tentar novamente', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'forbidden', code: '42501' } });
    render(<TalkXCrm360UniversePreview audienceSource="crm360" total={3} />, { wrapper });
    abrir();
    expect(await screen.findByText('Apenas admin e supervisor veem o universo CRM 360°')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Tentar novamente/ })).toBeNull();
  });

  it('carregar mais: busca a próxima página com p_after e acrescenta à lista', async () => {
    h.rpc
      .mockResolvedValueOnce({ data: { ids: ['a'], has_more: true, next_after: 'a' }, error: null })
      .mockResolvedValueOnce({ data: { ids: ['b'], has_more: false, next_after: null }, error: null });
    h.inFn
      .mockResolvedValueOnce({ data: [row('a', 'Maria')], error: null })
      .mockResolvedValueOnce({ data: [row('b', 'João')], error: null });
    render(<TalkXCrm360UniversePreview audienceSource="crm360" total={2} />, { wrapper });
    abrir();
    await screen.findByText('Maria');

    fireEvent.click(screen.getByRole('button', { name: 'Carregar mais' }));
    expect(await screen.findByText('João')).toBeTruthy();
    expect(screen.getByText('Maria')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Carregar mais' })).toBeNull());
    expect(h.rpc).toHaveBeenLastCalledWith('talkx_crm360_contact_ids', { p_limit: 25, p_after: 'a' });
  });
});

describe('maskPhone', () => {
  it('mascara o miolo e trata vazio', () => {
    expect(maskPhone('+55 (11) 99999-0000')).toBe('5511•••••0000');
    expect(maskPhone(null)).toBe('—');
    expect(maskPhone('123')).toBe('—');
  });
});
