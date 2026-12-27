import { registrarTrilha } from '@/lib/security/trilha';

/**
 * SEC-SAIDAS_DE_INFORMACAO-10: sair do Zapp para outro app (WhatsApp, e-mail, discador) é
 * função do produto, mas o telefone/e-mail do cliente passa a existir naquele app de
 * terceiro sem deixar rastro. Aqui o disparo é registrado em `audit_logs`
 * (action `external_handoff`), visível só para admin/supervisor. Sem trilha ou rede a
 * navegação segue normalmente (o registro nunca bloqueia o clique), e a pessoa é avisada.
 *
 * Grava pela RPC `log_audit_event` (`registrarTrilha`): `audit_logs` não aceita INSERT direto da tela.
 */
export const EXTERNAL_HANDOFF_ACTION = 'external_handoff' as const;

export type ExternalHandoffChannel = 'whatsapp' | 'email' | 'telefone';

/** Canal pelo protocolo do link; `null` para destinos do próprio app. */
export function canalDeHandoff(href: string): ExternalHandoffChannel | null {
  if (href.startsWith('mailto:')) return 'email';
  if (href.startsWith('tel:')) return 'telefone';
  if (/^https?:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(href)) return 'whatsapp';
  return null;
}

export async function registrarHandoffExterno(
  canal: ExternalHandoffChannel,
  destino: string,
  origem: string,
): Promise<void> {
  await registrarTrilha({
    action: EXTERNAL_HANDOFF_ACTION,
    entityType: 'external_handoff',
    details: { channel: canal, destination: destino, origin: origem },
  });
}
