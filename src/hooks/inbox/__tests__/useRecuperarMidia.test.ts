import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

/**
 * `useRecuperarMidia` é o único chamador da edge `recover-message-media`, que
 * existia no repositório sem nenhum chamador no front (629 mídias com URL do CDN
 * do WhatsApp vencida em produção, 628 delas documentos).
 *
 * O que estes testes provam: cada status do contrato da edge vira o resultado
 * certo para o componente (`mediaUrl` presente = troque a fonte da mídia), a
 * negação HTTP 4xx não é confundida com falha de infraestrutura, e nada é
 * pedido quando não há id de mensagem.
 */
const invoke = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => invoke(...args) } },
}));

const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: (...a: unknown[]) => toastError(...a) } }));

vi.mock('@/lib/logger', () => ({ log: { warn: vi.fn(), error: vi.fn(), debug: vi.fn(), info: vi.fn() } }));

import { useRecuperarMidia, type RecuperacaoMidiaResultado } from '../useRecuperarMidia';

const ID = '11111111-2222-3333-4444-555555555555';
const URL_PERMANENTE = 'https://projeto.supabase.co/storage/v1/object/whatsapp-media/doc.pdf';

beforeEach(() => {
  invoke.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
});

describe('useRecuperarMidia', () => {
  it('status ok devolve a URL permanente e pede a recuperação com o message_id', async () => {
    invoke.mockResolvedValue({ data: { status: 'ok', media_url: URL_PERMANENTE }, error: null });
    const { result } = renderHook(() => useRecuperarMidia(ID));

    let resultado: RecuperacaoMidiaResultado | undefined;
    await act(async () => { resultado = await result.current.recuperar(); });

    expect(invoke).toHaveBeenCalledWith('recover-message-media', { body: { message_id: ID } });
    expect(resultado).toEqual({ status: 'ok', mediaUrl: URL_PERMANENTE });
    expect(toastSuccess).toHaveBeenCalledWith('Mídia recuperada.');
  });

  it('ja_permanente também devolve URL: a falha era de leitura, não de arquivo', async () => {
    invoke.mockResolvedValue({ data: { status: 'ja_permanente', media_url: URL_PERMANENTE }, error: null });
    const { result } = renderHook(() => useRecuperarMidia(ID));

    let resultado: RecuperacaoMidiaResultado | undefined;
    await act(async () => { resultado = await result.current.recuperar(); });

    expect(resultado).toEqual({ status: 'ja_permanente', mediaUrl: URL_PERMANENTE });
  });

  it('indisponivel não devolve URL e explica o limite de 10 minutos', async () => {
    invoke.mockResolvedValue({ data: { status: 'indisponivel' }, error: null });
    const { result } = renderHook(() => useRecuperarMidia(ID));

    let resultado: RecuperacaoMidiaResultado | undefined;
    await act(async () => { resultado = await result.current.recuperar(); });

    expect(resultado).toEqual({ status: 'indisponivel', mediaUrl: undefined });
    expect(toastError).toHaveBeenCalledWith(
      'Não foi possível recuperar a mídia agora.',
      { description: 'O WhatsApp não devolveu o arquivo. Tente de novo em 10 minutos.' },
    );
  });

  it('4xx da edge é negação de acesso, não falha de servidor', async () => {
    invoke.mockResolvedValue({ data: null, error: { message: 'forbidden', context: { status: 403 } } });
    const { result } = renderHook(() => useRecuperarMidia(ID));

    let resultado: RecuperacaoMidiaResultado | undefined;
    await act(async () => { resultado = await result.current.recuperar(); });

    expect(resultado).toEqual({ status: 'negado' });
    expect(toastError).toHaveBeenCalledWith('Sem permissão para recuperar esta mídia.');
  });

  it('5xx e falha de rede viram erro de infraestrutura', async () => {
    invoke.mockResolvedValue({ data: null, error: { message: 'boom', context: { status: 500 } } });
    const { result } = renderHook(() => useRecuperarMidia(ID));
    let resultado: RecuperacaoMidiaResultado | undefined;
    await act(async () => { resultado = await result.current.recuperar(); });
    expect(resultado).toEqual({ status: 'erro' });

    invoke.mockRejectedValue(new Error('offline'));
    let resultadoRede: RecuperacaoMidiaResultado | undefined;
    await act(async () => { resultadoRede = await result.current.recuperar(); });
    expect(resultadoRede).toEqual({ status: 'erro' });
  });

  it('corpo fora do contrato não é tratado como sucesso', async () => {
    invoke.mockResolvedValue({ data: { status: 'qualquer_coisa', media_url: URL_PERMANENTE }, error: null });
    const { result } = renderHook(() => useRecuperarMidia(ID));

    let resultado: RecuperacaoMidiaResultado | undefined;
    await act(async () => { resultado = await result.current.recuperar(); });

    expect(resultado?.status).toBe('erro');
  });

  it('sem message_id não chama a edge', async () => {
    const { result } = renderHook(() => useRecuperarMidia(undefined));

    let resultado: RecuperacaoMidiaResultado | undefined;
    await act(async () => { resultado = await result.current.recuperar(); });

    expect(invoke).not.toHaveBeenCalled();
    expect(resultado).toEqual({ status: 'negado' });
  });

  it('recuperando marca o pedido em curso e volta a falso no fim', async () => {
    let liberar: (v: unknown) => void = () => {};
    invoke.mockImplementation(() => new Promise((resolve) => { liberar = resolve; }));
    const { result } = renderHook(() => useRecuperarMidia(ID));

    expect(result.current.recuperando).toBe(false);
    let pendente: Promise<RecuperacaoMidiaResultado> | undefined;
    await act(async () => {
      pendente = result.current.recuperar();
      await Promise.resolve();
    });
    expect(result.current.recuperando).toBe(true);

    await act(async () => {
      liberar({ data: { status: 'ok', media_url: URL_PERMANENTE }, error: null });
      await pendente;
    });
    expect(result.current.recuperando).toBe(false);
  });
});
