import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

/**
 * R2-MOD-034 (#406) — bloqueio cadastrado SOMENTE por telefone.
 *
 * A tela só olhava a relação `contacts:contact_id(...)`. Uma supressão criada no
 * eixo do telefone (contact_id NULL, phone preenchido — eixo garantido pelo índice
 * talkx_blacklist_phone_active_unique) não aparecia: a célula Telefone ficava vazia
 * ("+") e a busca não a encontrava.
 *
 * Vermelho antes do fix: o telefone da linha não aparece na tabela e a busca por
 * telefone não deixa a linha no resultado.
 * Verde depois: a linha mostra o telefone da própria supressão e a busca a encontra.
 */

// X176 — a lista vem da RPC `talkx_suppression_list`; o mock emula a RPC com a
// mesma semântica do servidor: termo só de dígito casa o telefone, texto casa nome.
const RAW = [
  {
    id: 'bl-phone',
    contact_id: null,
    contact_name: null,
    contact_email: null,
    contact_avatar: null,
    phone: '5511988887777',
    reason: 'Bloqueio manual',
    reason_code: 'manual',
    reason_label: 'Bloqueio manual',
    reason_tone: 'info',
    created_at: '2026-09-20T10:00:00.000Z',
    origin: 'manual',
    campaign_id: null,
    campaign_name: null,
    expires_at: null,
    removed_at: null,
    status: 'suprimido',
  },
  {
    id: 'bl-contact',
    contact_id: 'c1',
    contact_name: 'Ana Souza',
    contact_email: null,
    contact_avatar: null,
    phone: '+5511977776666',
    reason: 'Opt-out solicitado',
    reason_code: 'opt_out',
    reason_label: 'Opt-out solicitado',
    reason_tone: 'destructive',
    created_at: '2026-09-19T10:00:00.000Z',
    origin: 'optout',
    campaign_id: null,
    campaign_name: null,
    expires_at: null,
    removed_at: null,
    status: 'suprimido',
  },
];

const h = vi.hoisted(() => ({ listArgs: [] as Record<string, unknown>[] }));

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
        const term = String(args.p_busca ?? '').trim().toLowerCase();
        const digits = term.replace(/\D/g, '');
        const rows = RAW.filter((r) => {
          if (!term) return true;
          const name = (r.contact_name ?? '').toLowerCase();
          const tel = (r.phone ?? '').replace(/\D/g, '');
          if (!/[a-z]/.test(term)) return digits !== '' && tel.includes(digits);
          return name.includes(term) || tel.includes(term);
        });
        return Promise.resolve({ data: { total: rows.length, rows }, error: null });
      }
      if (name === 'talkx_suppression_stats') return Promise.resolve({ data: {}, error: null });
      if (name === 'talkx_suppression_activity') return Promise.resolve({ data: { total: 0, rows: [] }, error: null });
      return Promise.resolve({ data: null, error: null });
    },
  },
}));

vi.mock('@/lib/supabaseHelpers', () => ({
  fromTable: () => {
    const self: Record<string, unknown> = {};
    self.insert = () => Promise.resolve({ error: null });
    self.select = () => ({ in: () => Promise.resolve({ data: [], error: null }) });
    return self;
  },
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

/** Digita na busca e espera o debounce de 250ms da barra aplicar o termo. */
async function buscar(value: string) {
  const input = await screen.findByPlaceholderText(/Buscar por contato, telefone/i);
  fireEvent.change(input, { target: { value } });
  return input;
}

describe('TalkXSuppression — supressão só por telefone (#406)', () => {
  beforeEach(() => { sessionStorage.clear(); });

  it('identifica a linha: o telefone da supressão aparece na tabela', async () => {
    wrap(<TalkXSuppression />);

    // A linha do bloqueio por telefone (sem contato vinculado) tem de identificar o número.
    expect(await screen.findByText('+5511988887777')).toBeTruthy();
    // E as duas linhas coexistem (a do contato continua com a dela).
    expect(screen.getByText('Ana Souza')).toBeTruthy();
    expect(screen.getByText('+5511977776666')).toBeTruthy();
  });

  it('encontra pela busca: digitar o telefone filtra até a linha suprimida', async () => {
    wrap(<TalkXSuppression />);
    await buscar('988887777');

    await waitFor(() => {
      // A busca foi aplicada (a linha do outro telefone saiu)…
      expect(screen.queryByText('Ana Souza')).toBeNull();
      // …e a linha bloqueada só por telefone PERMANECE.
      expect(screen.getByText('+5511988887777')).toBeTruthy();
    }, { timeout: 3000 });
    expect(screen.queryByText('Nenhum resultado')).toBeNull();
  });

  it('busca por nome continua funcionando: acha o contato e deixa o bloqueio por telefone fora', async () => {
    wrap(<TalkXSuppression />);
    await buscar('ana souza');

    await waitFor(() => {
      expect(screen.getByText('Ana Souza')).toBeTruthy();
      expect(screen.queryByText('+5511988887777')).toBeNull();
    }, { timeout: 3000 });
  });

  it('termo com dígito que não é busca de telefone não casa o número por acidente', async () => {
    wrap(<TalkXSuppression />);
    await buscar('ana 5');

    // 'ana 5' não casa nenhum dos dois registros; em especial NÃO pode revelar o
    // bloqueio por telefone só porque o dígito 5 aparece dentro do número.
    await waitFor(() => expect(screen.getByText('Nenhum resultado')).toBeTruthy(), { timeout: 3000 });
    expect(screen.queryByText('+5511988887777')).toBeNull();
  });
});
