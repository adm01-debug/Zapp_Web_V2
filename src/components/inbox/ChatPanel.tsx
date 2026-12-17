import { useState, useRef, useEffect, lazy, Suspense, useReducer, useCallback, useMemo, startTransition } from 'react';
import { log } from '@/lib/logger';
import { supabase } from '@/integrations/supabase/client';
import { createStorageObjectId, removeStoredObjectBestEffort, sanitizeStorageFileName } from '@/lib/storage_object_upload';
import { scanFileForSecurity } from '@/services/fileSecurityScanner.service';
import { Conversation, Message } from '@/types/chat';
import { FileUploaderRef } from './FileUploader';
import { useTypingPresence } from '@/hooks/chat/useTypingPresence';
import { useEvolutionApi } from '@/hooks/integrations/useEvolutionApi';
import { useQuickReplies } from '@/hooks/chat/useQuickReplies';
import { useTextToSpeech } from '@/hooks/communication/useTextToSpeech';
import { useUserSettings } from '@/hooks/system/useUserSettings';
import { toast } from '@/hooks/ui/use-toast';
import { useScheduledMessages } from '@/hooks/chat/useScheduledMessages';
import { useMessageSignature } from '@/hooks/chat/useMessageSignature';
import { useChatMediaSending } from './useChatMediaSending';
import { CRMAutoSync } from './CRMAutoSync';
import { useAmbientColor } from '@/hooks/ui/useAmbientColor';
import { ChatToolPanels } from './chat/ChatToolPanels';
import { ChatDialogs } from './chat/ChatDialogs';
import type { DialogKey } from './chat/dialogKeys';
import { ChatPanelHeader } from './chat/ChatPanelHeader';
import type { PinnedChatItem } from './chat/PinnedConversationsStack';
import { ChatMessagesArea, ChatMessagesAreaRef } from './chat/ChatMessagesArea';
import { ChatWatermark } from './chat/ChatWatermark';
import { ChatInputArea } from './chat/ChatInputArea';
import { ChatDragOverlay } from './chat/ChatDragOverlay';
import { ChatQuickRepliesPopover } from './chat/ChatQuickRepliesPopover';
import { ChatSearchBar } from './chat/ChatSearchBar';
import { useChatMessageNavigation } from './chat/chatMessageNavigation';
import { ConversationDeliverySummary } from './chat/ConversationDeliverySummary';
import { estadoDeEnvio, type EstadoDeEnvio } from './chat/messageSendTimeline';
import { SendErrorBanner } from './chat/SendErrorBanner';
import { UnconfirmedMessagesPanel } from './chat/UnconfirmedMessagesPanel';
import { useChatPanelHandlers } from './chat/useChatPanelHandlers';
import { useChatKeyboardNavigation } from '@/hooks/chat/useChatKeyboardNavigation';
import type { TransferTargetType } from './TransferDialog';
import { fillQuickReplyVariables } from './template-utils';
import { transferConversation, transferErrorMessage } from '@/lib/inbox/transferConversation';
import { useConversationActions } from '@/hooks/chat/useConversationActions';
import { markAiDraftOrigin, clearAiDraftOrigin, discardAiDraftOriginUnlessText, type AiDraftSource } from '@/lib/aiDraftOrigin';
import { useGhostText } from '@/hooks/copilot/useGhostText';

const WhisperMode = lazy(() => import('./WhisperMode').then(m => ({ default: m.WhisperMode })));
const NextBestActionEngine = lazy(() => import('./NextBestActionEngine').then(m => ({ default: m.NextBestActionEngine })));

if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
  (window as Window).requestIdleCallback(() => {
    void import('./TransferDialog');
    void import('./AIConversationAssistant');
    void import('./CloseConversationDialog');
  });
}

interface ChatPanelProps {
  conversation: Conversation;
  messages: Message[];
  onSendMessage: (content: string, replyToId?: string | null) => Promise<void> | void;
  /** R2-INB-022: retorna `true` só quando o áudio foi realmente enviado; `false` mantém o gravador
   *  aberto (gravação recuperável para reenvio) em vez de descartá-la. */
  onSendAudio?: (blob: Blob) => Promise<boolean>;
  showDetails?: boolean;
  onToggleDetails?: () => void;
  onBack?: () => void;
  hideHeader?: boolean;
  /** Texto vindo da aba IA ("Usar resposta") — aplicado ao input e consumido uma única vez. */
  pendingDraft?: string | null;
  onDraftConsumed?: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onArchiveConversation?: () => void;
  /** Reabre (resolvida) / desarquiva (arquivada) a conversa atual (RPC reopen_conversation). */
  onReopenConversation?: (contactId: string) => void | Promise<void>;
  pinnedConversations?: PinnedChatItem[];
  onSelectPinned?: (contactId: string) => void;
  /** Contrato de paginacao do historico antigo (opcional: ausente = consumidor antigo, sem controle). */
  hasOlderMessages?: boolean;
  loadingOlderMessages?: boolean;
  onLoadOlderMessages?: () => Promise<void> | void;
}

