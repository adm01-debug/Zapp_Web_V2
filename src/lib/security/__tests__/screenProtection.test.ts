import { describe, it, expect, vi, beforeEach } from 'vitest';

const rpc = vi.fn().mockResolvedValue({ error: null });

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...(args as [])) },
}));

const avisar = vi.fn();
const alertar = vi.fn();
vi.mock('sonner', () => ({ toast: { warning: (...args: unknown[]) => avisar(...args) } }));
vi.mock('@/lib/errorReporter', () => ({ reportClientError: (...args: unknown[]) => alertar(...args) }));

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
    rpc.mockClear();
    avisar.mockClear();
    alertar.mockClear();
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

    // INSERT direto em audit_logs é recusado pelo banco: só a RPC grava.
    expect(rpc).toHaveBeenCalledTimes(1);
    const [funcao, linha] = rpc.mock.calls[0];
    expect(funcao).toBe('log_audit_event');
    expect(linha.p_action).toBe(SCREEN_PROTECTION_ACTION);
    expect(linha.p_entity_type).toBe('screen_protection');
    expect(linha.p_details).toMatchObject({ enabled: false, origin: 'sino-protecao-de-tela' });
  });

  it('registra também o religar (a trilha mostra as duas pontas)', async () => {
    await alternarProtecaoDeTela('ajustes-seguranca');
    await alternarProtecaoDeTela('ajustes-seguranca');

    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc.mock.calls[1][1].p_details.enabled).toBe(true);
  });

  it('a mudança local não é desfeita quando a trilha falha', async () => {
    rpc.mockRejectedValueOnce(new Error('sem rede'));

    await expect(alternarProtecaoDeTela('ajustes-seguranca')).resolves.toBe(false);
    expect(localStorage.getItem(SCREEN_PROTECTION_STORAGE_KEY)).toBe('false');
    expect(avisar).toHaveBeenCalledTimes(1);
    expect(alertar).toHaveBeenCalledTimes(1);
  });
});
