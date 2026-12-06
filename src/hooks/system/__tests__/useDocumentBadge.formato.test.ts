/**
 * FASE F (etapa 63) — o par format/strip do título da aba. Veio de
 * `src/hooks/tasks/__tests__/useWorkItemNotifications.test.ts` quando o módulo
 * Tarefas virou a cópia `src/vendor/promo-tarefas/` (RB-007): testa um hook do
 * Zapp, não do módulo, então fica aqui.
 */
import { describe, it, expect } from 'vitest';
import { formatBadgeTitle, stripBadgeTitle } from '../useDocumentBadge';

describe('FASE F — useDocumentBadge (etapa 63)', () => {
  it('prefixa "(n) " só quando há contagem', () => {
    expect(formatBadgeTitle(3, 'Zapp')).toBe('(3) Zapp');
    expect(formatBadgeTitle(0, 'Zapp')).toBe('Zapp');
  });

  it('o par format/strip permite trocar a contagem sem acumular', () => {
    // formatBadgeTitle espera a base LIMPA; stripBadgeTitle é quem devolve a base
    // (o hook guarda a base original e nunca formata sobre o título já marcado).
    const marcado = formatBadgeTitle(2, 'Zapp');
    expect(marcado).toBe('(2) Zapp');
    expect(stripBadgeTitle(marcado)).toBe('Zapp');
    expect(stripBadgeTitle('Zapp')).toBe('Zapp');
    expect(formatBadgeTitle(5, stripBadgeTitle(marcado))).toBe('(5) Zapp');
  });
});
