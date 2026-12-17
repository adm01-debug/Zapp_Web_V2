import { describe, it, expect, vi, beforeEach } from 'vitest';

const insert = vi.fn().mockResolvedValue({ error: null });
const from = vi.fn(() => ({ insert }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (...args: unknown[]) => from(...(args as [])) },
}));

import {
  EXTERNAL_HANDOFF_ACTION,
  canalDeHandoff,
  registrarHandoffExterno,
} from '@/lib/security/externalHandoff';

describe('encaminhamento para app externo (SEC-SAIDAS_DE_INFORMACAO-10)', () => {
  beforeEach(() => {
    insert.mockClear();
    from.mockClear();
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

    expect(from).toHaveBeenCalledWith('audit_logs');
    expect(insert).toHaveBeenCalledTimes(1);
    const linha = insert.mock.calls[0][0];
    expect(linha.action).toBe(EXTERNAL_HANDOFF_ACTION);
    expect(linha.entity_type).toBe('external_handoff');
    expect(linha.details).toMatchObject({
      channel: 'whatsapp',
      destination: 'https://wa.me/5511999999999',
      origin: 'lista-de-contatos',
    });
  });

  it('não lança quando a trilha falha (o clique segue)', async () => {
    insert.mockRejectedValueOnce(new Error('sem rede'));
    await expect(registrarHandoffExterno('email', 'mailto:a@b.com', 'cartao')).resolves.toBeUndefined();
  });
});
