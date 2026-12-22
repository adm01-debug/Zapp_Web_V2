import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

/**
 * Por que este teste existe: a tela mostrava `—` em toda linha, porque só lia
 * `details.profile_name`. As RPCs de membro gravam o afetado em `details.member_name`
 * e o convite revogado fica sem nome nenhum, aparecendo cru para quem audita.
 */
const f = vi.hoisted(() => ({ logs: [] as unknown[] }));

vi.mock('@/hooks/team-chat/useDepartmentManagement', () => ({
  useDepartmentAuditLogs: () => ({ data: f.logs, isLoading: false }),
}));

import { DepartmentAuditView } from '@/components/team-chat/department-management/DepartmentAuditView';

function log(action: string, details: Record<string, unknown>) {
  return {
    id: `${action}-${JSON.stringify(details)}`,
    department_id: 'dep-1',
    action,
    profile_id: 'perfil-1',
    details,
    created_at: '2026-12-22T10:00:00Z',
  };
}

describe('DepartmentAuditView', () => {
  it('mostra o membro afetado e não o ator', () => {
    f.logs = [log('member_added', { profile_name: 'Gestor', member_name: 'Maria Souza' })];
    render(<DepartmentAuditView departmentId="dep-1" />);
    expect(screen.getByText('Maria Souza')).toBeTruthy();
  });

  it('rotula convite revogado quando só existe o id do convite', () => {
    f.logs = [log('invite_revoked', { invite_id: 'a1b2c3d4-0000-0000-0000-000000000000' })];
    render(<DepartmentAuditView departmentId="dep-1" />);
    expect(screen.getByText('Convite a1b2c3d4')).toBeTruthy();
  });

  it('dá nome legível a verbo que antes aparecia cru', () => {
    f.logs = [log('access_requested', {})];
    render(<DepartmentAuditView departmentId="dep-1" />);
    expect(screen.getByText('Acesso solicitado')).toBeTruthy();
  });
});
