import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { mapMessageRowToMessage } from '@/adapters/inboxAdapter';
import { resolveInteractiveResponses } from '@/hooks/chat/interactiveResponses';
import { useSupabaseRealtime } from '@/hooks/realtime/useSupabaseRealtime';
import { useConversaComHistorico } from '@/hooks/chat/useConversaComHistorico';
import { useConversationPanelInvalidation } from '@/hooks/chat/useConversationPanelInvalidation';
import { contactMediaKey } from '@/hooks/chat/useContactMedia';
import { contactMediaCountsKey } from '@/hooks/chat/useContactMediaCounts';
import { conversationTabCountsKey } from '@/hooks/chat/useConversationTabCounts';
import { ChatService, Message } from '@/services/chat.service';
import type { MessageRow } from '@/types/chat';
import { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { log } from '@/lib/logger';

interface UseMessagesOptions {
  contactId: string | null;
  enabled?: boolean;
}

/**
 * SL-099: a página era de 1000 linhas — o teto padrão do PostgREST — e o GET de
 * uma conversa grande estourava o statement timeout do banco (`57014`): o pedido
 * voltava 500 e o chat abria sem histórico. O teto por requisição cai para 100
 * linhas, o que mantém a consulta dentro do orçamento do banco (e o payload 10x
 * menor). Nada do histórico é cortado: o restante continua vindo pela paginação
 * por cursor — `loadOlderMessages` -> `fetchMessagesBefore` —, que usa ESTE mesmo
 * teto, e a lista virtualizada (`ChatMessagesArea`) carrega mais pelo controle
 * "Carregar mensagens anteriores".
 */
const MESSAGES_PAGE_SIZE = 100;

/**
 * #310 (R2-INB-013): entrada do overlay de realtime com a geracao em que foi escrita.
 * O overlay existe para preservar o que o snapshot NAO viu — INSERT/UPDATE/DELETE ocorridos
 * DURANTE a consulta. Sem a geracao ele vencia qualquer leitura posterior, entao um
 * `delivered`/conteudo antigo reintroduzido pelo overlay sobrevivia ao refetch autoritativo.
 */
interface RealtimeOverlayEntry {
  message: Message | null;
  generation: number;
}

/** O que o painel do contato lê das mensagens; recibo e leitura (`status`, `is_read`) ficam de fora. */
const CAMPOS_DO_PAINEL = ['content', 'caption', 'created_at', 'sender', 'agent_id', 'message_type', 'media_url', 'is_deleted', 'is_edited'] as const;

/** UPDATE que só trouxe recibo: não muda total, tempo de resposta, histórico nem próxima ação. */
function soMudouRecibo(anterior: Message | undefined, nova: Message): boolean {
  if (!anterior) return false;
  const antes = anterior as unknown as Record<string, unknown>;
  const depois = nova as unknown as Record<string, unknown>;
  return CAMPOS_DO_PAINEL.every((campo) => (antes[campo] ?? null) === (depois[campo] ?? null));
}

function useMensagensDoZapp({ contactId, enabled = true }: UseMessagesOptions) {
  const queryClient = useQueryClient();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesRef = useRef<Message[]>([]);
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  const previousContactIdRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const activeContactIdRef = useRef<string | null>(contactId);
  const requestGenerationRef = useRef(0);
  const loadingOlderRef = useRef(false);
  const realtimeOverlayRef = useRef<Map<string, RealtimeOverlayEntry>>(new Map());
  // Relogio logico do overlay: cada escrita recebe a geracao corrente. O fetch guarda a geracao do
  // instante em que comecou e so aplica entradas POSTERIORES a ela (ver reconciliacao abaixo).
  const overlayGenerationRef = useRef(0);
  const loadedContactIdRef = useRef<string | null>(null);

  // Track mount state to prevent setState after unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  // Etapa 45 / #144: galeria, badge da aba e chips por tipo (etapa 42) compartilham o universo
  // de mídia. Qualquer mudança nele (INSERT, UPDATE de `is_deleted`/`media_url`, DELETE) precisa
  // invalidar as TRÊS chaves, senão chip e badge divergem sem reload.
  const invalidateMediaAggregates = useCallback(
    (targetContactId: string) => {
      queryClient.invalidateQueries({ queryKey: contactMediaKey(targetContactId) });
      queryClient.invalidateQueries({ queryKey: conversationTabCountsKey(targetContactId) });
      queryClient.invalidateQueries({ queryKey: contactMediaCountsKey(targetContactId) });
    },
    [queryClient],
  );

  // #310/paridade: o painel do contato (estatísticas, histórico/Jornada, CRM 360° e a
  // "Próxima melhor ação") depende das mensagens, mas nada o invalidava: com `staleTime` de
  // 5 min, `refetchOnMount: false` e cache de 30 min, "Mensagens: total", a linha do tempo e o
  // "Responder agora" ficavam parados até um reload. A invalidação é agrupada por janela
  // (uma por contato a cada 2 s), para uma rajada de eventos não saturar a fila de requisições.
  const schedulePanelInvalidation = useConversationPanelInvalidation(contactId);

  // #310: toda escrita no overlay carimba a geracao corrente — e o que permite separar
  // "evento anterior ao snapshot" (perde para ele) de "evento ocorrido durante o fetch" (vence).
  const writeOverlay = useCallback((id: string, message: Message | null) => {
    overlayGenerationRef.current += 1;
    realtimeOverlayRef.current.set(id, { message, generation: overlayGenerationRef.current });
  }, []);

  // Fetch messages for contact
  const fetchMessages = useCallback(async () => {
    const requestedContactId = contactId;
    const generation = ++requestGenerationRef.current;
    // #310: geracao do overlay no inicio da consulta. Entradas com geracao <= esta sao anteriores
    // ao snapshot (a leitura ja as ve) e perdem para ele.
    const overlayGenerationAtStart = overlayGenerationRef.current;
    if (!requestedContactId) {
      if (mountedRef.current) {
        setMessages([]);
        setLoading(false);
      }
      return;
    }

    // Refetch de conversa já carregada (ex.: pós-envio) é silencioso: sem loading o
    // RealtimeInboxView não troca o ChatPanel pelo fallback (remount perdia reply,
    // diálogos, scroll e o "Desfazer"), e páginas antigas já carregadas são mantidas.
    const silent = loadedContactIdRef.current === requestedContactId;
    try {
      if (mountedRef.current) {
        if (!silent) {
          setLoading(true);
          setHasOlder(false);
        }
        loadingOlderRef.current = false;
        setLoadingOlder(false);
        setError(null);
      }

      const { data, error: fetchError } = await ChatService.fetchMessages(requestedContactId, 0, MESSAGES_PAGE_SIZE);
      if (fetchError) throw fetchError;

      if (mountedRef.current && generation === requestGenerationRef.current &&
        activeContactIdRef.current === requestedContactId && data) {
        const snapshot = data.map((row) => mapMessageRowToMessage(row));
        const timeOf = (message: Message) => new Date(message.created_at || 0).getTime();
        const keepOlder = silent && data.length === MESSAGES_PAGE_SIZE;
        const oldestInSnapshot = Math.min(...snapshot.map(timeOf));
        setMessages((current) => {
          const merged = new Map<string, Message>();
          if (keepOlder) {
            for (const message of current) if (timeOf(message) < oldestInSnapshot) merged.set(message.id, message);
          }
          for (const message of snapshot) merged.set(message.id, message);
          for (const [id, entry] of realtimeOverlayRef.current) {
            // #310 (R2-INB-013): so eventos ocorridos DURANTE esta consulta vencem o snapshot;
            // reaplicar um evento anterior reintroduziria estado ja ultrapassado.
            if (entry.generation <= overlayGenerationAtStart) continue;
            if (entry.message) merged.set(id, entry.message);
            else merged.delete(id);
          }
          return [...merged.values()].sort((a, b) => timeOf(a) - timeOf(b));
        });
        if (!keepOlder) setHasOlder(data.length === MESSAGES_PAGE_SIZE);
        loadedContactIdRef.current = requestedContactId;
      }
    } catch (err) {
      log.error('Error fetching messages:', err);
      if (mountedRef.current && generation === requestGenerationRef.current) {
        setError(err instanceof Error ? err.message : 'Failed to fetch messages');
      }
    } finally {
      if (mountedRef.current && generation === requestGenerationRef.current) {
        setLoading(false);
      }
    }
  }, [contactId]);

  const loadOlderMessages = useCallback(async () => {
    const requestedContactId = contactId;
    const generation = requestGenerationRef.current;
    if (!requestedContactId || loadingOlderRef.current || !hasOlder || messages.length === 0) return;

    const oldest = messages[0];
    const createdAt = oldest.created_at || oldest.timestamp?.toISOString();
    if (!createdAt) {
      setHasOlder(false);
      return;
    }

    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const { data, error: fetchError } = await ChatService.fetchMessagesBefore(
        requestedContactId,
        { createdAt, id: oldest.id },
        MESSAGES_PAGE_SIZE,
      );
      if (fetchError) throw fetchError;
      if (!mountedRef.current || generation !== requestGenerationRef.current ||
        activeContactIdRef.current !== requestedContactId || !data) return;

      const older = data.map((row) => mapMessageRowToMessage(row));
      setMessages((current) => {
        const merged = new Map(older.map((message) => [message.id, message]));
        for (const message of current) merged.set(message.id, message);
        return [...merged.values()].sort((a, b) =>
          new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
        );
      });
      setHasOlder(data.length === MESSAGES_PAGE_SIZE);
    } catch (err) {
      log.error('Error fetching older messages:', err);
      if (mountedRef.current && generation === requestGenerationRef.current) {
        setError(err instanceof Error ? err.message : 'Failed to fetch older messages');
      }
    } finally {
      if (mountedRef.current && generation === requestGenerationRef.current) {
        loadingOlderRef.current = false;
        setLoadingOlder(false);
      }
    }
  }, [contactId, hasOlder, messages]);

  // Handle new message from realtime
  const handleNewMessage = useCallback(
    (payload: RealtimePostgresChangesPayload<MessageRow>) => {
      const row = payload.new as MessageRow;
      const newMessage = mapMessageRowToMessage(row);

      // Only add if it's for the current contact and not already present
      if (newMessage.contact_id === contactId) {
        writeOverlay(newMessage.id, newMessage);
        schedulePanelInvalidation(newMessage.contact_id);
        setMessages((prev) => {
          if (prev.some((m) => m.id === newMessage.id)) {
            return prev;
          }
          // Sort after adding just in case of race conditions
          return [...prev, newMessage].sort((a, b) =>
            new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
          );
        });

        // Etapa 45: mensagem nova COM midia muda a galeria da aba Arquivos e as contagens dela.
        // Sem invalidar as tres, chip e badge divergem logo apos a midia chegar (o G11 da etapa 42).
        if (row.media_url) {
          invalidateMediaAggregates(contactId as string);
        }
      }
    },
    [contactId, invalidateMediaAggregates, writeOverlay, schedulePanelInvalidation]
  );

  // Handle message update from realtime
  const handleMessageUpdate = useCallback(
    (payload: RealtimePostgresChangesPayload<MessageRow>) => {
      const newRow = payload.new as MessageRow;
      const updatedMessage = mapMessageRowToMessage(newRow);

      if (updatedMessage.contact_id === contactId) {
        writeOverlay(updatedMessage.id, updatedMessage);
        // Cada envio gera 2 ou 3 recibos: sem este filtro cada um refazia ~20 consultas do painel.
        if (!soMudouRecibo(messagesRef.current.find((m) => m.id === updatedMessage.id), updatedMessage)) {
          schedulePanelInvalidation(updatedMessage.contact_id);
        }
        setMessages((prev) =>
          prev.map((m) => (m.id === updatedMessage.id ? updatedMessage : m))
        );

        // #144/OTH-002: so invalida quando o universo de midia muda DE FATO — compara os DOIS
        // lados (`old` x `new`) de `is_deleted` e `media_url`. Um UPDATE de status/ack numa
        // mensagem COM midia mantem os dois iguais e NAO dispara refetch em rajada.
        // Fallback: sem REPLICA IDENTITY FULL o Realtime entrega em `old` so a PK (sem as
        // colunas), entao nao ha como comparar — invalida conservadoramente se a linha nova
        // tem midia, para nao perder a atualizacao dos agregados.
        const oldRow = (payload.old ?? {}) as Partial<MessageRow>;
        const oldHasMediaColumns = 'media_url' in oldRow || 'is_deleted' in oldRow;
        const mediaUniverseChanged = oldHasMediaColumns
          ? (oldRow.is_deleted ?? false) !== (newRow.is_deleted ?? false) ||
            (oldRow.media_url ?? null) !== (newRow.media_url ?? null)
          : !!newRow.media_url;

        if (mediaUniverseChanged) {
          invalidateMediaAggregates(contactId as string);
        }
      }
    },
    [contactId, invalidateMediaAggregates, writeOverlay, schedulePanelInvalidation]
  );

  // Handle message delete from realtime
  // SL-104: o evento de DELETE do Realtime nao garante colunas alem da PK. Com REPLICA IDENTITY
  // FULL o `old` traz a linha inteira; com DEFAULT traz so `id` — EXIGIR `old.contact_id` e
  // `old.media_url` aqui (junto com o filtro do canal) e o que obrigava `messages` a ficar em FULL.
  // O handler passa a decidir so com o que o DELETE sempre traz, o `id` (unico); as colunas extras,
  // quando vem, continuam sendo usadas.
  const handleMessageDelete = useCallback(
    (payload: RealtimePostgresChangesPayload<MessageRow>) => {
      const oldRow = (payload.old ?? {}) as Partial<MessageRow>;
      const deletedId = oldRow.id;
      if (!deletedId) return;

      // Com as colunas no `old` (REPLICA IDENTITY FULL) a checagem de conversa continua valendo;
      // sem elas (DEFAULT: so a PK) ela nao pode ser feita aqui — e nao precisa: este canal so
      // recebe eventos desta conversa e a remocao por `id` (unico) so afeta a lista ja aberta.
      if (oldRow.contact_id !== undefined && oldRow.contact_id !== contactId) return;

      // O tombstone e por `id` e vale tambem quando a linha ainda nao esta na lista: um refetch em
      // voo pode trazer do snapshot a linha que ja foi apagada.
      writeOverlay(deletedId, null);
      schedulePanelInvalidation(oldRow.contact_id ?? contactId);
      setMessages((prev) => prev.filter((m) => m.id !== deletedId));

      // #144/OTH-002: um DELETE remoto de midia tambem muda chips/badge/galeria. Com as colunas no
      // `old` decide pelo `media_url` do evento; sem elas (DEFAULT: so a PK) nao ha como saber —
      // invalida por seguranca, porque um DELETE so REMOVE do universo de midia (o mesmo criterio
      // do fallback do UPDATE acima).
      const oldHasMediaColumns = 'media_url' in oldRow;
      if (!oldHasMediaColumns || !!oldRow.media_url) {
        invalidateMediaAggregates(contactId as string);
      }
    },
    [contactId, invalidateMediaAggregates, writeOverlay, schedulePanelInvalidation]
  );

  // Fetch on contact change
  useEffect(() => {
    activeContactIdRef.current = enabled ? contactId : null;
    if (!enabled || !contactId) {
      requestGenerationRef.current += 1;
      loadingOlderRef.current = false;
      previousContactIdRef.current = null;
      loadedContactIdRef.current = null;
      realtimeOverlayRef.current.clear();
      const invalidatedGeneration = requestGenerationRef.current;
      void Promise.resolve().then(() => {
        if (!mountedRef.current || requestGenerationRef.current !== invalidatedGeneration) return;
        setMessages([]);
        setLoading(false);
        setLoadingOlder(false);
        setHasOlder(false);
        setError(null);
      });
      return;
    }
    if (contactId !== previousContactIdRef.current) {
      previousContactIdRef.current = contactId;
      loadedContactIdRef.current = null;
      realtimeOverlayRef.current.clear();
      // Clear messages and set loading immediately to prevent UI flicker of old messages
      setMessages([]);
      setLoading(true);
      void fetchMessages();
    }
  }, [contactId, enabled, fetchMessages]);

  // Revalidacao de rede: uma queda nao avisa o hook, entao o que ficou em memoria
  // pode ter envelhecido. O refetch e silencioso quando a conversa ja esta carregada
  // (loadedContactIdRef) e usa o contactId CORRENTE (fetchMessages le o contactId do
  // render atual) — uma troca de conversa durante a queda nao revalida a antiga.
  const recoverAfterReconnect = useCallback(() => {
    void fetchMessages();
  }, [fetchMessages]);

   // Subscribe to realtime updates using the standardized hook
   useSupabaseRealtime<MessageRow>({
     channelName: `messages:${contactId}`,
     table: 'messages',
     filter: contactId ? `contact_id=eq.${contactId}` : undefined,
     enabled: enabled && !!contactId,
     onInsert: handleNewMessage,
     onUpdate: handleMessageUpdate,
     onDelete: handleMessageDelete,
     onReconnect: recoverAfterReconnect,
   });

  // Add a message optimistically
  const addMessage = useCallback((message: Message) => {
    writeOverlay(message.id, message);
    setMessages((prev) => {
      if (prev.some((m) => m.id === message.id)) {
        return prev;
      }
      return [...prev, message];
    });
  }, [writeOverlay]);

  // Update a message optimistically
  const updateMessage = useCallback((messageId: string, updates: Partial<Message>) => {
    setMessages((prev) => prev.map((message) => {
      if (message.id !== messageId) return message;
      const updated = { ...message, ...updates };
      writeOverlay(messageId, updated);
      return updated;
    }));
  }, [writeOverlay]);

  // Remove a message optimistically
  const removeMessage = useCallback((messageId: string) => {
    writeOverlay(messageId, null);
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
  }, [writeOverlay]);

  // Resposta do cliente a botão/lista chega do canal só com o id tocado (`content`); o texto
  // está no payload da mensagem interativa enviada. A resolução é derivada da lista carregada
  // (snapshot + realtime + páginas antigas) — nenhum estado novo, nada de escrita no banco.
  const messagesComResposta = useMemo(() => resolveInteractiveResponses(messages), [messages]);

  return {
    // A lista sai com as respostas interativas resolvidas (id -> texto tocado): é aqui que
    // a tela do chat lê as mensagens, tanto no snapshot quanto no realtime e nas páginas antigas.
    messages: messagesComResposta,
    loading,
    loadingOlder,
    hasOlder,
    error,
    refetch: fetchMessages,
    loadOlderMessages,
    addMessage,
    updateMessage,
    removeMessage,
  };
}

export type MensagensDoZapp = ReturnType<typeof useMensagensDoZapp>;

/** Mensagens da conversa: as do Zapp e, intercalado por data, o histórico do WhaTicket. */
export function useMessages(options: UseMessagesOptions) {
  return useConversaComHistorico(useMensagensDoZapp(options), options.enabled === false ? null : options.contactId);
}
