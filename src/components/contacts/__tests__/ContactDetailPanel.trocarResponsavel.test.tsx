/**
 * CT-082 — "Trocar responsável" de UM contato, na ficha.
 *
 * Renderiza o painel REAL e prova: a ação só aparece com permissão e com o
 * callback; a troca grava `assigned_to` só no contato aberto pelo mesmo caminho
 * do lote; a recusa do banco (RLS 0 linhas ou gatilho 42501) vira aviso de
 * permissão sem anunciar sucesso; e a lista de atendentes tem carregando,
 * erro e vazio.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ContactDetailPanel } from '../ContactDetailPanel';

vi.mock('@/services/contact.service', () => ({
  ContactService: {
    fetchStats: vi.fn().mockResolvedValue({ totalMessages: 0 }),
    getLastMessageDates: vi.fn().mockResolvedValue({ data: [], error: null }),
  },
}));
vi.mock('../ContactActivityTimeline', () => ({ ContactActivityTimeline: () => <div /> }));
vi.mock('../ContactNotes', () => ({ ContactNotes: () => <div /> }));
vi.mock('../ContactCrmAttributesCard', () => ({
  ContactCrmAttributesCard: ({ contactId }: { contactId: string }) => (
    <div data-testid="crm-attrs" data-contact={contactId} />
  ),
}));
vi.mock('@/hooks/integrations/useCatalogSendHistory', () => ({
  useCatalogSendHistory: () => ({ rows: [], isLoading: false, error: null }),
}));
vi.mock('@/components/catalog/ExternalProductCatalog', () => ({
  ExternalProductCatalog: ({ trigger }: { trigger?: React.ReactNode }) => <div>{trigger}</div>,
}));
vi.mock('../ContactEngagementScore', () => ({ ContactEngagementScore: () => <div /> }));

const applyContactFieldUpdate = vi.fn();
vi.mock('@/services/contact-bulk.service', () => ({
  applyContactFieldUpdate: (...args: unknown[]) => applyContactFieldUpdate(...args),
}));

const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    success: (...a: unknown[]) => toastSuccess(...a),
    error: (...a: unknown[]) => toastError(...a),
  },
}));

const refetchAgentes = vi.fn();
let estadoAgentes: {
  agents: Array<{ id: string; name: string }>;
  isLoading: boolean;
  errors: { profiles: Error | null };
} = { agents: [], isLoading: false, errors: { profiles: null } };
vi.mock('@/hooks/crm/useAgents', () => ({
  useAgents: () => ({ ...estadoAgentes, refetch: refetchAgentes }),
}));

const CONTACT = {
  id: 'c1',
  name: 'Maria Silva',
  phone: '5541999990000',
  created_at: '2026-01-01T00:00:00Z',
};

function renderPanel(contact: Record<string, unknown> = CONTACT, comCallback = true) {
  const onResponsavelAlterado = comCallback ? vi.fn() : undefined;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ContactDetailPanel
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        contact={contact as any}
        onClose={vi.fn()}
        onOpenChat={vi.fn()}
        onEdit={vi.fn()}
        onResponsavelAlterado={onResponsavelAlterado}
      />
    </QueryClientProvider>,
  );
  return onResponsavelAlterado;
}

function abrirDialogo() {
  fireEvent.click(screen.getByRole('button', { name: /Trocar responsável/ }));
  return screen.getByRole('dialog', { name: 'Trocar responsável' });
}

describe('CT-082 — Trocar responsável na ficha do contato', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    estadoAgentes = {
      agents: [{ id: 'p-ana', name: 'Ana Vendas' }, { id: 'p-bia', name: 'Bia Suporte' }],
      isLoading: false,
      errors: { profiles: null },
    };
  });

  it('troca só o contato aberto, avisa o sucesso e chama onResponsavelAlterado', async () => {
    applyContactFieldUpdate.mockResolvedValue({ succeeded: ['c1'], refused: [], failed: [] });
    const onAlterado = renderPanel();
    const dialogo = abrirDialogo();

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Bia Suporte' }));

    await waitFor(() => expect(onAlterado).toHaveBeenCalledTimes(1));
    expect(applyContactFieldUpdate).toHaveBeenCalledWith(['c1'], { assigned_to: 'p-bia' });
    expect(toastSuccess).toHaveBeenCalledWith('Responsável alterado para Bia Suporte');
    expect(toastError).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Trocar responsável' })).not.toBeInTheDocument());
  });

  it('recusa por RLS (0 linhas) vira aviso de permissão, sem sucesso', async () => {
    applyContactFieldUpdate.mockResolvedValue({ succeeded: [], refused: ['c1'], failed: [] });
    const onAlterado = renderPanel();
    fireEvent.click(within(abrirDialogo()).getByRole('button', { name: 'Ana Vendas' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Sem permissão para atribuir este contato a Ana Vendas.'));
    expect(onAlterado).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
    // O diálogo fica aberto para escolher outro atendente.
    expect(screen.getByRole('dialog', { name: 'Trocar responsável' })).toBeInTheDocument();
  });

  it('recusa do gatilho anti-sequestro (42501) também vira aviso de permissão', async () => {
    applyContactFieldUpdate.mockResolvedValue({
      succeeded: [], refused: [], failed: [{ id: 'c1', error: { code: '42501', message: 'Sem permissao' } }],
    });
    const onAlterado = renderPanel();
    fireEvent.click(within(abrirDialogo()).getByRole('button', { name: 'Ana Vendas' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Sem permissão para atribuir este contato a Ana Vendas.'));
    expect(onAlterado).not.toHaveBeenCalled();
  });

  it('outro erro do banco vira erro genérico, sem sucesso', async () => {
    applyContactFieldUpdate.mockResolvedValue({
      succeeded: [], refused: [], failed: [{ id: 'c1', error: { code: '08006', message: 'conexão' } }],
    });
    const onAlterado = renderPanel();
    fireEvent.click(within(abrirDialogo()).getByRole('button', { name: 'Ana Vendas' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Erro ao trocar o responsável. Nada foi alterado.'));
    expect(onAlterado).not.toHaveBeenCalled();
  });

  it('sem permissão de edição (can_delete=false) a ação não aparece', () => {
    renderPanel({ ...CONTACT, can_delete: false });
    expect(screen.queryByRole('button', { name: /Trocar responsável/ })).not.toBeInTheDocument();
  });

  it('sem onResponsavelAlterado a ação não aparece', () => {
    renderPanel(CONTACT, false);
    expect(screen.queryByRole('button', { name: /Trocar responsável/ })).not.toBeInTheDocument();
  });

  it('lista de atendentes: carregando', () => {
    estadoAgentes = { agents: [], isLoading: true, errors: { profiles: null } };
    renderPanel();
    expect(within(abrirDialogo()).getByText('Carregando atendentes…')).toBeInTheDocument();
  });

  it('erro ao carregar atendentes mostra o motivo e tenta de novo', () => {
    estadoAgentes = { agents: [], isLoading: false, errors: { profiles: new Error('rede') } };
    renderPanel();
    const dialogo = abrirDialogo();
    expect(within(dialogo).getByText('Não foi possível carregar os atendentes.')).toBeInTheDocument();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Tentar de novo' }));
    expect(refetchAgentes).toHaveBeenCalled();
  });

  it('sem atendentes ativos mostra o vazio', () => {
    estadoAgentes = { agents: [], isLoading: false, errors: { profiles: null } };
    renderPanel();
    expect(within(abrirDialogo()).getByText('Nenhum atendente ativo para atribuir.')).toBeInTheDocument();
    expect(applyContactFieldUpdate).not.toHaveBeenCalled();
  });
});