/**
 * R2-INB-026 — identidade real do agente logado para a presença de digitação.
 *
 * O painel chamava `useTypingPresence` com `currentUserId: 'agent'` e
 * `currentUserName: conversation.assignedTo?.name`: a identidade literal fazia todos
 * os agentes caírem na mesma chave de presença e o nome exibido era o do agente
 * ATRIBUÍDO à conversa — que normalmente é quem está olhando a tela. Resultado: o
 * aviso de colega digitando mostrava o nome errado e a outra aba do próprio agente
 * aparecia como colega.
 *
 * Aqui a identidade sai da sessão autenticada (id do usuário + nome do perfil), pela
 * mesma fonte que o painel já usa (`supabase.auth`), sem depender do `AuthProvider`:
 * quem monta o ChatPanel isolado (popup, testes) continua funcionando e, sem sessão,
 * não há identidade inventada — a presença fica sem identidade e não anuncia ninguém.
 */
interface LoggedAgentIdentity {
  userId: string;
  name: string;
}

interface LoggedAgentUser {
  id?: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

/** `supabase.auth` pode chegar mockado sem estes membros nos consumidores de teste. */
interface MaybeSupabaseAuth {
  getSession?: () => Promise<{
    data?: { session?: { user?: LoggedAgentUser } | null } | null;
    error?: unknown;
  }>;
  onAuthStateChange?: (
    callback: (event: string, session: { user?: LoggedAgentUser } | null) => void,
  ) => { data?: { subscription?: { unsubscribe?: () => void } } } | undefined;
}

/**
 * `resolved` diz se a primeira leitura da sessão já terminou (com ou sem
 * identidade; o nome do perfil pode chegar depois). A presença de digitação só abre o canal depois disso: abrir com a
 * chave provisória e reabrir com a real gerava um par abrir/fechar por conversa.
 */
function useLoggedAgentIdentity(): { identity: LoggedAgentIdentity | null; resolved: boolean } {
  const [identity, setIdentity] = useState<LoggedAgentIdentity | null>(null);
  const [resolved, setResolved] = useState(false);

  useEffect(() => {
    const auth = (supabase as { auth?: MaybeSupabaseAuth }).auth;
    let cancelled = false;

    // Cada `apply` ganha um número: um nome de perfil que chega atrasado nunca
    // sobrescreve a identidade de uma sessão mais nova (troca de usuário).
    let seq = 0;
    const apply = async (user: LoggedAgentUser | null | undefined) => {
      const mine = ++seq;
      if (!user?.id) {
        if (!cancelled) { setIdentity(null); setResolved(true); }
        return;
      }
      const userId = user.id;
      const metadataName = typeof user.user_metadata?.name === 'string' ? user.user_metadata.name.trim() : '';
      const fallbackName = metadataName || user.email || '';
      // O canal abre assim que o `user.id` é conhecido: a chave da presença só
      // depende dele. O nome do perfil chega depois e atualiza o payload SEM
      // reabrir o canal — uma consulta lenta (ou travada) a `profiles` não pode
      // deixar a conversa sem presença nem sem o aviso de "contato digitando".
      if (!cancelled) {
        setIdentity((prev) => (prev?.userId === userId ? prev : { userId, name: fallbackName }));
        setResolved(true);
      }
      try {
        const { data } = await supabase.from('profiles').select('name').eq('user_id', userId).maybeSingle();
        const name = data?.name || fallbackName;
        if (!cancelled && mine === seq) {
          setIdentity((prev) => (prev?.userId === userId && prev.name === name ? prev : { userId, name }));
        }
      } catch (err) {
        // Sem o nome do perfil a identidade continua correta e o rótulo cai nos
        // metadados (ou no e-mail); a falha não é engolida em silêncio.
        log.warn('[ChatPanel] nome do perfil indisponível para a presença de digitação', err);
      }
    };

    void (async () => {
      let response: Awaited<ReturnType<NonNullable<MaybeSupabaseAuth['getSession']>>> | undefined;
      try {
        response = await auth?.getSession?.();
      } catch (err) {
        log.error('[ChatPanel] falha ao ler a sessão para a presença de digitação', err);
        if (!cancelled) setResolved(true);
        return;
      }
      // Cliente mockado sem `auth` (consumidores de teste isolados): sem identidade.
      if (!response) {
        if (!cancelled) setResolved(true);
        return;
      }
      if (response.error) log.warn('[ChatPanel] sessão indisponível para a presença de digitação', response.error);
      await apply(response.data?.session?.user ?? null);
    })();

    const subscription = auth?.onAuthStateChange?.((_event, session) => {
      void apply(session?.user ?? null);
    });

    return () => {
      cancelled = true;
      subscription?.data?.subscription?.unsubscribe?.();
    };
  }, []);

  return { identity, resolved };
}

type DialogState = Record<DialogKey, boolean>;
type DialogAction = 
  | { type: 'TOGGLE'; key: DialogKey }
  | { type: 'OPEN'; key: DialogKey }
  | { type: 'CLOSE'; key: DialogKey }
  | { type: 'RESET'; keys: DialogKey[] };

const initialDialogState: DialogState = {
  quickReplies: false, slashCommands: false, transferDialog: false, scheduleDialog: false,
  callDialog: false, globalSearch: false, chatSearch: false, interactiveBuilder: false,
  forwardDialog: false, locationPicker: false, aiAssistant: false, catalogDirect: false,
  whisper: false, templatesWithVars: false, realtimeTranscription: false, closeDialog: false,
};

function dialogReducer(state: DialogState, action: DialogAction): DialogState {
  switch (action.type) {
    case 'TOGGLE': return { ...state, [action.key]: !state[action.key] };
    case 'OPEN': return state[action.key] ? state : { ...state, [action.key]: true };
    case 'CLOSE': return state[action.key] ? { ...state, [action.key]: false } : state;
    case 'RESET': {
      const next = { ...state };
      let changed = false;
      for (const k of action.keys) { if (next[k]) { next[k] = false; changed = true; } }
      return changed ? next : state;
    }
    default: return state;
  }
}

type ActiveTool = 'chatSearch' | 'objections' | 'university' | 'aiAssistant' | 'summary' | null;

export function ChatPanel({ conversation, messages, onSendMessage, onSendAudio, showDetails = false, onToggleDetails, onBack, hideHeader = false, pendingDraft, onDraftConsumed, isFavorite, onToggleFavorite, onArchiveConversation, onReopenConversation, pinnedConversations, onSelectPinned, hasOlderMessages, loadingOlderMessages, onLoadOlderMessages }: ChatPanelProps) {
  const [dialogs, dispatch] = useReducer(dialogReducer, initialDialogState);
  const openDialog = useCallback((key: DialogKey) => dispatch({ type: 'OPEN', key }), []);
  const closeDialog = useCallback((key: DialogKey) => dispatch({ type: 'CLOSE', key }), []);

  const [activeTool, setActiveTool] = useState<ActiveTool>(null);
  const handleSetActiveTool = useCallback((tool: ActiveTool) => {
    setActiveTool(prev => prev === tool ? null : tool);
  }, []);

  const [highlightedMessageIds, setHighlightedMessageIds] = useState<Set<string>>(new Set());
  const [activeHighlightId, setActiveHighlightId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const fileUploaderRef = useRef<FileUploaderRef>(null);
  const messagesAreaRef = useRef<ChatMessagesAreaRef>(null);
  const dragCounterRef = useRef(0);

  // Paridade V3: quando a mensagem e do proprio agente, a lista vai ao fim
  // mesmo que ele esteja lendo o historico acima — quem envia precisa ver o que
  // enviou. Envolve o `onSendMessage` no ponto de entrada do painel, sem mexer
  // no hook de handlers nem na virtualizacao.
  const handleSendMessage = useCallback(async (content: string, replyToId?: string | null) => {
    await onSendMessage(content, replyToId);
    messagesAreaRef.current?.scrollToBottomAfterSend();
  }, [onSendMessage]);

  // R2-INB-026: identidade REAL do agente logado. O literal 'agent' colidia a
  // presença de todos os agentes e `conversation.assignedTo?.name` exibia o nome do
  // agente ATRIBUÍDO à conversa — normalmente quem está olhando a tela — como se
  // fosse o colega que digita.
  const { identity: loggedAgent, resolved: loggedAgentResolved } = useLoggedAgentIdentity();
  const { isContactTyping, isColleagueTyping, typingUsers, handleTypingStart, handleTypingStop } = useTypingPresence({
    conversationId: conversation.id, currentUserId: loggedAgent?.userId, currentUserName: loggedAgent?.name || undefined,
    enabled: loggedAgentResolved,
  });
  const { quickReplies: dbQuickReplies, incrementUseCount } = useQuickReplies();
  const { settings, updateSettings, saveSettings } = useUserSettings();
  const { editMessage } = useEvolutionApi();
  const { scheduleMessage } = useScheduledMessages(conversation.contact.id);
  const { signatureEnabled, agentName, toggleSignature, applySignature } = useMessageSignature();
  const { instanceName, initResolve, handleSendSticker, handleSendCustomEmoji, handleSendAudioMeme } = useChatMediaSending(conversation.contact.id, conversation.contact.phone);

  const handleVoiceChange = useCallback((v: string) => { updateSettings({ tts_voice_id: v }); setTimeout(() => saveSettings(), 100); }, [updateSettings, saveSettings]);
  const handleSpeedChange = useCallback((s: number) => { updateSettings({ tts_speed: s }); setTimeout(() => saveSettings(), 100); }, [updateSettings, saveSettings]);
  const { speak, stop, isLoading: ttsLoading, isPlaying: ttsPlaying, currentMessageId: ttsMessageId, voiceId, setVoiceId, speed, setSpeed } = useTextToSpeech({
    initialVoiceId: settings.tts_voice_id, initialSpeed: settings.tts_speed, onVoiceChange: handleVoiceChange, onSpeedChange: handleSpeedChange,
  });

  const handlers = useChatPanelHandlers({
    conversationId: conversation.id, contactId: conversation.contact.id, contactPhone: conversation.contact.phone,
    instanceName, onSendMessage: handleSendMessage, editMessageApi: editMessage, applySignature,
    handleTypingStart, handleTypingStop,
    openDialog: (key: string) => openDialog(key as DialogKey),
    closeDialog: (key: string) => closeDialog(key as DialogKey),
    handleSetActiveTool,
  });

  useEffect(() => { initResolve(); }, [conversation.contact.id]);
  useEffect(() => { messagesAreaRef.current?.scrollToBottom(); }, [messages.length, isContactTyping]);
  // Resets UI-only state when conversation changes; startTransition avoids
  // calling setState synchronously in the effect body (react-hooks/set-state-in-effect).
  useEffect(() => {
    startTransition(() => {
      setActiveTool(null); setHighlightedMessageIds(new Set()); setActiveHighlightId(null); setSearchQuery('');
    });
  }, [conversation.id]);

  // IA-080: sugestão de IA inserida no rascunho fica marcada por contato até o
  // envio confirmado; trocar de conversa descarta a marca.
  const contactIdAtual = conversation.contact.id;
  const usarSugestaoIA = useCallback((text: string, source: AiDraftSource) => {
    markAiDraftOrigin(contactIdAtual, text, source);
    handlers.setInputValue(text);
  }, [contactIdAtual, handlers]);
  // Template, resposta rápida e base de conhecimento substituem o rascunho sem
  // vir da IA: a marca antiga não pode ser comparada com esse texto no envio.
  const substituirRascunho = useCallback((text: string) => {
    discardAiDraftOriginUnlessText(contactIdAtual, text);
    handlers.setInputValue(text);
  }, [contactIdAtual, handlers]);
  useEffect(() => () => clearAiDraftOrigin(contactIdAtual), [contactIdAtual]);

  // CV-061/CV-062: o texto fantasma na caixa de digitação. O overlay cinza e a dica do Tab já
  // existem no ChatInputArea (props `ghostSuffix`/`onGhostKeyDown`); faltava quem calculasse o
  // sufixo. Usa a mesma edge das sugestões do composer (`ai-suggest-reply`, AISuggestions.tsx),
  // que também não depende do opt-in do motor RADAR.
  const ghost = useGhostText({
    inputValue: handlers.inputValue,
    contactId: conversation.contact.id,
    contactName: conversation.contact.name,
    messages,
    onAccept: (texto) => usarSugestaoIA(texto, 'sugestao_ia'),
    selectionEnd: handlers.inputRef.current?.selectionEnd ?? undefined,
    // Esc com o menu de comandos aberto fecha o menu, não o ghost.
    commandMenuOpen: dialogs.slashCommands,
  });

  useEffect(() => {
    if (!pendingDraft) return;
    substituirRascunho(pendingDraft);
    handlers.inputRef.current?.focus();
    onDraftConsumed?.();
  }, [pendingDraft, onDraftConsumed, handlers, substituirRascunho]);

  const canGenerateSummary = messages.length >= 10;

  // Memoize expensive derived arrays to avoid re-creation on every keystroke
  const lastContactMessages = useMemo(
    () => messages.filter(m => m.sender === 'contact').slice(-5).map(m => m.content),
    [messages]
  );
  const allMessagesForHeader = useMemo(
    () => messages.map(m => ({ id: m.id, content: m.content, sender: m.sender, timestamp: m.timestamp.toISOString() })),
    [messages]
  );
  const filteredQuickReplies = useMemo(
    () => dbQuickReplies.filter(r => handlers.inputValue.startsWith('/') && r.shortcut.toLowerCase().includes(handlers.inputValue.toLowerCase())),
    [dbQuickReplies, handlers.inputValue]
  );

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      // `toLowerCase()`: o mesmo atalho vale com Caps Lock (e.key devolveria 'F').
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'f') return;
      // Overlay aberto (diálogo/menu Radix) é dono do teclado: a busca do chat não
      // pode abrir por baixo dele (mesmo guarda de `useKeyboardNavigation`).
      if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"][data-state="open"]')) return;
      e.preventDefault();
      handleSetActiveTool('chatSearch');
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [handleSetActiveTool]);

