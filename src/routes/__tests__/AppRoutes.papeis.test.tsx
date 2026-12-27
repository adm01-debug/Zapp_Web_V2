import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/components/auth/ProtectedRoute', () => ({
  ProtectedRoute: ({ requiredRoles }: { requiredRoles?: string[] }) => (
    <div data-testid="papeis">{(requiredRoles ?? []).join(',')}</div>
  ),
}));
vi.mock('@/components/transitions', () => ({
  PageTransitionProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import { AppRoutes } from '../AppRoutes';

describe('AppRoutes — papéis das telas de gestão', () => {
  it.each(['/sla', '/sla/history', '/queues/comparison', '/queue/q1'])(
    '%s segue o menu: só administrador e supervisor',
    async (rota) => {
      render(<MemoryRouter initialEntries={[rota]}><AppRoutes /></MemoryRouter>);
      expect((await screen.findByTestId('papeis')).textContent).toBe('admin,supervisor');
    },
  );
});
