/**
 * Item 029 — "o erro do provedor por tentativa". A tabela `public.message_attempts` e as RPCs
 * `list_message_attempts` / `list_message_attempts_admin` existem no banco oficial (194 linhas em
 * 06/12/2026, 158 delas `failed_final` com `error_code`), e NENHUMA tela as lia: o "Histórico de
 * envio" mostrava só a timeline derivada de `public.messages` — quantas tentativas e quando, nunca
 * o porquê. Antes da correção (vermelho): `MessageSendAttemptsList` não existia e o sheet não
 * chamava RPC nenhuma.
 *
 * Aqui se prova a cadeia inteira com mock só na borda de rede (o cliente Supabase):
 *   - atendente lê `list_message_attempts` (sem `provider_response`);
 *   - admin lê `list_message_attempts_admin` e vê a resposta do provedor;
 *   - código e mensagem de erro do banco aparecem na tela, por tentativa;
 *   - estados de erro e de lista vazia são explícitos;
 *   - mensagem do contato (sem envio) não busca tentativa alguma.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { Message } from '@/types/chat';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  isAdmin: false,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => mocks.rpc(...args) },
}));

vi.mock('@/hooks/system/useUserRole', () => ({
  useUserRole: () => ({ isAdmin: mocks.isAdmin }),
}));

import { MessageSendHistorySheet } from '../MessageSendHistorySheet';

/** Linha de `public.messages` de uma mensagem do agente que falhou (colunas reais). */
const mensagem = (over: Partial<Message> = {}): Message =>
  ({
    id: '2f1b0c6e-0000-4000-8000-000000000001',
    content: 'bom dia',
    sender: 'agent',
    timestamp: new Date('2026-11-14T05:00:00.000Z'),
    type: 'text',
    created_at: '2026-11-14T05:00:00.000Z',
    status: 'failed',
    status_updated_at: '2026-11-14T05:02:00.000Z',
    delivery_attempt_count: 2,
    delivery_claimed_at: null,
    delivery_claim_expires_at: null,
    delivery_last_claim_token: '11111111-1111-1111-1111-111111111111',
    ...over,
  }) as Message;

/** Linhas como `list_message_attempts*` devolve (ordem: mais recente primeiro). */
const TENTATIVAS = [
  {
    attempt_no: 2,
    outcome: 'failed_final',
    error_code: 'conexao_de_teste',
    error_message: 'instancia de teste nao envia',
    created_at: '2026-11-14T05:02:00.204Z',
  },
  {
    attempt_no: 1,
    outcome: 'failed_retryable',
    error_code: 'provider_unavailable',
    error_message: 'Evolution devolveu 503',
    created_at: '2026-11-14T05:00:30.000Z',
  },
];

function renderSheet(message: Message = mensagem()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(<MessageSendHistorySheet message={message} open onOpenChange={vi.fn()} />, { wrapper });
}

beforeEach(() => {
  mocks.rpc.mockReset();
  mocks.isAdmin = false;
});

describe('029 — tentativas de entrega com o erro do provedor no Histórico de envio', () => {
  it('atendente: lê list_message_attempts e mostra desfecho, código e mensagem de cada tentativa', async () => {
    mocks.rpc.mockResolvedValue({ data: TENTATIVAS, error: null });

    renderSheet();

    await waitFor(() => expect(screen.getByTestId('message-send-attempts')).toBeTruthy());
    expect(mocks.rpc).toHaveBeenCalledWith('list_message_attempts', {
      p_message_id: '2f1b0c6e-0000-4000-8000-000000000001',
    });
    expect(screen.getByText(/Tentativa 2 — Falhou — não será reenviada/)).toBeTruthy();
    expect(screen.getByText(/Tentativa 1 — Falhou — recolocada na fila/)).toBeTruthy();
    expect(screen.getByText('Código: conexao_de_teste')).toBeTruthy();
    expect(screen.getByText('instancia de teste nao envia')).toBeTruthy();
    expect(screen.getByText('Evolution devolveu 503')).toBeTruthy();
    // Sem provider_response para atendente: nada de "Resposta do provedor".
    expect(screen.queryByText('Resposta do provedor')).toBeNull();
  });

  it('admin: lê list_message_attempts_admin e expõe a resposta do provedor', async () => {
    mocks.isAdmin = true;
    mocks.rpc.mockResolvedValue({
      data: [{ ...TENTATIVAS[0], provider_response: { status: 400, message: 'number not registered' } }],
      error: null,
    });

    renderSheet();

    await waitFor(() => expect(screen.getByTestId('message-send-attempts')).toBeTruthy());
    expect(mocks.rpc).toHaveBeenCalledWith('list_message_attempts_admin', {
      p_message_id: '2f1b0c6e-0000-4000-8000-000000000001',
    });
    expect(screen.getByText('Resposta do provedor')).toBeTruthy();
    expect(screen.getByText(/number not registered/)).toBeTruthy();
  });

  it('erro da RPC vira aviso na tela, não lista vazia', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'admin_required', code: '42501' } });

    renderSheet();

    await waitFor(() => expect(screen.getByTestId('attempts-error')).toBeTruthy());
    expect(screen.getByText('Não foi possível carregar as tentativas de entrega.')).toBeTruthy();
  });

  it('mensagem que saiu de primeira: lista vazia é estado próprio', async () => {
    mocks.rpc.mockResolvedValue({ data: [], error: null });

    renderSheet(mensagem({ status: 'sent', delivery_attempt_count: 1 }));

    await waitFor(() => expect(screen.getByTestId('attempts-empty')).toBeTruthy());
    expect(screen.getByText('Nenhuma tentativa registrada para esta mensagem.')).toBeTruthy();
  });

  it('mensagem do contato não tem envio: não chama RPC nem mostra a seção', async () => {
    renderSheet(mensagem({ sender: 'contact' }));

    expect(screen.getByText('Esta mensagem não tem envio para acompanhar.')).toBeTruthy();
    expect(screen.queryByText('Tentativas de entrega')).toBeNull();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
