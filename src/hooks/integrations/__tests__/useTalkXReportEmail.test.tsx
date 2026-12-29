import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

/**
 * E81 — envio do relatório da campanha por e-mail.
 *
 * A edge `talkx-report` existia, estava na lista de deploy (`scripts/edge-deploy/
 * talkx-preflight.mjs:37`) e NENHUMA tela a chamava. Estes casos provam o que o
 * botão novo precisa entregar: a chamada com o `campaignId` certo, o `to` de volta
 * para o toast e — o que o supabase-js esconde — a razão do erro, que mora no
 * corpo de `error.context` e não na mensagem do `Error`.
 */

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: invokeMock } },
}));

vi.mock('@/lib/logger', () => ({ log: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import { useTalkXReportEmail, talkxReportEmailErrorMessage } from '../useTalkXReportEmail';

/** Erro como o supabase-js entrega um non-2xx: corpo só em `context` (um Response). */
function erroDaEdge(body: unknown): Error & { context: Response } {
  const erro = new Error('Edge Function returned a non-2xx status code') as Error & { context: Response };
  erro.context = new Response(JSON.stringify(body), { status: 403 });
  return erro;
}

describe('useTalkXReportEmail', () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it('chama talkx-report com o campaignId e devolve o e-mail que recebeu', async () => {
    invokeMock.mockResolvedValue({ data: { ok: true, to: 'dono@exemplo.com' }, error: null });
    const { result } = renderHook(() => useTalkXReportEmail());

    let retorno: Awaited<ReturnType<typeof result.current.sendReport>> | undefined;
    await act(async () => {
      retorno = await result.current.sendReport('camp-1');
    });

    expect(invokeMock).toHaveBeenCalledWith('talkx-report', { body: { campaignId: 'camp-1' } });
    expect(retorno).toEqual({ ok: true, to: 'dono@exemplo.com' });
  });

  it('não chama a edge sem campaignId', async () => {
    const { result } = renderHook(() => useTalkXReportEmail());
    let retorno: Awaited<ReturnType<typeof result.current.sendReport>> | undefined;
    await act(async () => {
      retorno = await result.current.sendReport('');
    });
    expect(invokeMock).not.toHaveBeenCalled();
    expect(retorno?.ok).toBe(false);
  });

  it('marca sending enquanto a edge responde e solta no fim', async () => {
    let liberar: (v: unknown) => void = () => {};
    invokeMock.mockImplementation(() => new Promise((resolve) => { liberar = resolve; }));
    const { result } = renderHook(() => useTalkXReportEmail());

    let promessa: Promise<unknown> | undefined;
    await act(async () => {
      promessa = result.current.sendReport('camp-2');
    });
    expect(result.current.sending).toBe(true);

    await act(async () => {
      liberar({ data: { ok: true, to: 'a@b.com' }, error: null });
      await promessa;
    });
    expect(result.current.sending).toBe(false);
  });

  it('403 forbidden vira a frase que explica que só o criador recebe', async () => {
    invokeMock.mockResolvedValue({ data: null, error: erroDaEdge({ ok: false, reason: 'forbidden' }) });
    const { result } = renderHook(() => useTalkXReportEmail());
    let retorno: Awaited<ReturnType<typeof result.current.sendReport>> | undefined;
    await act(async () => {
      retorno = await result.current.sendReport('camp-3');
    });
    expect(retorno?.ok).toBe(false);
    expect(retorno?.message).toBe('Só quem criou a campanha pode receber o relatório por e-mail.');
  });

  it('corpo 200 sem ok:true não é tratado como sucesso', async () => {
    invokeMock.mockResolvedValue({ data: { ok: false }, error: null });
    const { result } = renderHook(() => useTalkXReportEmail());
    let retorno: Awaited<ReturnType<typeof result.current.sendReport>> | undefined;
    await act(async () => {
      retorno = await result.current.sendReport('camp-4');
    });
    expect(retorno?.ok).toBe(false);
  });
});

describe('talkxReportEmailErrorMessage', () => {
  it('traduz cada razão da edge', async () => {
    const casos: Array<[string, string]> = [
      ['no_recipient_email', 'O perfil de quem criou a campanha está sem e-mail. Cadastre o e-mail no perfil.'],
      ['resend_not_configured', 'O envio de e-mail não está configurado no servidor. Fale com o administrador.'],
      ['resend_error', 'O provedor de e-mail recusou o envio. Tente de novo em instantes.'],
      ['campaign_not_found', 'Esta campanha não existe mais.'],
      ['unauthorized', 'Sua sessão expirou. Entre de novo para enviar o relatório.'],
    ];
    for (const [reason, esperado] of casos) {
      expect(await talkxReportEmailErrorMessage(erroDaEdge({ ok: false, reason }))).toBe(esperado);
    }
  });

  it('razão com sufixo (recipients_count_failed:pending:...) cai na mesma frase', async () => {
    const msg = await talkxReportEmailErrorMessage(erroDaEdge({ reason: 'recipients_count_failed:pending:timeout' }));
    expect(msg).toBe('Não foi possível contar os destinatários agora. Tente de novo em instantes.');
  });

  it('erro sem corpo legível cai na frase genérica, nunca no texto do supabase-js', async () => {
    const msg = await talkxReportEmailErrorMessage(new Error('Edge Function returned a non-2xx status code'));
    expect(msg).toBe('Não foi possível enviar o relatório por e-mail. Tente de novo.');
  });

  it('razão desconhecida também cai na genérica', async () => {
    const msg = await talkxReportEmailErrorMessage(erroDaEdge({ reason: 'alguma_coisa_nova' }));
    expect(msg).toBe('Não foi possível enviar o relatório por e-mail. Tente de novo.');
  });
});
