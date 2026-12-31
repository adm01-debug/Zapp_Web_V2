import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { Message } from '@/types/chat';
// CV-061 — ghost text overlay (texto fantasma)
import { GhostTextOverlay, GhostTextHint } from '@/components/copilot/GhostTextOverlay';
// CV-063..070 — painel RADAR da Fase 7 (respostas sugeridas, ditado, sugestão de anexo)
import { RadarPhase7Panel } from '@/components/copilot/RadarPhase7Panel';
import { RadarPhase8to15Panel } from '@/components/copilot/RadarPhase8to15Panel';
// CV-089/CV-090 — kit por ocasião e gatilho de mockup (cartões que faltavam na tela)
import { RadarPhase9Panel } from '@/components/copilot/RadarPhase9Panel';
// CV-125-140 — treino, role-play, funil e melhoria continua
import { RadarLearningPanel } from '@/components/copilot/RadarLearningPanel';
import type { QuickReplyTemplate } from '@/hooks/chat/useQuickReplies';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { AnimatePresence, motion } from 'framer-motion';
import { RichTextToolbar } from './RichTextToolbar';
import { AIRewriteButton } from './AIRewriteButton';
import { markAiDraftOrigin } from '@/lib/aiDraftOrigin';
import { MentionAutocomplete } from './MentionAutocomplete';
import { useMentions } from './mentions';
import { MarkdownPreview } from './MarkdownPreview';
import { SlashCommands, SlashCommand } from '../SlashCommands';
import { AudioRecorder } from '../AudioRecorder';
import { FileUploaderRef } from '../FileUploader';
import { SecondaryToolbar, TertiaryToolsMenu } from './ChatInputToolbars';
import { AutomationSuggestionsBar } from './AutomationSuggestionsBar';
import { StickerPicker } from '../StickerPicker';
import { CustomEmojiPicker } from '../CustomEmojiPicker';
import { RichTextToggle } from './RichTextToolbar';
import { FileUploader } from '../FileUploader';
import { QuickActionChips } from './QuickActionChips';
import { Send, Mic, Check, Camera, Loader2, Plus, ChevronDown, ChevronUp } from 'lucide-react';
import { useSpeedToLead } from '@/hooks/copilot/useSpeedToLead';
import { useGuardrails } from '@/hooks/copilot/useGuardrails';
import { useDiscountGuardrail } from '@/hooks/copilot/useDiscountGuardrail';
import { toast } from '@/hooks/ui/use-toast';
import { InputPreviewBars } from './InputPreviewBars';
import { useChatInputLogic, setNativeValue } from './useChatInputLogic';
import { ConnectionHealthBanner } from './ConnectionHealthBanner';
import { useConnectionHealthBanner } from '@/hooks/inbox/useConnectionHealthBanner';
import { useMensagemBloqueadaPorManutencao } from '@/hooks/inbox/useMensagemBloqueadaPorManutencao';
import { RadarBoundary } from '@/components/inbox/copilot/RadarBoundary';

// CV-051..060 — painel RADAR ao vivo (Fases 4-6), sob demanda. Sem sessao do motor
// (capacidade ai.capability.copilot_live desligada) ele nao renderiza nada.
const RadarLive = lazy(() => import('@/components/inbox/copilot/RadarLive'));

// E016 — chave de persistência do bloco recolhível "Sugestões do RADAR".
const RADAR_SUGESTOES_ABERTO_KEY = 'zapp:radar-sugestoes-aberto';

interface QuickReplyItem {
  id: string;
  title: string;
  shortcut: string;
  content: string;
  category: string;
}

