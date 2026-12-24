import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useWhatsAppStatus, __resetStatusIndisponivelParaTestes } from '../integrations/useWhatsAppStatus';

// Mocks
const mockMaybeSingle = vi.fn();
const mockInvoke = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      if (table === 'contacts') {
        return {
          select: () => ({
            eq: (coluna: string, valor: string) => ({
              maybeSingle: () => mockMaybeSingle(coluna, valor),
            }),
          }),
        };
      }
      // whatsapp_connections — E023: sem fallback de "primeira conexão viva";
      // só a conexão do próprio contato.
      return {
        select: () => ({
          eq: (coluna: string, valor: string) => ({ maybeSingle: () => mockMaybeSingle(coluna, valor) }),
        }),
      };
    },
    functions: {
      invoke: (...args: unknown[]) => mockInvoke(...args),
    },
  },
}));

vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), info: vi.fn(), warn: vi.fn(), debug: vi.fn() },
  getLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));

describe('useWhatsAppStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetStatusIndisponivelParaTestes();
  });

  // ========== NO PHONE ==========
  it('returns empty data when phone is undefined', async () => {
    const { result } = renderHook(() => useWhatsAppStatus(undefined));
    
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.statusMessages).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it('returns empty data when phone is empty string', async () => {
    const { result } = renderHook(() => useWhatsAppStatus(''));
    
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.statusMessages).toEqual([]);
  });

  // ========== NO CONNECTION ==========
  it('sets error when no WhatsApp connection available', async () => {
    mockMaybeSingle.mockResolvedValue({ data: null }); // contato não encontrado

    const { result } = renderHook(() => useWhatsAppStatus('+5511999999999'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.error).toBe('Sem conexão WhatsApp disponível');
  });

  // ========== WITH CONNECTION ==========
  it('busca os status quando há conexão e NÃO manda presença ao contato', async () => {
    mockMaybeSingle
      .mockResolvedValueOnce({ data: { whatsapp_connection_id: 'conn1' } }) // contact
      .mockResolvedValueOnce({ data: { instance_id: 'inst1' } }); // connection details

    mockInvoke
      .mockResolvedValueOnce({ data: [{ key: { id: 's1' }, message: { conversation: 'Hey' } }] });

    const { result } = renderHook(() => useWhatsAppStatus('+5511999999999'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    // Abrir a aba Status não pode sinalizar presença ('paused') ao cliente:
    // presença só sai do compositor, quando o atendente digita.
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(mockInvoke.mock.calls.map((c) => c[0])).toEqual(['evolution-api/find-status-messages']);
    expect(mockInvoke.mock.calls.some((c) => String(c[0]).includes('presence'))).toBe(false);
    expect(result.current.presence.loading).toBe(false);
  });

  // ========== SEM FALLBACK (E023) ==========
  it('contato sem whatsapp_connection_id não cai em outra conexão — erro claro', async () => {
    mockMaybeSingle.mockResolvedValueOnce({ data: { whatsapp_connection_id: null } });

    const { result } = renderHook(() => useWhatsAppStatus('+5511888888888'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.error).toBe('Sem conexão WhatsApp disponível');
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  // ========== API ERROR HANDLING ==========
  it('handles API errors gracefully', async () => {
    // When Promise.allSettled is used, individual rejections don't throw
    // The error path is only hit if getInstanceForPhone or the try block itself throws
    mockMaybeSingle
      .mockRejectedValueOnce(new Error('DB connection failed'));

    const { result } = renderHook(() => useWhatsAppStatus('+5511999999999'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.error).toBe('DB connection failed');
  });

  // ========== INITIAL STATE ==========
  it('starts with loading false and empty data', () => {
    const { result } = renderHook(() => useWhatsAppStatus(undefined));
    expect(result.current.statusMessages).toEqual([]);
    expect(result.current.presence.loading).toBe(true);
  });

  // ========== REFRESH FUNCTION ==========
  it('exposes refresh function', () => {
    const { result } = renderHook(() => useWhatsAppStatus('+5511999999999'));
    expect(typeof result.current.refresh).toBe('function');
  });

  // ========== NON-ARRAY RESPONSE ==========
  it('handles non-array status response', async () => {
    mockMaybeSingle
      .mockResolvedValueOnce({ data: { whatsapp_connection_id: 'conn1' } })
      .mockResolvedValueOnce({ data: { instance_id: 'inst1' } });

    mockInvoke
      .mockResolvedValueOnce({ data: { error: 'not found' } });

    const { result } = renderHook(() => useWhatsAppStatus('+5511999999999'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.statusMessages).toEqual([]);
  });

  // ========== PHONE CLEANING ==========
  it('filters statuses by cleaned phone number', async () => {
    mockMaybeSingle
      .mockResolvedValueOnce({ data: { whatsapp_connection_id: 'conn1' } })
      .mockResolvedValueOnce({ data: { instance_id: 'inst1' } });

    const statuses = [
      { key: { remoteJid: '5511999999999@s.whatsapp.net', id: 'match' }, message: { conversation: 'Matched' } },
      { key: { remoteJid: '5511888888888@s.whatsapp.net', id: 'no-match' }, message: { conversation: 'Not matched' } },
      { key: { remoteJid: 'status@broadcast', id: 'broadcast' }, message: { conversation: 'Broadcast' } },
    ];

    mockInvoke
      .mockResolvedValueOnce({ data: statuses });

    const { result } = renderHook(() => useWhatsAppStatus('+5511999999999'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    // Should include only the matched phone, exclude non-match and broadcast (no phone match)
    expect(result.current.statusMessages.length).toBe(1);
  });

  // ========== PROMISE.ALLSETTLED ==========
  it('falha na leitura dos status não vira erro da aba', async () => {
    mockMaybeSingle
      .mockResolvedValueOnce({ data: { whatsapp_connection_id: 'conn1' } })
      .mockResolvedValueOnce({ data: { instance_id: 'inst1' } });

    // Leitura dos status falha (a aba não manda mais presença ao contato)
    mockInvoke.mockImplementation((path: string) => {
      if (path.includes('find-status')) return Promise.reject(new Error('Status API down'));
      return Promise.resolve({ data: {} });
    });

    const { result } = renderHook(() => useWhatsAppStatus('+5511999999999'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    // Should not set error since allSettled handles individual failures
    expect(result.current.statusMessages).toEqual([]);
  });

  // ========== P0-1: conexão de teste do E2E nunca é fallback ==========
  it('sem contato local não consulta o provedor (nem cai na conexão de teste do E2E)', async () => {
    mockMaybeSingle.mockResolvedValue({ data: null });

    const { result } = renderHook(() => useWhatsAppStatus('+5511999999999'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.error).toBe('Sem conexão WhatsApp disponível');
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  // ========== STATUS OPCIONAL: 404/403/notSupported (console de produção 12/11) ==========
  const statusCalls = () => mockInvoke.mock.calls.filter(([fn]) => fn === 'evolution-api/find-status-messages').length;
  const comConexao = () => mockMaybeSingle
    .mockResolvedValueOnce({ data: { whatsapp_connection_id: 'conn1' } })
    .mockResolvedValueOnce({ data: { instance_id: 'inst-status' } });

  it.each([
    ['404 (Edge sem a rota)', { data: null, error: { name: 'FunctionsHttpError', context: { status: 404 } } }],
    ['403 (sem papel)', { data: null, error: { name: 'FunctionsHttpError', context: { status: 403 } } }],
    ['notSupported (Evolution GO)', { data: { success: false, notSupported: true }, error: null }],
  ])('%s: lista vazia, sem erro, e não chama de novo nesta sessão', async (_rotulo, resposta) => {
    mockInvoke.mockImplementation(async (fn: string) =>
      fn === 'evolution-api/find-status-messages' ? resposta : { data: {}, error: null });

    comConexao();
    const primeiro = renderHook(() => useWhatsAppStatus('5511999999999'));
    await waitFor(() => expect(primeiro.result.current.loading).toBe(false));
    expect(primeiro.result.current.statusMessages).toEqual([]);
    expect(primeiro.result.current.error).toBeNull();
    expect(statusCalls()).toBe(1);
    primeiro.unmount();

    // Outro contato na mesma instância: nada de nova chamada (nem 404 no console).
    comConexao();
    const segundo = renderHook(() => useWhatsAppStatus('5511988887777'));
    await waitFor(() => expect(segundo.result.current.loading).toBe(false));
    expect(segundo.result.current.statusMessages).toEqual([]);
    expect(statusCalls()).toBe(1);
  });

  it('falha passageira (500) não trava: a próxima abertura tenta de novo', async () => {
    mockInvoke.mockImplementation(async (fn: string) =>
      fn === 'evolution-api/find-status-messages'
        ? { data: null, error: { name: 'FunctionsHttpError', context: { status: 500 } } }
        : { data: {}, error: null });

    comConexao();
    const primeiro = renderHook(() => useWhatsAppStatus('5511999999999'));
    await waitFor(() => expect(primeiro.result.current.loading).toBe(false));
    expect(primeiro.result.current.error).toBeNull();
    primeiro.unmount();

    comConexao();
    const segundo = renderHook(() => useWhatsAppStatus('5511999999999'));
    await waitFor(() => expect(segundo.result.current.loading).toBe(false));
    expect(statusCalls()).toBe(2);
  });

  // ========== E023: recorte por número COMPLETO e resposta fora de ordem ==========
  it('não casa sufixo: DDD diferente com o mesmo final não aparece', async () => {
    comConexao();
    mockInvoke.mockResolvedValueOnce({
      data: [
        { key: { remoteJid: '5511999999999@s.whatsapp.net', id: 'certo', fromMe: false } },
        { key: { remoteJid: '5521999999999@s.whatsapp.net', id: 'outro-ddd', fromMe: false } },
        // 9º dígito ausente: não é o mesmo número
        { key: { remoteJid: '551199999999@s.whatsapp.net', id: 'sem-nono', fromMe: false } },
      ],
    });

    const { result } = renderHook(() => useWhatsAppStatus('5511999999999'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.statusMessages.map((s) => s.key?.id)).toEqual(['certo']);
  });

  it('não casa por pushName: homônimo não é o mesmo contato', async () => {
    comConexao();
    mockInvoke.mockResolvedValueOnce({
      data: [
        { key: { remoteJid: '5511999999999@s.whatsapp.net', id: 'certo', fromMe: false } },
        { key: { remoteJid: '5531888888888@s.whatsapp.net', id: 'homonimo', fromMe: false }, pushName: 'Joao' },
      ],
    });

    const { result } = renderHook(() => useWhatsAppStatus('5511999999999'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.statusMessages.map((s) => s.key?.id)).toEqual(['certo']);
  });

  it('manda o number do contato na chamada (recorte no servidor)', async () => {
    comConexao();
    mockInvoke.mockResolvedValueOnce({ data: [] });

    const { result } = renderHook(() => useWhatsAppStatus('+5511999999999'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    const [, opcoes] = mockInvoke.mock.calls[0] as [string, { body: { number?: string } }];
    expect(opcoes.body.number).toBe('5511999999999');
  });

  it('troca rápida de contato: resposta atrasada do anterior é descartada', async () => {
    // Contato A: a busca da conexão fica pendente (o contato muda no meio).
    // Contato B: conexão pronta e status "do-B" na hora. A resposta de A chega DEPOIS.
    let liberarConexaoDoA: (valor: unknown) => void = () => {};
    // Sem filtro na query de teste: a 1ª busca é a do contato, a 2ª é a conexão dele,
    // a 3ª é a do contato trocado (B).
    let buscaPorTelefone = 0;
    mockMaybeSingle.mockImplementation(() => {
      buscaPorTelefone += 1;
      if (buscaPorTelefone === 1) return Promise.resolve({ data: { whatsapp_connection_id: 'conn-1' } });
      if (buscaPorTelefone === 2) return new Promise((resolve) => { liberarConexaoDoA = resolve; });
      // Troca para B: novo vínculo + a instância dele.
      if (buscaPorTelefone === 3) return Promise.resolve({ data: { whatsapp_connection_id: 'conn-2' } });
      return Promise.resolve({ data: { instance_id: 'inst-1' } });
    });
    mockInvoke.mockResolvedValueOnce({
      data: [{ key: { remoteJid: '5511888888888@s.whatsapp.net', id: 'do-B', fromMe: false } }],
    });

    const { result, rerender } = renderHook(({ telefone }) => useWhatsAppStatus(telefone), {
      initialProps: { telefone: '5511999999999' },
    });
    await waitFor(() => expect(buscaPorTelefone).toBe(2));

    rerender({ telefone: '5511888888888' });

    await waitFor(() => {
      expect(result.current.statusMessages.map((s) => s.key?.id)).toEqual(['do-B']);
    });

    // A conexão do contato anterior resolve AGORA: a busca dele não pode voltar a
    // rodar nem sobrescrever a tela do contato atual.
    liberarConexaoDoA({ data: { instance_id: 'inst-1' } });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.statusMessages.map((s) => s.key?.id)).toEqual(['do-B']);
    expect(mockInvoke).toHaveBeenCalledTimes(1);
  });
});
