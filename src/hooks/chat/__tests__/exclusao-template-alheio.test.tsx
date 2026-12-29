/**
 * RLS só deixa o dono excluir e editar message_templates. Para a linha de outra
 * pessoa o PostgREST responde sem erro e com 0 linhas: isso não é sucesso.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const h = vi.hoisted(() => ({
  from: vi.fn(),
  toast: vi.fn(),
  sonnerSuccess: vi.fn(),
  sonnerError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: h.from } }));
vi.mock('@/hooks/auth/useAuth', () => {
  const user = { id: 'u1' };
  return { useAuth: () => ({ user }) };
});
vi.mock('@/hooks/ui/use-toast', () => ({ useToast: () => ({ toast: h.toast }) }));
vi.mock('sonner', () => ({ toast: { success: h.sonnerSuccess, error: h.sonnerError } }));
vi.mock('@/lib/logger', () => ({ log: { error: vi.fn(), debug: vi.fn(), info: vi.fn() } }));

import { useQuickReplies } from '@/hooks/chat/useQuickReplies';
import { useMessageTemplates } from '@/hooks/chat/useMessageTemplates';

const alheio = { id: 't1', user_id: 'u2', title: 'Saudação', content: 'Olá', shortcut: null, category: 'geral', is_global: true, use_count: 0 };
const favoritos = JSON.stringify([{ id: 'f1', templateId: 't1', order: 0 }]);

/** `linhas` = o que o banco devolve no delete e no update com `.select('id')`. */
function banco(linhas: { id: string }[]) {
  const listagem = { order: () => Promise.resolve({ data: [alheio], error: null }) };
  const escrita = () => ({ eq: () => ({ select: () => Promise.resolve({ data: linhas, error: null }) }) });
  h.from.mockReturnValue({ select: () => ({ ...listagem, or: () => listagem }), delete: escrita, update: escrita });
}

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
);

async function excluirRespostaRapida() {
  const { result } = renderHook(() => useQuickReplies(), { wrapper });
  await waitFor(() => expect(result.current.templates).toHaveLength(1));
  await act(async () => { result.current.deleteTemplate('t1'); });
}

describe('exclusão de template de outra pessoa', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('quick-reply-favorites', favoritos);
  });

  it('resposta rápida: 0 linhas avisa erro e mantém o favorito', async () => {
    banco([]);
    await excluirRespostaRapida();
    await waitFor(() => expect(h.sonnerError).toHaveBeenCalledWith(expect.stringContaining('só quem criou')));
    expect(h.sonnerSuccess).not.toHaveBeenCalled();
    expect(localStorage.getItem('quick-reply-favorites')).toBe(favoritos);
  });

  it('resposta rápida: linha excluída confirma e remove o favorito', async () => {
    banco([{ id: 't1' }]);
    await excluirRespostaRapida();
    await waitFor(() => expect(h.sonnerSuccess).toHaveBeenCalledWith('Resposta rápida excluída!'));
    expect(localStorage.getItem('quick-reply-favorites')).toBe('[]');
  });

  it('template: excluir só confirma quando o banco afetou a linha', async () => {
    const { result } = renderHook(() => useMessageTemplates());
    const excluir = async () => {
      let ok: boolean | undefined;
      await act(async () => { ok = await result.current.deleteTemplate('t1'); });
      return ok;
    };

    banco([]);
    expect(await excluir()).toBe(false);
    expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Erro ao excluir', variant: 'destructive' }));
    expect(h.toast).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Template excluído' }));

    banco([{ id: 't1' }]);
    expect(await excluir()).toBe(true);
    expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Template excluído' }));
  });

  it('template: editar só confirma quando o banco afetou a linha', async () => {
    const { result } = renderHook(() => useMessageTemplates());
    const editar = async () => {
      let ok: boolean | undefined;
      await act(async () => { ok = await result.current.updateTemplate({ ...alheio, title: 'Novo' }); });
      return ok;
    };

    banco([]);
    expect(await editar()).toBe(false);
    expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Erro ao atualizar', variant: 'destructive' }));
    expect(h.toast).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Template atualizado!' }));

    banco([{ id: 't1' }]);
    expect(await editar()).toBe(true);
    expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Template atualizado!' }));
  });
});
