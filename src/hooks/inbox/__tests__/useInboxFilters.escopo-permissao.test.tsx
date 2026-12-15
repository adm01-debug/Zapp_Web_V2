/**
 * Escopo da inbox por permissão (inbox.view_all / inbox.view_department):
 * 'Mostrar todos' e filtro por outro atendente só valem com a permissão; a
 * tentativa sem permissão é negada e auditada (log_unauthorized_inbox_scope).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';

vi.mock('@/hooks/system/useFeatureFlag', () => ({ useFeatureFlag: () => false }));

const mockToast = vi.fn();
vi.mock('@/hooks/ui/use-toast', () => ({
  toast: (...args: unknown[]) => mockToast(...args),
  useToast: () => ({ toast: mockToast }),
}));

import { useInboxFilters } from '../useInboxFilters';
import type { InboxScopePermissions } from '../useInboxScopePermissions';

const PROFILE = 'p1';

const scopeDe = (over: Partial<InboxScopePermissions> = {}): InboxScopePermissions => ({
  canViewAll: false,
  canViewDepartment: false,
  loading: false,
  error: false,
  settled: true,
  reportUnauthorized: vi.fn(async () => {}),
  ...over,
});

const wrapperFor = (initial: string) =>
  ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[initial]}>{children}</MemoryRouter>
  );

const montar = (scope: InboxScopePermissions, initial = '/inbox') =>
  renderHook(
    () => useInboxFilters({ conversations: [] as never, profileId: PROFILE, scope }),
    { wrapper: wrapperFor(initial) },
  );

beforeEach(() => {
  mockToast.mockReset();
  localStorage.clear();
});

describe('useInboxFilters — escopo por permissão', () => {
  it('setShowAll(true) sem inbox.view_all mantém false, avisa e audita o escopo "all"', () => {
    const scope = scopeDe();
    const { result } = montar(scope);

    act(() => result.current.setShowAll(true));

    expect(result.current.showAll).toBe(false);
    expect(scope.reportUnauthorized).toHaveBeenCalledWith('all');
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }));
  });

  it('com inbox.view_all liga o showAll e não audita', () => {
    const scope = scopeDe({ canViewAll: true, canViewDepartment: true });
    const { result } = montar(scope);

    act(() => result.current.setShowAll(true));

    expect(result.current.showAll).toBe(true);
    expect(scope.reportUnauthorized).not.toHaveBeenCalled();
  });

  it('permissão ainda carregando: nega sem auditar (não é tentativa indevida)', () => {
    const scope = scopeDe({ settled: false, loading: true });
    const { result } = montar(scope);

    act(() => result.current.setShowAll(true));

    expect(result.current.showAll).toBe(false);
    expect(scope.reportUnauthorized).not.toHaveBeenCalled();
  });

  it('erro ao ler a permissão: nega, avisa o usuário e não audita', () => {
    const scope = scopeDe({ settled: false, error: true });
    const { result } = montar(scope);

    act(() => result.current.setShowAll(true));

    expect(result.current.showAll).toBe(false);
    expect(scope.reportUnauthorized).not.toHaveBeenCalled();
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Não foi possível verificar suas permissões' }),
    );
  });

  it('agentId de outro atendente na URL sem permissão é ignorado e auditado como "department"', () => {
    const scope = scopeDe();
    const { result } = montar(scope, '/inbox?agent=outro');

    expect(result.current.filters.agentId).toBeNull();
    expect(scope.reportUnauthorized).toHaveBeenCalledWith('department');
  });

  it('o próprio agentId na URL é mantido sem auditoria', () => {
    const scope = scopeDe();
    const { result } = montar(scope, `/inbox?agent=${PROFILE}`);

    expect(result.current.filters.agentId).toBe(PROFILE);
    expect(scope.reportUnauthorized).not.toHaveBeenCalled();
  });

  it('com inbox.view_department o agentId de outro atendente é aceito', () => {
    const scope = scopeDe({ canViewDepartment: true });
    const { result } = montar(scope, '/inbox?agent=outro');

    expect(result.current.filters.agentId).toBe('outro');
    expect(scope.reportUnauthorized).not.toHaveBeenCalled();
  });
});
