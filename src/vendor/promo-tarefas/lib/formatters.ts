/**
 * Recorte de `src/lib/formatters.ts` do Zapp Web V2: só as duas funções de telefone
 * que `lib/calls/phone.ts` usa (texto idêntico ao original).
 */

// ─── Phone Formatting ───────────────────────────────────────────────

/**
 * Clean phone number to digits only (removes +, spaces, dashes, parens)
 */
export function cleanPhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

/**
 * Format a Brazilian phone number: (11) 99999-9999
 */
export function formatBrazilianPhone(phone: string): string {
  const digits = cleanPhone(phone);
  // Remove country code 55 if present
  const local = digits.startsWith('55') && digits.length > 11 ? digits.slice(2) : digits;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return phone; // Return original if format unknown
}