  // Painel direito: tile "Transferir" dispara este evento para abrir o mesmo TransferDialog do header.
  useEffect(() => {
    const h = (e: Event) => {
      const detail = (e as CustomEvent<{ contactId?: string }>).detail;
      if (detail?.contactId && detail.contactId !== conversation.contact.id) return;
      openDialog('transferDialog');
    };
    window.addEventListener('open-transfer-dialog', h);
    return () => window.removeEventListener('open-transfer-dialog', h);
  }, [conversation.contact.id, openDialog]);

  // Stable refs for ChatMessagesArea to prevent re-renders on input change
  const contactJid = useMemo(() => conversation.contact.phone ? `${conversation.contact.phone}@s.whatsapp.net` : '', [conversation.contact.phone]);
  const contactAvatar = conversation.contact.avatar || undefined;
  const handleScrollToMessage = useCallback((id: string) => messagesAreaRef.current?.scrollToMessage(id), []);

  // Ponte com a aba Arquivos ("Ver na conversa"): quem conhece o virtualizador é este painel,
  // então ele registra o próprio scroll. O destaque é o MESMO da busca do chat —
  // `highlightedMessageIds`/`activeHighlightId` que o `MessageBubble` já usa (reusar, não
  // inventar um destaque novo).
  const chatNavigation = useChatMessageNavigation();
  const handleOpenMessageFromFiles = useCallback((messageId: string) => {
    handleScrollToMessage(messageId);
    setHighlightedMessageIds(new Set([messageId]));
    setActiveHighlightId(messageId);
  }, [handleScrollToMessage]);
  useEffect(() => {
    if (!chatNavigation) return;
    chatNavigation.registerScrollToMessage(handleOpenMessageFromFiles);
    return () => chatNavigation.registerScrollToMessage(null);
  }, [chatNavigation, handleOpenMessageFromFiles]);

