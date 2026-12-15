import { describe, it, expect } from 'vitest';
import { lerAmostraPrometheus, mensagemDeRecusa } from '../useSaudeSistema';

/** O corpo real da edge `metrics` (supabase/functions/metrics/index.ts). */
const CORPO = `# HELP zapp_edge_up Expositor de métricas das edges alcançável (1 = de pé).
# TYPE zapp_edge_up gauge
zapp_edge_up 1
# HELP zapp_webhook_rate_limit_rows_24h Linhas de webhook_rate_limits na janela de 24h.
# TYPE zapp_webhook_rate_limit_rows_24h gauge
zapp_webhook_rate_limit_rows_24h 1234
# HELP zapp_rate_limit_events_24h Eventos de rate_limit_logs na janela de 24h.
# TYPE zapp_rate_limit_events_24h gauge
zapp_rate_limit_events_24h 0
`;

describe('lerAmostraPrometheus', () => {
  it('lê o valor de cada métrica do corpo real', () => {
    expect(lerAmostraPrometheus(CORPO, 'zapp_edge_up')).toBe(1);
    expect(lerAmostraPrometheus(CORPO, 'zapp_webhook_rate_limit_rows_24h')).toBe(1234);
  });

  it('zero de verdade é 0, não null', () => {
    expect(lerAmostraPrometheus(CORPO, 'zapp_rate_limit_events_24h')).toBe(0);
  });

  it('métrica ausente é null (não inventa zero)', () => {
    expect(lerAmostraPrometheus(CORPO, 'zapp_query_telemetry_events_24h')).toBeNull();
  });

  it('não confunde o comentário # HELP com a amostra', () => {
    expect(lerAmostraPrometheus('# HELP zapp_edge_up 999\n', 'zapp_edge_up')).toBeNull();
  });

  it('não casa prefixo de outro nome de métrica', () => {
    expect(lerAmostraPrometheus('zapp_edge_up_total 7\n', 'zapp_edge_up')).toBeNull();
  });

  it('aceita amostra com rótulo', () => {
    expect(lerAmostraPrometheus('zapp_edge_up{instance="a"} 1\n', 'zapp_edge_up')).toBe(1);
  });

  it('corpo vazio ou não-texto é null', () => {
    expect(lerAmostraPrometheus('', 'zapp_edge_up')).toBeNull();
    expect(lerAmostraPrometheus(undefined as unknown as string, 'zapp_edge_up')).toBeNull();
  });
});

describe('mensagemDeRecusa', () => {
  it('403 fala de permissão e 401 de sessão', () => {
    expect(mensagemDeRecusa(403)).toContain('administrador ou supervisor');
    expect(mensagemDeRecusa(401)).toContain('sessão');
    expect(mensagemDeRecusa(500)).toContain('não respondeu');
  });
});
