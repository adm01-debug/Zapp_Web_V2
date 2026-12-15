import { describe, it, expect } from 'vitest';
import {
  mapMetricasEnvio,
  mapMetricasOperacao,
  mapSerieAutenticacao,
  janelaDaSerieAuth,
} from '../useMetricasOperacao';

describe('mapMetricasEnvio', () => {
  it('rejeita corpo sem totals (não inventa zeros)', () => {
    expect(mapMetricasEnvio(null)).toBeNull();
    expect(mapMetricasEnvio({})).toBeNull();
    expect(mapMetricasEnvio([])).toBeNull();
  });

  it('latência nula continua nula (não vira 0 ms)', () => {
    const r = mapMetricasEnvio({ totals: { total: 0 }, latency_p95_ms: null });
    expect(r?.latenciaP95Ms).toBeNull();
    expect(r?.porStatus.total).toBe(0);
  });

  it('numéricos vindos como texto do PostgREST (numeric) viram número', () => {
    const r = mapMetricasEnvio({ totals: { total: '5', failed: '1' }, failure_rate: '0.2000', avg_attempts: '1.50', latency_p95_ms: '1234.5' });
    expect(r?.taxaFalha).toBe(0.2);
    expect(r?.mediaTentativas).toBe(1.5);
    expect(r?.latenciaP95Ms).toBe(1234.5);
    expect(r?.porStatus.falhas).toBe(1);
  });
});

describe('mapMetricasOperacao', () => {
  it('exige as duas listas', () => {
    expect(mapMetricasOperacao({ connections: [] })).toBeNull();
    expect(mapMetricasOperacao({ queues: [] })).toBeNull();
    expect(mapMetricasOperacao({ connections: [], queues: [] })).not.toBeNull();
  });

  it('espera nula fica nula; conexão sem nome ganha rótulo', () => {
    const r = mapMetricasOperacao({
      connections: [{ connection_id: null, connection_name: null, incoming: 1, outgoing: 2, failed: 0 }],
      queues: [{ queue_id: 'q', queue_name: 'F', answered: 0, avg_wait_seconds: null, p95_wait_seconds: null }],
    });
    expect(r?.conexoes[0].nome).toBe('Conexão sem nome');
    expect(r?.filas[0].esperaMediaSeg).toBeNull();
  });
});

describe('mapSerieAutenticacao', () => {
  it('só aceita lista', () => {
    expect(mapSerieAutenticacao({})).toBeNull();
    expect(mapSerieAutenticacao([])).toEqual([]);
  });
});

describe('janelaDaSerieAuth', () => {
  it('24h fica 24h; 7d e 30d usam 7d (a série não tem 30 dias)', () => {
    expect(janelaDaSerieAuth('24h')).toBe('24h');
    expect(janelaDaSerieAuth('7d')).toBe('7d');
    expect(janelaDaSerieAuth('30d')).toBe('7d');
  });
});
