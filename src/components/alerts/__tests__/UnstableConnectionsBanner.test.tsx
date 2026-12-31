import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';

/**
 * Issue #299, peça 1 — a faixa "Conexão X está instável" só aparece para quem
 * cuida de conexões (supervisor/admin) e respeita o interruptor `alert_on_degraded`.
 */
const h = vi.hoisted(() => ({
  isSupervisor: true,
  alertOnDegraded: true,
  connections: [] as unknown[],
  history: [] as unknown[],
}));

vi.mock('@/hooks/connections/useConnectionsHealth', () => ({
  useConnectionsHealth: () => ({ connections: h.connections, history: h.history }),
}));

vi.mock('@/hooks/system/useUserRole', () => ({
  useUserRole: () => ({ isSupervisor: h.isSupervisor }),
}));

vi.mock('@/hooks/system/useConnectionAlertPreferences', () => ({
  useConnectionAlertPreferences: () => ({ preferences: { alert_on_degraded: h.alertOnDegraded } }),
}));

import { UnstableConnectionsBanner } from '../UnstableConnectionsBanner';

const conexao = {
  id: 'c1',
  name: 'PRINCIPAL',
  phoneNumber: null,
  instanceId: 'inst-1',
  status: 'connected',
  isDefault: false,
  healthy: true,
};

const quedaRecente = {
  connectionId: 'c1',
  instanceId: 'inst-1',
  name: 'PRINCIPAL',
  at: Date.now() - 60_000,
};

describe('UnstableConnectionsBanner', () => {
  beforeEach(() => {
    h.isSupervisor = true;
    h.alertOnDegraded = true;
    h.connections = [conexao];
    h.history = [quedaRecente];
  });

  it('mostra a faixa quando a conexão caiu e voltou', () => {
    const { getByTestId, getByText } = render(<UnstableConnectionsBanner />);
    expect(getByTestId('unstable-connections-banner')).toBeTruthy();
    expect(getByText(/está instável/)).toBeTruthy();
  });

  it('não aparece com o tipo alert_on_degraded desligado', () => {
    h.alertOnDegraded = false;
    const { container } = render(<UnstableConnectionsBanner />);
    expect(container.querySelector('[data-testid="unstable-connections-banner"]')).toBeNull();
  });

  it('não aparece para agente comum (só supervisor/admin cuida de conexão)', () => {
    h.isSupervisor = false;
    const { container } = render(<UnstableConnectionsBanner />);
    expect(container.querySelector('[data-testid="unstable-connections-banner"]')).toBeNull();
  });

  it('não aparece quando não houve queda na janela', () => {
    h.history = [];
    const { container } = render(<UnstableConnectionsBanner />);
    expect(container.querySelector('[data-testid="unstable-connections-banner"]')).toBeNull();
  });
});
