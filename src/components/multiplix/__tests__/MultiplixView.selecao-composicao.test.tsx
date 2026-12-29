/**
 * TL-027 (inventario F46) — a selecao da busca vira o publico da composicao:
 * o front manda a INTENCAO (os company_ids marcados) e a edge
 * (`multiplix-dispatch`, `draft.create`) re-resolve sob o escopo do JWT. Este
 * teste renderiza `MultiplixView` real e mocka so a rede e o virtualizador.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const authGetSession = vi.fn();
const functionsInvoke = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getSession: (...args: unknown[]) => authGetSession(...args) },
    functions: { invoke: (...args: unknown[]) => functionsInvoke(...args) },
    channel: () => ({ on: () => ({ on: () => ({ subscribe: () => ({}) }) }) }),
    removeChannel: () => {},
  },
}));

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: { count: number; estimateSize: (i: number) => number }) => {
    const size = options.estimateSize(0);
    const visible = Math.min(options.count, 25);
    return {
      getTotalSize: () => options.count * size,
      getVirtualItems: () =>
        Array.from({ length: visible }, (_, index) => ({
          index, size, start: index * size, end: (index + 1) * size, key: index, lane: 0,
        })),
      measure: () => {},
      measureElement: () => {},
    };
  },
}));

// F60/F75: os blocos com dados proprios tem teste proprio; aqui viram stubs que
// so devolvem a escolha para a View (conexao 'conn-1' / publico com c2 e c3).
const savedAudienceProps = vi.hoisted(() => ({ excludedIds: [] as string[] }));
vi.mock('@/components/multiplix/MultiplixConnectionPicker', () => ({
  MultiplixConnectionPicker: ({ onChange }: { onChange: (id: string | null) => void }) => (
    <button type="button" onClick={() => onChange('conn-1')}>stub escolher conexao</button>
  ),
}));
vi.mock('@/components/multiplix/MultiplixSavedAudiences', () => ({
  MultiplixSavedAudiences: ({ excludedIds, onApply }: { excludedIds: string[]; onApply: (ids: string[]) => void }) => {
    savedAudienceProps.excludedIds = excludedIds;
    return <button type="button" onClick={() => onApply(['c2', 'c3'])}>stub aplicar publico</button>;
  },
}));

vi.mock('@/components/multiplix/MultiplixMonitor', () => ({
  MultiplixMonitor: ({ dispatchId }: { dispatchId: string }) => (
    <div data-testid="monitor">monitor:{dispatchId}</div>
  ),
}));

import MultiplixView from '@/components/multiplix/MultiplixView';
// O painel de vozes consulta a edge `multiplix-voices` (React Query): aqui ele
// nao e o objeto do teste e sem provider quebraria a arvore.
vi.mock('@/components/multiplix/MultiplixVoicesPanel', () => ({
  MultiplixVoicesPanel: () => null,
}));


const ROWS = [
  {
    company_id: 'c1',
    company_name: 'Empresa A',
    ramo_atividade: 'Brinquedos',
    uf: 'SP',
    is_customer: true,
    is_supplier: false,
    is_carrier: false,
    destino_e164: '+551****0001',
    destino_origem: 'contato_pessoa',
    motivo_inclusao: 'cliente',
  },
  {
    company_id: 'c2',
    company_name: 'Empresa B',
    ramo_atividade: 'Papelaria',
    uf: 'MG',
    is_customer: false,
    is_supplier: true,
    is_carrier: false,
    destino_e164: '+551****0002',
    destino_origem: 'contato_pessoa',
    motivo_inclusao: 'fornecedor',
  },
];

interface InvokeMock {
  body?: {
    action?: string;
    params?: Record<string, unknown>;
    payload?: Record<string, unknown>;
  };
}
type InvokeArgs = [string, InvokeMock];

function createDraftCalls(): Array<Record<string, unknown>> {
  return (functionsInvoke.mock.calls as unknown as InvokeArgs[])
    .filter(([fn, opts]) => fn === 'multiplix-dispatch' && opts?.body?.action === 'draft.create')
    .map(([, opts]) => (opts.body!.payload ?? {}) as Record<string, unknown>);
}

function audienceActions(): string[] {
  return (functionsInvoke.mock.calls as unknown as InvokeArgs[])
    .map(([, opts]) => opts?.body?.action ?? '')
    .filter((action) => action.startsWith('resolve') || action === 'audience.select');
}

beforeEach(() => {
  vi.clearAllMocks();
  authGetSession.mockResolvedValue({ data: { session: { access_token: 'tok-123' } } });
  functionsInvoke.mockImplementation((fn: string, opts: InvokeMock) => {
    const action = opts?.body?.action;
    if (fn === 'multiplix-dispatch') {
      if (action === 'draft.create') {
        return Promise.resolve({
          data: { data: { dispatch_id: 'd9', recipient_count: 2, created: true } },
          error: null,
        });
      }
      return Promise.resolve({ data: { data: [] }, error: null });
    }
    if (action === 'list_ramos' || action === 'list_ufs') {
      return Promise.resolve({ data: { data: [] }, error: null });
    }
    if (action === 'search') return Promise.resolve({ data: { data: ROWS }, error: null });
    if (action === 'count') return Promise.resolve({ data: { data: ROWS.length }, error: null });
    return Promise.resolve({ data: { data: null }, error: null });
  });
});

function renderView() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}>
      <MultiplixView />
    </QueryClientProvider>,
  );
}

async function searchAudience() {
  renderView();
  fireEvent.click(screen.getByRole('button', { name: /Buscar/ }));
  await waitFor(() => expect(screen.getByText('Empresa A')).toBeInTheDocument());
  await waitFor(() => expect(screen.getByText('Empresa B')).toBeInTheDocument());
}

/** Preenche o formulario de composicao inline (regiao 02) e envia. */
async function composeDraftInline() {
  // A composicao agora e inline na regiao 02 — nao ha dialog.
  fireEvent.change(screen.getByPlaceholderText('Ex.: Convite feira 2026'), {
    target: { value: 'Convite feira 2026' },
  });
  fireEvent.change(screen.getByPlaceholderText('Olá {{empresa}}, {{saudacao}}!'), {
    target: { value: 'Olá {{empresa}}!' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Salvar rascunho/ }));
}

