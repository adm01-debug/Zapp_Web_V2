import { useEffect, useMemo, useRef, useState } from 'react';
import { TeamConversation } from '@/hooks/chat/useTeamChat';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AlertCircle, ArrowDown, Loader2, Lock, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import { AnimatePresence, motion } from 'framer-motion';
import { AddMembersDialog } from './AddMembersDialog';
import { GroupManagementDialog } from './GroupManagementDialog';
import { TransferConversationDialog } from './TransferConversationDialog';
import { TeamChatHeader } from './TeamChatHeader';
import { TeamChatInputArea } from './TeamChatInputArea';
import { TeamMessageItem } from './TeamMessageItem';
import { TeamPerformancePanel } from './TeamPerformancePanel';
import { useCRMAdminAccess } from '@/hooks/crm/useCRMAdminAccess';
import { useTeamChatPanel } from './useTeamChatPanel';
import { EnterDepartmentByCode } from './EnterDepartmentByCode';
import { RequestDepartmentAccess } from './RequestDepartmentAccess';
import { TeamChatAnnouncer, TeamChatSkipLink } from './TeamChatA11y';
import { TeamFilesPanel } from './TeamFilesPanel';
import { ParticipantStatsGraph } from './ParticipantStatsGraph';

/* eslint-disable react-hooks/refs, react-hooks/immutability */

interface Props { conversation: TeamConversation; onBack: () => void; onToggleDetails?: () => void; showDetails?: boolean; }

