import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { RealtimeChannel } from '@supabase/supabase-js';
import { log } from '@/lib/logger';
import { publishTypingByUser, clearTypingByUser } from './typingPresenceStore';

interface TypingUser {
  oderId: string;
  name: string;
  isTyping: boolean;
  lastTyped: string;
}

interface PresenceState {
  oderId?: string;
  name?: string;
  isTyping?: boolean;
  lastTyped?: string;
}

interface UseTypingPresenceProps {
  conversationId: string;
  currentUserId?: string;
  currentUserName?: string;
  /**
   * `false` adia a abertura do canal. O `ChatPanel` passa `false` enquanto a
   * identidade do agente logado ainda está sendo lida: sem isso o canal nascia
   * com a chave provisória (`sessao:*`), era derrubado milissegundos depois quando a
   * identidade real chegava e reaberto — um par abrir/fechar a cada conversa.
   */
  enabled?: boolean;
}

/**
 * R2-INB-026: identidade literal não é identidade. O `ChatPanel` passava
 * `currentUserId: 'agent'` para TODOS os agentes e esse valor virava a chave do
 * canal de presença — dois agentes no mesmo contato caíam na mesma chave, e o
 * handler de sync descartava toda presença cuja chave fosse igual à própria,
 * ou seja, descartava também o colega. O aviso de "colega digitando" nunca
 * aparecia. Valor de preenchimento é tratado como ausente.
 *
 * Desde o R2-INB-026 o `ChatPanel` envia a identidade real; a normalização do
 * placeholder segue como defesa para qualquer chamador que ainda mande o literal.
 */
const PLACEHOLDER_IDENTITIES = new Set(['agent', 'agente', 'agentes', 'unknown', 'anonimo', 'anon']);

/**
 * Escopo por cliente (aba): a MESMA pessoa em duas abas não pode ocupar a mesma
 * chave de presença — quem entra depois sobrescreveria a presença de quem já
 * estava. O escopo entra na chave, a identidade do agente entra no payload.
 */
function createClientScope(): string {
  try {
    const uuid = globalThis.crypto?.randomUUID?.();
    if (uuid) return uuid.slice(0, 8);
  } catch {
    /* ambiente sem webcrypto */
  }
  return Math.random().toString(36).slice(2, 10);
}

