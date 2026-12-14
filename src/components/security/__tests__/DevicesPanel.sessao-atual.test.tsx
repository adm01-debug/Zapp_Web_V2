/**
 * Sessões Ativas — qual é a "sessão atual" e qual dá para encerrar.
 *
 * Antes: `DevicesPanel` marcava a sessão atual por `session.device_id === currentDeviceId`.
 * Duas sessões abertas no MESMO aparelho (dois navegadores, janela anônima, app + web)
 * recebiam as duas o selo "Sessão atual" — e o botão "Encerrar" só aparece quando a sessão
 * NÃO é a atual, então nenhuma das duas podia ser encerrada pela tela.
 *
 * Depois: a verdade vem do servidor (`is_current` da RPC `my_active_sessions`, derivado do
 * claim `session_id` do JWT — a mesma regra que a Edge `revoke-auth-sessions` usa no
 * scope `others`).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const endSession = vi.fn();

const SESSOES = [
  {
    id: 'sess-atual',
    device_id: 'dev-1',
    ip_address: '200.0.0.1',
    user_agent: 'ua',
    started_at: '2026-12-06T10:00:00Z',
    last_activity_at: '2026-12-06T10:30:00Z',
    auth_session_id: 'auth-1',
    is_current: true,
  },
  {
    id: 'sess-outra',
    // MESMO aparelho da sessão atual: é esse o caso que o device_id confundia.
    device_id: 'dev-1',
    ip_address: '200.0.0.2',
    user_agent: 'ua',
    started_at: '2026-12-05T09:00:00Z',
    last_activity_at: '2026-12-06T09:00:00Z',
    auth_session_id: 'auth-2',
    is_current: false,
  },
];

const DISPOSITIVOS = [
  {
    id: 'dev-1',
    device_name: 'Notebook do escritório',
    browser: 'Chrome',
    os: 'Windows',
    ip_address: '200.0.0.1',
    is_trusted: true,
    last_seen_at: '2026-12-06T10:30:00Z',
  },
];

vi.mock('@/hooks/ui/useDeviceDetection', () => ({
  useDeviceDetection: () => ({
    devices: DISPOSITIVOS,
    sessions: SESSOES,
    loading: false,
    currentDeviceId: 'dev-1',
    trustDevice: vi.fn(),
    removeDevice: vi.fn(),
    endSession,
    endAllOtherSessions: vi.fn(),
    refetch: vi.fn(),
  }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { DevicesPanel } from '../DevicesPanel';

function cartaoDaSessao(ip: string): HTMLElement {
  // O IP mora num <p> junto com ícone, separador e "Ativa há ...": o texto do nó
  // não é só o IP, por isso o matcher por elemento.
  const alvo = screen.getByText(
    (_conteudo, elemento) => elemento?.tagName === 'P' && (elemento.textContent ?? '').includes(ip),
  );
  const cartao = alvo.closest('div.rounded-lg');
  if (!cartao) throw new Error(`cartão da sessão ${ip} não encontrado`);
  return cartao as HTMLElement;
}

describe('DevicesPanel — sessão atual vem do servidor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('só a sessão do JWT recebe o selo "Sessão atual"', () => {
    render(<MemoryRouter><DevicesPanel /></MemoryRouter>);
    expect(screen.getAllByText('Sessão atual')).toHaveLength(1);
    expect(within(cartaoDaSessao('200.0.0.1')).getByText('Sessão atual')).toBeTruthy();
  });

  it('a outra sessão do mesmo aparelho pode ser encerrada', () => {
    render(<MemoryRouter><DevicesPanel /></MemoryRouter>);
    const outra = cartaoDaSessao('200.0.0.2');
    expect(within(outra).getByRole('button', { name: /encerrar/i })).toBeTruthy();
    expect(within(cartaoDaSessao('200.0.0.1')).queryByRole('button', { name: /encerrar/i })).toBeNull();
  });
});
