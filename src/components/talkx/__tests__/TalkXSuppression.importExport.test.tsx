/**
 * E53 — importar e exportar a lista de supressão em CSV.
 *
 * O inventário do Talk X marcava a importação como parcial: a tela 06 só tinha
 * "Adicionar contato" um por vez e nenhuma saída para a lista. O teste passa pelo
 * caminho do usuário: escolhe o arquivo, confere o resumo (entram / já na lista /
 * inválidas), confirma e verifica o payload ÚNICO que chega ao banco — telefone
 * só com dígitos, origem `list`, motivo do catálogo e autor do perfil. O export
 * confere as linhas entregues ao gerador do CSV.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});

const h = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
  inserts: [] as Array<Array<Record<string, unknown>>>,
  insertError: null as (Error & { code?: string }) | null,
}));

vi.mock('@/components/talkx/suppression/talkxSuppressionFile', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  baixarModeloDeSupressao: vi.fn(),
}));

const toastSuccess = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: toastError, info: vi.fn() } }));

vi.mock('@/components/catalog/useSendProduct', () => ({ openContactChat: vi.fn() }));

vi.mock('@/hooks/system/useDownloadPermission', () => ({
  useDownloadPermission: () => ({ canDownload: true, isLoading: false }),
}));

vi.mock('@/hooks/integrations/useTalkXSuppressionReasons', () => ({
  useTalkXSuppressionReasons: () => ({
    reasons: [
      { code: 'opt_out', label: 'Opt-out solicitado', tone: 'informativo', active: true, is_system: true, sort_order: 10 },
      { code: 'manual', label: 'Bloqueio manual', tone: 'alerta', active: true, is_system: true, sort_order: 30 },
    ],
    activeReasons: [
      { code: 'opt_out', label: 'Opt-out solicitado', tone: 'informativo', active: true, is_system: true, sort_order: 10 },
      { code: 'manual', label: 'Bloqueio manual', tone: 'alerta', active: true, is_system: true, sort_order: 30 },
    ],
    isLoading: false,
    isError: false,
    isFallback: false,
    refetch: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  }),
}));

vi.mock('@/hooks/integrations/useTalkXSuppression', () => ({
  SUPPRESSION_ACTIVITY_EVENT_TYPES: ['suppression_add', 'suppression_remove', 'suppression_update', 'suppression_import', 'suppression_export'],
  useTalkXSuppressionList: () => ({
    rows: h.rows, total: h.rows.length, isLoading: false, isError: false, error: null, refetch: vi.fn(),
  }),
  useTalkXSuppressionActivity: () => ({ isLoading: false, isError: false, items: [], total: 0, refetch: vi.fn() }),
  useTalkXSuppressionStats: () => ({ data: undefined, isLoading: false }),
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'auth-user-1' }, profile: { id: 'profile-1' }, session: {}, loading: false }),
}));

vi.mock('@/lib/supabaseHelpers', () => ({
  fromTable: () => ({
    insert: (payload: Array<Record<string, unknown>>) => {
      h.inserts.push(payload);
      return Promise.resolve({ error: h.insertError });
    },
    update: () => ({ in: () => Promise.resolve({ error: null }) }),
  }),
}));

vi.mock('@/integrations/supabase/client', () => {
  const self: Record<string, unknown> = {};
  const done = Object.assign(Promise.resolve({ data: [], error: null }), {
    order: () => done,
    range: () => done,
    limit: () => done,
  });
  self.select = () => self;
  self.is = () => self;
  self.not = () => self;
  self.order = () => done;
  self.limit = () => Promise.resolve({ data: [], error: null });
  return { supabase: { from: () => self } };
});

import { TalkXSuppression } from '@/components/talkx/TalkXSuppression';

const linhaRpc = (over: Record<string, unknown>): Record<string, unknown> => ({
  id: 'bl-x',
  contact_id: null,
  phone: null,
  reason: 'Bloqueio manual',
  reason_code: 'manual',
  blocked_by: null,
  created_at: '2026-10-01T10:00:00.000Z',
  origin: 'manual',
  campaign_id: null,
  expires_at: null,
  removed_by: null,
  removed_at: null,
  contacts: null,
  contact_name: null,
  contact_email: null,
  contact_avatar: null,
  reason_label: null,
  reason_tone: null,
  campaign_name: null,
  status: 'suprimido',
  ...over,
});

function renderView() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TalkXSuppression />
    </QueryClientProvider>,
  );
}

const arquivo = (conteudo: string) => new File([conteudo], 'supressao.csv', { type: 'text/csv' });

beforeEach(() => {
  h.rows = [];
  h.inserts = [];
  h.insertError = null;
  toastSuccess.mockReset();
  toastError.mockReset();
});

describe('ZAPP-07 — a lista de supressão nao sai do sistema', () => {
  it('não hã botão de exportar a lista, mesmo com can_download liberado', async () => {
    h.rows = [linhaRpc({ id: 'bl-1', origin: 'optout', reason: 'Opt-out solicitado', phone: '5511987654321' })];
    renderView();

    // A importaão continua disponível; a exportaão da lista foi removida.
    expect(await screen.findByRole('button', { name: /Importar lista/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Exportar lista/i })).toBeNull();
  });
});

describe('E53 — importar lista de supressão', () => {
  it('mostra o resumo e grava só as linhas válidas, com origem lista e motivo do catálogo', async () => {
    // "Já na lista" precisa conhecer a lista carregada: o número já está suprimido.
    h.rows = [linhaRpc({ id: 'bl-1', phone: '5511987654321' })];
    renderView();
    fireEvent.click(screen.getByRole('button', { name: /Importar lista/i }));

    const dialog = await screen.findByRole('dialog');

    const csv = [
      'telefone;observacao',
      '5511911112222;pediu na conversa',
      '11987654321;já suprimida',
      '123;inválido',
      '5511911112222;repetida no arquivo',
    ].join('\n');

    const input = within(dialog).getByLabelText('Arquivo Excel, CSV ou TXT da lista de supressão');
    fireEvent.change(input, { target: { files: [arquivo(csv)] } });

    await waitFor(() => expect(within(dialog).getByText('Entram')).toBeTruthy());
    const cartoes = ['Entram', 'Já na lista', 'Inválidas'].map((rotulo) =>
      within(dialog).getByText(rotulo).parentElement?.textContent ?? '',
    );
    // 1 entra; 2 ficam de fora por já estarem na lista (uma delas repetida no
    // próprio arquivo); 1 é inválida.
    expect(cartoes[0]).toContain('1');
    expect(cartoes[1]).toContain('2');
    expect(cartoes[2]).toContain('1');

    fireEvent.click(within(dialog).getByRole('button', { name: /^Importar/ }));

    await waitFor(() => expect(h.inserts).toHaveLength(1));
    expect(h.inserts[0]).toEqual([
      {
        phone: '5511911112222',
        contact_id: null,
        reason: 'Opt-out solicitado',
        blocked_by: 'profile-1',
        origin: 'list',
        reason_code: 'opt_out',
      },
    ]);
    await waitFor(() => expect(screen.getByText(/1 contato\(s\) adicionado\(s\)/i)).toBeTruthy());
  });

  it('X183 — importa a planilha do Excel, escolhida ou arrastada, pela mesma gravação', async () => {
    renderView();
    fireEvent.click(screen.getByRole('button', { name: /Importar lista/i }));
    const dialog = await screen.findByRole('dialog');
    const planilha = readFileSync(resolve(__dirname, '../suppression/__tests__/fixtures/opt-outs.xlsx'));
    const file = new File([new Uint8Array(planilha)], 'Opt-outs.XLSX');
    fireEvent.drop(within(dialog).getByRole('button', { name: /Escolher a planilha ou arraste/ }), {
      dataTransfer: { files: [file] },
    });
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Importar 2' }));
    await waitFor(() => expect(h.inserts).toHaveLength(1));
    expect(h.inserts[0]).toMatchObject([{ phone: '5511912345678' }, { phone: '5521987654321' }]);
  });

  it('recusa formato desconhecido e planilha ilegível antes de qualquer gravação', async () => {
    renderView();
    fireEvent.click(screen.getByRole('button', { name: /Importar lista/i }));
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByLabelText('Arquivo Excel, CSV ou TXT da lista de supressão');
    fireEvent.change(input, { target: { files: [new File(['x'], 'lista.pdf')] } });
    await waitFor(() => expect(within(dialog).getByRole('alert').textContent).toContain('.xlsx, .csv ou .txt'));
    fireEvent.change(input, { target: { files: [new File(['x'], 'lista.xlsx')] } });
    await waitFor(() => expect(within(dialog).getByRole('alert').textContent).toContain('Não foi possível ler a planilha'));
    expect(h.inserts).toHaveLength(0);
  });
});
