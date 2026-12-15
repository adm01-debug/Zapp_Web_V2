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