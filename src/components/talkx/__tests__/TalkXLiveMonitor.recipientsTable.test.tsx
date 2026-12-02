import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * X150 — a aba Destinatários do Monitor usa a MESMA tabela da campanha em andamento
 * (`TalkXRecipientsTable`): busca por nome/telefone, filtro de status, "Carregar mais"
 * e ações por linha. A paginação continua aberta pelo Monitor (canal ao vivo e
 * "Atualizar"), e a tabela não abre uma segunda (hook interno com campaignId null).
 *
 * Vermelho antes: o Monitor não tinha busca nem "Carregar mais", e a ação de linha
 * invalidava `['talkx-recipients-monitor', …]` — chave que nenhuma consulta usa —, então
 * a lista só mudava no próximo poll.
 */

beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});

const h = vi.hoisted(() => ({
  hookArgs: [] as Array<{ campaignId: string | null; status?: string | null; search?: string | null }>,
  loadMore: vi.fn(),
  hasMore: true,
}));

vi.mock('@/integrations/supabase/client', () => {
  const CAMPAIGN = {
    id: 'camp-1', name: 'Campanha X150', status: 'sending', message_template: 'msg',
    total_recipients: 100, sent_count: 10, delivered_count: 8, replied_count: 1, failed_count: 1,
    outcome_unknown_count: 0, started_at: null, completed_at: null, whatsapp_connection_id: null,
    created_at: '2026-10-05T10:00:00.000Z',
  };
  const resolveChain = (table: string) => (table === 'talkx_campaigns' ? { data: CAMPAIGN, error: null } : { data: [], error: null });
  const makeChain = (table: string) => {
    const chain: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order', 'limit']) chain[m] = () => chain;
    chain.single = () => Promise.resolve(resolveChain(table));
    chain.then = (resolve: (value: unknown) => void) => resolve(resolveChain(table));
    return chain;
  };
  return {
    supabase: {
      from: (table: string) => makeChain(table),
      channel: () => { const ch: Record<string, unknown> = {}; ch.on = () => ch; ch.subscribe = () => ch; return ch; },
      removeChannel: () => {},
    },
  };
});

vi.mock('@/hooks/integrations/useTalkX', () => ({
  useTalkX: () => ({ startCampaign: vi.fn(), pauseCampaign: vi.fn(), cancelCampaign: vi.fn() }),
}));
vi.mock('@/hooks/integrations/useTalkXEvents', () => ({
  useTalkXEvents: () => ({ events: [], isLoading: false, isError: false, error: null, refetch: vi.fn(), logEvent: vi.fn() }),
}));
vi.mock('@/hooks/integrations/useTalkXConnectionStatus', () => ({
  useTalkXConnectionStatus: () => ({ status: null, label: null, loading: false }),
}));
vi.mock('@/hooks/integrations/useTalkXMonitor', () => ({
  useTalkXMonitor: () => ({ rateByMinute: [], isLoading: false, isError: false, refetch: vi.fn() }),
}));

vi.mock('@/hooks/integrations/useTalkXRecipientsPage', () => ({
  useTalkXRecipientsPage: (args: { campaignId: string | null; status?: string | null; search?: string | null }) => {
    h.hookArgs.push(args);
    return {
      rows: args.campaignId ? [{
        id: 'r1', campaign_id: 'camp-1', contact_id: 'ct-1', status: 'failed', sent_at: null, delivered_at: null,
        error_message: 'Número sem WhatsApp', personalized_message: 'Olá Ana', manual_retry_count: 0,
        contacts: { name: 'Ana Souza', phone: '+5511999990001', avatar_url: null },
      }] : [],
      kpis: { total: 1, sent: 0, delivered: 0, failed: 1, pending: 0, outcome_unknown: 0 },
      total: args.campaignId ? 120 : 0,
      hasMore: args.campaignId ? h.hasMore : false,
      isLoading: false,
      isFetching: false,
      isFetchingMore: false,
      isError: false,
      error: null,
      loadMore: h.loadMore,
      refetch: vi.fn(),
    };
  },
}));

