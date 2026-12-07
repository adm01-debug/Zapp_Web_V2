/**
 * Regressão da auditoria desta sessão: trg_prevent_contact_assignee_hijack
 * (20260924203300) só permite transferir um contato SEM fila para você
 * mesmo (self-claim only), mas o picker de "Usuário" mostrava qualquer
 * atendente — transferir para um colega parecia funcionar na UI e falhava
 * silenciosamente no banco (toast de erro genérico). Este teste trava que
 * o picker já filtra corretamente antes de chegar no banco.
 */
import { axe } from 'vitest-axe';
import { describe, it, expect, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const CURRENT_USER_ID = 'me-auth-id';

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: CURRENT_USER_ID } }),
}));

vi.mock('@/hooks/business/useQueues', () => ({
  useQueues: () => ({ queues: [], loading: false }),
}));

const agentsMock = [
  { id: 'me-profile', user_id: CURRENT_USER_ID, name: 'Eu Mesmo', avatar_url: null, status: 'online', activeChats: 0, max_chats: 5 },
  { id: 'colega-profile', user_id: 'colega-auth-id', name: 'Colega Um', avatar_url: null, status: 'online', activeChats: 0, max_chats: 5 },
];

vi.mock('@/hooks/crm/useAgents', () => ({
  useAgents: () => ({ agents: agentsMock, isLoading: false }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn() },
}));

// IA-100: a memória da conversa é injetada para o teste do briefing.
const memoryMock = vi.hoisted(() => ({
  value: { memory: null as unknown, status: 'empty' as string },
}));
vi.mock('@/hooks/crm/useConversationMemory', () => ({
  // Espelha o contrato real: id vazio = "o hook sai cedo" (sem memória).
  useConversationMemory: (contactId: string) => (contactId
    ? { ...memoryMock.value, loading: memoryMock.value.status === 'loading', rowId: null, recarregar: vi.fn() }
    : { memory: null, status: 'empty', loading: false, rowId: null, recarregar: vi.fn() }),
  hasMemoryContent: () => true,
}));

import { TransferDialog } from '@/components/inbox/TransferDialog';

function renderDialog(queueId: string | null | undefined) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <TransferDialog open onOpenChange={vi.fn()} onTransfer={vi.fn()} queueId={queueId} />
    </QueryClientProvider>
  );
}

describe('TransferDialog — contato sem fila só pode ser assumido por você mesmo', () => {
  it('sem fila (queueId null), o picker de "Usuário" só mostra você mesmo', () => {
    renderDialog(null);

    expect(screen.getByText('Eu Mesmo')).toBeInTheDocument();
    expect(screen.queryByText('Colega Um')).not.toBeInTheDocument();
    expect(screen.getByText(/só é possível assumir para você mesmo/i)).toBeInTheDocument();
  });

  it('com fila, o picker mostra todos os atendentes disponíveis', () => {
    renderDialog('queue-1');

    expect(screen.getByText('Eu Mesmo')).toBeInTheDocument();
    expect(screen.getByText('Colega Um')).toBeInTheDocument();
    expect(screen.queryByText(/só é possível assumir para você mesmo/i)).not.toBeInTheDocument();
  });
});

/**
 * Item 88 / R2-INB-009: o TransferDialog não deve oferecer `connection`.
 * Nenhum consumidor Inbox tem operação canônica de transferência de contato
 * entre conexões, e o contrato público fica somente `agent | queue`.
 */