  // C16 — navegação por teclado nas mensagens (j/k, ↑/↓, Home/End, R, /, Esc).
  // O destaque da mensagem selecionada é PRÓPRIO (`selectedMessageId` → `data-keyboard-selected`
  // no balão): reaproveitar `highlightedMessageIds`/`activeHighlightId` colidiria com a busca.
  // Desligada com qualquer diálogo aberto — overlay aberto é dono do teclado — e sem mensagens.
  const algumDialogoAberto = useMemo(() => Object.values(dialogs).some(Boolean), [dialogs]);
  const handleReplyToIndex = useCallback((index: number) => {
    const alvo = messages[index];
    if (alvo) handlers.handleReplyToMessage(alvo);
  }, [messages, handlers]);
  const { selectedMessageIndex } = useChatKeyboardNavigation({
    messagesCount: messages.length,
    enabled: messages.length > 0 && !algumDialogoAberto,
    onReplyToMessage: handleReplyToIndex,
    inputRef: handlers.inputRef,
  });
  const selectedMessageId = selectedMessageIndex === null ? null : messages[selectedMessageIndex]?.id ?? null;
  // Selecionar sem rolar até a mensagem deixaria o anel fora da tela (o motivo pelo qual
  // o recurso ficou desligado). Usa o mesmo scroll do painel.
  useEffect(() => {
    if (selectedMessageId) handleScrollToMessage(selectedMessageId);
  }, [selectedMessageId, handleScrollToMessage]);