export function useTypingPresence({
  conversationId,
  currentUserId,
  currentUserName = 'Agente',
  enabled = true,
}: UseTypingPresenceProps) {
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const [isContactTyping, setIsContactTyping] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const contactTypingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // HZ3-008: o provedor descarta um `track` anterior ao `SUBSCRIBED`. Guardamos o
  // último estado pedido e o último publicado, e limpamos a presença no unmount.
  const subscribedRef = useRef(false);
  const pendingTypingRef = useRef<boolean | null>(null);
  const lastSentTypingRef = useRef<boolean | null>(null);
  // Escopo desta aba, estável por montagem (inicializador preguiçoso: nada de
  // ler ref durante a renderização).
  const [clientScope] = useState(createClientScope);

  // Identidade do agente: a real quando o chamador tem uma. Sem identidade real
  // (ou com valor de preenchimento) a identidade é a da própria sessão — nunca o
  // literal compartilhado que colidia com todo mundo.
  const providedId = currentUserId?.trim();
  const ownUserId = providedId && !PLACEHOLDER_IDENTITIES.has(providedId.toLowerCase()) ? providedId : '';
  const scopedIdentity = ownUserId || `sessao:${clientScope}`;
  // Chave do canal: identidade + escopo da aba (distinta por cliente).
  const presenceKey = `${scopedIdentity}#${clientScope}`;

  // Track current user typing
  const setTyping = useCallback(async (isTyping: boolean) => {
    const channel = channelRef.current;
    if (!channel) return;

    // HZ3-008: antes do `SUBSCRIBED` o `track` é descartado (erro silencioso) —
    // guarda o último estado para reenviar assim que o canal assinar.
    if (!subscribedRef.current) {
      pendingTypingRef.current = isTyping;
      return;
    }

    try {
      await channel.track({
        oderId: ownUserId,
        name: currentUserName,
        isTyping,
        lastTyped: new Date().toISOString()
      });
      lastSentTypingRef.current = isTyping;
    } catch (error) {
      log.error('Error tracking typing status:', error);
    }
  }, [ownUserId, currentUserName]);

  // Debounced typing indicator - call when user is typing
  const handleTypingStart = useCallback(() => {
    setTyping(true);

    // Clear previous timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    // Auto-stop typing after 3 seconds of inactivity
    typingTimeoutRef.current = setTimeout(() => {
      setTyping(false);
    }, 3000);
  }, [setTyping]);

  // Stop typing immediately
  const handleTypingStop = useCallback(() => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    setTyping(false);
  }, [setTyping]);

  // HZ3-008: `setTyping` é a única forma de publicar presença, mas ele muda de
  // identidade com o nome do agente. Guardá-lo num ref evita reassinar o canal (e
  // perder o estado) só porque o nome mudou; o assinar lê sempre o mais recente.
  const setTypingRef = useRef(setTyping);
  useEffect(() => {
    setTypingRef.current = setTyping;
  }, [setTyping]);

  useEffect(() => {
    if (!conversationId || !enabled) return;

    // Console de produção (12/11): `Typing presence channel not subscribed: CLOSED`
    // 2x a cada troca de conversa. Era o PRÓPRIO desmonte: sair do canal dispara o
    // callback do `subscribe` com `CLOSED`. Depois
    // que este efeito começa a limpar, nenhum status do canal é notícia.
    let disposed = false;

    const topic = `typing:${conversationId}`;
    let channel: RealtimeChannel | null = null;

    const open = () => {
      if (disposed) return;
      // Create presence channel for this conversation
      // E035: canal privado. A Realtime consulta as policies de realtime.messages
      // (20261013210002), que liberam `typing:<contato>` só para quem já vê o
      // contato. Público, o "digitando" do cliente não chegava (a edge ja usava
      // o canal privado).
      const ch = supabase.channel(topic, {
        config: {
          private: true,
          presence: {
            key: presenceKey,
          },
        },
      });
      channel = ch;
      channelRef.current = ch;
      subscribedRef.current = false;

      // Handle presence sync (agent-to-agent typing). Exclui SÓ a própria
      // identidade (inclusive as outras abas dela) e mantém os colegas; colega
      // com mais de uma aba entra uma vez só.
      ch.on('presence', { event: 'sync' }, () => {
        const state = ch.presenceState();
        const users: TypingUser[] = [];
        const seen = new Set<string>();

        // Sem identidade real não dá para separar as PRÓPRIAS abas dos colegas: uma aba
        // do mesmo agente entraria aqui como colega digitando (é o defeito que o cartão
        // recusa). Na dúvida não anunciamos ninguém — o aviso do CONTATO (usuário final)
        // continua vindo do broadcast, que não passa por este handler.
        if (!ownUserId) {
          setTypingUsers([]);
          clearTypingByUser(conversationId);
          return;
        }

        Object.entries(state).forEach(([key, presences]) => {
          if (key === presenceKey || !Array.isArray(presences)) return;

          presences.forEach((presence) => {
            const p = presence as unknown as PresenceState;
            const identity = p.oderId || key;
            if (identity === scopedIdentity) return; // outra aba do mesmo agente
            if (!p.isTyping || seen.has(identity)) return;

            seen.add(identity);
            users.push({
              oderId: identity,
              name: p.name || 'Colega',
              isTyping: true,
              lastTyped: p.lastTyped || new Date().toISOString()
            });
          });
        });

        setTypingUsers(users);
        // NOTA (R2-INB-026): presença de agente NÃO liga `isContactTyping`. O
        // indicador do contato (usuário final) vem só do broadcast abaixo; antes,
        // colega digitando era exibido como se o contato estivesse digitando.

        // Publica para quem mais precisa deste dado (ex. ViewersIndicator) sem
        // abrir uma segunda inscrição no mesmo canal — ver typingPresenceStore.ts.
        publishTypingByUser(conversationId, Object.fromEntries(users.map((u) => [u.oderId, true])));
      });

      // Handle join event
      ch.on('presence', { event: 'join' }, ({ key, newPresences }) => {
        log.debug('User joined typing channel:', key, newPresences);
      });

      // Handle leave event
      ch.on('presence', { event: 'leave' }, ({ key, leftPresences }) => {
        log.debug('User left typing channel:', key, leftPresences);
      });

      // Listen for contact typing broadcast from Evolution API webhook
      ch.on('broadcast', { event: 'contact_typing' }, ({ payload }) => {
        const isTyping = payload?.isTyping === true;
        setIsContactTyping(isTyping);

        // Auto-clear after 5 seconds if no new event
        if (contactTypingTimeoutRef.current) {
          clearTimeout(contactTypingTimeoutRef.current);
        }
        if (isTyping) {
          contactTypingTimeoutRef.current = setTimeout(() => {
            setIsContactTyping(false);
          }, 5000);
        }
      });

      // Subscribe to channel
      ch.subscribe((status) => {
        if (disposed) return;
        if (status === 'SUBSCRIBED') {
          subscribedRef.current = true;
          log.debug('Subscribed to typing presence for conversation:', conversationId);

          // HZ3-008: reenvia o último estado pedido antes da assinatura — sem isso o
          // primeiro "digitando" de quem abriu o painel some sem deixar rastro.
          const pending = pendingTypingRef.current;
          pendingTypingRef.current = null;
          if (pending !== null) void setTypingRef.current(pending);
          return;
        }

        // A partir daqui o canal não está assinando (erro, timeout, fechado): nada de
        // `track`, e o próximo estado pedido fica guardado para a reconexão.
        subscribedRef.current = false;
        log.warn('Typing presence channel not subscribed:', status);
      });
    };

    // `supabase.channel(topic)` DEVOLVE o canal já existente com o mesmo tópico. O
    // canal que acabamos de largar (troca rápida A→B→A, StrictMode, nova
    // identidade na mesma conversa) só sai da lista quando o servidor confirma a
    // saída; reaproveitá-lo nesse meio-tempo daria um canal que nunca assina
    // (`subscribe` num canal saindo não faz nada). Espera ele sair antes de abrir.
    const saindo = supabase
      .getChannels?.()
      ?.find((c) => c.topic === `realtime:${topic}` && (c.state === 'leaving' || c.state === 'closed'));
    if (saindo) {
      void Promise.resolve(supabase.removeChannel(saindo)).catch(() => undefined).finally(open);
    } else {
      open();
    }

    return () => {
      disposed = true;
      // Sem isso, quem só lê o store (ViewersIndicator) continuava mostrando o
      // último "digitando" publicado mesmo depois que esta inscrição fechou.
      clearTypingByUser(conversationId);
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      if (contactTypingTimeoutRef.current) {
        clearTimeout(contactTypingTimeoutRef.current);
      }
      subscribedRef.current = false;
      pendingTypingRef.current = null;
      channelRef.current = null;
      if (!channel) {
        lastSentTypingRef.current = null;
        return; // ainda esperando o canal antigo sair: nada foi aberto
      }
      // HZ3-008: sai da presença antes de derrubar o canal. Sem o `untrack`, quem
      // enviou "digitando" e fechou a aba deixa o colega vendo o aviso até o
      // servidor expirar a presença (alguns segundos).
      if (lastSentTypingRef.current !== null) {
        lastSentTypingRef.current = null;
        void channel.untrack().catch(() => undefined);
      }
      // `removeChannel` já faz o `unsubscribe` (sair do canal) — chamar os dois
      // mandava o `leave` duas vezes e gerava dois `CLOSED` por troca de conversa.
      void supabase.removeChannel(channel);
    };
  }, [conversationId, enabled, presenceKey, scopedIdentity, ownUserId]);

  return {
    isContactTyping,
    /** Colega digitando agora (presença de agente). Nunca confundir com o contato. */
    isColleagueTyping: typingUsers.length > 0,
    typingUsers,
    handleTypingStart,
    handleTypingStop
  };
}
