import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const { invoke, toastSuccess, toastError } = vi.hoisted(() => ({
  invoke: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/lib/supabaseHelpers', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => invoke(...args) } },
}));

vi.mock('sonner', () => ({
  toast: { success: (...a: unknown[]) => toastSuccess(...a), error: (...a: unknown[]) => toastError(...a) },
}));

import { useTalkXReportEmail } from '@/hooks/integrations/useTalkXReportEmail';

/**
 * A edge `talkx-report` existe e responde em produção desde E81, mas não tinha nenhum
 * chamador no repositório (órfã do grupo E no `ESTADO.md`): o relatório por e-mail era
 * uma função paga e sem botão. Estes testes fixam o contrato do chamador — em especial
 * que nenhuma recusa da edge vira "enviado" na cara do usuário.
 */

/** Erro do `functions.invoke` em resposta não-2xx: o corpo HTTP fica em `error.context`. */
function erroHttp(reason: string) {
  return { message: 'non-2xx', context: { json: () => Promise.resolve({ ok: false, reason }) } };
}

beforeEach(() => {
  vi.clearAllMocks();
  invoke.mockResolvedValue({ data: { ok: true, to: 'dono@exemplo.com' }, error: null });
});

describe('useTalkXReportEmail', () => {
  it('chama a edge com o id da campanha e confirma com o e-mail de destino', async () => {
    const { result } = renderHook(() => useTalkXReportEmail());

    let ok = false;
    await act(async () => { ok = await result.current.enviar('camp-1'); });

    expect(ok).toBe(true);
    expect(invoke).toHaveBeenCalledWith('talkx-report', { body: { campaignId: 'camp-1' } });
    expect(toastSuccess).toHaveBeenCalledWith('Relatório enviado para dono@exemplo.com.');
    expect(toastError).not.toHaveBeenCalled();
  });

  it('explica a recusa por não ser o criador da campanha (403 forbidden)', async () => {
    invoke.mockResolvedValue({ data: null, error: erroHttp('forbidden') });
    const { result } = renderHook(() => useTalkXReportEmail());

    let ok = true;
    await act(async () => { ok = await result.current.enviar('camp-1'); });

    expect(ok).toBe(false);
    expect(toastError).toHaveBeenCalledWith('Só quem criou a campanha pode receber o relatório dela por e-mail.');
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('explica o servidor sem provedor de e-mail (503 resend_not_configured)', async () => {
    invoke.mockResolvedValue({ data: null, error: erroHttp('resend_not_configured') });
    const { result } = renderHook(() => useTalkXReportEmail());

    await act(async () => { await result.current.enviar('camp-1'); });

    expect(toastError).toHaveBeenCalledWith('O envio de e-mail não está configurado no servidor. Fale com o administrador.');
  });

  it('explica o criador sem e-mail cadastrado (422 no_recipient_email)', async () => {
    invoke.mockResolvedValue({ data: null, error: erroHttp('no_recipient_email') });
    const { result } = renderHook(() => useTalkXReportEmail());

    await act(async () => { await result.current.enviar('camp-1'); });

    expect(toastError).toHaveBeenCalledWith(
      'O criador da campanha está sem e-mail cadastrado. Cadastre em Configurações e tente de novo.',
    );
  });

  it('cai na mensagem genérica quando o corpo do erro não é JSON', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: { message: 'boom', context: { json: () => Promise.reject(new Error('not json')) } },
    });
    const { result } = renderHook(() => useTalkXReportEmail());

    await act(async () => { await result.current.enviar('camp-1'); });

    expect(toastError).toHaveBeenCalledWith('Não foi possível enviar o relatório. Tente de novo em alguns minutos.');
  });

  it('razão que o front não conhece também cai na genérica, nunca no texto cru', async () => {
    // Se a edge ganhar um motivo novo antes do front, a tela tem de continuar
    // dizendo algo em PT-BR em vez de "non-2xx status code".
    invoke.mockResolvedValue({
      data: null,
      error: { message: 'boom', context: { json: () => Promise.resolve({ reason: 'motivo_que_ainda_nao_existe' }) } },
    });
    const { result } = renderHook(() => useTalkXReportEmail());

    await act(async () => { await result.current.enviar('camp-1'); });

    expect(toastError).toHaveBeenCalledWith('Não foi possível enviar o relatório. Tente de novo em alguns minutos.');
  });

  it('não trata 200 com ok:false como sucesso', async () => {
    invoke.mockResolvedValue({ data: { ok: false, reason: 'campaign_not_found' }, error: null });
    const { result } = renderHook(() => useTalkXReportEmail());

    let ok = true;
    await act(async () => { ok = await result.current.enviar('camp-1'); });

    expect(ok).toBe(false);
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith('Esta campanha não existe mais.');
  });

  it('não chama a edge sem id de campanha', async () => {
    const { result } = renderHook(() => useTalkXReportEmail());

    let ok = true;
    await act(async () => { ok = await result.current.enviar(''); });

    expect(ok).toBe(false);
    expect(invoke).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith('Campanha não identificada. Recarregue a tela e tente de novo.');
  });

  it('falha de rede não derruba a tela e vira mensagem genérica', async () => {
    invoke.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useTalkXReportEmail());

    let ok = true;
    await act(async () => { ok = await result.current.enviar('camp-1'); });

    expect(ok).toBe(false);
    expect(toastError).toHaveBeenCalledWith('Não foi possível enviar o relatório. Tente de novo em alguns minutos.');
    expect(result.current.isSending).toBe(false);
  });

  it('solta o estado de envio ao terminar, para o botão voltar a aceitar clique', async () => {
    const { result } = renderHook(() => useTalkXReportEmail());

    expect(result.current.isSending).toBe(false);
    await act(async () => { await result.current.enviar('camp-1'); });
    expect(result.current.isSending).toBe(false);
  });
});
