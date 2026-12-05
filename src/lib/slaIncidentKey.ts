// Identidade do incidente "estas conversas com SLA violado" (SLA-MON).
//
// A mesma chave é calculada aqui (monitor do navegador) e em
// `public.sla_monitor_check()` (monitor do servidor, migration
// 20261204170000_slamon_monitor_no_servidor.sql). O formato precisa bater
// byte a byte — `src/lib/__tests__/slaIncidentKey.contract.test.ts`
// confere isso contra o SQL.
export const SLA_MONITOR_SOURCE = 'sla-monitor';

function hex32(valor: number): string {
  return (valor >>> 0).toString(16).padStart(8, '0');
}

/**
 * Hash FNV-1a de 64 bits (duas passadas) sobre o conjunto ORDENADO de ids. Estável
 * entre ciclos e entre clientes. Não usa os ids crus porque uma entrada de índice
 * btree não passa de ~2,7 kB e o conjunto pode ter centenas de ids.
 */
export function slaIncidentKey(breachIds: readonly string[]): string {
  let h1 = 0x811c9dc5;
  let h2 = 0xc2b2ae35;
  for (const id of [...breachIds].sort()) {
    for (let i = 0; i < id.length; i += 1) {
      const c = id.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193);
      h2 = Math.imul(h2 ^ (c + i), 0x27d4eb2d);
    }
    h1 = Math.imul(h1 ^ 0x2c, 0x01000193); // separador: ['a','bc'] difere de ['ab','c']
    h2 = Math.imul(h2 ^ 0x2c, 0x27d4eb2d);
  }
  return `${SLA_MONITOR_SOURCE}:v1:${hex32(h1)}${hex32(h2)}`;
}