  // Pílulas de entrega: rolar até a primeira mensagem do estado e realçar com anel por 1,2 s.
  // O realce e PROPRIO (`deliveryFocusId`) e visual: nunca toca no realce da busca
  // (`highlightedMessageIds`/`activeHighlightId`) — a area recebe a uniao dos dois.
  const [deliveryFocusId, setDeliveryFocusId] = useState<string | null>(null);
  // `useMemo` para nao quebrar a memoizacao da area com um Set novo a cada render.
  const realceCombinado = useMemo(
    () => (deliveryFocusId ? new Set([...highlightedMessageIds, deliveryFocusId]) : highlightedMessageIds),
    [highlightedMessageIds, deliveryFocusId],
  );
  const ativoCombinado = deliveryFocusId ?? activeHighlightId;
  const destaqueTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleFocusDeliveryState = useCallback((estado: EstadoDeEnvio) => {
    const alvo = messages.find((m) => m.sender === 'agent' && estadoDeEnvio(m) === estado);
    if (!alvo) return;
    if (destaqueTimerRef.current) {
      clearTimeout(destaqueTimerRef.current);
      destaqueTimerRef.current = null;
    }
    setDeliveryFocusId(alvo.id);
    messagesAreaRef.current?.scrollToMessage(alvo.id);
    destaqueTimerRef.current = setTimeout(() => {
      destaqueTimerRef.current = null;
      setDeliveryFocusId(null);
    }, 1200);
  }, [messages]);

