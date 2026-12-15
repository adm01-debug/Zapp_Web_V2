import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

/**
 * HZ2-013 / X176 — a lista de supressão NUNCA pode depender de caber na
 * resposta: com 1500 supressões o operador antes via só as 1000 do primeiro
 * lote (o PostgREST corta sem avisar).
 *
 * Agora a contagem vem do servidor: a RPC `talkx_suppression_list` devolve
 * `total: 1500` e apenas a fatia pedida, e a tela mostra "de 1.500 contatos
 * suprimidos". A prova é a chamada: `p_limite`/`p_offset` levam a página, não
 * uma varredura da tabela.
 */

const TOTAL = 1500;

const h = vi.hoisted(() => ({
  listArgs: [] as Record<string, unknown>[],
}));

const row = (i: number) => ({
  id: `bl-${TOTAL - i}`,
  contact_id: `c-${TOTAL - i}`,
  contact_name: `Contato ${TOTAL - i}`,
  contact_email: `contato${TOTAL - i}@exemplo.com`,
  contact_avatar: null,
  phone: `+55119${String(10000000 + i).slice(-8)}`,
  origin: 'optout',
  reason_code: 'opt_out',
  reason_label: 'Opt-out solicitado',
  reason_tone: 'destructive',
  reason: 'Opt-out solicitado',
  campaign_id: null,
  campaign_name: null,
  created_at: new Date(Date.UTC(2026, 8, 30) - i * 60_000).toISOString(),
  expires_at: null,
  removed_at: null,
  status: 'suprimido',
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const self: Record<string, unknown> = {};
      self.select = () => self;
      self.not = () => self;
      self.or = () => self;
      self.order = () => self;
      self.limit = () => Promise.resolve({ data: [], error: null });
      self.then = (resolve: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve);
      return self;
    },
    rpc: (name: string, args: Record<string, unknown> = {}) => {
      if (name === 'talkx_suppression_list') {
        h.listArgs.push(args);
        const limite = Number(args.p_limite ?? 25);
        const offset = Number(args.p_offset ?? 0);
        const slice = Array.from({ length: Math.max(0, Math.min(limite, TOTAL - offset)) }, (_, k) => row(offset + k));
        return Promise.resolve({ data: { total: TOTAL, rows: slice }, error: null });
      }
      if (name === 'talkx_suppression_stats') return Promise.resolve({ data: {}, error: null });
      if (name === 'talkx_suppression_activity') return Promise.resolve({ data: { total: 0, rows: [] }, error: null });
      return Promise.resolve({ data: null, error: null });
    },
  },
}));

vi.mock('@/lib/supabaseHelpers', () => ({
  fromTable: () => ({
    insert: () => Promise.resolve({ error: null }),
    select: () => ({ in: () => Promise.resolve({ data: [], error: null }) }),
  }),
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: { id: 'profile-1' }, user: { id: 'profile-1' }, session: null, loading: false }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { TalkXSuppression } from '../TalkXSuppression';

function wrap(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe('TalkXSuppression · lista maior que o teto do PostgREST (HZ2-013/X176)', () => {
  beforeEach(() => {
    h.listArgs.length = 0;
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('mostra as 1500 supressões (não só as 1000 da primeira resposta)', async () => {
    wrap(<TalkXSuppression />);

    await waitFor(
      () => expect(screen.getByText(/de 1\.500 contatos suprimidos/)).toBeTruthy(),
      { timeout: 5000 },
    );

    // Uma só chamada, já recortada: o servidor devolve a página e a contagem.
    const chamadas = h.listArgs.filter((a) => a && 'p_limite' in a);
    expect(chamadas.length).toBeGreaterThan(0);
    expect(chamadas[0]).toMatchObject({ p_offset: 0 });
    expect(Number(chamadas[0].p_limite)).toBeLessThanOrEqual(200);
  });

  it('a página seguinte pede a fatia seguinte ao servidor', async () => {
    wrap(<TalkXSuppression />);
    await waitFor(() => expect(screen.getByText(/de 1\.500 contatos suprimidos/)).toBeTruthy(), { timeout: 5000 });

    const primeira = h.listArgs[h.listArgs.length - 1];
    const pageSize = Number(primeira.p_limite);

    const proxima = screen.getByRole('button', { name: /pr[oó]xima/i });
    proxima.click();

    await waitFor(() => {
      const ultima = h.listArgs[h.listArgs.length - 1];
      expect(Number(ultima.p_offset)).toBe(pageSize);
    }, { timeout: 5000 });
  });
});