describe('TransferDialog — contrato público restrito a agent|queue (#88)', () => {
  it('não oferece a opção "Conexão" nem o caminho de outro WhatsApp', () => {
    renderDialog(null);

    expect(screen.queryByText('Conexão')).not.toBeInTheDocument();
    expect(screen.queryByText('Outro WhatsApp')).not.toBeInTheDocument();
    // Sobram só as duas opções com backend suportado: Usuário e Departamento.
    expect(screen.getAllByRole('radio')).toHaveLength(2);
  });

  it('onTransfer aceita somente agent|queue, sem cast', () => {
    // A atribuição abaixo só compila se o contrato de `onTransfer` for
    // exatamente 'agent' | 'queue': parâmetros de função são contravariantes
    // sob strictFunctionTypes. Se 'connection' voltar ao contrato, `tsc -b`
    // reprova este arquivo — o cast (`as ...`) que escondia a incompatibilidade
    // não é mais aceito como prova.
    const onTransfer: ComponentProps<typeof TransferDialog>['onTransfer'] = async (
      type: 'agent' | 'queue',
      targetId: string,
      message?: string
    ) => {
      void type;
      void targetId;
      void message;
    };

    expect(typeof onTransfer).toBe('function');
  });

  it('confirma a transferência para Usuário pelo caminho suportado (agent) e só fecha após resolver', async () => {
    const onTransfer = vi.fn().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={queryClient}>
        <TransferDialog open onOpenChange={onOpenChange} onTransfer={onTransfer} queueId="queue-1" />
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByText('Colega Um'));
    fireEvent.click(screen.getByRole('button', { name: /transferir/i }));

    await waitFor(() =>
      expect(onTransfer).toHaveBeenCalledWith('agent', 'colega-profile', undefined)
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('TransferDialog — troca de conversa durante a transferência (L11)', () => {
  it('continuação de transferência em voo não fecha o diálogo da conversa nova', async () => {
    let resolveTransfer: () => void = () => {};
    const onTransfer = vi.fn(
      () => new Promise<void>((resolve) => { resolveTransfer = resolve; })
    );
    const onOpenChangeOld = vi.fn();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <TransferDialog open onOpenChange={onOpenChangeOld} onTransfer={onTransfer} queueId="queue-1" />
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByText('Colega Um'));
    fireEvent.click(screen.getByRole('button', { name: /transferir/i }));
    await waitFor(() => expect(onTransfer).toHaveBeenCalledTimes(1));

    // O atendente troca de conversa: o ChatPanel é remontado por
    // key=conversation.id e este diálogo desmonta com a requisição em voo.
    unmount();

    await act(async () => { resolveTransfer(); });

    expect(onOpenChangeOld).not.toHaveBeenCalled();
  });
});

describe('TransferDialog — acessibilidade (N-044)', () => {
  it('combobox de destino tem nome acessível quando o tipo é fila', () => {
    renderDialog('queue-1');

    fireEvent.click(screen.getByRole('radio', { name: /departamento/i }));

    expect(screen.getAllByRole('combobox', { name: /destino/i })).toHaveLength(1);
  });

  it('axe aria-input-field-name sem violações no diálogo de transferência', async () => {
    const { container } = renderDialog('queue-1');

    fireEvent.click(screen.getByRole('radio', { name: /departamento/i }));

    const results = await axe(container, { runOnly: { type: 'rule', values: ['aria-input-field-name'] } });
    expect(results).toHaveNoViolations();
  });
});

describe('TransferDialog — briefing automático na transferência (IA-100)', () => {
  const memoria = {
    cumulativeSummary: 'Cliente quer 500 canecas para o fim do mês.',
    promisesMade: [{ texto: 'Enviar orçamento até sexta', origem: 'humano', natureza: 'declarado', autorProfileId: null, em: null }],
    pendingItems: [],
    facts: [],
    objectionsHandled: [],
  };

  it('sem contato informado não lê a memória nem mostra o painel', () => {
    memoryMock.value = { memory: memoria, status: 'ok' };
    const onTransfer = vi.fn();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <TransferDialog open onOpenChange={vi.fn()} onTransfer={onTransfer} queueId="queue-1" />
      </QueryClientProvider>
    );

    expect(screen.queryByTestId('transfer-briefing')).not.toBeInTheDocument();
    memoryMock.value = { memory: null, status: 'empty' };
  });

  it('anexa o briefing à nota quando o contato tem memória', async () => {
    memoryMock.value = { memory: memoria, status: 'ok' };
    const onTransfer = vi.fn().mockResolvedValue(undefined);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <TransferDialog open onOpenChange={vi.fn()} onTransfer={onTransfer} queueId="queue-1" contactId="contato-1" />
      </QueryClientProvider>
    );

    expect(screen.getByTestId('transfer-briefing')).toHaveTextContent('Enviar orçamento até sexta');

    fireEvent.click(screen.getByRole('button', { name: /Colega Um/ }));
    fireEvent.change(screen.getByPlaceholderText(/mensagem para o próximo atendente/i), { target: { value: 'Assumindo o pedido' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Transferir/ })); });

    // A nota leva a mensagem do atendente e, abaixo, o briefing.
    await waitFor(() => expect(onTransfer).toHaveBeenCalledTimes(1));
    const nota = onTransfer.mock.calls[0][2] as string;
    expect(nota).toContain('Assumindo o pedido');
    expect(nota).toContain('Briefing automático:');
    expect(nota).toContain('Enviar orçamento até sexta');

    memoryMock.value = { memory: null, status: 'empty' };
  });

  it('sem memória, a nota vai só com a mensagem (nada de briefing vazio)', async () => {
    memoryMock.value = { memory: null, status: 'empty' };
    const onTransfer = vi.fn().mockResolvedValue(undefined);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <TransferDialog open onOpenChange={vi.fn()} onTransfer={onTransfer} queueId="queue-1" contactId="contato-2" />
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Colega Um/ }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Transferir/ })); });

    await waitFor(() => expect(onTransfer).toHaveBeenCalledTimes(1));
    // Sem mensagem e sem briefing, a RPC recebe `undefined` (não uma nota em branco).
    expect(onTransfer.mock.calls[0][2]).toBeUndefined();
  });
});
