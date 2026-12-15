/**
 * A tela do Bitrix24 pedia URL do webhook e domínio que ficavam só no estado
 * local e eram ignorados: o teste de conexão validava o segredo
 * `BITRIX_WEBHOOK_URL` do servidor. Este teste prova que a tela não tem mais
 * esses campos, que o botão chama a edge real e que a mensagem da edge (lida do
 * corpo do erro, não a genérica do SDK) aparece para o admin.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const h = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: h.invoke } } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/hooks/integrations/useBitrixApi', () => ({
  useBitrixApi: () => ({ syncContactsFromBitrix: vi.fn(), loading: false }),
}));

import { BitrixIntegrationView } from '@/components/integrations/BitrixIntegrationView';
import { toast } from 'sonner';

/** Erro do SDK em resposta não-2xx: mensagem genérica, corpo da edge em `context`. */
function edgeHttpError(status: number, body: unknown) {
  const response = { status, clone: () => ({ json: async () => body }) };
  return Object.assign(new Error('Edge Function returned a non-2xx status code'), { context: response });
}

describe('BitrixIntegrationView — configuração no servidor', () => {
  beforeEach(() => vi.clearAllMocks());

  it('não tem campos de URL/domínio e não promete sync bidirecional', () => {
    render(<BitrixIntegrationView />);
    expect(screen.queryByLabelText('URL do Webhook')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Domínio Bitrix24')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByText('Configuração no servidor')).toBeInTheDocument();
    expect(screen.queryByText(/bidirecional/i)).not.toBeInTheDocument();
    expect(screen.getByText('Importar contatos do Bitrix24')).toBeInTheDocument();
  });

  it('o botão começa habilitado e chama a edge bitrix-api', async () => {
    h.invoke.mockResolvedValue({ data: { success: true, data: [] }, error: null });
    render(<BitrixIntegrationView />);
    const botao = screen.getByRole('button', { name: /Testar Conexão/ });
    expect(botao).toBeEnabled();
    fireEvent.click(botao);
    await waitFor(() => expect(h.invoke).toHaveBeenCalledWith('bitrix-api', {
      body: { action: 'list', entityType: 'lead', filters: { LIMIT: 1 } },
    }));
    expect(await screen.findByText('Conectado')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalled();
  });

  it('segredo ausente: a mensagem da edge aparece na tela e o badge é Erro', async () => {
    const msg = 'BITRIX_WEBHOOK_URL não configurada. Configure a URL do webhook Bitrix nas configurações';
    h.invoke.mockResolvedValue({ data: null, error: edgeHttpError(400, { error: msg }) });
    render(<BitrixIntegrationView />);
    fireEvent.click(screen.getByRole('button', { name: /Testar Conexão/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(msg);
    expect(screen.getByText('Erro')).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith(msg);
  });

  it('403 da edge vira texto de permissão', async () => {
    h.invoke.mockResolvedValue({ data: null, error: edgeHttpError(403, { error: 'Forbidden' }) });
    render(<BitrixIntegrationView />);
    fireEvent.click(screen.getByRole('button', { name: /Testar Conexão/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Apenas administradores ou supervisores podem testar a conexão.');
  });

  it('erro do Bitrix no corpo 2xx também aparece', async () => {
    h.invoke.mockResolvedValue({ data: { success: false, error: 'Webhook inválido' }, error: null });
    render(<BitrixIntegrationView />);
    fireEvent.click(screen.getByRole('button', { name: /Testar Conexão/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Webhook inválido');
  });
});