  useEffect(() => () => {
    if (destaqueTimerRef.current) clearTimeout(destaqueTimerRef.current);
  }, []);

  const handleQuickReply = (reply: { id: string; title: string; shortcut: string; content: string; category: string }) => {
    // {{nome}}, {{empresa}}, {{atendente}}... saem preenchidos com os dados desta conversa.
    substituirRascunho(fillQuickReplyVariables(reply.content, conversation.contact, loggedAgent?.name)); closeDialog('quickReplies'); incrementUseCount(reply.id);
  };

  // Contrato do TransferDialog (item 88 / R2-INB-009): só agent|queue; a nota
  // opcional vai para conversation_events.metadata.note. A escrita é ATÔMICA na
  // RPC transfer_conversation (UPDATE contacts + INSERT do evento numa mesma
  // transação): se a RPC falha, NADA persiste — o callback rejeita, o diálogo
  // exibe erro e permanece aberto. Não há estado otimista nem escrita solta.
  const handleTransfer = async (type: TransferTargetType, targetId: string, message?: string) => {
    const { error } = await transferConversation({
      contactId: conversation.contact.id,
      toAgentId: type === 'agent' ? targetId : undefined,
      toQueueId: type === 'queue' ? targetId : undefined,
      note: message ?? undefined,
      // Compare-and-set: o dono que esta tela mostra (null = sem dono). Mudou? 40001, nada é gravado.
      expectedAgentId: conversation.contact.assigned_to ?? null,
    });
    if (error) {
      log.error('Failed to transfer conversation:', error);
      toast({ title: 'Erro ao transferir', description: transferErrorMessage(error, 'Não foi possível transferir a conversa.'), variant: 'destructive' });
      throw error;
    }
    toast({ title: 'Chat transferido!', description: type === 'agent' ? 'O chat foi transferido para outro atendente.' : 'O chat foi transferido para outra fila.' });
  };

  const handleScheduleMessage = async (message: string, scheduledAt: Date, attachment?: File) => {
    let storagePath: string | undefined;
    try {
      let mediaUrl: string | undefined;
      let messageType = 'text';
      if (attachment) {
        // Path canônico do contrato de mídia: primeiro segmento = contact_id, depois
        // um id opaco e o nome sanitizado. O SELECT do Storage autoriza pela pasta do
        // contato, então o anexo agendado não pode ficar fora de `<contact_id>/...`.
        // E019: mesmo veredito antivirus do envio imediato; bloqueado nao grava nada.
        const veredito = await scanFileForSecurity(attachment);
        if (veredito.veredito === 'liberado_com_aviso' && veredito.motivo) {
          toast({ title: 'Arquivo enviado sem verificacao antivirus', description: veredito.motivo });
        }
        const filePath = `${conversation.contact.id}/${createStorageObjectId()}-${sanitizeStorageFileName(attachment.name)}`;
        const { error: uploadError } = await supabase.storage.from('whatsapp-media').upload(filePath, attachment);
        if (uploadError) throw uploadError;
        storagePath = filePath;
        const { data: locatorData } = supabase.storage.from('whatsapp-media').getPublicUrl(filePath);
        if (!locatorData?.publicUrl) throw new Error('Não foi possível criar a referência durável do anexo');
        mediaUrl = locatorData.publicUrl;
        messageType = attachment.type.startsWith('audio') ? 'audio' : attachment.type.startsWith('image') ? 'image' : attachment.type.startsWith('video') ? 'video' : 'document';
      }
      await scheduleMessage({ contactId: conversation.contact.id, content: message, scheduledAt, messageType, mediaUrl });
      closeDialog('scheduleDialog');
    } catch (err) {
      // Falha de upload, de locator ou de persistência: remove o objeto órfão
      // best-effort e não anuncia sucesso (nenhum closeDialog no caminho de erro).
      if (storagePath) await removeStoredObjectBestEffort('whatsapp-media', storagePath);
      log.error('Failed to schedule message:', err);
    }
  };