export function TeamChatPanel({ conversation, onBack, onToggleDetails, showDetails }: Props) {
  const s = useTeamChatPanel(conversation);

  // E68: department channel access check
  const convAny = conversation as unknown as Record<string, unknown>;
  const isDeptChannel = !!(convAny.department_id);
  const profileDeptId = (s.profile as Record<string, unknown>)?.department_id as string | null | undefined;
  // TC-005: admin/supervisor abre o canal de qualquer departamento, mesmo que
  // nao seja do departamento dele (mesmo predicado de `is_admin_or_supervisor`).
  const isAdmin = useCRMAdminAccess() === true;
  const isChannelMember = isAdmin || !isDeptChannel || profileDeptId === convAny.department_id;

  // E73: render performance monitoring (dev only)
  const renderStartRef = useRef<number>(0);
  // eslint-disable-next-line react-hooks/purity
  if (process.env.NODE_ENV === 'development') renderStartRef.current = performance.now();
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return;
    const elapsed = performance.now() - renderStartRef.current;
    if (elapsed > 16) console.warn(`[TeamChatPanel] render ${elapsed.toFixed(1)}ms (>16ms)`);
  });

  useEffect(() => {
    if (s.isNearBottomRef.current && s.scrollRef.current) {
      s.scrollRef.current.scrollTop = s.scrollRef.current.scrollHeight;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.filteredMessages.length]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (s.scrollRef.current) s.scrollRef.current.scrollTop = s.scrollRef.current.scrollHeight; }, [conversation.id]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (s.showSearch) s.searchInputRef.current?.focus(); }, [s.showSearch]);

  const dateFirstIndexes = useMemo(() => {
    const seen = new Set<string>();
    const result = new Set<number>();
    s.filteredMessages.forEach((msg, idx) => {
      const k = format(new Date(msg.created_at), 'yyyy-MM-dd');
      if (!seen.has(k)) {
        seen.add(k);
        result.add(idx);
      }
    });
    return result;
  }, [s.filteredMessages]);

  // TC-006: o scroll é o gatilho real da paginação. Antes o hook tinha
  // `fetchOlderMessages`/`oldestCursor` prontos, mas nada no Panel os chamava —
  // as mensagens antigas ficavam inalcançáveis. Ao chegar no topo (ou ao tocar
  // no botão), busca o lote anterior.
  const handleScroll = () => {
    s.checkNearBottom();
    const el = s.scrollRef.current;
    if (el && el.scrollTop < 80 && s.hasOlderMessages && !s.isFetchingOlder) {
      void s.fetchOlderMessages();
    }
  };

  // E87 — o leitor de tela ouve a mensagem de outra pessoa assim que ela chega.
  // A primeira carga entra silenciosa (o histórico não é novidade); só o id novo fala.
  const ultimaDeOutro = useMemo(() => {
    const outras = s.messages.filter((m) => m.sender_id !== s.profile?.id);
    return outras[outras.length - 1] ?? null;
  }, [s.messages, s.profile?.id]);
  const [anuncio, setAnuncio] = useState('');
  const anunciadaRef = useRef<string | null>(null);
  useEffect(() => {
    if (!ultimaDeOutro) return;
    if (anunciadaRef.current === null) { anunciadaRef.current = ultimaDeOutro.id; return; }
    if (anunciadaRef.current === ultimaDeOutro.id) return;
    anunciadaRef.current = ultimaDeOutro.id;
    const autor = ultimaDeOutro.sender?.name ?? 'um colega';
    const corpo = ultimaDeOutro.content?.trim() || (ultimaDeOutro.message_type !== 'text' ? 'anexo' : '');
    setAnuncio(corpo ? `Nova mensagem de ${autor}: ${corpo}` : `Nova mensagem de ${autor}`);
  }, [ultimaDeOutro]);

  // E68: locked view for non-members of department channels
  if (!isChannelMember) {
    return (
      <div className="flex flex-col h-full w-full relative">
        <TeamChatHeader conversation={conversation} showDetails={showDetails} voiceId={s.tts.voiceId} speed={s.tts.speed}
          showSearch={false} isMuted={s.isMuted} onBack={onBack} onToggleDetails={onToggleDetails}
          onVoiceChange={s.tts.setVoiceId} onSpeedChange={s.tts.setSpeed} />
        <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 bg-muted/5">
          <div className="rounded-full bg-muted p-4">
            <Lock className="w-8 h-8 text-muted-foreground" aria-hidden />
          </div>
          <div className="text-center">
            <h3 className="text-base font-semibold text-foreground">Conteúdo Protegido</h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-xs">
              Este canal é exclusivo para membros do departamento. Peça acesso aos responsáveis ou, se já tiver um código de convite, digite abaixo.
            </p>
          </div>
          <RequestDepartmentAccess departmentId={String(convAny.department_id)} />
          <EnterDepartmentByCode />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full relative">
      {/* E86 — skip link para a lista de mensagens: sem ele, teclado e leitor de
          tela atravessam cabeçalho, busca e toolbar a cada mensagem nova. */}
      <TeamChatSkipLink />
      <TeamChatAnnouncer message={anuncio} />
      <TeamChatHeader conversation={conversation} showDetails={showDetails} voiceId={s.tts.voiceId} speed={s.tts.speed}
        showSearch={s.showSearch} showPerformance={s.showStats} isMuted={s.isMuted} onBack={onBack} onToggleDetails={onToggleDetails}
        canTransferDepartment={s.canTransferDepartment}
        isGroupCreator={s.isGroupCreator} canTransfer={s.canTransferOwnership}
        onRenameGroup={() => s.setShowGroupManagement(true)} onLeaveGroup={() => s.setShowGroupManagement(true)}
        onTransfer={() => s.setShowTransferDialog(true)}
        pinned={s.conversationPinned} archived={s.conversationArchived}
        onTogglePin={() => s.flagsMutation.mutate({ conversationId: conversation.id, is_pinned: !s.conversationPinned })}
        onToggleArchive={() => s.flagsMutation.mutate({ conversationId: conversation.id, is_archived: !s.conversationArchived })}
        onToggleSearch={() => { s.setShowSearch(!s.showSearch); if (s.showSearch) s.setSearchQuery(''); }}
        onTogglePerformance={() => s.setShowStats(!s.showStats)}
        showFiles={s.showFiles} onToggleFiles={() => s.setShowFiles(!s.showFiles)}
        onAddMembers={() => s.setShowAddMembers(true)} onVoiceChange={s.tts.setVoiceId} onSpeedChange={s.tts.setSpeed}
        onToggleMute={() => s.muteMutation.mutate({ conversationId: conversation.id, muted: !s.isMuted })} />

      <AnimatePresence>
        {s.showSearch && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="px-3 py-2 border-b border-border bg-card">
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-muted-foreground shrink-0" />
              <Input ref={s.searchInputRef} value={s.searchQuery} onChange={e => s.setSearchQuery(e.target.value)}
                onKeyDown={e => { if (e.key === 'Escape') { s.setShowSearch(false); s.setSearchQuery(''); } }}
                placeholder="Buscar nas mensagens..." className="h-8 text-sm" />
              {s.searchQuery && !s.isSearching && !s.searchError && !s.searchBelowMinChars && <span className="text-xs text-muted-foreground whitespace-nowrap">{s.filteredMessages.length}{s.searchIsCapped ? '+' : ''} resultado{s.filteredMessages.length !== 1 ? 's' : ''}</span>}
              {s.searchBelowMinChars && <span className="text-xs text-muted-foreground whitespace-nowrap">Digite ao menos 2 caracteres</span>}
              <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => { s.setShowSearch(false); s.setSearchQuery(''); }} aria-label="Fechar busca"><X className="w-3.5 h-3.5" /></Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {s.showStats && (
        <>
          <TeamPerformancePanel conversationId={conversation.id} />
          {/* Por participante: barra de enviadas/entregues/lidas da conversa. */}
          <ParticipantStatsGraph conversationId={conversation.id} />
        </>
      )}

      {s.showFiles && <TeamFilesPanel />}

      <div ref={s.scrollRef} id="team-chat-messages" tabIndex={-1} className="flex-1 overflow-auto p-4 space-y-1 bg-muted/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" onScroll={handleScroll} role="log" aria-label="Mensagens da conversa" aria-live="polite">
        {s.isLoading ? (
          <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <div key={i} className={cn("flex", i % 2 === 0 ? "justify-start" : "justify-end")}><Skeleton className="h-10 rounded-2xl" style={{ width: 120 + (i % 3) * 60 }} /></div>)}</div>
        ) : s.searchError ? (
          <div role="alert" className="flex items-center justify-center gap-2 py-12 text-sm text-destructive">
            <AlertCircle className="w-4 h-4" aria-hidden /> Não foi possível buscar as mensagens. Tente novamente.
            <Button variant="outline" size="sm" onClick={s.retrySearch}>Tentar novamente</Button>
          </div>
        ) : s.messagesError ? (
          <div role="alert" className="flex items-center justify-center gap-2 py-12 text-sm text-destructive">
            <AlertCircle className="w-4 h-4" aria-hidden /> Não foi possível carregar as mensagens.
            <Button variant="outline" size="sm" onClick={() => { void s.refetchMessages(); }}>Tentar novamente</Button>
          </div>
        ) : s.isSearching ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden /> Buscando mensagens…
          </div>
        ) : s.filteredMessages.length === 0 ? (
          <div className="text-center text-muted-foreground text-sm py-12">{s.searchQuery ? 'Nenhuma mensagem encontrada' : 'Envie a primeira mensagem!'}</div>
        ) : (
          <>
            {s.hasOlderMessages && !s.searchQuery && (
              <div className="flex justify-center py-2">
                <Button variant="ghost" size="sm" className="gap-2 text-xs text-muted-foreground" disabled={s.isFetchingOlder} onClick={() => { void s.fetchOlderMessages(); }}>
                  {s.isFetchingOlder && <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden />}
                  {s.olderError ? 'Não foi possível carregar. Tentar novamente' : 'Carregar mensagens anteriores'}
                </Button>
              </div>
            )}
            {s.filteredMessages.map((msg, idx) => {
              const showDate = dateFirstIndexes.has(idx);
              const isMine = msg.sender_id === s.profile?.id;
              const isEditing = s.editingId === msg.id;
              const repliedMsg = msg.reply_to_id ? s.messages.find(m => m.id === msg.reply_to_id) ?? null : null;
              const isThisTtsPlaying = s.tts.isPlaying && s.tts.currentMessageId === msg.id;
              const isThisTtsLoading = s.tts.isLoading && s.tts.currentMessageId === msg.id;

              return (
                <TeamMessageItem
                  key={msg.id}
                  msg={msg}
                  isMine={isMine}
                  showDate={showDate}
                  conversationType={conversation.type}
                  repliedMsg={repliedMsg}
                  isEditing={isEditing}
                  editText={s.editText}
                  ttsIsPlaying={isThisTtsPlaying}
                  ttsIsLoading={isThisTtsLoading}
                  reactions={s.reactions.aggregate(msg.id)}
                  onReply={() => s.setReplyTo(msg)}
                  onEdit={() => s.handleStartEdit(msg)}
                  onDelete={() => s.handleDelete(msg.id)}
                  onCopy={() => s.handleCopyMessage(msg.content)}
                  onTtsToggle={() => (isThisTtsPlaying ? s.tts.stop() : s.tts.speak(msg.content, msg.id))}
                  onSaveEdit={s.handleSaveEdit}
                  onCancelEdit={s.handleCancelEdit}
                  setEditText={s.setEditText}
                  onToggleReaction={(emoji) => s.reactions.toggle({ messageId: msg.id, emoji })}
                />
              );
            })}
          </>
        )}
      </div>

      {s.showScrollDown && <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-10"><Button size="icon" variant="secondary" className="rounded-full shadow-lg h-8 w-8" onClick={s.scrollToBottom} aria-label="Voltar ao final"><ArrowDown className="w-4 h-4" /></Button></div>}

      {/* F85: quem está digitando aparece acima do campo, como no WhatsApp. */}
      <p role="status" aria-live="polite" data-testid="team-typing-indicator"
        className="px-4 pb-1 text-xs italic text-muted-foreground min-h-[1rem] empty:hidden">
        {s.typingLabel ?? ''}
      </p>

      <TeamChatInputArea conversationId={conversation.id} text={s.text} setText={s.setText} replyTo={s.replyTo}
        isRecordingAudio={s.isRecordingAudio} isPending={s.sendMutation.isPending} onSend={s.handleSend}
        onCancelReply={() => s.setReplyTo(null)} onRecordToggle={() => s.setIsRecordingAudio(!s.isRecordingAudio)}
        onAudioSend={s.handleAudioSend} onSendSticker={s.handleSendSticker} onSendAudioMeme={s.handleSendAudioMeme}
        onSendCustomEmoji={s.handleSendCustomEmoji} onFileSent={s.handleFileSent} />

      <AddMembersDialog open={s.showAddMembers} onOpenChange={s.setShowAddMembers} conversation={conversation} />

      {s.showGroupManagement && (
        <GroupManagementDialog key={conversation.id} open onOpenChange={s.setShowGroupManagement}
          conversation={conversation} isGroupCreator={s.isGroupCreator} canManageMembers={s.canManageMembers}
          currentUserId={s.profile?.id ?? ''}
          isRenamePending={s.renameConvMutation.isPending} isLeavePending={s.leaveMutation.isPending}
          isRoleChangePending={s.setMemberRoleMutation.isPending}
          onRename={name => s.renameConvMutation.mutate({ conversationId: conversation.id, name })}
          onRemoveMember={profileId => s.removeMemberMutation.mutate({ conversationId: conversation.id, profileId })}
          onChangeMemberRole={(profileId, role) => s.setMemberRoleMutation.mutate({ conversationId: conversation.id, profileId, role })}
          onLeave={() => s.leaveMutation.mutate({ conversationId: conversation.id }, {
            onSuccess: () => { s.setShowGroupManagement(false); onBack(); },
          })}
          isArchived={Boolean((conversation as { archived_at?: string | null }).archived_at)}
          isArchivePending={s.archiveConvMutation.isPending || s.unarchiveConvMutation.isPending}
          onArchive={() => s.archiveConvMutation.mutate({ conversationId: conversation.id }, {
            onSuccess: () => { s.setShowGroupManagement(false); onBack(); },
          })}
          onUnarchive={() => s.unarchiveConvMutation.mutate({ conversationId: conversation.id })}
          isDeletePending={s.deleteConvMutation.isPending}
          onDelete={() => s.deleteConvMutation.mutate({ conversationId: conversation.id }, {
            onSuccess: () => { s.setShowGroupManagement(false); onBack(); },
          })} />
      )}

      {s.showTransferDialog && s.profile && (
        <TransferConversationDialog key={conversation.id} open onOpenChange={s.setShowTransferDialog}
          conversation={conversation} currentUserId={s.profile.id} />
      )}
    </div>
  );
}
