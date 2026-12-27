import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

function resultChain(result: Record<string, unknown>) {
  const obj: Record<string, unknown> = {};
  obj.eq = vi.fn(() => obj);
  obj.gt = vi.fn(() => obj);
  obj.order = vi.fn(() => obj);
  obj.select = vi.fn(() => obj);
  obj.in = vi.fn(() => obj);
  obj.single = vi.fn(() => obj);
  obj.maybeSingle = vi.fn(() => obj);
  obj.then = (resolve: (v: unknown) => void, reject?: (e: unknown) => void) =>
    Promise.resolve(result).then(resolve, reject);
  return obj;
}

const PROFILE_ID = 'profile-1';

let contactsSelectResult: Record<string, unknown> = { data: { assigned_to: 'agent-original' }, error: null };
let contactsUpdateResult: Record<string, unknown> = { error: null };
const contactsUpdateCalls: unknown[] = [];

let pinnedInsertResult: Record<string, unknown> = { error: null };
let pinnedDeleteResult: Record<string, unknown> = { error: null };
const pinnedDeleteCalls: Record<string, string>[] = [];
let favoriteInsertResult: Record<string, unknown> = { error: null };
let favoriteDeleteResult: Record<string, unknown> = { error: null };
let snoozeInsertResult: Record<string, unknown> = { error: null };
const snoozeInsertCalls: unknown[] = [];

let eventsInsertResult: Record<string, unknown> = { error: null };
const eventsInsertCalls: Record<string, unknown>[] = [];
let transferRpcResult: Record<string, unknown> = { data: 'event-rpc-id', error: null };
const transferRpcCalls: { name: string; args: Record<string, unknown> }[] = [];
// Arquivar/desfazer passam pela RPC de estado em lote (a MESMA do /archive),
// não por UPDATE em contacts: o responsável (assigned_to) fica intacto.
let archiveRpcResult: Record<string, unknown> = { data: null, error: null };
const archiveRpcCalls: { name: string; args: Record<string, unknown> }[] = [];
// Status atual da conversa lido antes de arquivar (o Desfazer devolve esse valor).
let contactConversationStatus = 'open';
// Status anterior que a RPC devolve (null = o mesmo da leitura prévia).
let rpcPreviousStatus: string | null = null;

