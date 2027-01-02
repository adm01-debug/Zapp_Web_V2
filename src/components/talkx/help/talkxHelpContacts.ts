/**
 * X191 — contatos da Ajuda ("Falar com suporte" e "Falar com especialista").
 *
 * Moram em `talkx_settings` (chaves `support_contact` e `specialist_contact`) e
 * nascem vazios: enquanto o dono não cadastrar o destino, o botão fica
 * desabilitado com o motivo. O endereço é sempre montado aqui a partir do
 * destino validado, nunca lido pronto do banco.
 */
import type { SettingRow } from '@/hooks/integrations/useTalkXSettings';

export const HELP_CONTACT_KEYS = ['support_contact', 'specialist_contact'] as const;
export type HelpContactKey = (typeof HELP_CONTACT_KEYS)[number];

export const HELP_CONTACT_CHANNELS = ['whatsapp', 'chat_interno', 'email'] as const;
export type HelpContactChannel = (typeof HELP_CONTACT_CHANNELS)[number];

export const HELP_CONTACT_CHANNEL_LABEL: Record<HelpContactChannel, string> = {
  whatsapp: 'WhatsApp',
  chat_interno: 'Chat interno',
  email: 'E-mail',
};

export interface HelpContact {
  canal: HelpContactChannel;
  destino: string;
  horario: string;
}

const EMAIL = /^[^\s@<>?&]+@[^\s@<>?&]+\.[^\s@<>?&]+$/;

export function isHelpContactKey(key: string): key is HelpContactKey {
  return (HELP_CONTACT_KEYS as readonly string[]).includes(key);
}

/** Motivo de o destino não servir para o canal; `null` = válido. */
export function helpContactProblem(canal: HelpContactChannel, destino: string): string | null {
  const value = destino.trim();
  if (canal === 'whatsapp') {
    const digits = value.replace(/\D/g, '');
    return digits.length >= 12 && digits.length <= 15
      ? null
      : 'Informe o número com código do país e DDD, por exemplo 55 11 91234-5678.';
  }
  if (canal === 'email') return EMAIL.test(value) ? null : 'Informe um e-mail válido.';
  return value ? null : 'Informe o nome da pessoa ou do grupo no chat interno.';
}

/** Valor ausente, vazio ou inválido vira `null`: sem destino bom não há botão ativo. */
export function parseHelpContact(raw: unknown): HelpContact | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { canal, destino, horario } = raw as Record<string, unknown>;
  if (typeof canal !== 'string' || !(HELP_CONTACT_CHANNELS as readonly string[]).includes(canal)) return null;
  if (typeof destino !== 'string') return null;
  const channel = canal as HelpContactChannel;
  if (helpContactProblem(channel, destino)) return null;
  return {
    canal: channel,
    destino: destino.trim(),
    horario: typeof horario === 'string' ? horario.trim() : '',
  };
}

export function hasHelpContactRow(rows: SettingRow[], key: HelpContactKey): boolean {
  return rows.map((row) => row.key).includes(key);
}

export function readHelpContact(rows: SettingRow[] | undefined, key: HelpContactKey): HelpContact | null {
  return parseHelpContact(new Map(rows?.map((row) => [row.key, row.value])).get(key));
}

/** Endereço do canal externo; o chat interno abre dentro do sistema e devolve `null`. */
export function helpContactHref(contact: HelpContact): string | null {
  if (contact.canal === 'whatsapp') return `https://wa.me/${contact.destino.replace(/\D/g, '')}`;
  if (contact.canal === 'email') return `mailto:${contact.destino}`;
  return null;
}
