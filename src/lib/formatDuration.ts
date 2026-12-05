/** Segundos em texto curto: 45s, 12min, 1h01, 2d7h. Valor inválido vira travessão. */
export function formatSegundos(segundos: number): string {
  if (!Number.isFinite(segundos) || segundos < 0) return '—';
  const s = Math.round(segundos);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.round(s / 60)}min`;
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  if (h < 24) return m > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
  const d = Math.floor(h / 24);
  return `${d}d${h % 24}h`;
}