  const handleDragEnter = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); dragCounterRef.current++; if (e.dataTransfer.types.includes('Files')) setIsDraggingOver(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); dragCounterRef.current--; if (dragCounterRef.current === 0) setIsDraggingOver(false); };
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation(); dragCounterRef.current = 0; setIsDraggingOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0 && fileUploaderRef.current) fileUploaderRef.current.handleExternalFiles(files);
  };

  // "Assumir"/"Devolver à fila" (RPCs assume_conversation /
  // return_conversation_to_queue, existentes desde outubro e nunca ligadas na UI).
  const { assumeConversation, returnToQueue, profileId } = useConversationActions();

  const ambient = useAmbientColor(conversation.sentiment);

  return (
    <div className={`flex h-full min-h-0 min-w-0 overflow-hidden relative ${ambient.className}`} style={{ backgroundColor: ambient.bgTint }} onDragEnter={handleDragEnter} onDragLeave={handleDragLeave} onDragOver={handleDragOver} onDrop={handleDrop}>
      <ChatDragOverlay isDraggingOver={isDraggingOver} />
      <CRMAutoSync conversation={conversation} messageCount={messages.length} messages={messages} />

      <div className="relative isolate flex flex-col flex-1 h-full min-h-0 min-w-0 overflow-hidden bg-inbox-panel">
        <ChatWatermark />
        {!hideHeader && (
          <ChatPanelHeader conversation={conversation} isContactTyping={isContactTyping} showAIAssistant={activeTool === 'aiAssistant'} showDetails={showDetails}
            showSummaryPanel={activeTool === 'summary'} activeTool={activeTool} onSetActiveTool={handleSetActiveTool}
            voiceId={voiceId} speed={speed} onToggleAIAssistant={() => handleSetActiveTool('aiAssistant')} onToggleDetails={onToggleDetails}
            onOpenSearch={() => handleSetActiveTool('chatSearch')}
            onOpenTransfer={() => openDialog('transferDialog')} onOpenSchedule={() => openDialog('scheduleDialog')}
            onVoiceChange={setVoiceId} onSpeedChange={setSpeed} onBack={onBack}
            onGenerateSummary={() => handleSetActiveTool('summary')} isSummaryLoading={false} canGenerateSummary={canGenerateSummary}
            onCloseConversation={() => openDialog('closeDialog')}
            onArchive={onArchiveConversation}
            onReopenConversation={onReopenConversation}
            onAssumeConversation={assumeConversation} onReturnToQueue={returnToQueue}
            currentProfileId={profileId}
            evolutionInstanceName={instanceName}
            isFavorite={isFavorite} onToggleFavorite={onToggleFavorite}
            lastMessages={lastContactMessages}
            allMessages={allMessagesForHeader}
            pinnedConversations={pinnedConversations} onSelectPinned={onSelectPinned}
            onSelectSuggestion={(text) => usarSugestaoIA(text, 'ferramenta_ia')} />
        )}

        <ChatSearchBar messages={messages} isOpen={activeTool === 'chatSearch'}
          onClose={() => { handleSetActiveTool('chatSearch'); setTimeout(() => handlers.inputRef.current?.focus(), 150); }}
          onNavigateToMessage={(id) => messagesAreaRef.current?.scrollToMessage(id)}
          onHighlightChange={(ids, activeId) => { setHighlightedMessageIds(ids); setActiveHighlightId(activeId); }}
          onSearchQueryChange={setSearchQuery} hasOlderMessages={hasOlderMessages} />

        {/* ChatAssignedBar removida da renderização — conteúdo migrou para o chip
            de agente + estrela em ChatPanelHeader (fase 2, redesign carvão). */}

        <Suspense fallback={null}>
          <NextBestActionEngine contactId={conversation.contact.id} contactName={conversation.contact.name} />
        </Suspense>

        {/* Entrega da conversa (paridade V3): pílulas de fila/envio/falha e o aviso de não enviada.
            Silenciosos quando não há pendência — não mexem no scroll nem no envio. */}
        <ConversationDeliverySummary messages={messages} onFocusState={handleFocusDeliveryState} />
        <SendErrorBanner messages={messages} onSendMessage={onSendMessage} />
        {/* C110: mensagens com entrega ambígua (POST iniciado, recibo nunca confirmado). */}
        <UnconfirmedMessagesPanel contactId={conversation.contact.id} />

        <ChatMessagesArea ref={messagesAreaRef} messages={messages} isContactTyping={isContactTyping} isColleagueTyping={isColleagueTyping}
          typingUserName={isContactTyping ? conversation.contact.name : (typingUsers[0]?.name || conversation.contact.name)}
          ttsLoading={ttsLoading} ttsPlaying={ttsPlaying} ttsMessageId={ttsMessageId} instanceName={instanceName}
          conversationId={conversation.id} contactJid={contactJid} contactAvatar={contactAvatar}
          onSpeak={speak} onStop={stop} onReply={handlers.handleReplyToMessage} onForward={handlers.handleForwardMessage} onCopy={handlers.handleCopyMessage}
          onScrollToMessage={handleScrollToMessage} onInteractiveButtonClick={handlers.handleInteractiveButtonClick} onInteractiveListItemClick={handlers.handleInteractiveListItemClick} onEditStart={handlers.handleEditStart}
          highlightedMessageIds={realceCombinado} activeHighlightId={ativoCombinado} selectedMessageId={selectedMessageId} searchQuery={searchQuery}
          hasOlderMessages={hasOlderMessages} loadingOlderMessages={loadingOlderMessages} onLoadOlderMessages={onLoadOlderMessages} />

        <ChatQuickRepliesPopover show={dialogs.quickReplies} replies={filteredQuickReplies} onSelect={handleQuickReply} onClose={() => closeDialog('quickReplies')} />

        {dialogs.whisper && (
          <Suspense fallback={null}>
            <WhisperMode contactId={conversation.contact.id} targetAgentId={conversation.assignedTo?.id} className="mx-3 mb-2" />
          </Suspense>
        )}

        <ChatInputArea inputValue={handlers.inputValue} replyToMessage={handlers.replyToMessage} editingMessage={handlers.editingMessage} isRecordingAudio={handlers.isRecordingAudio}
          showSlashCommands={dialogs.slashCommands} contactId={conversation.contact.id} contactPhone={conversation.contact.phone}
          contactName={conversation.contact.name} instanceName={instanceName} messages={messages} quickReplies={dbQuickReplies} isSending={handlers.isSending}
          onInputChange={handlers.handleInputChange} onKeyDown={(e) => handlers.handleKeyDown(e, dialogs.slashCommands)} onBlur={handleTypingStop} onSend={handlers.handleSend}
          onCancelReply={() => handlers.setReplyToMessage(null)} onCancelEdit={handlers.handleCancelEdit} onSlashCommand={handlers.handleSlashCommand}
          onCloseSlashCommands={() => closeDialog('slashCommands')} onQuickReply={handleQuickReply}
          onRecordToggle={() => handlers.setIsRecordingAudio(!handlers.isRecordingAudio)} onAudioSend={(blob) => handlers.handleAudioSend(blob, onSendAudio)} onAudioCancel={() => handlers.setIsRecordingAudio(false)}
          onOpenInteractiveBuilder={() => openDialog('interactiveBuilder')} onOpenSchedule={() => openDialog('scheduleDialog')}
          onOpenLocationPicker={() => openDialog('locationPicker')}
          // PK-28: figurinha/emoji/áudio-meme são tipos de envio como o texto — a
          // citação pendente no compositor precisa acompanhá-los.
          onSendSticker={(url) => handleSendSticker(url, handlers.replyToMessage?.id ?? null)}
          onSendAudioMeme={(url) => handleSendAudioMeme(url, handlers.replyToMessage?.id ?? null)} onSendCustomEmoji={(url) => handleSendCustomEmoji(url, handlers.replyToMessage?.id ?? null)}
          signatureEnabled={signatureEnabled} signatureName={agentName} onToggleSignature={toggleSignature}
          onOpenCatalog={() => openDialog('catalogDirect')} onSelectSuggestion={(text) => usarSugestaoIA(text, 'sugestao_ia')} onSelectTemplate={substituirRascunho}
          fileUploaderRef={fileUploaderRef} inputRef={handlers.inputRef}
          ghostSuffix={ghost.ghostSuffix} onGhostKeyDown={ghost.handleKeyDown}
          onOpenTransfer={() => openDialog('transferDialog')} />

        <ChatDialogs
          dialogs={dialogs} openDialog={openDialog} closeDialog={closeDialog}
          conversation={conversation} forwardMessage={handlers.forwardMessage}
          contactId={conversation.contact.id} onTransfer={handleTransfer}
          onScheduleMessage={handleScheduleMessage} onSendInteractiveMessage={handlers.handleSendInteractiveMessage}
          onForwardToTargets={handlers.handleForwardToTargets} onSendLocation={handlers.handleSendLocation}
          onSetInputValue={handlers.setInputValue}
          // R2-INB-018: Ctrl+K abre a busca global dentro do chat; selecionar um
          // resultado tem de abrir a conversa dele (mesmo contrato do cabeçalho).
          onSelectConversation={onSelectPinned}
        />
      </div>

      <ChatToolPanels
        activeTool={activeTool} onSetActiveTool={handleSetActiveTool}
        messages={messages} contactId={conversation.contact.id}
        contactName={conversation.contact.name} onSelectSuggestion={(text) => usarSugestaoIA(text, 'ferramenta_ia')}
      />
    </div>
  );
}
