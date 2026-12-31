import { describe, it, expect } from 'vitest';
import {
  selectUnstableConnections,
  UNSTABLE_WINDOW_MS,
} from '@/lib/connection-alert-rules';
import type { ConnectionHealth, DisconnectEvent } from '@/hooks/connections/useConnectionsHealth';

/**
 * Issue #299, peça 1 — "conexão instável" quer dizer CAIU E VOLTOU dentro da
 * janela. Queda que continua fora do ar é do `EvolutionDisconnectBanner`, e queda
 * antiga já não interessa ao atendente.
 */
const conexao = (id: string, healthy: boolean): ConnectionHealth => ({
  id,
  name: `Conexão ${id}`,
  phoneNumber: null,
  instanceId: `inst-${id}`,
  status: healthy ? 'connected' : 'disconnected',
  isDefault: false,
  healthy,
});

const queda = (connectionId: string, at: number): DisconnectEvent => ({
  connectionId,
  instanceId: `inst-${connectionId}`,
  name: `Conexão ${connectionId}`,
  at,
});

const NOW = 1_800_000_000_000;

describe('selectUnstableConnections', () => {
  it('marca a conexão que caiu dentro da janela e voltou', () => {
    const resultado = selectUnstableConnections(
      [conexao('a', true)],
      [queda('a', NOW - 60_000)],
      NOW,
    );
    expect(resultado).toEqual([{ id: 'a', name: 'Conexão a', droppedAt: NOW - 60_000 }]);
  });

  it('ignora queda fora da janela de 10 minutos', () => {
    const resultado = selectUnstableConnections(
      [conexao('a', true)],
      [queda('a', NOW - UNSTABLE_WINDOW_MS - 1)],
      NOW,
    );
    expect(resultado).toEqual([]);
  });

  it('ignora conexão que continua fora do ar (é do banner de desconexão)', () => {
    const resultado = selectUnstableConnections(
      [conexao('a', false)],
      [queda('a', NOW - 60_000)],
      NOW,
    );
    expect(resultado).toEqual([]);
  });

  it('uma conexão instável aparece uma vez só, com a queda mais recente', () => {
    const resultado = selectUnstableConnections(
      [conexao('a', true)],
      [queda('a', NOW - 30_000), queda('a', NOW - 5 * 60_000)],
      NOW,
    );
    expect(resultado).toHaveLength(1);
    expect(resultado[0].droppedAt).toBe(NOW - 30_000);
  });
});