interface ChatInputAreaProps {
  inputValue: string;
  replyToMessage: Message | null;
  editingMessage?: Message | null;
  isRecordingAudio: boolean;
  showSlashCommands: boolean;
  contactId: string;
  /** Quem atende o contato (perfil), para o copiloto começar quando a conversa é assumida. */
  donoId?: string | null;
  contactPhone: string;
  contactName: string;
  instanceName?: string;
  onPollSent?: (poll: { name: string; options: string[]; selectableCount: number }) => void;
  onContactSent?: (contactName: string) => void;
  messages: Message[];
  quickReplies: QuickReplyItem[];
  isSending?: boolean;
  onInputChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
  onBlur: () => void;
  onSend: () => void;
  onCancelReply: () => void;
  onCancelEdit?: () => void;
  onSlashCommand: (command: SlashCommand, subCommand?: string) => void;
  onCloseSlashCommands: () => void;
  onQuickReply: (reply: QuickReplyItem) => void;
  onRecordToggle: () => void;
  onAudioSend: (blob: Blob) => void;
  onAudioCancel: () => void;
  onOpenInteractiveBuilder: () => void;
  onOpenSchedule: () => void;
  onOpenLocationPicker: () => void;
  onSendSticker: (stickerUrl: string) => void;
  /** Pode ser assíncrono e falhar por rejeição (ver #350): o VoiceChangerPicker
      só descarta a prévia da voz transformada quando o envio confirma o sucesso. */
  onSendAudioMeme: (audioUrl: string) => void | Promise<void>;
  onSendCustomEmoji: (emojiUrl: string) => void;
  onOpenCatalog?: () => void;
  onSelectSuggestion: (text: string) => void;
  onSelectTemplate: (text: string) => void;
  onExternalFiles?: (files: File[]) => void;
  onPasteFiles?: (files: File[]) => void;
  signatureEnabled?: boolean;
  signatureName?: string;
  onToggleSignature?: () => void;
  fileUploaderRef: React.RefObject<FileUploaderRef | null>;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  onOpenTransfer?: () => void;
  // CV-061 / CV-062 — ghost text (texto fantasma)
  ghostSuffix?: string;
  onGhostKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => boolean;
  /** CV-066: id da conversa para o feedback do copiloto. */
  conversationId?: string;
}

