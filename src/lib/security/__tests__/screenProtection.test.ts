import { describe, it, expect, vi, beforeEach } from 'vitest';

const logAudit = vi.fn().mockResolvedValue(undefined);

vi.mock('@/lib/audit', () => ({
  logAudit: (...args: unknown[]) => logAudit(...args),
}));

import {
  SCREEN_PROTECTION_ACTION,
  SCREEN_PROTECTION_CHANGE_EVENT,
  SCREEN_PROTECTION_STORAGE_KEY,
  alternarProtecaoDeTela,
  lerProtecaoDeTela,
} from '@/lib/security/screenProtection';

describe('proteção de tela (SEC-SAIDAS_DE_INFORMACAO-07)', () => {
  beforeEach(() => {
    localStorage.clear();
    logAudit.mockClear();
  });

  it('nasce ligada quando não há preferência salva', () => {
    expect(lerProtecaoDeTela()).toBe(true);
  });

  it('desligar persiste no armazenamento e avisa as outras telas', async () => {
    const ouvinte = vi.fn();
    window.addEventListener(SCREEN_PROTECTION_CHANGE_EVENT, ouvinte);

    const novo = await alternarProtecaoDeTela('ajustes-seguranca');

    expect(novo).toBe(false);
    expect(localStorage.getItem(SCREEN_PROTECTION_STORAGE_KEY)).toBe('false');
    expect(ouvinte).toHaveBeenCalledTimes(1);
    window.removeEventListener(SCREEN_PROTECTION_CHANGE_EVENT, ouvinte);
  });

  it('registra quem desligou na trilha de auditoria, com o lugar da mudança', async () => {
    await alternarProtecaoDeTela('sino-protecao-de-tela');

    expect(logAudit).toHaveBeenCalledTimes(1);
    expect(logAudit).toHaveBeenCalledWith({
      action: SCREEN_PROTECTION_ACTION,
      entityType: 'screen_protection',
      details: expect.objectContaining({ enabled: false, origin: 'sino-protecao-de-tela' }),
    });
  });

  it('registra também o religar (a trilha mostra as duas pontas)', async () => {
    await alternarProtecaoDeTela('ajustes-seguranca');
    await alternarProtecaoDeTela('ajustes-seguranca');

    expect(logAudit).toHaveBeenCalledTimes(2);
    expect(logAudit.mock.calls[1][0].details.enabled).toBe(true);
  });

  it('a mudança local não é desfeita quando a trilha falha', async () => {
    logAudit.mockRejectedValueOnce(new Error('sem rede'));

    await expect(alternarProtecaoDeTela('ajustes-seguranca')).resolves.toBe(false);
    expect(localStorage.getItem(SCREEN_PROTECTION_STORAGE_KEY)).toBe('false');
  });
});