// favoriteContact/unfavoriteContact disparam _favBus, que aciona um
// loadFavorites() assíncrono em segundo plano (sincroniza outras instâncias
// do hook). Sem refletir o estado real aqui, esse refetch sempre lia []
// e sobrescrevia o setFavoriteIds otimista numa corrida — precisa espelhar
// inserts/deletes de verdade, não só devolver um resultado fixo.
let fakeFavoriteRows: Array<{ contact_id: string }> = [];

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getSession: vi.fn(async () => ({ data: { session: { user: { id: 'user-1' } } }, error: null })) },
    rpc: vi.fn((name: string, args: Record<string, unknown>) => {
      if (name === 'set_conversations_status') {
        archiveRpcCalls.push({ name, args });
        if (archiveRpcResult.error) return Promise.resolve(archiveRpcResult);
        const ids = args.p_contact_ids as string[];
        return Promise.resolve({
          data: ids.map((id) => ({ contact_id: id, previous_status: rpcPreviousStatus ?? contactConversationStatus, outcome: 'changed' })),
          error: null,
        });
      }
      transferRpcCalls.push({ name, args });
      if (name === 'transfer_conversation') return Promise.resolve(transferRpcResult);
      return Promise.resolve({ data: null, error: null });
    }),
    from: vi.fn((table: string) => {
      if (table === 'profiles') {
        return { select: vi.fn(() => resultChain({ data: { id: PROFILE_ID }, error: null })) };
      }
      if (table === 'pinned_conversations') {
        return {
          select: vi.fn(() => resultChain({ data: [], error: null })),
          insert: vi.fn(() => resultChain(pinnedInsertResult)),
          delete: vi.fn(() => {
            const chain: Record<string, unknown> = {};
            const filters: Record<string, string> = {};
            chain.eq = vi.fn((column: string, value: string) => {
              filters[column] = value;
              return chain;
            });
            chain.then = (resolve: (v: unknown) => void, reject?: (e: unknown) => void) => {
              pinnedDeleteCalls.push({ ...filters });
              return Promise.resolve(pinnedDeleteResult).then(resolve, reject);
            };
            return chain;
          }),
        };
      }
      if (table === 'favorite_contacts') {
        return {
          select: vi.fn(() => resultChain({ data: fakeFavoriteRows, error: null })),
          insert: vi.fn((payload: { contact_id: string }) => {
            if (!favoriteInsertResult.error) fakeFavoriteRows = [...fakeFavoriteRows, { contact_id: payload.contact_id }];
            return resultChain(favoriteInsertResult);
          }),
          delete: vi.fn(() => {
            const chain: Record<string, unknown> = {};
            let filterContactId: string | undefined;
            chain.eq = vi.fn((column: string, value: string) => {
              if (column === 'contact_id') filterContactId = value;
              return chain;
            });
            chain.then = (resolve: (v: unknown) => void, reject?: (e: unknown) => void) => {
              if (!favoriteDeleteResult.error) {
                fakeFavoriteRows = fakeFavoriteRows.filter((r) => r.contact_id !== filterContactId);
              }
              return Promise.resolve(favoriteDeleteResult).then(resolve, reject);
            };
            return chain;
          }),
        };
      }
      if (table === 'conversation_snoozes') {
        return {
          select: vi.fn(() => resultChain({ data: [], error: null })),
          delete: vi.fn(() => resultChain({ error: null })),
          insert: vi.fn((payload: unknown) => {
            snoozeInsertCalls.push(payload);
            return resultChain(snoozeInsertResult);
          }),
        };
      }
      if (table === 'conversation_events') {
        return {
          insert: vi.fn((payload: Record<string, unknown>) => {
            eventsInsertCalls.push(payload);
            return resultChain(eventsInsertResult);
          }),
        };
      }
      if (table === 'contacts') {
        return {
          select: vi.fn((columns?: string) => resultChain(
            columns?.includes('conversation_status')
              ? { data: [{ id: 'contact-1', conversation_status: contactConversationStatus }], error: null }
              : contactsSelectResult,
          )),
          update: vi.fn((payload: unknown) => {
            contactsUpdateCalls.push(payload);
            return resultChain(contactsUpdateResult);
          }),
        };
      }
      return { select: vi.fn(() => resultChain({ data: [], error: null })) };
    }),
  },
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/undoToast', () => ({ undoToast: vi.fn() }));

import { useConversationActions } from '@/hooks/chat/useConversationActions';
import { queryClient } from '@/lib/queryClient';
import { toast } from 'sonner';
import { undoToast } from '@/lib/undoToast';
import { WAITING_CANNOT_ARCHIVE_MESSAGE } from '@/hooks/inbox/conversationArchive';

let activeUnmount: (() => void) | null = null;
function renderActionsHook() {
  const rendered = renderHook(() => useConversationActions());
  activeUnmount = rendered.unmount;
  return rendered;
}

async function withProfileReady() {
  const rendered = renderActionsHook();
  await waitFor(() => expect(rendered.result.current.profileId).toBe(PROFILE_ID));
  return rendered;
}

