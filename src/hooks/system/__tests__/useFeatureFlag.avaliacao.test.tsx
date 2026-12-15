/**
 * Flags avaliadas no servidor.
 *
 * O defeito medido em produção: `feature_flags` só é legível por admin/supervisor
 * (policy `feature_flags_select_admin_supervisor`). Para um atendente a tabela
 * volta VAZIA e SEM ERRO, então `useFeatureFlag` devolvia `fallback` para toda
 * chave — `inbox.talk-me`, `crm.integration` e `inbox.status-fsm` estão ligadas no
 * banco e chegavam desligadas a ele. A RPC `evaluate_feature_flags()` resolve com
 * a identidade de quem chama e aplica papel, lista, bloqueio, rollout e expiração.
 *
 * O que estes casos travam é a RESOLUÇÃO: ligada para mim, desligada de propósito,
 * chave sem linha visível e avaliação indisponível.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

const h = vi.hoisted(() => ({
  /** Linhas que a TABELA devolve (vazio = atendente barrado pelo RLS). */
  linhas: [] as Array<Record<string, unknown>>,
  erroTabela: null as { message: string } | null,
  /** Resposta da RPC. */
  avaliadas: [] as string[],
  erroRpc: null as { message: string } | null,
  chamadasRpc: [] as string[],
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        order: () =>
          Promise.resolve(
            h.erroTabela ? { data: null, error: h.erroTabela } : { data: h.linhas, error: null },
          ),
      }),
    }),
    rpc: (name: string) => {
      h.chamadasRpc.push(name);
      return Promise.resolve(
        h.erroRpc ? { data: null, error: h.erroRpc } : { data: h.avaliadas, error: null },
      );
    },
  },
}));
vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

import { useFeatureFlag } from '@/hooks/system/useFeatureFlag';

/** Renderiza as chaves pedidas e espera as duas leituras assentarem. */
async function resolver(chaves: Array<[string, boolean]>) {
  const { result } = renderHook(
    () => chaves.map(([key, fallback]) => useFeatureFlag(key, fallback)),
    { wrapper: TestQueryWrapper },
  );
  await waitFor(() => expect(h.chamadasRpc.length).toBeGreaterThan(0));
  return result;
}

describe('useFeatureFlag — avaliação no servidor', () => {
  beforeEach(() => {
    h.linhas = [];
    h.erroTabela = null;
    h.avaliadas = [];
    h.erroRpc = null;
    h.chamadasRpc = [];
  });

  it('atendente (tabela barrada pelo RLS) recebe a flag LIGADA que a RPC devolve', async () => {
    h.linhas = []; // policy de SELECT barra: zero linhas, sem erro
    h.avaliadas = ['inbox.talk-me', 'crm.integration', 'inbox.status-fsm'];

    const result = await resolver([
      ['inbox.talk-me', false],
      ['crm.integration', false],
      ['inbox.status-fsm', false],
    ]);

    await waitFor(() => expect(result.current).toEqual([true, true, true]));
  });

  it('chave visível na tabela e fora da avaliação fica DESLIGADA, não vira fallback', async () => {
    // `chat_message_actions` no banco: enabled = true, rollout = 0 — a RPC não a
    // devolve. Com `fallback = true` o antigo caminho a ligaria para todos.
    h.linhas = [
      { key: 'chat_message_actions', enabled: true, description: null, updated_at: 'x' },
    ];
    h.avaliadas = [];

    const result = await resolver([['chat_message_actions', true]]);

    await waitFor(() => expect(result.current).toEqual([false]));
  });

  it('chave sem linha visível mantém o padrão de quem chama', async () => {
    // `contacts.v2.*` nasce sem linha e liga por padrão; `video_call` nasce desligada.
    h.linhas = [];
    h.avaliadas = ['inbox.talk-me'];

    const result = await resolver([
      ['contacts.v2.cards', true],
      ['video_call', false],
    ]);

    await waitFor(() => expect(result.current).toEqual([true, false]));
  });

  it('RPC indisponível volta ao caminho da tabela (admin segue vendo `enabled`)', async () => {
    h.erroRpc = { message: 'permission denied' };
    h.linhas = [
      { key: 'inbox.talk-me', enabled: true, description: null, updated_at: 'x' },
      { key: 'chat_requeue_button', enabled: false, description: null, updated_at: 'x' },
    ];

    const result = await resolver([
      ['inbox.talk-me', false],
      ['chat_requeue_button', true],
      ['video_call', false],
    ]);

    await waitFor(() => expect(result.current).toEqual([true, false, false]));
  });

  it('N chaves na mesma tela custam UMA chamada da RPC', async () => {
    h.avaliadas = ['inbox.talk-me'];

    await resolver([
      ['inbox.talk-me', false],
      ['crm.integration', false],
      ['video_call', false],
      ['contacts.v2.cards', true],
    ]);

    await waitFor(() => expect(h.chamadasRpc).toEqual(['evaluate_feature_flags']));
  });
});