// A ação de linha real abre diálogos e RPCs (coberta em TalkXRecipientRowActions.test);
// aqui só interessa o que o Monitor faz quando ela termina.
vi.mock('../tracking/TalkXRecipientRowActions', () => ({
  TalkXRecipientRowActions: ({ recipient, onActionDone }: { recipient: { id: string }; onActionDone?: () => void }) => (
    <button type="button" onClick={() => onActionDone?.()}>{`Ação ${recipient.id}`}</button>
  ),
}));

import { TalkXLiveMonitor } from '../TalkXLiveMonitor';

function renderMonitor() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(qc, 'invalidateQueries');
  render(
    <QueryClientProvider client={qc}>
      <TalkXLiveMonitor campaignId="camp-1" onBack={() => {}} />
    </QueryClientProvider>,
  );
  return { invalidate };
}

async function abrirDestinatarios() {
  await waitFor(() => expect(screen.getByText('Campanha X150')).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: 'Destinatários' }));
  await screen.findByText('Ana Souza');
}

const monitorArgs = () => h.hookArgs.filter((a) => a.campaignId === 'camp-1');
const lastMonitorArg = () => { const args = monitorArgs(); return args[args.length - 1]; };

beforeEach(() => {
  h.hookArgs = [];
  h.loadMore = vi.fn();
  h.hasMore = true;
});

describe('X150 — tabela unificada de destinatários no Monitor', () => {
  it('mostra a linha com mensagem e erro, sem abrir uma segunda paginação', async () => {
    renderMonitor();
    await abrirDestinatarios();
    expect(screen.getByText('Olá Ana')).toBeTruthy();
    expect(screen.getByText('Número sem WhatsApp')).toBeTruthy();
    expect(screen.getByText('120 destinatários')).toBeTruthy();
    // a tabela chama o hook desligado: só o Monitor busca a campanha
    expect(h.hookArgs.some((a) => a.campaignId === null)).toBe(true);
    expect(h.hookArgs.every((a) => a.campaignId === 'camp-1' || a.campaignId === null)).toBe(true);
  });

  it('a busca vai à RPC paginada do Monitor', async () => {
    renderMonitor();
    await abrirDestinatarios();
    fireEvent.change(screen.getByRole('textbox', { name: 'Buscar destinatário por nome ou telefone' }), { target: { value: 'Ana' } });
    await waitFor(() => expect(lastMonitorArg()?.search).toBe('Ana'));
  });

  it('o filtro de status mantém o nome acessível "Filtrar status" e recorta a lista', async () => {
    renderMonitor();
    await abrirDestinatarios();
    const combo = screen.getByRole('combobox', { name: 'Filtrar status' });
    fireEvent.pointerDown(combo, { button: 0, ctrlKey: false, pointerType: 'mouse' });
    fireEvent.click(await screen.findByRole('option', { name: /falha/i }));
    await waitFor(() => expect(lastMonitorArg()?.status).toBe('failed'));
  });

  it('"Carregar mais" pede a próxima página', async () => {
    renderMonitor();
    await abrirDestinatarios();
    fireEvent.click(screen.getByRole('button', { name: 'Carregar mais' }));
    expect(h.loadMore).toHaveBeenCalledTimes(1);
  });

  it('sem próxima página não há "Carregar mais"', async () => {
    h.hasMore = false;
    renderMonitor();
    await abrirDestinatarios();
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).toBeNull();
  });

  it('ação de linha concluída invalida a chave que a lista usa', async () => {
    const { invalidate } = renderMonitor();
    await abrirDestinatarios();
    fireEvent.click(screen.getByRole('button', { name: 'Ação r1' }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['talkx-recipients-page', 'camp-1'] });
    expect(invalidate).not.toHaveBeenCalledWith(expect.objectContaining({ queryKey: expect.arrayContaining(['talkx-recipients-monitor']) }));
  });
});
