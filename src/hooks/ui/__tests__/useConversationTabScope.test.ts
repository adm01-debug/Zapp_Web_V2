import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useConversationTabScope } from '@/hooks/ui/useConversationTabScope';

function montar(tabInicial: 'chat' | 'notes' = 'chat', contato: string | null = null) {
  const definirAbaExterna = vi.fn();
  const utils = renderHook(
    ({ tab, contatoAtual }: { tab: 'chat' | 'notes'; contatoAtual: string | null }) =>
      useConversationTabScope(contatoAtual, tab, definirAbaExterna),
    { initialProps: { tab: tabInicial, contatoAtual: contato } },
  );
  return { ...utils, definirAbaExterna };
}

describe('useConversationTabScope (ponto 2: aba como filtro do escopo)', () => {
  it('vale a preferencia restaurada na primeira conversa apos o reload', () => {
    const { result } = montar('notes', 'c1');

    expect(result.current.activeTab).toBe('notes');
    expect(result.current.scopeKey).toBe('c1:notes');
    expect(result.current.isChatScope).toBe(false);
  });

  it('trocar de conversa volta ao chat (escopo novo, sem vazar a aba)', () => {
    const { result, rerender } = montar('notes', 'c1');

    act(() => {
      result.current.setActiveTab('chat');
    });
    rerender({ tab: 'notes', contatoAtual: 'c2' });

    expect(result.current.activeTab).toBe('chat');
    expect(result.current.scopeKey).toBe('c2:chat');
    expect(result.current.isChatScope).toBe(true);
  });

  it('trocar o canal espelha no estado externo e ancora no contato', () => {
    const { result, definirAbaExterna } = montar('chat', 'c1');

    act(() => {
      result.current.setActiveTab('notes');
    });

    expect(result.current.activeTab).toBe('notes');
    expect(definirAbaExterna).toHaveBeenCalledWith('notes');
    expect(result.current.scopeKey).toBe('c1:notes');
  });
});
