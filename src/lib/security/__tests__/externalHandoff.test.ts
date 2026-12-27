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
  EXTERNAL_HANDOFF_ACTION,
  canalDeHandoff,
  registrarHandoffExterno,
} from '@/lib/security/externalHandoff';

describe('encaminhamento para app externo (SEC-SAIDAS_DE_INFORMACAO-10)', () => {
  beforeEach(() => {
    rpc.mockClear();
    avisar.mockClear();
    alertar.mockClear();
  });

  it('reconhece WhatsApp, e-mail e telefone pelo link', () => {
    expect(canalDeHandoff('https://wa.me/5511999999999')).toBe('whatsapp');
    expect(canalDeHandoff('https://api.whatsapp.com/send?phone=5511')).toBe('whatsapp');
    expect(canalDeHandoff('mailto:cliente@empresa.com')).toBe('email');
    expect(canalDeHandoff('tel:+551140028922')).toBe('telefone');
    expect(canalDeHandoff('https://app.exemplo.com/conversa/1')).toBeNull();
    expect(canalDeHandoff('/inbox')).toBeNull();
  });

  it('grava o disparo em audit_logs com canal, destino e origem', async () => {
    await registrarHandoffExterno('whatsapp', 'https://wa.me/5511999999999', 'lista-de-contatos');

    // INSERT direto em audit_logs é recusado pelo banco: só a RPC grava.
    expect(rpc).toHaveBeenCalledTimes(1);
    const [funcao, linha] = rpc.mock.calls[0];
    expect(funcao).toBe('log_audit_event');
    expect(linha.p_action).toBe(EXTERNAL_HANDOFF_ACTION);
    expect(linha.p_entity_type).toBe('external_handoff');
    expect(linha.p_details).toMatchObject({
      channel: 'whatsapp',
      destination: 'https://wa.me/5511999999999',
      origin: 'lista-de-contatos',
    });
  });

  it('não lança quando a trilha falha (o clique segue)', async () => {
    rpc.mockRejectedValueOnce(new Error('sem rede'));
    await expect(registrarHandoffExterno('email', 'mailto:a@b.com', 'cartao')).resolves.toBeUndefined();
  });

  it('gravação recusada: a tela avisa e o alerta registra, sem levar o dado do cliente', async () => {
    rpc.mockResolvedValueOnce({ error: { message: 'permission denied for table audit_logs' } });
    await registrarHandoffExterno('email', 'mailto:cliente@empresa.com', 'cartao');

    expect(avisar).toHaveBeenCalledTimes(1);
    expect(avisar.mock.calls[0][0]).toMatch(/não ficou registrada.*pode continuar/i);
    expect(alertar).toHaveBeenCalledTimes(1);
    expect(String(alertar.mock.calls[0][0])).toContain('trilha_nao_gravada: external_handoff');
    expect(JSON.stringify(alertar.mock.calls[0][1])).not.toContain('cliente@empresa.com');
  });

  it('gravou: nenhum aviso nem alerta', async () => {
    await registrarHandoffExterno('whatsapp', 'https://wa.me/5511999999999', 'cartao');
    expect(avisar).not.toHaveBeenCalled();
    expect(alertar).not.toHaveBeenCalled();
  });
});
