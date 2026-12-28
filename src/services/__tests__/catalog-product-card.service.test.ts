/**
 * FID-45 — persistência do cartão do produto em `messages.media_meta`.
 *
 * O UPDATE nunca pode apagar o que já existe em media_meta (ex.:
 * `outbound_delivery_payload` das mensagens interativas) nem transformar um
 * envio confirmado em erro quando o banco recusa/indisponibiliza a gravação.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { attachProductCardToMessage } from '../catalog-product-card.service';

const supabaseMock = vi.hoisted(() => ({
  from: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: supabaseMock }));
vi.mock('@/lib/logger', () => ({
  getLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

const CARD = { productId: 'p1', name: 'Caneta Bambu', sku: 'CB-001', variantLabel: null, salePrice: 12.5, imageUrl: null, catalog: 'promogifts' };

interface Cenario {
  leitura?: { data: { media_meta: unknown } | null; error: unknown };
  update?: { data: unknown; error: unknown };
}

function montar(cenario: Cenario) {
  const chamadas: { metodo: string; args: unknown[] }[] = [];
  const leitura = cenario.leitura ?? { data: { media_meta: null }, error: null };
  const update = cenario.update ?? { data: [{ id: 'm1' }], error: null };
  const from = vi.fn((tabela: string) => ({
    select: vi.fn((colunas: string) => {
      chamadas.push({ metodo: 'select', args: [tabela, colunas] });
      return { eq: vi.fn((coluna: string, valor: unknown) => {
        chamadas.push({ metodo: 'select.eq', args: [coluna, valor] });
        return { maybeSingle: vi.fn(async () => leitura) };
      }) };
    }),
    update: vi.fn((valores: unknown) => {
      chamadas.push({ metodo: 'update', args: [tabela, valores] });
      return {
        eq: vi.fn((coluna: string, valor: unknown) => {
          chamadas.push({ metodo: 'update.eq', args: [coluna, valor] });
          return { select: vi.fn(async () => update) };
        }),
      };
    }),
  }));
  supabaseMock.from.mockImplementation(from);
  return chamadas;
}

beforeEach(() => {
  supabaseMock.from.mockReset();
});

describe('attachProductCardToMessage', () => {
  it('grava o cartão mesclando o media_meta existente, sem apagar outras chaves', async () => {
    const chamadas = montar({ leitura: { data: { media_meta: { outbound_delivery_payload: { botoes: [] }, media_recovery_attempted_at: '2026-12-01T00:00:00Z' } }, error: null } });

    const ok = await attachProductCardToMessage('m1', CARD);

    expect(ok).toBe(true);
    const update = chamadas.find((c) => c.metodo === 'update');
    expect(update?.args[0]).toBe('messages');
    expect(update?.args[1]).toEqual({
      media_meta: {
        outbound_delivery_payload: { botoes: [] },
        media_recovery_attempted_at: '2026-12-01T00:00:00Z',
        product_card: CARD,
      },
    });
    expect(chamadas.find((c) => c.metodo === 'update.eq')?.args).toEqual(['id', 'm1']);
  });

  it('mensagem inexistente (ou invisível pela RLS) não tenta UPDATE e devolve false', async () => {
    const chamadas = montar({ leitura: { data: null, error: null } });

    const ok = await attachProductCardToMessage('m1', CARD);

    expect(ok).toBe(false);
    expect(chamadas.some((c) => c.metodo === 'update')).toBe(false);
  });

  it('falha do banco no UPDATE não lança: devolve false e o envio já confirmado segue válido', async () => {
    montar({ update: { data: null, error: { message: 'permission denied' } } });

    await expect(attachProductCardToMessage('m1', CARD)).resolves.toBe(false);
  });

  it('erro na leitura também não lança', async () => {
    montar({ leitura: { data: null, error: { message: 'network' } } });

    await expect(attachProductCardToMessage('m1', CARD)).resolves.toBe(false);
  });
});
