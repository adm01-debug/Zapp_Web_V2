import { describe, expect, it } from 'vitest';
import { avaliarManutencao, motivoDaManutencao } from '../useMensagemBloqueadaPorManutencao';

const AGORA = Date.parse('2026-12-05T12:00:00.000Z');

describe('avaliarManutencao', () => {
  it('trava com janela futura e devolve o motivo', () => {
    const r = avaliarManutencao({ active: true, until: '2026-12-05T15:00:00.000Z' }, AGORA);
    expect(r.bloqueada).toBe(true);
    expect(r.until).toBe('2026-12-05T15:00:00.000Z');
    expect(r.motivo).toContain('WhatsApp em manutenção até');
  });

  it('não trava quando a janela já venceu, mesmo que a edge diga ativa', () => {
    expect(avaliarManutencao({ active: true, until: '2026-12-05T11:59:59.000Z' }, AGORA).bloqueada).toBe(false);
  });

  it('não trava sem active=true ou sem data válida', () => {
    expect(avaliarManutencao({ active: false, until: '2026-12-05T15:00:00.000Z' }, AGORA).bloqueada).toBe(false);
    expect(avaliarManutencao({ active: true, until: null }, AGORA).bloqueada).toBe(false);
    expect(avaliarManutencao({ active: true, until: 'amanhã' }, AGORA).bloqueada).toBe(false);
    expect(avaliarManutencao(null, AGORA).bloqueada).toBe(false);
  });

  it('o motivo mostra o fim no fuso do app (Brasília), não no do dispositivo', () => {
    // 15:00Z = 12:00 em São Paulo (BRT, UTC-3).
    expect(motivoDaManutencao('2026-12-05T15:00:00.000Z')).toContain('05/12/2026, 12:00');
  });
});