describe('useConversationActions', () => {
  beforeEach(() => {
    queryClient.clear();
    vi.clearAllMocks();
    contactsSelectResult = { data: { assigned_to: 'agent-original' }, error: null };
    contactsUpdateResult = { error: null };
    contactsUpdateCalls.length = 0;
    archiveRpcResult = { data: null, error: null };
    rpcPreviousStatus = null;
    archiveRpcCalls.length = 0;
    contactConversationStatus = 'open';
    pinnedInsertResult = { error: null };
    pinnedDeleteResult = { error: null };
    pinnedDeleteCalls.length = 0;
    favoriteInsertResult = { error: null };
    favoriteDeleteResult = { error: null };
    fakeFavoriteRows = [];
    snoozeInsertResult = { error: null };
    snoozeInsertCalls.length = 0;
    eventsInsertResult = { error: null };
    eventsInsertCalls.length = 0;
    transferRpcResult = { data: 'event-rpc-id', error: null };
    transferRpcCalls.length = 0;
  });

  afterEach(() => {
    activeUnmount?.();
    activeUnmount = null;
    vi.useRealTimers();
  });

  describe('archiveContact', () => {
    it('arquiva pela RPC set_conversations_status (a mesma do /archive e do lote) e NÃO mexe no responsável', async () => {
      const { result } = await withProfileReady();

      await act(async () => {
        await result.current.archiveContact('contact-1');
      });

      expect(archiveRpcCalls).toEqual([
        { name: 'set_conversations_status', args: { p_contact_ids: ['contact-1'], p_next: 'archived' } },
      ]);
      // Arquivar é mudar o ESTADO: assigned_to (o responsável) fica intacto.
      expect(contactsUpdateCalls).toEqual([]);
      expect(undoToast).toHaveBeenCalledTimes(1);
      const undoArgs = (undoToast as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(undoArgs.message).toBe('Conversa arquivada');

      await act(async () => {
        await undoArgs.onUndo();
      });

      expect(archiveRpcCalls).toEqual([
        { name: 'set_conversations_status', args: { p_contact_ids: ['contact-1'], p_next: 'archived' } },
        {
          name: 'set_conversations_status',
          args: { p_contact_ids: ['contact-1'], p_next: 'open', p_expected_current: 'archived' },
        },
      ]);
      expect(contactsUpdateCalls).toEqual([]);
    });

    it('anuncia o novo estado no evento que atualiza chip/lista sem esperar refetch', async () => {
      const seen: unknown[] = [];
      const handler = (e: Event) => seen.push((e as CustomEvent).detail);
      window.addEventListener('zapp:contact-status-changed', handler);
      try {
        const { result } = await withProfileReady();

        await act(async () => {
          await result.current.archiveContact('contact-1');
        });
        expect(seen).toEqual([{ contactId: 'contact-1', status: 'archived' }]);

        const undoArgs = (undoToast as ReturnType<typeof vi.fn>).mock.calls[0][0];
        await act(async () => {
          await undoArgs.onUndo();
        });
        expect(seen).toEqual([
          { contactId: 'contact-1', status: 'archived' },
          { contactId: 'contact-1', status: 'open' },
        ]);
      } finally {
        window.removeEventListener('zapp:contact-status-changed', handler);
      }
    });

    it('em erro na RPC, mostra toast de erro e não oferece desfazer', async () => {
      archiveRpcResult = { data: null, error: { message: 'falhou' } };
      const { result } = await withProfileReady();

      await act(async () => {
        await result.current.archiveContact('contact-1');
      });

      expect(toast.error).toHaveBeenCalledWith('Erro ao arquivar conversa');
      expect(undoToast).not.toHaveBeenCalled();
    });

    it('desfazer o arquivamento de conversa ENCERRADA devolve "resolved" (restore), não reabre como "open"', async () => {
      contactConversationStatus = 'resolved';
      const seen: unknown[] = [];
      const handler = (e: Event) => seen.push((e as CustomEvent).detail);
      window.addEventListener('zapp:contact-status-changed', handler);
      try {
        const { result } = await withProfileReady();

        await act(async () => {
          await result.current.archiveContact('contact-1');
        });
        const undoArgs = (undoToast as ReturnType<typeof vi.fn>).mock.calls[0][0];
        archiveRpcCalls.length = 0;
        seen.length = 0;
        await act(async () => {
          await undoArgs.onUndo();
        });

        // Volta a 'resolved' pelo modo restore da RPC (sem gravar outro encerramento).
        expect(archiveRpcCalls).toEqual([
          {
            name: 'set_conversations_status',
            args: { p_contact_ids: ['contact-1'], p_next: 'resolved', p_expected_current: 'archived', p_restore: true },
          },
        ]);
        expect(seen).toEqual([{ contactId: 'contact-1', status: 'resolved' }]);
      } finally {
        window.removeEventListener('zapp:contact-status-changed', handler);
      }
    });

    it('desfazer usa o status anterior CONFIRMADO pela RPC: reaberta por mensagem nova entre a leitura e o arquivamento volta a "open"', async () => {
      contactConversationStatus = 'resolved';
      rpcPreviousStatus = 'open';
      const { result } = await withProfileReady();

      await act(async () => {
        await result.current.archiveContact('contact-1');
      });
      const undoArgs = (undoToast as ReturnType<typeof vi.fn>).mock.calls[0][0];
      archiveRpcCalls.length = 0;
      await act(async () => {
        await undoArgs.onUndo();
      });

      expect(archiveRpcCalls).toEqual([
        {
          name: 'set_conversations_status',
          args: { p_contact_ids: ['contact-1'], p_next: 'open', p_expected_current: 'archived' },
        },
      ]);
    });

    it('conversa aguardando continua não arquivável: avisa e não oferece desfazer', async () => {
      contactConversationStatus = 'waiting';
      const { result } = await withProfileReady();

      await act(async () => {
        await result.current.archiveContact('contact-1');
      });

      expect(archiveRpcCalls).toEqual([]);
      expect(toast.error).toHaveBeenCalledWith(WAITING_CANNOT_ARCHIVE_MESSAGE);
      expect(undoToast).not.toHaveBeenCalled();
    });
  });

  describe('transferContact', () => {
    it('recusa transferência por conexão sem tocar o banco', async () => {
      const { result } = await withProfileReady();

      await act(async () => {
        await result.current.transferContact('contact-1', 'connection', 'conn-1');
      });

      expect(transferRpcCalls).toEqual([]);
      expect(contactsUpdateCalls).toEqual([]);
      expect(eventsInsertCalls).toEqual([]);
      expect(toast.error).toHaveBeenCalledWith('Transferência por conexão ainda não é suportada');
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('transfere para atendente pela RPC atômica com to_agent_id', async () => {
      const { result } = await withProfileReady();

      await act(async () => {
        await result.current.transferContact('contact-1', 'agent', 'agent-2');
      });

      expect(transferRpcCalls).toEqual([
        {
          name: 'transfer_conversation',
          args: {
            p_contact_id: 'contact-1',
            p_to_agent_id: 'agent-2',
            p_to_queue_id: undefined,
            p_note: undefined,
          },
        },
      ]);
      expect(contactsUpdateCalls).toEqual([]);
      expect(eventsInsertCalls).toEqual([]);
      expect(toast.success).toHaveBeenCalledWith('Chat transferido para outro atendente');
    });

    it('transfere para fila pela RPC atômica com to_queue_id', async () => {
      const { result } = await withProfileReady();

      await act(async () => {
        await result.current.transferContact('contact-1', 'queue', 'queue-2');
      });

      expect(transferRpcCalls).toEqual([
        {
          name: 'transfer_conversation',
          args: {
            p_contact_id: 'contact-1',
            p_to_agent_id: undefined,
            p_to_queue_id: 'queue-2',
            p_note: undefined,
          },
        },
      ]);
      expect(contactsUpdateCalls).toEqual([]);
      expect(eventsInsertCalls).toEqual([]);
      expect(toast.success).toHaveBeenCalledWith('Chat transferido para outra fila');
    });

    it('envia a nota opcional para a RPC em p_note', async () => {
      const { result } = await withProfileReady();

      await act(async () => {
        await result.current.transferContact('contact-1', 'queue', 'queue-2', 'cliente pediu retorno');
      });

      expect(transferRpcCalls[0]).toEqual({
        name: 'transfer_conversation',
        args: {
          p_contact_id: 'contact-1',
          p_to_agent_id: undefined,
          p_to_queue_id: 'queue-2',
          p_note: 'cliente pediu retorno',
        },
      });
      expect(contactsUpdateCalls).toEqual([]);
      expect(eventsInsertCalls).toEqual([]);
    });

    it('nota vazia ou só espaços vira p_note undefined', async () => {
      const { result } = await withProfileReady();

      await act(async () => {
        await result.current.transferContact('contact-1', 'agent', 'agent-2', '   ');
      });

      expect(transferRpcCalls[0].args).toMatchObject({
        p_to_agent_id: 'agent-2',
        p_to_queue_id: undefined,
        p_note: undefined,
      });
      expect(eventsInsertCalls).toEqual([]);
    });

    it('erro da RPC rejeita, não grava evento/update solto e não sinaliza sucesso', async () => {
      const rpcError = { message: 'falhou rpc' };
      transferRpcResult = { data: null, error: rpcError };
      const { result } = await withProfileReady();

      await act(async () => {
        await expect(
          result.current.transferContact('contact-1', 'agent', 'agent-2', 'nota')
        ).rejects.toBe(rpcError);
      });

      expect(transferRpcCalls).toHaveLength(1);
      expect(contactsUpdateCalls).toEqual([]);
      expect(eventsInsertCalls).toEqual([]);
      expect(toast.error).toHaveBeenCalledWith('Erro ao transferir conversa');
      expect(toast.success).not.toHaveBeenCalled();
    });
  });

  describe('snoozeConversation', () => {
    // Ativa fake timers só DEPOIS do profileId carregar: withProfileReady()
    // usa waitFor (poll via setInterval real) internamente — sob fake timers
    // ela trava esperando um timer que nunca dispara. O restante das chamadas
    // do hook é só await de promises encadeadas (microtasks), que fake timers
    // não afeta.
    async function withProfileReadyAndFrozenClock(now: string) {
      const rendered = await withProfileReady();
      vi.useFakeTimers();
      vi.setSystemTime(new Date(now));
      return rendered;
    }

    it('1h adia por exatamente uma hora', async () => {
      const { result } = await withProfileReadyAndFrozenClock('2026-09-24T12:00:00Z');
      await act(async () => {
        await result.current.snoozeConversation('contact-1', '1h');
      });
      const payload = snoozeInsertCalls[0] as { snooze_until: string };
      const deltaMs = new Date(payload.snooze_until).getTime() - Date.now();
      expect(deltaMs).toBe(60 * 60 * 1000);
    });

    it('3h adia por exatamente três horas', async () => {
      const { result } = await withProfileReadyAndFrozenClock('2026-09-24T12:00:00Z');
      await act(async () => {
        await result.current.snoozeConversation('contact-1', '3h');
      });
      const payload = snoozeInsertCalls[0] as { snooze_until: string };
      const deltaMs = new Date(payload.snooze_until).getTime() - Date.now();
      expect(deltaMs).toBe(3 * 60 * 60 * 1000);
    });

    it('duração desconhecida cai no default de 1h', async () => {
      const { result } = await withProfileReadyAndFrozenClock('2026-09-24T12:00:00Z');
      await act(async () => {
        await result.current.snoozeConversation('contact-1', 'bogus');
      });
      const payload = snoozeInsertCalls[0] as { snooze_until: string };
      const deltaMs = new Date(payload.snooze_until).getTime() - Date.now();
      expect(deltaMs).toBe(60 * 60 * 1000);
    });

    it('tomorrow e nextweek marcam para as 9h e ficam no futuro', async () => {
      const { result } = await withProfileReadyAndFrozenClock('2026-09-24T12:00:00Z');

      await act(async () => {
        await result.current.snoozeConversation('contact-1', 'tomorrow');
      });
      const tomorrowPayload = snoozeInsertCalls[0] as { snooze_until: string };
      const tomorrowDate = new Date(tomorrowPayload.snooze_until);
      expect(tomorrowDate.getTime()).toBeGreaterThan(Date.now());
      expect(tomorrowDate.getHours()).toBe(9);

      await act(async () => {
        await result.current.snoozeConversation('contact-1', 'nextweek');
      });
      const nextweekPayload = snoozeInsertCalls[1] as { snooze_until: string };
      const nextweekDate = new Date(nextweekPayload.snooze_until);
      expect(nextweekDate.getTime()).toBeGreaterThan(tomorrowDate.getTime());
      expect(nextweekDate.getHours()).toBe(9);
    });

    it('atualiza snoozedIds após adiar com sucesso', async () => {
      const { result } = await withProfileReadyAndFrozenClock('2026-09-24T12:00:00Z');
      expect(result.current.isSnoozed('contact-1')).toBe(false);

      await act(async () => {
        await result.current.snoozeConversation('contact-1', '1h');
      });

      expect(result.current.isSnoozed('contact-1')).toBe(true);
    });
  });

  describe('pin/favorite', () => {
    it('pinConversation marca como fixado e mostra toast', async () => {
      const { result } = await withProfileReady();

      await act(async () => {
        await result.current.pinConversation('contact-1');
      });

      expect(result.current.isPinned('contact-1')).toBe(true);
      expect(toast.success).toHaveBeenCalledWith('Conversa fixada');
    });

    it('unpinConversation desfaz a fixação', async () => {
      const { result } = await withProfileReady();
      await act(async () => {
        await result.current.pinConversation('contact-1');
      });
      expect(result.current.isPinned('contact-1')).toBe(true);

      await act(async () => {
        await result.current.unpinConversation('contact-1');
      });
      expect(result.current.isPinned('contact-1')).toBe(false);
      // Mock antigo ignorava os args do .eq() — passaria mesmo se o código
      // filtrasse pelo profileId errado ou esquecesse um dos dois filtros.
      expect(pinnedDeleteCalls).toEqual([{ contact_id: 'contact-1', pinned_by: PROFILE_ID }]);
    });

    it('favoriteContact e unfavoriteContact alternam favoriteIds', async () => {
      const { result } = await withProfileReady();

      await act(async () => {
        await result.current.favoriteContact('contact-1');
      });
      // waitFor (não expect direto): favoriteContact dispara _favBus, que
      // aciona um loadFavorites() assíncrono em segundo plano — a asserção
      // precisa esperar esse refetch assentar, não só o retorno da própria
      // chamada.
      await waitFor(() => expect(result.current.isFavorite('contact-1')).toBe(true));

      await act(async () => {
        await result.current.unfavoriteContact('contact-1');
      });
      await waitFor(() => expect(result.current.isFavorite('contact-1')).toBe(false));
    });

    it('pinConversation em erro: avisa e NÃO marca como fixado', async () => {
      pinnedInsertResult = { error: { message: 'falhou' } };
      const { result } = await withProfileReady();

      await act(async () => {
        await result.current.pinConversation('contact-1');
      });

      expect(toast.error).toHaveBeenCalledWith('Erro ao fixar conversa');
      expect(result.current.isPinned('contact-1')).toBe(false);
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('unpinConversation em erro: avisa e mantém a conversa fixada', async () => {
      const { result } = await withProfileReady();
      await act(async () => {
        await result.current.pinConversation('contact-1');
      });
      expect(result.current.isPinned('contact-1')).toBe(true);

      pinnedDeleteResult = { error: { message: 'falhou' } };
      await act(async () => {
        await result.current.unpinConversation('contact-1');
      });

      expect(toast.error).toHaveBeenCalledWith('Erro ao desafixar conversa');
      expect(result.current.isPinned('contact-1')).toBe(true);
    });

    it('favoriteContact em erro: avisa e NÃO favorita', async () => {
      favoriteInsertResult = { error: { message: 'falhou' } };
      const { result } = await withProfileReady();

      await act(async () => {
        await result.current.favoriteContact('contact-1');
      });

      expect(toast.error).toHaveBeenCalledWith('Erro ao favoritar contato');
      expect(result.current.isFavorite('contact-1')).toBe(false);
    });

    it('unfavoriteContact em erro: avisa e mantém o favorito', async () => {
      const { result } = await withProfileReady();
      await act(async () => {
        await result.current.favoriteContact('contact-1');
      });
      await waitFor(() => expect(result.current.isFavorite('contact-1')).toBe(true));

      favoriteDeleteResult = { error: { message: 'falhou' } };
      await act(async () => {
        await result.current.unfavoriteContact('contact-1');
      });

      expect(toast.error).toHaveBeenCalledWith('Erro ao remover favorito');
      await waitFor(() => expect(result.current.isFavorite('contact-1')).toBe(true));
    });
  });
});
