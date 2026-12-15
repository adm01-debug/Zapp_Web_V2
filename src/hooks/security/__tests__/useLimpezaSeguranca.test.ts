import { describe, it, expect } from 'vitest';
import { mapResultadoLimpeza, mensagemDeRecusa } from '../useLimpezaSeguranca';

describe('mapResultadoLimpeza', () => {
  it('corpo sem success:true nunca é sucesso', () => {
    expect(mapResultadoLimpeza(null)).toBeNull();
    expect(mapResultadoLimpeza({})).toBeNull();
    expect(mapResultadoLimpeza({ deleted_logs: 5 })).toBeNull();
    expect(mapResultadoLimpeza({ success: false, deleted_logs: 5 })).toBeNull();
  });

  it('lê os três contadores e a hora', () => {
    const r = mapResultadoLimpeza({ success: true, deleted_logs: 7, unblocked_ips: 2, deleted_alerts: 1, timestamp: '2026-12-07T02:00:00Z' });
    expect(r).toEqual({ logsApagados: 7, bloqueiosLiberados: 2, alertasApagados: 1, quando: '2026-12-07T02:00:00Z' });
  });

  it('contador ausente ou inválido vira 0, sem quebrar', () => {
    const r = mapResultadoLimpeza({ success: true });
    expect(r).toEqual({ logsApagados: 0, bloqueiosLiberados: 0, alertasApagados: 0, quando: null });
    expect(mapResultadoLimpeza({ success: true, deleted_logs: -3 })?.logsApagados).toBe(0);
  });
});

describe('mensagemDeRecusa', () => {
  it('403 fala de permissão, 401 de sessão, resto diz que nada foi apagado', () => {
    expect(mensagemDeRecusa(403)).toContain('administrador ou supervisor');
    expect(mensagemDeRecusa(401)).toContain('sessão');
    expect(mensagemDeRecusa(500)).toContain('nada foi apagado');
  });
});