export function ChatInputArea(props: ChatInputAreaProps) {
  const {
    inputValue, replyToMessage, editingMessage, isRecordingAudio, showSlashCommands,
    contactId, donoId, contactPhone, contactName, instanceName, onPollSent, onContactSent,
    messages, quickReplies, isSending = false,
    onInputChange, onKeyDown, onBlur, onSend, onCancelReply, onCancelEdit,
    onSlashCommand, onCloseSlashCommands, onQuickReply, onRecordToggle,
    onAudioSend, onAudioCancel, onOpenInteractiveBuilder, onOpenSchedule,
    onOpenLocationPicker, onSendSticker, onSendAudioMeme,
    onSendCustomEmoji, onOpenCatalog, onSelectSuggestion, onSelectTemplate,
    onPasteFiles, signatureEnabled, signatureName, onToggleSignature,
    fileUploaderRef, inputRef, onOpenTransfer,
    // CV-061 / CV-062
    ghostSuffix = '', onGhostKeyDown,
    conversationId = '',
  } = props;

  // CV-125-140 — painel de aprendizado (treino, role-play, funil, melhoria)
  const [learningOpen, setLearningOpen] = useState(false);

  // E016 — bloco único "Sugestões do RADAR": recolhido por padrão para o campo
  // de resposta não sair da tela em janelas baixas. Fica lembrado por navegador.
  const [radarOpen, setRadarOpenState] = useState(
    () => localStorage.getItem(RADAR_SUGESTOES_ABERTO_KEY) === '1',
  );
  const setRadarOpen = useCallback((next: boolean) => {
    setRadarOpenState(next);
    localStorage.setItem(RADAR_SUGESTOES_ABERTO_KEY, next ? '1' : '0');
  }, []);

  // CV-063..070 — entradas do painel RADAR Fase 7
  const radarMessages = useMemo(
    () => messages.slice(-20).map((m) => ({ content: m.content ?? '', sender: m.sender })),
    [messages],
  );
  const radarTemplates = useMemo<QuickReplyTemplate[]>(
    () => quickReplies.map((q) => ({
      id: q.id, title: q.title, content: q.content, shortcut: q.shortcut ?? null,
      category: q.category ?? null, is_global: null, use_count: null,
      user_id: '', created_at: '', updated_at: '',
    })),
    [quickReplies],
  );
  const lastClientMessage = radarMessages.filter((m) => m.sender === 'contact').slice(-1)[0]?.content;
  // CV-094 — true quando o cliente só mandou 1 mensagem nesta conversa.
  const isFirstClientMessage = radarMessages.filter((m) => m.sender === 'contact').length === 1;
  // Id da ultima mensagem do contato: muda a cada mensagem recebida e e o sinal
  // que faz o RADAR procurar a sessao que o motor acabou de criar (RadarLive).
  const lastContactMessageId = useMemo(
    () => [...messages].reverse().find((m) => m.sender === 'contact')?.id,
    [messages],
  );
  // CV-071..150 — dias desde a última mensagem do cliente (risco de perda, Fase 8)
  const daysSinceLastContact = useMemo(() => {
    const ultima = [...messages].reverse().find((m) => m.sender === 'contact');
    const ts = ultima?.timestamp ? new Date(ultima.timestamp).getTime() : NaN;
    return Number.isFinite(ts) ? Math.max(0, Math.floor((Date.now() - ts) / 86_400_000)) : 0; // eslint-disable-line react-hooks/purity
  }, [messages]);
  // CV-077 / CV-093 — sinais de tempo: estagnação (minutos parado) e
  // speed-to-lead (relógio desde a primeira mensagem sem resposta do atendente).
  const ultimaMensagemEm = useMemo(() => {
    const ts = messages[messages.length - 1]?.timestamp;
    return ts ? new Date(ts).getTime() : NaN;
  }, [messages]);
  const primeiraDoClienteEm = useMemo(() => {
    const primeira = messages.find((m) => m.sender === 'contact');
    return primeira?.timestamp ? new Date(primeira.timestamp) : null;
  }, [messages]);
  const ultimaDoAtendenteEm = useMemo(() => {
    const ultima = [...messages].reverse().find((m) => m.sender !== 'contact');
    return ultima?.timestamp ? new Date(ultima.timestamp) : null;
  }, [messages]);
  const minutesSinceLastMessage = useMemo(() => {
    if (!Number.isFinite(ultimaMensagemEm)) return undefined;
    return Math.max(0, Math.floor((Date.now() - ultimaMensagemEm) / 60_000)); // eslint-disable-line react-hooks/purity
  }, [ultimaMensagemEm]);

  // E016 — aviso que aparece na linha do bloco recolhido, para o atendente não
  // perder um alerta urgente do RADAR (speed-to-lead, guardrail) por estar fechado.
  const speedToLead = useSpeedToLead({ firstClientMessageAt: primeiraDoClienteEm, lastAgentMessageAt: ultimaDoAtendenteEm });
  const guardrailViolations = useGuardrails({ draftText: inputValue });
  const discountGuard = useDiscountGuardrail({ draftText: inputValue });
  const radarUrgentText = speedToLead && speedToLead.urgency !== 'ok'
    ? speedToLead.alertMessage
    : guardrailViolations[0]?.message
      ?? (discountGuard.detected ? discountGuard.warningMessage : undefined);

  const connectionBanner = useConnectionHealthBanner(instanceName);
  // E02 — janela de manutenção do WhatsApp: trava o envio com o motivo em vez de
  // deixar o agente apertar Enter e a mensagem sumir sem explicação.
  const manutencao = useMensagemBloqueadaPorManutencao(true);


  const logic = useChatInputLogic({
    inputValue, contactId, editingMessage, inputRef, fileUploaderRef, onSend, onPasteFiles,
    // R2-INB-016 (item 312): a barra recebe o par da assinatura (ligada + nome do agente) que
    // o ChatPanel já entrega, para que contador e botão contem o payload assinado.
    signatureEnabled, signatureName,
  });

  const { isOpen: mentionOpen, cursorPos: mentionCursorPos, checkForMention, handleSelect: handleMentionSelect, close: closeMention } = useMentions(inputRef);

  // Chip "Anexar" e ícone "Câmera" disparam este input oculto e entregam os
  // arquivos para o MESMO pipeline do FileUploader (handleExternalFiles já
  // existia na ref) — evita duplicar upload/preview/dialog.
  const externalFileInputRef = useRef<HTMLInputElement>(null);
  const openAttachDialog = () => externalFileInputRef.current?.click();
  const handleExternalFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 0) fileUploaderRef.current?.handleExternalFiles(files);
    e.target.value = '';
  };

  const tertiaryTools = useMemo(() => (
    <TertiaryToolsMenu
      contactId={contactId} instanceName={instanceName} contactPhone={contactPhone} contactName={contactName}
      messages={messages} quickReplies={quickReplies}
      onOpenInteractiveBuilder={onOpenInteractiveBuilder} onOpenLocationPicker={onOpenLocationPicker}
      onOpenSchedule={onOpenSchedule}
      onSelectSuggestion={onSelectSuggestion} onSelectTemplate={onSelectTemplate}
      onQuickReply={onQuickReply} signatureEnabled={signatureEnabled}
      signatureName={signatureName} onToggleSignature={onToggleSignature}
      onPollSent={onPollSent} onContactSent={onContactSent}
    />
  ), [contactId, instanceName, contactPhone, contactName, messages, quickReplies, onOpenInteractiveBuilder, onOpenLocationPicker, onOpenSchedule, onSelectSuggestion, onSelectTemplate, onQuickReply, onPollSent, onContactSent, signatureEnabled, signatureName, onToggleSignature]);

  return (
    <>
      <input ref={externalFileInputRef} type="file" multiple className="hidden" onChange={handleExternalFileInput} aria-hidden="true" tabIndex={-1} />

      <RichTextToolbar
        inputRef={inputRef} inputValue={inputValue}
        onInputChange={(val) => setNativeValue(inputRef, val)}
        visible={logic.showRichToolbar} onToggle={() => logic.setShowRichToolbar(!logic.showRichToolbar)}
      />

      <InputPreviewBars
        replyToMessage={replyToMessage} editingMessage={editingMessage}
        onCancelReply={onCancelReply} onCancelEdit={onCancelEdit}
      />

      {!logic.isMobile && (
        <QuickActionChips
          quickReplies={quickReplies}
          onQuickReply={onQuickReply}
          onAttach={openAttachDialog}
          onOpenSchedule={onOpenSchedule}
          onOpenTransfer={onOpenTransfer}
          moreContent={
            <div className="space-y-2">
              <SecondaryToolbar inputRef={inputRef} inputValue={inputValue}
                showRichToolbar={logic.showRichToolbar} onToggleRichToolbar={() => logic.setShowRichToolbar(!logic.showRichToolbar)}
                isRecordingAudio={isRecordingAudio} onSendSticker={onSendSticker} onSendAudioMeme={onSendAudioMeme}
                onOpenCatalog={onOpenCatalog} onAudioSend={onAudioSend}
                contactName={contactName} onVoiceDictation={logic.handleVoiceDictation}
              />
              <div className="border-t border-border" />
              {tertiaryTools}
            </div>
          }
        />
      )}

      {/* E016 — as 4 sugestões do RADAR (fase 7, treino, fases 8-15, fase 9) ficam
          dentro de um único bloco recolhível, fechado por padrão: aberto, o grupo
          todo não passava de 200 px de altura e empurrava o campo de resposta
          para fora da tela em janelas baixas. O RadarLive (fases 4-6) fica de
          fora de propósito — é ao vivo e some sozinho quando não há sessão. */}
      {!logic.isMobile && !editingMessage && (
        <div className="flex min-h-9 flex-col">
          <button
            type="button"
            data-testid="radar-suggestions-toggle"
            onClick={() => setRadarOpen(!radarOpen)}
            aria-expanded={radarOpen}
            className="flex h-9 w-full shrink-0 items-center gap-2 px-4 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            {radarOpen ? <ChevronUp className="h-3.5 w-3.5 shrink-0" /> : <ChevronDown className="h-3.5 w-3.5 shrink-0" />}
            <span className="shrink-0">Sugestões do RADAR</span>
            {!radarOpen && radarUrgentText && (
              <span className="truncate text-amber-600 dark:text-amber-400">{radarUrgentText}</span>
            )}
          </button>

          <div className={cn('min-h-0', radarOpen ? 'max-h-[200px] overflow-y-auto' : 'hidden')}>
            <RadarPhase7Panel
              className="px-4 pt-2"
              inputValue={inputValue}
              conversationId={conversationId}
              contactId={contactId}
              contactName={contactName}
              messages={radarMessages}
              saleContext={{ contactName, lastClientMessage }}
              quickReplyTemplates={radarTemplates}
              onDraftText={(text) => setNativeValue(inputRef, text)}
            />

            <div className="px-4">
              <button
                type="button"
                onClick={() => setLearningOpen((v) => !v)}
                aria-expanded={learningOpen}
                className="text-[11px] text-muted-foreground underline-offset-2 hover:underline"
              >
                {learningOpen ? 'Ocultar treino do RADAR' : 'Treino, role-play e funil do RADAR'}
              </button>
            </div>
            {learningOpen && (
              <RadarLearningPanel
                className="mx-4 mt-1"
                vendorId={contactId || 'default'}
              />
            )}

            <RadarPhase8to15Panel
              className="px-4 pt-2"
              lastClientMessage={lastClientMessage ?? ''}
              draftText={inputValue}
              daysSinceLastContact={daysSinceLastContact}
              minutesSinceLastMessage={minutesSinceLastMessage}
              firstClientMessageAt={primeiraDoClienteEm}
              lastAgentMessageAt={ultimaDoAtendenteEm}
              clientName={contactName}
              contactId={contactId}
              messages={radarMessages}
              isFirstMessage={isFirstClientMessage}
              onInsertText={(text) => { setNativeValue(inputRef, text); markAiDraftOrigin(contactId, text, 'radar'); }}
            />

            <RadarPhase9Panel
              className="px-4 pt-2"
              lastClientMessage={lastClientMessage ?? ''}
              messages={radarMessages}
              onDraftText={(text) => { setNativeValue(inputRef, text); markAiDraftOrigin(contactId, text, 'radar'); }}
            />
          </div>
        </div>
      )}

      {!logic.isMobile && !editingMessage && contactId && (
        <RadarBoundary>
          <Suspense fallback={null}>
            <RadarLive
              className="px-4 pt-2"
              contactId={contactId}
              lastContactMessageId={lastContactMessageId}
              donoId={donoId}
              onDraftText={(text) => { setNativeValue(inputRef, text); markAiDraftOrigin(contactId, text, 'radar'); }}
            />
          </Suspense>
        </RadarBoundary>
      )}

      <div className={cn("px-4 py-3 border-t border-border bg-inbox-panel", logic.isMobile && "px-2.5 py-2 safe-area-bottom")}>
        <AnimatePresence>
          {isRecordingAudio && (
            <div className="mb-3"><AudioRecorder onSend={onAudioSend} onCancel={onAudioCancel} /></div>
          )}
        </AnimatePresence>

        <SlashCommands inputValue={inputValue} onSelectCommand={onSlashCommand} onClose={onCloseSlashCommands} isOpen={showSlashCommands} />

        {!editingMessage && (
          <AutomationSuggestionsBar
            contactId={contactId}
            lastInboundMessageId={lastContactMessageId}
            onSelect={(text) => setNativeValue(inputRef, text)}
          />
        )}

        {/* Regra dos três níveis (regras.md §4.2): o atendente sempre sabe que a conexão caiu. */}
        <ConnectionHealthBanner banner={connectionBanner} />

        <div className="flex items-end gap-2" role="toolbar" aria-label="Barra de mensagem">
          <div className={cn(
            "flex-1 min-w-0 relative flex items-end gap-1 rounded-xl bg-input border border-border transition-colors focus-within:border-primary/60",
            logic.isMobile ? "pl-3 pr-1 py-1" : "min-h-[52px] pl-4 pr-2"
          )}>
            <MentionAutocomplete inputValue={inputValue} cursorPosition={mentionCursorPos} onSelect={handleMentionSelect} onClose={closeMention} isOpen={mentionOpen} />

            <div className="flex-1 min-w-0 relative">
              <AnimatePresence>
                {logic.showMarkdownPreview && logic.hasText && logic.showRichToolbar && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                    className="mb-1 px-3 py-2 border border-border/50 rounded-lg bg-muted/30 text-sm max-h-[100px] overflow-y-auto">
                    <MarkdownPreview text={inputValue} className="text-foreground leading-relaxed" />
                  </motion.div>
                )}
              </AnimatePresence>

              {/* CV-061 — ghost text overlay posicionado atrás do textarea */}
              <GhostTextOverlay
                inputValue={inputValue}
                ghostSuffix={ghostSuffix}
                hidden={!ghostSuffix}
              />
              {/* E02 — aviso da janela de manutenção, com o fim no fuso do app */}
              {manutencao.bloqueada && manutencao.motivo && (
                <div
                  data-testid="manutencao-composer-banner"
                  role="status"
                  className="mb-1 px-3 py-2 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300"
                >
                  {manutencao.motivo}
                </div>
              )}
              <textarea ref={inputRef} value={inputValue}
                onChange={(e) => { onInputChange(e); checkForMention(e.target.value, e.target.selectionStart ?? 0); }}
                onKeyDown={(e) => {
                  // CV-061 — intercepta Tab/Esc para o ghost text antes de repassar
                  if (onGhostKeyDown?.(e as React.KeyboardEvent<HTMLTextAreaElement>)) return;
                  // E02 — dentro da janela de manutenção o Enter não envia; o rascunho fica.
                  if (manutencao.bloqueada && e.key === 'Enter' && !e.shiftKey) return;
                  onKeyDown(e);
                }}
                onBlur={onBlur} onPaste={logic.handlePaste}
                onClick={(e) => { const t = e.target as HTMLTextAreaElement; checkForMention(t.value, t.selectionStart ?? 0); }}
                placeholder={editingMessage ? "Editar mensagem..." : replyToMessage ? "Digite sua resposta..." : connectionBanner.level !== 'ok' ? "Sem conexão com o WhatsApp — o envio vai falhar até voltar" : "Digite uma mensagem… (/ para comandos, @ para mencionar)"}
                rows={1}
                className={cn(
                  "w-full bg-transparent border-0 text-sm text-foreground",
                  "placeholder:text-muted-foreground resize-none transition-all",
                  "focus:ring-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/40 relative z-10",
                  logic.isMobile ? "px-1 py-2.5 text-base min-h-[42px] max-h-[200px]" : "py-3.5 min-h-[52px] max-h-[200px]",
                )}
                aria-label={editingMessage ? "Editar mensagem" : replyToMessage ? "Responder mensagem" : "Digite sua mensagem"}
                aria-describedby={logic.charCount > 0 ? "char-counter" : undefined}
              />
              {logic.charCount > 100 && (
                <span id="char-counter" className={cn("absolute bottom-1 right-2 text-3xs select-none pointer-events-none",
                  logic.isOverLimit ? "text-destructive font-medium" : logic.isNearLimit ? "text-warning" : "text-muted-foreground/50")}>
                  {logic.charCount}/{logic.CHAR_LIMIT}
                </span>
              )}
              {/* CV-061 — dica de atalho do ghost text */}
              <GhostTextHint
                visible={!!ghostSuffix}
                className="absolute bottom-1 left-0 pointer-events-none"
              />
            </div>

            <div className="flex items-center gap-0.5 shrink-0 pb-1.5">
              <CustomEmojiPicker onSendEmoji={onSendCustomEmoji} />
              <FileUploader ref={fileUploaderRef} instanceName={instanceName || ''} recipientNumber={contactPhone}
                contactId={contactId} connectionId={undefined}
                replyToId={replyToMessage?.id ?? null}
                onFileSelect={(file, category) => toast({ title: 'Arquivo selecionado', description: `${file.name} (${category}) será enviado.` })}
                onFileSent={() => toast({ title: 'Arquivo enviado!', description: 'O arquivo foi enviado com sucesso.' })}
              />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="w-9 h-9 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
                    onClick={openAttachDialog} aria-label="Enviar imagem">
                    <Camera className="w-5 h-5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">Enviar imagem</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button size="icon"
                    className={cn("w-9 h-9 rounded-lg shrink-0 touch-manipulation active:scale-95 transition-all",
                      isRecordingAudio ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : "bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted")}
                    onClick={onRecordToggle} aria-label={isRecordingAudio ? "Parar gravação" : "Gravar áudio"}>
                    <Mic className={cn("w-5 h-5", isRecordingAudio && "motion-safe:animate-pulse")} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">{isRecordingAudio ? 'Parar gravação' : 'Gravar áudio'}</TooltipContent>
              </Tooltip>
              {/* Ferramentas adicionais no mobile — o desktop já tem via QuickActionChips */}
              {logic.isMobile && <Popover>
                <PopoverTrigger asChild>
                  <Button variant="ghost" size="icon" className="w-9 h-9 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted shrink-0" aria-label="Mais ferramentas">
                    <Plus className="w-5 h-5" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent side="top" align="end" className="w-56 p-2">
                  {tertiaryTools}
                </PopoverContent>
              </Popover>}
            </div>
          </div>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button onClick={logic.handleSendWithAnimation}
                disabled={(!logic.hasText && !editingMessage) || logic.isOverLimit || isSending || manutencao.bloqueada}
                size="icon"
                className={cn("w-11 h-11 rounded-[10px] shrink-0 disabled:opacity-40 touch-manipulation active:scale-95 transition-all",
                  "bg-primary hover:bg-primary/90 text-primary-foreground",
                  logic.sendAnimation && "motion-safe:animate-pulse")}
                aria-label={editingMessage ? "Confirmar edição" : "Enviar mensagem"}>
                {isSending ? <Loader2 className="w-[18px] h-[18px] animate-spin" /> : editingMessage ? <Check className="w-[18px] h-[18px]" /> : <Send className="w-[18px] h-[18px]" />}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">{editingMessage ? 'Confirmar edição' : 'Enviar (Enter)'}</TooltipContent>
          </Tooltip>
        </div>

        {logic.isMobile && logic.hasText && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-1.5 mt-1.5 overflow-x-auto scrollbar-none pb-0.5">
            <AIRewriteButton inputValue={inputValue} contactName={contactName}
              onRewrite={(newText) => setNativeValue(inputRef, newText)} />
            <RichTextToggle active={logic.showRichToolbar} onToggle={() => logic.setShowRichToolbar(!logic.showRichToolbar)} />
            <StickerPicker onSendSticker={onSendSticker} />
          </motion.div>
        )}
      </div>
    </>
  );
}
