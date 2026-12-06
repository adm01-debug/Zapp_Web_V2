// RES-limpeza — a tela de Relatórios tinha o gerenciador de relatórios agendados pronto
// (CRUD completo + "enviar agora") e nenhuma rota o montava: só existia o card do Dashboard.
// Aqui a aba é exercitada pela view real, com o hook de dados mockado.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const h = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  reports: [
    {
      id: 'r1',
      name: 'Resumo diário',
      description: null,
      report_type: 'summary',
      frequency: 'daily',
      format: 'pdf',
      recipients: ['chefe@promo.br'],
      is_active: true,
      last_sent_at: null,
      next_send_at: '2026-12-05T11:00:00.000Z',
      created_by: 'u1',
      created_at: '2026-12-01T00:00:00.000Z',
    },
  ],
}));

function chain(result: unknown) {
  const q: Record<string, unknown> = {};
  q.select = () => q;
  q.order = () => q;
  q.eq = () => q;
  q.update = () => q;
  q.delete = () => q;
  q.then = (res: (v: unknown) => void) => Promise.resolve(result).then(res);
  q.catch = (rej: (e: unknown) => void) => Promise.resolve(result).catch(rej);
  return q;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => chain({ data: [], error: null }),
    functions: { invoke: vi.fn(async () => ({ data: { success: true }, error: null })) },
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
  },
}));

vi.mock('@/hooks/chat/useScheduledReports', () => ({
  REPORT_TYPES: [{ value: 'summary', label: 'Resumo' }],
  FREQUENCIES: [{ value: 'daily', label: 'Diário' }],
  FORMATS: [{ value: 'pdf', label: 'PDF' }],
  useScheduledReports: () => ({
    reports: h.reports,
    loading: false,
    editingReport: {},
    setEditingReport: vi.fn(),
    isDialogOpen: false,
    setIsDialogOpen: vi.fn(),
    openCreateDialog: vi.fn(),
    openEditDialog: vi.fn(),
    recipientInput: '',
    setRecipientInput: vi.fn(),
    addRecipient: vi.fn(),
    removeRecipient: vi.fn(),
    createReport: h.create,
    updateReport: h.update,
    handleDelete: h.remove,
    toggleActive: vi.fn(),
    handleSendNow: vi.fn(),
  }),
}));

vi.mock('@/hooks/crm/useAgents', () => ({ useAgents: () => ({ agents: [] }) }));
vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

import { AdvancedReportsView } from '../AdvancedReportsView';

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe('Relatórios → aba Agendados (RES-limpeza)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('a aba existe na tela de Relatórios e mostra os relatórios agendados do usuário', async () => {
    render(<AdvancedReportsView />, { wrapper: wrapper() });
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Agendados/i }));

    await waitFor(() => expect(screen.getByText('Resumo diário')).toBeInTheDocument());
    expect(screen.getByText('chefe@promo.br')).toBeInTheDocument();
  });

  it('a aba antiga continua funcionando (não é uma troca, é uma aba a mais)', () => {
    render(<AdvancedReportsView />, { wrapper: wrapper() });
    expect(screen.getByRole('tab', { name: /Mensagens/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Agendados/i })).toBeInTheDocument();
  });
});
