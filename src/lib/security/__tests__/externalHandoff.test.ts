import { describe, it, expect, vi, beforeEach } from 'vitest';

const logAudit = vi.fn().mockResolvedValue(undefined);

vi.mock('@/lib/audit', () => ({
  logAudit: (...args: unknown[]) => logAudit(...args),
}));

import {
  EXTERNAL_HANDOFF_ACTION,
  canalDeHandoff,
  registrarHandoffExterno,
} from '@/lib/security/externalHandoff';

describe('encaminhamento para app externo (SEC-SAIDAS_DE_INFORMACAO-10)', () => {
  beforeEach(() => {
    logAudit.mockClear();
  });

  it('reconhece WhatsApp, e-mail e telefone pelo link', () => {
    expect(canalDeHandoff('https://wa.me/5511999999999')).toBe('whatsapp');
    expect(canalDeHandoff('https://api.whatsapp.com/send?phone=5511')).toBe('whatsapp');
    expect(canalDeHandoff('mailto:cliente@empresa.com')).toBe('email');
    expect(canalDeHandoff('tel:+551140028922')).toBe('telefone');
    expect(canalDeHandoff('https://app.exemplo.com/conversa/1')).toBeNull();
    expect(canalDeHandoff('/inbox')).toBeNull();
  });

  it('grava o disparo na trilha de auditoria com canal, destino e origem', async () => {
    await registrarHandoffExterno('whatsapp', 'https://wa.me/5511999999999', 'lista-de-contatos');

    expect(logAudit).toHaveBeenCalledTimes(1);
    expect(logAudit).toHaveBeenCalledWith({
      action: EXTERNAL_HANDOFF_ACTION,
      entityType: 'external_handoff',
      details: {
        channel: 'whatsapp',
        destination: 'https://wa.me/5511999999999',
        origin: 'lista-de-contatos',
      },
    });
  });

  it('não lança quando a trilha falha (o clique segue)', async () => {
    logAudit.mockRejectedValueOnce(new Error('sem rede'));
    await expect(registrarHandoffExterno('email', 'mailto:a@b.com', 'cartao')).resolves.toBeUndefined();
  });
});
