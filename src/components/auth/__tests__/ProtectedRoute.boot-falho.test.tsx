/**
 * Boot que falha não pode virar laço: `useUserRole` é usado pela rota E por dezenas de
 * componentes dentro dela. Se a montagem de um filho refaz a consulta que falhou, a rota volta
 * para "Verificando acesso", desmonta a tela, monta de novo e pede tudo outra vez.
 */
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';

const banco = vi.hoisted(() => ({ boot: 0, papeis: 0, papeisFalham: false }));
const USUARIO = vi.hoisted(() => ({ id: 'u-1', email: 'a@b.c' }));

vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ user: USUARIO, loading: false }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: vi.fn(async (nome: string) => {
      if (nome !== 'app_bootstrap') return { data: true, error: null };
      banco.boot += 1;
      await new Promise((r) => setTimeout(r, 300));
      return { data: null, error: { message: 'canceling statement due to statement timeout', code: '57014' } };
    }),
  },
}));
vi.mock('@/services/role.service', () => ({
  RoleService: {
    fetchUserRoles: vi.fn(async () => {
      banco.papeis += 1;
      await new Promise((r) => setTimeout(r, 300));
      if (banco.papeisFalham) throw new Error('banco fora');
      return ['agent'];
    }),
  },
}));
vi.mock('@/services/auth.service', () => ({
  AuthService: { getMfaAssurance: async () => ({ currentLevel: 'aal1', nextLevel: 'aal1' }), signOut: vi.fn() },
}));
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }));

import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { useUserRole } from '@/hooks/system/useUserRole';
import { queryClient } from '@/lib/queryClient';

const montagens = { tela: 0 };
function Tela() {
  useUserRole();
  useEffect(() => { montagens.tela += 1; }, []);
  return <p>tela pronta</p>;
}

describe('ProtectedRoute com o boot falhando', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    queryClient.clear();
    Object.assign(banco, { boot: 0, papeis: 0, papeisFalham: false });
    montagens.tela = 0;
  });
  afterEach(() => { vi.useRealTimers(); });

  it.each([['só o boot falha', false], ['boot e papéis falham', true]])('%s: monta a tela uma vez em 1 minuto', async (_nome, papeisFalham) => {
    banco.papeisFalham = papeisFalham;
    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter><ProtectedRoute><Tela /></ProtectedRoute></MemoryRouter>
      </QueryClientProvider>,
    );
    for (let s = 0; s < 60; s += 1) await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    const contagem = { ...montagens, ...banco };
    unmount();
    expect(screen.queryByText('tela pronta')).toBeNull();
    expect(contagem.tela, JSON.stringify(contagem)).toBe(1);
    expect(contagem.boot, JSON.stringify(contagem)).toBeLessThanOrEqual(2);
  });
});
