import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from 'sonner';
import { GmailLabelSidebar } from '../GmailLabelSidebar';
import { callGmailFunction, GmailFunctionError } from '@/hooks/gmail/gmailApi';
import type { EmailLabel } from '@/hooks/integrations/useGmail';

const labelRows = vi.hoisted(() => ({ result: { data: [] as unknown[] | null, error: null as unknown } }));

vi.mock('@/hooks/gmail/gmailApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/gmail/gmailApi')>()),
  callGmailFunction: vi.fn(),
}));
vi.mock('@/hooks/system/useDownloadPermission', () => ({ useDownloadPermission: () => ({ canDownload: false }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn((table: string) => {
      const result = () => (table === 'email_labels' ? labelRows.result : { data: [], error: null, count: 0 });
      const builder: Record<string, unknown> = {};
      for (const method of ['select', 'eq', 'order', 'range', 'contains', 'gte', 'or', 'in', 'limit']) {
        builder[method] = () => builder;
      }
      builder.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
        Promise.resolve(result()).then(resolve, reject);
      return builder;
    }),
    rpc: vi.fn(),
  },
}));

const LABELS: EmailLabel[] = [
  { id: 'l1', gmail_label_id: 'Label_1', name: 'Clientes', label_type: 'user', color: null, message_count: 0, unread_count: 0 },
  { id: 'l2', gmail_label_id: 'INBOX', name: 'INBOX', label_type: 'system', color: null, message_count: 0, unread_count: 0 },
];

let account: Record<string, unknown>;
let writeResult: () => Promise<unknown>;

function writes() {
  return vi.mocked(callGmailFunction).mock.calls.filter(([fn]) => fn === 'gmail-sync').map(([, body]) => body);
}

function open(activeLabel = 'INBOX') {
  const onSelectLabel = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <GmailLabelSidebar labels={LABELS} activeLabel={activeLabel} onSelectLabel={onSelectLabel} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Gerenciar marcadores' }));
  return { onSelectLabel };
}

describe('GmailLabelsDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    labelRows.result = { data: LABELS, error: null };
    account = { id: 'acc1', email_address: 'a@b.com', is_active: true, sync_status: 'synced' };
    writeResult = async () => ({ success: true, deleted: true, label: { id: 'Label_1' } });
    vi.mocked(callGmailFunction).mockImplementation(async (fn: string) => (
      fn === 'gmail-oauth' ? { accounts: [account] } : writeResult()
    ));
  });

  it('lista só os marcadores do usuário', async () => {
    open();
    const list = await screen.findByRole('list', { name: 'Marcadores personalizados' });
    expect(within(list).getByText('Clientes')).toBeInTheDocument();
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /apagar marcador inbox/i })).not.toBeInTheDocument();
  });

  it('cria com nome aparado e cor da paleta', async () => {
    open();
    const input = await screen.findByLabelText('Nome do novo marcador');
    fireEvent.change(input, { target: { value: '  Promoções ' } });
    fireEvent.change(screen.getByLabelText('Cor do novo marcador'), { target: { value: '#16a766' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar' }));
    await waitFor(() => expect(writes()).toEqual([{
      action: 'create-label', account_id: 'acc1', name: 'Promoções',
      color: { backgroundColor: '#16a766', textColor: '#ffffff' },
    }]));
    await waitFor(() => expect(input).toHaveValue(''));
  });

  it('recusa nome repetido sem chamar a Edge', async () => {
    open();
    fireEvent.change(await screen.findByLabelText('Nome do novo marcador'), { target: { value: 'clientes' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Já existe um marcador com esse nome.');
    expect(writes()).toEqual([]);
  });

  it('renomeia enviando label_id do Gmail', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Editar marcador Clientes' }));
    fireEvent.change(screen.getByLabelText('Novo nome de Clientes'), { target: { value: 'Clientes VIP' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(writes()).toEqual([
      { action: 'update-label', account_id: 'acc1', label_id: 'Label_1', name: 'Clientes VIP' },
    ]));
  });

  it('só apaga depois da confirmação e volta para a Inbox se era a pasta aberta', async () => {
    const { onSelectLabel } = open('Label_1');
    fireEvent.click(await screen.findByRole('button', { name: 'Apagar marcador Clientes' }));
    expect(writes()).toEqual([]);
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Apagar' }));
    await waitFor(() => expect(onSelectLabel).toHaveBeenCalledWith('INBOX'));
    expect(writes()).toEqual([{ action: 'delete-label', account_id: 'acc1', label_id: 'Label_1' }]);
  });

  it('falha da Edge vira aviso em português e preserva o que foi digitado', async () => {
    writeResult = async () => { throw new GmailFunctionError(new Error('Edge Function returned a non-2xx status code')); };
    open();
    const input = await screen.findByLabelText('Nome do novo marcador');
    fireEvent.change(input, { target: { value: 'Promoções' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(
      'Não foi possível criar o marcador: o Gmail não concluiu a operação. Tente novamente.',
    ));
    await waitFor(() => expect(input).toBeEnabled());
    expect(input).toHaveValue('Promoções');
  });

  it('conta que exige reconexão bloqueia as alterações', async () => {
    account.sync_status = 'reauth_required';
    open();
    expect(await screen.findByRole('button', { name: 'Apagar marcador Clientes' })).toBeDisabled();
    expect(screen.getByLabelText('Nome do novo marcador')).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('A sessão do Gmail expirou');
  });

  it('mostra o estado vazio', async () => {
    labelRows.result = { data: [], error: null };
    open();
    expect(await screen.findByText('Você ainda não tem marcadores personalizados.')).toBeInTheDocument();
  });

  it('mostra erro de leitura com nova tentativa', async () => {
    labelRows.result = { data: null, error: new Error('boom') };
    open();
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar os marcadores.');
    labelRows.result = { data: LABELS, error: null };
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('button', { name: 'Editar marcador Clientes' })).toBeInTheDocument();
  });
});
