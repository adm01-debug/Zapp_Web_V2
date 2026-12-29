/**
 * Transporte Sentry do front (sl056).
 *
 * Protege o que importa: sem DSN nada sai pela rede; DSN inválida não gera
 * requisição; o envelope é válido; token/PII saem redigidos; falha de rede é
 * `false`, nunca exceção (reportar erro não pode virar erro).
 */
import { describe, expect, it, vi } from 'vitest';
import { enviarEventoSentry, parseDsn } from '@/lib/sentryTransport';

const DSN = 'https://pub123@o99.ingest.sentry.io/7';

describe('sentryTransport (front)', () => {
  it('parseDsn aceita o formato canônico', () => {
    expect(parseDsn(DSN)?.envelopeUrl).toBe('https://o99.ingest.sentry.io/api/7/envelope');
    expect(parseDsn(DSN)?.chavePublica).toBe('pub123');
  });

  it('parseDsn recusa formatos inválidos', () => {
    expect(parseDsn(null)).toBeNull();
    expect(parseDsn('https://o99.ingest.sentry.io/7')).toBeNull();
    expect(parseDsn('http://pub123@o99.ingest.sentry.io/7')).toBeNull();
    expect(parseDsn('lixo')).toBeNull();
  });

  it('sem DSN não faz requisição', async () => {
    const fetchImpl = vi.fn();
    const ok = await enviarEventoSentry({ level: 'error', message: 'x' }, { fetchImpl: fetchImpl as never, dsn: null });
    expect(ok).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('com DSN envia envelope e redige segredo', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    const ok = await enviarEventoSentry(
      {
        level: 'error',
        message: 'falhou: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
        tags: { source: 'inbox' },
        extra: { path: '/inbox' },
      },
      { fetchImpl: fetchImpl as never, dsn: DSN },
    );
    expect(ok).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://o99.ingest.sentry.io/api/7/envelope');
    const linhas = String(init.body).trim().split('\n');
    expect(linhas).toHaveLength(3);
    expect(JSON.parse(linhas[1]).type).toBe('event');
    const evento = JSON.parse(linhas[2]);
    expect(evento.level).toBe('error');
    expect(String(init.body).includes('eyJhbGciOiJIUzI1NiJ9')).toBe(false);
  });

  it('não deixa dado de pessoa sair e mantém a pilha', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    const dados = 'fulano.teste@exemplo.com.br cpf 529.982.247-25 tel (11) 98765-4321 ip 203.0.113.77';
    await enviarEventoSentry(
      {
        level: 'error',
        message: `falhou para ${dados}`,
        stack: `Error: falhou para ${dados}\n    at salvar (https://zappweb.app.br/assets/index-Cj-xMP7WabcdefghijklmnopQRST.js?v=1:10:20)`,
        extra: { path: '/contatos', nome: 'Fulano de Tal', detalhe: dados },
      },
      { fetchImpl: fetchImpl as never, dsn: DSN },
    );
    const corpo = String((fetchImpl.mock.calls[0] as [string, RequestInit])[1].body);
    for (const proibido of ['fulano.teste@', '529.982.247-25', '98765-4321', '203.0.113.77', 'Fulano de Tal']) {
      expect(corpo).not.toContain(proibido);
    }
    const quadro = JSON.parse(corpo.trim().split('\n')[2]).exception.values[0].stacktrace.frames[0];
    expect(quadro.filename).toBe('https://zappweb.app.br/assets/index-Cj-xMP7WabcdefghijklmnopQRST.js');
    expect(quadro.lineno).toBe(10);
  });

  it('resposta 5xx é false, não exceção', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 500 }));
    const ok = await enviarEventoSentry({ level: 'warning', message: 'w' }, { fetchImpl: fetchImpl as never, dsn: DSN });
    expect(ok).toBe(false);
  });

  it('erro de rede é false, não exceção', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('offline'));
    const ok = await enviarEventoSentry({ level: 'error', message: 'e' }, { fetchImpl: fetchImpl as never, dsn: DSN });
    expect(ok).toBe(false);
  });
});