import { describe, it, expect, vi, beforeEach } from 'vitest';

const insert = vi.fn().mockResolvedValue({ error: null });
const from = vi.fn(() => ({ insert }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (...args: unknown[]) => from(...(args as [])) },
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
    insert.mockClear();
    from.mockClear();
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

  it('registra quem desligou em audit_logs, com o lugar da mudança', async () => {
    await alternarProtecaoDeTela('sino-protecao-de-tela');

    expect(from).toHaveBeenCalledWith('audit_logs');
    expect(insert).toHaveBeenCalledTimes(1);
    const linha = insert.mock.calls[0][0];
    expect(linha.action).toBe(SCREEN_PROTECTION_ACTION);
    expect(linha.entity_type).toBe('screen_protection');
    expect(linha.details).toMatchObject({ enabled: false, origin: 'sino-protecao-de-tela' });
  });

  it('registra também o religar (a trilha mostra as duas pontas)', async () => {
    await alternarProtecaoDeTela('ajustes-seguranca');
    await alternarProtecaoDeTela('ajustes-seguranca');

    expect(insert).toHaveBeenCalledTimes(2);
    expect(insert.mock.calls[1][0].details.enabled).toBe(true);
  });

  it('a mudança local não é desfeita quando a trilha falha', async () => {
    insert.mockRejectedValueOnce(new Error('sem rede'));

    await expect(alternarProtecaoDeTela('ajustes-seguranca')).resolves.toBe(false);
    expect(localStorage.getItem(SCREEN_PROTECTION_STORAGE_KEY)).toBe('false');
  });
});
