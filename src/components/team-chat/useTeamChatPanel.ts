import { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import { getLogger } from '@/lib/logger';
import { useAuth } from '@/hooks/auth/useAuth';
import { useTextToSpeech } from '@/hooks/communication/useTextToSpeech';
import { useUserSettings } from '@/hooks/system/useUserSettings';
import { useSendTeamMessage, useDeleteTeamMessage, useEditTeamMessage, useToggleMuteConversation, TeamMessage, TeamConversation } from '@/hooks/chat/useTeamChat';
import { useRenameConversation, useRemoveConversationMember, useSetTeamMemberRole, useLeaveConversation, useDeleteConversation, useSetTeamMemberFlags } from '@/hooks/team-chat/useTeamChatMutations';
import { useTeamMessages, type TeamMessageEvent } from '@/hooks/team-chat/useTeamMessages';
import { useTeamMessageReactions } from '@/hooks/team-chat/useTeamMessageReactions';
import { useTeamTyping } from '@/hooks/team-chat/useTeamTyping';
// eslint-disable-next-line no-restricted-imports
import { supabase } from '@/integrations/supabase/client';
import { uploadTeamMedia, TEAM_CHAT_FILES_BUCKET } from '@/hooks/team-chat/uploadTeamMedia';
import { toast } from 'sonner';

const log = getLogger('TeamChatPanel');

/** Mínimo de caracteres para a busca ir ao servidor, e teto de linhas que a RPC devolve. */
const MIN_SEARCH_CHARS = 2;
const SEARCH_LIMIT = 100;

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState<T>(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/**
 * SL-072 — a gravação do chat interno não é sempre webm: o MediaRecorder do
 * Safari entrega `audio/mp4` (m4a) e o TTS (ElevenLabs) entrega `audio/mpeg`
 * (mp3). O upload declarava `webm` fixo, então o objeto era rotulado com um
 * formato que o navegador não toca (o áudio "não tocava no Safari"). A extensão
 * e o contentType saem agora do blob real; sem mime reconhecido, mantém webm.
 */
const AUDIO_UPLOAD_FORMATS: Record<string, { extension: string; contentType: string }> = {
  'audio/webm': { extension: 'webm', contentType: 'audio/webm' },
  'audio/mp4': { extension: 'm4a', contentType: 'audio/mp4' },
  'audio/m4a': { extension: 'm4a', contentType: 'audio/mp4' },
  'audio/x-m4a': { extension: 'm4a', contentType: 'audio/mp4' },
  'audio/aac': { extension: 'aac', contentType: 'audio/aac' },
  'audio/mpeg': { extension: 'mp3', contentType: 'audio/mpeg' },
  'audio/mp3': { extension: 'mp3', contentType: 'audio/mpeg' },
  'audio/ogg': { extension: 'ogg', contentType: 'audio/ogg' },
  'audio/wav': { extension: 'wav', contentType: 'audio/wav' },
};

export function resolveAudioUploadFormat(blob: Blob): { extension: string; contentType: string } {
  const mime = (blob.type || '').split(';')[0].trim().toLowerCase();
  return AUDIO_UPLOAD_FORMATS[mime] ?? { extension: 'webm', contentType: 'audio/webm' };
}

export function useTeamChatPanel(conversation: TeamConversation) {
  const { profile } = useAuth();
  const [text, setText] = useState('');
  // F85: o hook do "digitando" existia e era testado, mas ninguém o usava — o
  // grupo nunca mostrava quem estava escrevendo. Aqui ele passa a transmitir de
  // verdade: `sendTyping` é chamado só quando o campo cruza a fronteira
  // vazio ↔ com texto (o throttle de 2 s do hook cuida das teclas seguintes).
  const { typingLabel, sendTyping } = useTeamTyping(
    conversation.id,
    profile?.id ?? null,
    profile?.name ?? '',
  );
  const estavaDigitandoRef = useRef(false);
  useEffect(() => {
    const digitando = text.trim().length > 0;
    if (digitando === estavaDigitandoRef.current) return;
    estavaDigitandoRef.current = digitando;
    sendTyping(digitando);
  }, [text, sendTyping]);
  const [replyTo, setReplyTo] = useState<TeamMessage | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddMembers, setShowAddMembers] = useState(false);
  const [showGroupManagement, setShowGroupManagement] = useState(false);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [showStats, setShowStats] = useState(false);
  // Arquivos da Equipe: painel dos anexos da conversa (useTeamFiles).
  const [showFiles, setShowFiles] = useState(false);
  const [showTransferDialog, setShowTransferDialog] = useState(false);
  const [olderMessages, setOlderMessages] = useState<TeamMessage[]>([]);
  const [oldestCursor, setOldestCursor] = useState<{ createdAt: string; id: string } | null>(null);
  const [hasOlderMessages, setHasOlderMessages] = useState(true);
  const [isFetchingOlder, setIsFetchingOlder] = useState(false);
  // A falha ao carregar as antigas NÃO é "acabaram as mensagens": o botão continua e a
  // tela pode oferecer tentar de novo.
  const [olderError, setOlderError] = useState(false);

  // Rascunho e resposta são da conversa: o painel não remonta ao trocar de
  // conversa, então o reset acontece no render (mesmo padrão de
  // useFilesViewState). Sem isso o texto de uma conversa aparece na outra e o
  // autosave do rascunho grava na chave errada — idem para o reply_to.
  const [conversationScopeId, setConversationScopeId] = useState(conversation.id);
  if (conversationScopeId !== conversation.id) {
    setConversationScopeId(conversation.id);
    setText('');
    setReplyTo(null);
  }

  const scrollRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isNearBottomRef = useRef(true);
  const savedScrollFromBottomRef = useRef<number | null>(null);

  // Edição/exclusão vindas do realtime também valem para as mensagens antigas guardadas aqui
  // (a invalidação do realtime só refaz o trecho mais novo).
  const onOlderMessageEvent = useCallback((event: TeamMessageEvent) => {
    setOlderMessages(prev => {
      if (event.type === 'delete') return prev.filter(m => m.id !== event.id);
      return prev.map(m => (m.id === event.id
        ? { ...m, content: event.content, is_edited: event.is_edited, updated_at: event.updated_at }
        : m));
    });
  }, []);

  const {
    messages: newestMessages,
    isLoading,
    isError: messagesError,
    refetch: refetchMessages,
  } = useTeamMessages(conversation.id, onOlderMessageEvent);
  const sendMutation = useSendTeamMessage();
  const deleteMutation = useDeleteTeamMessage();
  const editMutation = useEditTeamMessage();
  const muteMutation = useToggleMuteConversation();
  const renameConvMutation = useRenameConversation();
  const removeMemberMutation = useRemoveConversationMember();
  const setMemberRoleMutation = useSetTeamMemberRole();
  const leaveMutation = useLeaveConversation();
  const deleteConvMutation = useDeleteConversation();
  const flagsMutation = useSetTeamMemberFlags();
  const reactions = useTeamMessageReactions(conversation.id);

  const { settings, isLoading: settingsLoading } = useUserSettings();
  // TC-007: a fonte única do mute é a membership (`team_conversation_members.is_muted`) —
  // exatamente onde `useToggleMuteConversation` grava. Antes a leitura vinha de
  // `user_settings.muted_conversations`, então o estado exibido não refletia o banco.
  const isMuted = useMemo(() => {
    const me = conversation.members?.find(m => m.profile_id === profile?.id);
    return !!me?.is_muted;
  }, [conversation.members, profile?.id]);

  const canTransfer = useMemo(() => {
    const r = (profile as { role?: string } | null)?.role;
    return r === 'admin' || r === 'supervisor';
  }, [profile]);

  // Cartão "transferir conversa de departamento": o vínculo da conversa é o
  // próprio departamento, então só faz sentido oferecer o seletor para quem já
  // pode transferir (`canTransfer`, a única regra de papel) E numa conversa de
  // departamento. A tela de componentes lê este flag para montar o seletor.
  const canTransferDepartment = useMemo(
    () => canTransfer && conversation.type === 'department',
    [canTransfer, conversation.type],
  );

  const isGroupCreator = useMemo(() => {
    return !!(profile?.id && conversation.created_by === profile.id);
  }, [profile, conversation.created_by]);

  // A RPC remove_team_member aceita dono (member_role) OU criador. Quem virou dono
  // pela promoção do leave_team_group não é o created_by e precisa remover membros.
  const canManageMembers = useMemo(() => {
    if (isGroupCreator) return true;
    const me = conversation.members?.find(m => m.profile_id === profile?.id);
    return me?.member_role === 'owner';
  }, [isGroupCreator, conversation.members, profile?.id]);

  // A RPC transfer_team_conversation_ownership só aceita grupo e exige criador/
  // dono ou admin/supervisor; o criador precisa dela para poder sair do grupo.
  const canTransferOwnership = conversation.type === 'group' && (isGroupCreator || canTransfer);
  const conversationPinned = !!conversation.pinned_by_me;
  const conversationArchived = !!conversation.archived_by_me;

  const ttsOptions = useMemo(() => ({
    initialVoiceId: settingsLoading ? undefined : settings.tts_voice_id,
    initialSpeed: settingsLoading ? undefined : settings.tts_speed,
  }), [settingsLoading, settings.tts_voice_id, settings.tts_speed]);

  const tts = useTextToSpeech(ttsOptions);

  const handleVoiceChange = useCallback((newVoiceId: string) => {
    tts.setVoiceId(newVoiceId);
    if (!profile?.id) return;
    void supabase.from('user_settings').upsert(
      { user_id: profile.id, tts_voice_id: newVoiceId },
      { onConflict: 'user_id' },
    );
  }, [tts, profile]);

  const handleSpeedChange = useCallback((newSpeed: number) => {
    tts.setSpeed(newSpeed);
    if (!profile?.id) return;
    void supabase.from('user_settings').upsert(
      { user_id: profile.id, tts_speed: newSpeed },
      { onConflict: 'user_id' },
    );
  }, [tts, profile]);

  const messages = useMemo(() => {
    const ids = new Set<string>();
    const combined: TeamMessage[] = [];
    for (const m of [...olderMessages, ...newestMessages]) {
      if (!ids.has(m.id)) { ids.add(m.id); combined.push(m); }
    }
    return combined;
  }, [olderMessages, newestMessages]);

  // TC-006 — o reset por conversa roda ANTES do init do cursor: se rodasse
  // depois (como estava), o `setOldestCursor(null)` do reset apagava o cursor
  // que o efeito de init tinha acabado de gravar (ambos disparam no mesmo
  // commit de montagem/troca), e a paginação nunca começava — as mensagens
  // antigas ficavam inalcançáveis.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOlderMessages([]);
    setOldestCursor(null);
    setHasOlderMessages(true);
    setShowStats(false);
    setShowTransferDialog(false);
    setShowGroupManagement(false);
  }, [conversation.id]);

  useEffect(() => {
    if (newestMessages.length > 0 && oldestCursor === null) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOldestCursor({ createdAt: newestMessages[0].created_at, id: newestMessages[0].id });
    }
  }, [newestMessages, oldestCursor]);


  useEffect(() => {
    if (savedScrollFromBottomRef.current === null) return;
    const delta = savedScrollFromBottomRef.current;
    savedScrollFromBottomRef.current = null;
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight - delta;
    });
  }, [olderMessages.length]);

  const fetchOlderMessages = useCallback(async () => {
    if (isFetchingOlder || !hasOlderMessages || !oldestCursor) return;
    const el = scrollRef.current;
    if (el) savedScrollFromBottomRef.current = el.scrollHeight - el.scrollTop;
    setIsFetchingOlder(true);
    try {
      // TC-006 — keyset composto `(created_at, id)`. Só `created_at` pulava as
      // mensagens que empatam no mesmo instante: o lote seguinte trazia
      // `created_at < cursor` e as empatadas com o instante do cursor ficavam
      // de fora. O `id` desempata de forma estável e casa com o
      // `order by created_at desc, id desc` das consultas. As aspas no
      // timestamptz são obrigatórias (o valor serializado traz ':' e '+', que o
      // parser de filtro do PostgREST leria como separadores) — mesmo padrão de
      // `useCSAT`.
      const ts = `"${oldestCursor.createdAt}"`;
      const { data, error } = await supabase
        .from('team_messages')
        .select('*, sender:profiles!team_messages_sender_id_fkey(id, name, avatar_url), media_bucket, media_path, status')
        .eq('conversation_id', conversation.id)
        .or(`created_at.lt.${ts},and(created_at.eq.${ts},id.lt.${oldestCursor.id})`)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(60);
      if (error) throw error;
      const older = ((data || []) as TeamMessage[]).reverse();
      setOlderError(false);
      if (older.length === 0) {
        setHasOlderMessages(false);
      } else {
        setOldestCursor({ createdAt: older[0].created_at, id: older[0].id });
        setOlderMessages(prev => {
          const ids = new Set(prev.map(m => m.id));
          return [...older.filter(m => !ids.has(m.id)), ...prev];
        });
      }
    } catch (err) {
      log.error('Erro ao carregar mensagens anteriores', err);
      setOlderError(true);
    } finally {
      setIsFetchingOlder(false);
    }
  }, [isFetchingOlder, hasOlderMessages, oldestCursor, conversation.id]);

  const debouncedSearchQuery = useDebounce(searchQuery, 400);

  // SL-082 (F69) — a busca filtrava SÓ o que já estava carregado (as mensagens
  // mais novas + as páginas abertas): um termo que existia numa mensagem antiga
  // nunca era achado, e o contador contava só o subconjunto local. Agora o termo
  // vai ao servidor pela RPC `search_team_messages` (que varre a conversa
  // inteira) e a lista exibida durante a busca é o resultado dela.
  const searchTerm = debouncedSearchQuery.trim();
  // O recorte salvo carrega a CONVERSA a que pertence, não só o termo: o painel é
  // o MESMO componente quando o atendente troca de conversa (não tem `key`) e o
  // termo digitado continua, então um registro só vale para a tela se a conversa
  // e o termo atuais forem os que o produziram.
  const [serverSearch, setServerSearch] = useState<{ conversationId: string; term: string; results: TeamMessage[] } | null>(null);
  // SL-082 (refazer) — a falha da RPC ficava guardada como `results: []`, ou seja,
  // o mesmo estado de "a busca não achou nada": a tela anunciava "Nenhuma
  // mensagem encontrada" quando na verdade o servidor falhou. O erro é um estado
  // SEPARADO (e preso ao termo que o produziu), para a tela poder dizer a verdade.
  // A falha também é presa à conversa que a produziu: com o mesmo termo digitado,
  // a falha da conversa A não pode aparecer na conversa B enquanto a busca de B
  // ainda estava em voo.
  const [serverSearchError, setServerSearchError] = useState<{ conversationId: string; term: string; message: string } | null>(null);

  // Tentar de novo: refaz a consulta do MESMO termo.
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!searchTerm || searchTerm.length < MIN_SEARCH_CHARS) return;
    // A conversa da requisição é lida aqui, ao disparar: é ela, junto com o termo,
    // que diz se a resposta ainda interessa ao que está na tela.
    const conversationId = conversation.id;
    let cancelado = false;
    void (async () => {
      const { data, error } = await supabase.rpc('search_team_messages', {
        p_conversation_id: conversationId,
        p_query: searchTerm,
        p_limit: SEARCH_LIMIT,
      });
      if (cancelado) return;
      if (error) {
        log.error('Erro ao buscar mensagens no servidor', error);
        // Nada de `results: []` aqui: lista vazia é resultado de busca legítimo,
        // falha do servidor não. Limpar o resultado anterior evita que ele seja
        // exibido como se fosse a resposta deste termo.
        setServerSearch(null);
        setServerSearchError({ conversationId, term: searchTerm, message: 'Não foi possível buscar as mensagens. Tente novamente.' });
        return;
      }
      // Busca que deu certo limpa o erro anterior: o painel é o MESMO componente
      // quando o atendente troca de conversa (o termo digitado continua), então o
      // aviso de falha não pode ficar na tela por cima do resultado que chegou.
      setServerSearchError(null);
      // A RPC devolve o recorte de busca (id, remetente, conteúdo, data): o
      // TeamMessageItem compõe a linha a partir daqui, sem mídia/recibo — a
      // mensagem de resultado é texto puro.
      const rows = (data ?? []) as {
        id: string; sender_id: string; content: string; created_at: string; sender_name: string | null;
        snippet?: string | null;
      }[];
      setServerSearch({
        conversationId,
        term: searchTerm,
        results: rows.map(row => ({
          id: row.id,
          conversation_id: conversationId,
          sender_id: row.sender_id,
          // A7B — o servidor devolve o trecho em volta do termo (mensagem longa
          // não cabe na linha). `?? content` cobre base sem a migration aplicada.
          content: row.snippet ?? row.content,
          message_type: 'text',
          media_url: null,
          media_type: null,
          reply_to_id: null,
          is_edited: false,
          status: null,
          created_at: row.created_at,
          updated_at: row.created_at,
          sender: { id: row.sender_id, name: row.sender_name ?? 'Usuário', avatar_url: null },
        })),
      });
    })();
    return () => { cancelado = true; };
  }, [searchTerm, conversation.id, retryCount]);

  const retrySearch = useCallback(() => {
    setServerSearch(null);
    setServerSearchError(null);
    setRetryCount(c => c + 1);
  }, []);

  const searchActive = searchTerm.length > 0;
  // Abaixo do mínimo o servidor não é consultado e a lista carregada continua na tela.
  const searchBelowMinChars = searchActive && searchTerm.length < MIN_SEARCH_CHARS;
  // `isSearching` separa "buscando" de "nada encontrado" na tela: mostrar
  // "Nenhuma mensagem encontrada" enquanto a resposta ainda está em voo é
  // anunciar um resultado que ainda não existe.
  // A falha do servidor tem precedência: com erro não se está mais "buscando" (a
  // resposta chegou) e o que a tela mostra é a falha, não um resultado.
  // Registro de OUTRA conversa (ou de outro termo) não vale para o que está na
  // tela: com o mesmo termo digitado, o aviso e os resultados que a busca da
  // conversa anterior deixou não podem aparecer na conversa atual enquanto a
  // busca dela ainda está pendente.
  const serverSearchMatches = serverSearch?.conversationId === conversation.id
    && serverSearch?.term === searchTerm;
  const searchError = searchActive
    && !searchBelowMinChars
    && serverSearchError?.conversationId === conversation.id
    && serverSearchError.term === searchTerm;
  const isSearching = searchActive && !searchBelowMinChars && !searchError && !serverSearchMatches;
  // O servidor devolveu o teto da RPC: há mais do que isto, e o contador diz "100+".
  const searchIsCapped = serverSearchMatches && (serverSearch?.results.length ?? 0) >= SEARCH_LIMIT;

  const filteredMessages = useMemo(() => {
    if (!searchActive || searchBelowMinChars) return messages;
    if (!serverSearchMatches || !serverSearch) return [];
    return serverSearch.results;
  }, [messages, searchActive, searchBelowMinChars, serverSearchMatches, serverSearch]);

  const checkNearBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
    isNearBottomRef.current = nearBottom;
    setShowScrollDown(!nearBottom);
  }, []);

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      setShowScrollDown(false);
    }
  }, []);

  const handleSend = useCallback(async (mentionedProfileIds: string[] = []) => {
    const content = text.trim();
    if (!content || !profile?.id) return;
    setText('');
    const reply = replyTo;
    setReplyTo(null);
    try {
      await sendMutation.mutateAsync({
        conversationId: conversation.id,
        content,
        replyToId: reply?.id,
        mentionedProfileIds,
      });
    } catch (err) {
      log.error('Erro ao enviar mensagem', err);
      toast.error('Erro ao enviar mensagem');
      // TC-010: o campo era limpo ANTES do await e nada voltava no erro — uma
      // falha de rede/RLS apagava o rascunho e a resposta sem recuperação.
      // Devolve o que foi enviado, mas nunca sobrescreve o que o usuário já
      // digitou enquanto o envio estava em voo (só restaura se ainda vazio).
      setText(prev => (prev.length === 0 ? content : prev));
      setReplyTo(prev => (prev === null ? reply : prev));
    }
  }, [text, profile, replyTo, conversation.id, sendMutation]);

  const handleDelete = useCallback(async (messageId: string) => {
    try {
      await deleteMutation.mutateAsync({ messageId, conversationId: conversation.id });
    } catch (err) {
      log.error('Erro ao excluir mensagem', err);
      toast.error('Erro ao excluir');
    }
  }, [deleteMutation, conversation.id]);

  const handleStartEdit = useCallback((msg: TeamMessage) => {
    setEditingId(msg.id);
    setEditText(msg.content ?? '');
  }, []);

  const handleSaveEdit = useCallback(async () => {
    const trimmed = editText.trim();
    if (!editingId || !trimmed) return;
    try {
      await editMutation.mutateAsync({ messageId: editingId, content: trimmed, conversationId: conversation.id });
      setEditingId(null);
      setEditText('');
    } catch (err) {
      log.error('Erro ao editar mensagem', err);
      toast.error('Erro ao editar');
    }
  }, [editingId, editText, editMutation, conversation.id]);

  const handleCancelEdit = useCallback(() => {
    setEditingId(null);
    setEditText('');
  }, []);

  const handleCopyMessage = useCallback((content: string) => {
    void navigator.clipboard.writeText(content).then(() => toast.success('Copiado!'));
  }, []);

  // R2-INB-058 (#350-B): o chamador precisa saber se o áudio foi enviado.
  // `undefined` era lido como sucesso pelo TextToAudioButton, que descartava a
  // prévia. Agora todo caminho devolve boolean: `true` SÓ após a mutação confirmar;
  // quando `handleAudioSend` devolve `false` ou rejeita, o TextToAudioButton PRESERVA
  // a prévia do áudio gerado e só a descarta no envio confirmado com `true`.
  const handleAudioSend = useCallback(async (blob: Blob): Promise<boolean> => {
    if (!profile?.id) return false;
    // SL-072: o formato do upload vem do blob real — webm no Chrome, mp4/m4a no
    // Safari (e mp3 no TTS). Antes ia webm fixo e o Safari não tocava o áudio.
    const { extension, contentType } = resolveAudioUploadFormat(blob);
    try {
      const locator = await uploadTeamMedia({
        profileId: profile.id,
        conversationId: conversation.id,
        file: blob,
        extension,
        contentType,
        upsert: false,
      });
      if (!locator) return false;
      await sendMutation.mutateAsync({
        conversationId: conversation.id,
        content: '🎤 Mensagem de áudio',
        mediaPath: locator.mediaPath,
        mediaBucket: locator.mediaBucket,
        mediaType: 'audio',
      });
      return true;
    } catch (err) {
      log.error('Erro ao enviar áudio', err);
      toast.error('Erro ao enviar áudio');
      return false;
    }
  }, [profile, conversation.id, sendMutation]);

  const handleFileSent = useCallback(async (mediaPath: string, mediaType: string, fileName: string) => {
    if (!profile?.id) return;
    await sendMutation.mutateAsync({
      conversationId: conversation.id,
      content: fileName,
      mediaBucket: TEAM_CHAT_FILES_BUCKET,
      mediaPath,
      mediaType: (mediaType as TeamMessage['media_type']) ?? undefined,
    });
  }, [profile, conversation.id, sendMutation]);

  const handleSendSticker = useCallback(async (url: string) => {
    if (!profile?.id) return;
    await sendMutation.mutateAsync({
      conversationId: conversation.id,
      content: '🎨 Figurinha',
      mediaUrl: url,
      mediaType: 'sticker',
    });
  }, [profile, conversation.id, sendMutation]);

  const handleSendAudioMeme = useCallback(async (url: string) => {
    if (!profile?.id) return;
    await sendMutation.mutateAsync({
      conversationId: conversation.id,
      content: '🎵 Áudio meme',
      mediaUrl: url,
      mediaType: 'audio_meme',
    });
  }, [profile, conversation.id, sendMutation]);

  const handleSendCustomEmoji = useCallback(async (url: string) => {
    if (!profile?.id) return;
    await sendMutation.mutateAsync({
      conversationId: conversation.id,
      content: '😀 Emoji',
      mediaUrl: url,
      mediaType: 'emoji',
    });
  }, [profile, conversation.id, sendMutation]);

  return {
    profile,
    messages,
    filteredMessages,
    isSearching,
    isSearchingMessages: isSearching,
    searchError,
    searchBelowMinChars,
    searchIsCapped,
    retrySearch,
    messagesError,
    refetchMessages,
    olderError,
    isLoading,
    isMuted,
    canTransfer,
    canTransferDepartment,
    isGroupCreator,
    canManageMembers,
    canTransferOwnership,
    conversationPinned,
    conversationArchived,
    isFetchingOlder,
    hasOlderMessages,
    fetchOlderMessages,
    showStats,
    showFiles,
    setShowFiles,
    setShowStats,
    showTransferDialog,
    setShowTransferDialog,
    showGroupManagement,
    setShowGroupManagement,
    text,
    setText,
    typingLabel,
    replyTo,
    setReplyTo,
    editingId,
    editText,
    setEditText,
    showSearch,
    setShowSearch,
    searchQuery,
    setSearchQuery,
    showAddMembers,
    setShowAddMembers,
    isRecordingAudio,
    setIsRecordingAudio,
    showScrollDown,
    scrollRef,
    searchInputRef,
    isNearBottomRef,
    checkNearBottom,
    scrollToBottom,
    handleSend,
    handleDelete,
    handleStartEdit,
    handleSaveEdit,
    handleCancelEdit,
    handleCopyMessage,
    handleAudioSend,
    handleFileSent,
    handleSendSticker,
    handleSendAudioMeme,
    handleSendCustomEmoji,
    handleVoiceChange,
    handleSpeedChange,
    sendMutation,
    muteMutation,
    renameConvMutation,
    removeMemberMutation,
    setMemberRoleMutation,
    leaveMutation,
    deleteConvMutation,
    flagsMutation,
    tts,
    reactions,
  };
}