// EVO-2: o componente consulta a pressao de contato no servidor; aqui nao ha
// QueryClient nem RPC, entao o hook entra vazio (nenhuma empresa acionada).
vi.mock('@/hooks/integrations/useMultiplixPressao', () => ({
  useMultiplixPressao: () => ({ data: [], isError: false }),
  acionadasNaJanela: (rows: unknown[]) => rows,
  descreverPressao: () => '',
}));

describe('MultiplixView — selecao e composicao inline (TL-027/F46)', () => {
  it('manda para a criacao SO a empresa marcada; a nao marcada fica fora do disparo', async () => {
    await searchAudience();

    fireEvent.click(screen.getByLabelText('Selecionar Empresa A'));

    await composeDraftInline();

    await waitFor(() => expect(createDraftCalls().length).toBe(1));
    const payload = createDraftCalls()[0];
    expect(payload.company_ids).toEqual(['c1']);
    expect(payload.contact_ids).toEqual([]);
    expect(audienceActions()).toEqual([]);
  });

  it('desmarcar tira a empresa do disparo (exclusao da UI vence a inclusao)', async () => {
    await searchAudience();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Selecionar todas as empresas visíveis' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Selecionar Empresa A')).toHaveAttribute('aria-checked', 'true'),
    );
    fireEvent.click(screen.getByLabelText('Selecionar Empresa B'));
    await waitFor(() =>
      expect(screen.getByLabelText('Selecionar Empresa B')).toHaveAttribute('aria-checked', 'false'),
    );

    await composeDraftInline();

    await waitFor(() => expect(createDraftCalls().length).toBe(1));
    expect(createDraftCalls()[0].company_ids).toEqual(['c1']);
  });

  it('F60: sem escolha a conexao e automatica (a chave nem vai no draft.create)', async () => {
    await searchAudience();
    fireEvent.click(screen.getByLabelText('Selecionar Empresa A'));
    await composeDraftInline();
    await waitFor(() => expect(createDraftCalls().length).toBe(1));
    expect(createDraftCalls()[0]).not.toHaveProperty('whatsapp_connection_id');
  });

  it('F60: conexao escolhida no compositor vai como whatsapp_connection_id', async () => {
    await searchAudience();
    fireEvent.click(screen.getByLabelText('Selecionar Empresa A'));
    fireEvent.click(screen.getByRole('button', { name: 'stub escolher conexao' }));
    await composeDraftInline();
    await waitFor(() => expect(createDraftCalls().length).toBe(1));
    expect(createDraftCalls()[0].whatsapp_connection_id).toBe('conn-1');
  });

  it('F75: excluida nao volta pelo "selecionar todas", nem pelo publico aplicado, nem vai no disparo', async () => {
    await searchAudience();

    fireEvent.click(screen.getByRole('button', { name: 'Excluir Empresa B do disparo' }));
    expect(await screen.findByTestId('multiplix-excluidas')).toHaveTextContent('1 empresa(s) excluída(s)');
    expect(savedAudienceProps.excludedIds).toEqual(['c2']);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Selecionar todas as empresas visíveis' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Selecionar Empresa A')).toHaveAttribute('aria-checked', 'true'),
    );
    expect(screen.getByLabelText('Selecionar Empresa B')).toHaveAttribute('aria-checked', 'false');

    // Publico salvo traz c2 (excluida) e c3 (fora da tabela): so c3 entra.
    fireEvent.click(screen.getByRole('button', { name: 'stub aplicar publico' }));

    await composeDraftInline();
    await waitFor(() => expect(createDraftCalls().length).toBe(1));
    expect(createDraftCalls()[0].company_ids).toEqual(['c1', 'c3']);
  });

  it('F75: "Incluir de novo" devolve a empresa para a selecao possivel', async () => {
    await searchAudience();
    fireEvent.click(screen.getByRole('button', { name: 'Excluir Empresa A do disparo' }));
    expect(screen.getByLabelText('Selecionar Empresa A')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Incluir Empresa A de novo' }));
    expect(screen.getByLabelText('Selecionar Empresa A')).not.toBeDisabled();
    expect(screen.queryByTestId('multiplix-excluidas')).not.toBeInTheDocument();
  });
});
