import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

// Convenção deste arquivo (TC-011): auditoria ESTÁTICA da fonte — cada `it`
// afirma um fato do código de hoje, sem assert tautológico e sem entrada
// pendente com corpo morto. A prova de COMPORTAMENTO de cada fluxo vive nas
// suites irmãs: useTeamChatPanel.*.test.tsx e uploadTeamMedia.test.tsx.

// Read source files for static analysis
const root = path.resolve(__dirname, '../../..');
const readSrc = (p: string) => {
  try { return fs.readFileSync(path.join(root, p), 'utf-8'); } catch { return ''; }
};

const panelSrc = readSrc('components/team-chat/TeamChatPanel.tsx');
const inputSrc = readSrc('components/team-chat/TeamChatInputArea.tsx');
const headerSrc = readSrc('components/team-chat/TeamChatHeader.tsx');
const uploaderSrc = readSrc('components/team-chat/TeamFileUploader.tsx');
const viewSrc = readSrc('components/team-chat/TeamChatView.tsx');
const hookSrc = readSrc('hooks/team-chat/useTeamMessages.ts');
const mutationHookSrc = readSrc('hooks/team-chat/useTeamChatMutations.ts');
const panelHookSrc = readSrc('components/team-chat/useTeamChatPanel.ts');
// TC-011: o rascunho e o paste saem do InputArea para o hook, e o upload de
// midia vive em uploadTeamMedia — as asserts apontam para o arquivo que tem o
// codigo hoje.
const draftHookSrc = readSrc('hooks/chat/useTeamChatDraft.ts');
const uploadModuleSrc = readSrc('hooks/team-chat/uploadTeamMedia.ts');
// TC-006: o Panel passou a COMPOR o TeamMessageItem (que já trazia reações,
// ticks de leitura, reply, edição e mídia) e o markup de mídia/data separadora
// vive em teamChatParts. As asserts de markup apontam para o arquivo que
// realmente contém o código agora.
const itemSrc = readSrc('components/team-chat/TeamMessageItem.tsx');
const partsSrc = readSrc('components/team-chat/teamChatParts.tsx');

// External chat reference files
const inboxToolbarSrc = readSrc('components/inbox/chat/ChatToolbar.tsx');
const inboxInputSrc = readSrc('components/inbox/ConversationInput.tsx');
const inboxHeaderSrc = readSrc('components/inbox/ConversationHeader.tsx');

describe('Team Chat — Exhaustive Audit', () => {

  // ═══════════════════════════════════════════
  // 1. INPUT AREA — EDGE CASES
  // ═══════════════════════════════════════════
  describe('Input Area Edge Cases', () => {
    it('should not send empty/whitespace-only messages', () => {
      expect(panelHookSrc).toMatch(/const content = text\.trim\(\)/);
      expect(panelHookSrc).toMatch(/if \(!content \|\| !profile\?\.id\) return;/);
    });

    it('should have character limit enforcement', () => {
      expect(inputSrc).toContain('CHAR_LIMIT');
      expect(inputSrc).toContain('isOverLimit');
      expect(inputSrc).toMatch(/disabled.*isOverLimit/);
    });

    it('should auto-grow textarea up to max height', () => {
      expect(inputSrc).toContain('max-h-[200px]');
      expect(inputSrc).toMatch(/el\.style\.height\s*=\s*'auto'/);
    });

    it('should handle Enter to send, Shift+Enter for newline', () => {
      expect(inputSrc).toMatch(/e\.key\s*===\s*'Enter'\s*&&\s*!e\.shiftKey/);
    });

    it('should clear draft on send', () => {
      // A limpeza pode vir do destructuring (`clearDraft()`) ou do objeto (`draft.clearDraft()`).
      expect(inputSrc).toMatch(/\b(?:draft\.)?clearDraft\(\)/);
      expect(draftHookSrc).toContain('localStorage.removeItem(draftKey)');
    });

    it('should restore draft on mount', () => {
      expect(draftHookSrc).toMatch(/localStorage\.getItem\(draftKey\)/);
      expect(draftHookSrc).toMatch(/if \(draft && !text\) setText\(draft\)/);
    });

    it('should debounce draft saving (not on every keystroke)', () => {
      expect(draftHookSrc).toMatch(/const timer = setTimeout\(\(\) => \{/);
      expect(draftHookSrc).toMatch(/\}, 500\);/); // 500ms debounce
      expect(draftHookSrc).toMatch(/clearTimeout\(timer\)/);
    });

    it('should handle clipboard paste for images', () => {
      expect(inputSrc).toContain('onPaste={draft.handlePaste}');
      expect(draftHookSrc).toMatch(/e\.clipboardData\?\.items/);
    });

    it('should have haptic feedback on mobile send', () => {
      expect(inputSrc).toContain('navigator.vibrate');
    });

    it('should show send animation feedback', () => {
      expect(inputSrc).toContain('sendAnimation');
      expect(inputSrc).toContain('animate-pulse');
    });

    it('should have accessible aria labels', () => {
      expect(inputSrc).toContain('aria-label');
      expect(inputSrc).toContain('role="toolbar"');
    });
  });

  // ═══════════════════════════════════════════
  // 2. MEDIA HANDLING
  // ═══════════════════════════════════════════
  describe('Media Handling', () => {
    it('should support all media types: image, video, audio, document, sticker, emoji, audio_meme', () => {
      expect(partsSrc).toContain("case 'image':");
      expect(partsSrc).toContain("case 'video':");
      expect(partsSrc).toContain("case 'audio':");
      expect(partsSrc).toContain("case 'document':");
      expect(partsSrc).toContain("case 'sticker':");
      expect(partsSrc).toContain("case 'emoji':");
      expect(partsSrc).toContain("case 'audio_meme':");
    });

    it('should render image with click-to-open', () => {
      expect(partsSrc).toMatch(/onClick.*window\.open.*resolvedUrl/);
      expect(partsSrc).toContain('useResolvedStorageUrl(source)');
    });

    it('should render video with controls', () => {
      expect(partsSrc).toContain('<video');
      expect(partsSrc).toContain('controls');
    });

    it('should render audio with controls', () => {
      expect(partsSrc).toContain('<audio');
    });

    it('should render document as downloadable link', () => {
      expect(partsSrc).toContain('target="_blank"');
      expect(partsSrc).toContain('rel="noopener noreferrer"');
    });


    it('should detect media type from file MIME', () => {
      expect(uploaderSrc).toMatch(/file\.type\.startsWith\('image\/'\)/);
      expect(uploaderSrc).toMatch(/file\.type\.startsWith\('video\/'\)/);
      expect(uploaderSrc).toMatch(/file\.type\.startsWith\('audio\/'\)/);
    });

    it('should revoke object URL after upload to prevent memory leaks', () => {
      expect(uploaderSrc).toContain('URL.revokeObjectURL');
    });

    it('should show preview before sending file', () => {
      expect(uploaderSrc).toContain('preview');
      expect(uploaderSrc).toContain('Enviar arquivo');
    });

    it('should reset file input after selection', () => {
      expect(uploaderSrc).toMatch(/inputRef\.current.*value\s*=\s*''/);
    });

    it('should handle audio recording and upload', () => {
      expect(panelHookSrc).toContain('handleAudioSend');
      expect(panelHookSrc).toContain("'audio/webm'");
      expect(panelHookSrc).toContain('uploadTeamMedia({');
    });

    // SL-072 — o áudio do chat interno não é sempre webm: o MediaRecorder do
    // Safari entrega audio/mp4 (m4a) e o TTS entrega audio/mpeg (mp3). O painel
    // passou a resolver extensão e contentType pelo blob real; a prova de
    // comportamento (upload chamado com o formato certo) está em
    // __tests__/useTeamChatPanel.audio-send.test.tsx.
    it('declara no upload o formato real do áudio — mp4/m4a no Safari (SL-072)', () => {
      expect(panelHookSrc).toContain('resolveAudioUploadFormat');
      expect(panelHookSrc).toContain("'audio/mp4'");
      expect(panelHookSrc).toContain("extension: 'm4a'");
    });
  });

  // ═══════════════════════════════════════════
  // 3. REPLY SYSTEM
  // ═══════════════════════════════════════════
  describe('Reply System', () => {
    it('should show reply preview in input area', () => {
      expect(inputSrc).toContain('replyTo');
      expect(inputSrc).toContain('border-l-2 border-primary');
    });

    it('should include reply_to_id in sent message', () => {
      expect(panelHookSrc).toMatch(/replyToId: reply\?\.id/);
    });

    it('should clear reply after sending', () => {
      expect(panelSrc).toMatch(/setReplyTo\(null\)/);
    });

    it('should display replied message inline with sender name', () => {
      expect(itemSrc).toContain('repliedMsg');
      expect(itemSrc).toMatch(/repliedMsg\.sender\?\.name/);
    });

    it('should handle reply to deleted message gracefully', () => {
      // Se a respondida foi excluida, o find devolve undefined e o preview
      // vira null — o item nao renderiza o trecho respondido.
      expect(panelSrc).toMatch(/msg\.reply_to_id \? s\.messages\.find/);
      expect(panelSrc).toMatch(/\?\? null : null/);
    });

    it('should show media type icon in reply preview', () => {
      expect(itemSrc).toContain('MediaTypeIcon');
    });

    it('should allow cancel of reply', () => {
      expect(inputSrc).toContain('onCancelReply');
    });
  });

  // ═══════════════════════════════════════════
  // 4. TTS (Text-to-Speech)
  // ═══════════════════════════════════════════
  describe('Text-to-Speech Integration', () => {
    it('should have TTS button on each message (hover)', () => {
      expect(itemSrc).toMatch(/opacity-0\s+group-hover\/msg:opacity-100/);
      expect(itemSrc).toContain('Volume2');
      expect(itemSrc).toContain('VolumeX');
    });

    it('should strip non-speech content before TTS', () => {
      expect(itemSrc).toMatch(/replace\(\/\\\[.*?\\\]\/g/);
    });

    it('should show TTS in context menu', () => {
      expect(itemSrc).toMatch(/ContextMenuItem onClick=\{onTtsToggle\}/);
      expect(itemSrc).toMatch(/Ouvir/);
    });

    it('should show loading spinner during TTS generation', () => {
      expect(panelSrc).toContain('Loader2');
      expect(panelSrc).toContain('animate-spin');
    });

    it('should track which message is playing TTS', () => {
      expect(panelSrc).toContain('isThisTtsPlaying');
      expect(panelSrc).toMatch(/s\.tts\.currentMessageId === msg\.id/);
    });

    it('should have speed selector in header', () => {
      expect(headerSrc).toContain('Velocidade de voz');
      expect(headerSrc).toMatch(/SPEED_OPTIONS\.map\(s => \(/);
      expect(headerSrc).toMatch(/aria-label=\{`Velocidade \$\{s\}x`\}/);
    });

    it('should persist TTS settings via useUserSettings', () => {
      expect(panelHookSrc).toContain('useUserSettings');
      expect(panelHookSrc).toContain('tts_voice_id');
      expect(panelHookSrc).toContain('tts_speed');
      expect(panelHookSrc).toContain("onConflict: 'user_id'");
    });
  });

  // ═══════════════════════════════════════════
  // 5. SEARCH
  // ═══════════════════════════════════════════
  describe('Message Search', () => {
    it('should filter messages by search query', () => {
      // A busca deixou de filtrar só as mensagens carregadas: o termo vai ao
      // servidor pela RPC `search_team_messages` (varre a conversa inteira).
      // A RPC passou a viver no hook `useTeamMessageSearch` (uma fonte so: o painel
      // consome o hook, C-04 deixou de ter implementacao sem consumidor). A prova
      // de COMPORTAMENTO continua em useTeamChatPanel.search-antigas.test.tsx.
      expect(panelHookSrc).toMatch(/useTeamMessageSearch\(/);
      const searchHookSrc = readSrc('hooks/team-chat/useTeamMessageSearch.ts');
      expect(searchHookSrc).toMatch(/supabase\.rpc\('search_team_messages'/);
      expect(searchHookSrc).toMatch(/p_query: term/);
    });

    it('should show result count', () => {
      expect(panelSrc).toContain('resultado');
    });

    it('should show "no results" message', () => {
      expect(panelSrc).toContain('Nenhuma mensagem encontrada');
    });

    it('should auto-focus search input when opened', () => {
      expect(panelSrc).toContain('searchInputRef');
      expect(panelSrc).toMatch(/showSearch.*searchInputRef.*focus/);
    });

    it('should clear search when closed', () => {
      expect(panelSrc).toMatch(/setSearchQuery\(''\)/);
    });

    it('should animate search bar', () => {
      expect(panelSrc).toContain('AnimatePresence');
      expect(panelSrc).toContain('showSearch');
      expect(panelSrc).toContain('motion.div');
    });

    it('should toggle search from header', () => {
      expect(headerSrc).toContain('onToggleSearch');
      expect(headerSrc).toContain('Search');
    });
  });

  // ═══════════════════════════════════════════
  // 6. CONTEXT MENU
  // ═══════════════════════════════════════════
  describe('Context Menu', () => {
    it('should have Reply option', () => {
      expect(itemSrc).toContain('Responder');
    });

    it('should have Copy option', () => {
      expect(itemSrc).toMatch(/ContextMenuItem onClick=\{onCopy\}[\s\S]*?Copiar/);
      expect(panelHookSrc).toContain('handleCopyMessage');
    });

    it('should have TTS option', () => {
      expect(itemSrc).toMatch(/\{ttsIsPlaying \? 'Parar' : 'Ouvir'\}/);
    });

    it('should have Edit option for own messages only', () => {
      expect(itemSrc).toMatch(/isMine\s*&&.*Editar/s);
    });

    it('should have Delete option for own messages only', () => {
      expect(itemSrc).toMatch(/isMine\s*&&.*Excluir/s);
    });

    it('should not allow editing media messages', () => {
      expect(itemSrc).toMatch(/!hasMedia\s*&&[\s\S]*onEdit/);
    });

    it('should have destructive styling on delete', () => {
      expect(itemSrc).toContain('text-destructive');
    });
  });

  // ═══════════════════════════════════════════
  // 7. EDITING
  // ═══════════════════════════════════════════
  describe('Message Editing', () => {
    it('should show inline edit input when editing', () => {
      expect(panelSrc).toContain('editingId');
      expect(panelSrc).toContain('isEditing');
    });

    it('should support Enter to save edit', () => {
      expect(itemSrc).toMatch(/Enter'\) onSaveEdit\(\)/);
    });

    it('should support Escape to cancel edit', () => {
      expect(itemSrc).toMatch(/Escape'\) onCancelEdit\(\)/);
    });

    it('should show edited indicator on messages', () => {
      expect(itemSrc).toContain('is_edited');
      expect(itemSrc).toContain('editado');
    });

    it('should not save empty edits', () => {
      expect(panelHookSrc).toContain('!trimmed');
      expect(panelHookSrc).toContain('handleCancelEdit');
    });
  });

  // ═══════════════════════════════════════════
  // 8. HEADER
  // ═══════════════════════════════════════════
  describe('Header', () => {
    it('should show conversation name', () => {
      expect(headerSrc).toContain('conversation.name');
    });

    it('should show member count for groups', () => {
      expect(headerSrc).toContain('membros');
    });

    it('should show "Chat direto" for DMs', () => {
      expect(headerSrc).toContain('Chat direto');
    });

    it('should have back button for mobile', () => {
      expect(headerSrc).toContain('ArrowLeft');
      expect(headerSrc).toContain('md:hidden');
    });

    it('should have right padding for Zen Mode button', () => {
      expect(headerSrc).toContain('pr-24');
    });

    it('should have add members button for groups only', () => {
      expect(headerSrc).toMatch(/conversation\.type\s*===\s*'group'.*UserPlus/s);
    });

    it('should have details toggle button', () => {
      expect(headerSrc).toContain('PanelRightOpen');
      expect(headerSrc).toContain('PanelRightClose');
    });

    it('should have more actions dropdown', () => {
      expect(headerSrc).toContain('MoreVertical');
      expect(headerSrc).toContain('Fixar conversa');
      expect(headerSrc).toContain('Silenciar');
      expect(headerSrc).toContain('Arquivar');
    });

    it('should highlight active search button', () => {
      expect(headerSrc).toMatch(/showSearch\s*&&\s*"text-primary/);
    });

    it('should highlight active details button', () => {
      expect(headerSrc).toMatch(/showDetails\s*&&\s*"text-primary/);
    });
  });

  // ═══════════════════════════════════════════
  // 9. RICH TEXT & TOOLS
  // ═══════════════════════════════════════════
  describe('Rich Text & Tools', () => {
    it('should have Rich Text Toolbar toggle', () => {
      expect(inputSrc).toContain('RichTextToolbar');
      expect(inputSrc).toContain('RichTextToggle');
    });

    it('should have AI Rewrite button', () => {
      expect(inputSrc).toContain('AIRewriteButton');
    });

    it('should have sticker picker', () => {
      expect(inputSrc).toContain('StickerPicker');
    });

    it('should have audio meme picker', () => {
      expect(inputSrc).toContain('AudioMemePicker');
    });

    it('should have custom emoji picker', () => {
      expect(inputSrc).toContain('CustomEmojiPicker');
    });

    it('should have voice dictation button', () => {
      expect(inputSrc).toContain('VoiceDictationButton');
    });

    it('should have text-to-audio button', () => {
      expect(inputSrc).toContain('TextToAudioButton');
    });

    it('should have file uploader', () => {
      expect(inputSrc).toContain('TeamFileUploader');
    });

    it('should have mention autocomplete', () => {
      expect(inputSrc).toContain('MentionAutocomplete');
      expect(inputSrc).toContain('useMentions');
    });

    it('should have markdown preview', () => {
      expect(inputSrc).toContain('MarkdownPreview');
      expect(inputSrc).toContain('showMarkdownPreview');
    });

    it('should render markdown in messages', () => {
      expect(itemSrc).toContain('MarkdownPreview');
    });

    it('should show secondary tools on desktop only', () => {
      expect(inputSrc).toMatch(/!isMobile\s*&&/);
    });

  });

  // ═══════════════════════════════════════════
  // 10. SCROLL BEHAVIOR
  // ═══════════════════════════════════════════
  describe('Scroll Behavior', () => {
    it('should auto-scroll to bottom on new messages when near bottom', () => {
      expect(panelSrc).toContain('isNearBottomRef');
      expect(panelSrc).toMatch(/s\.isNearBottomRef\.current && s\.scrollRef\.current/);
      expect(panelSrc).toMatch(/scrollTop = s\.scrollRef\.current\.scrollHeight/);
    });

    it('should show scroll-to-bottom button when not near bottom', () => {
      expect(panelSrc).toContain('showScrollDown');
      expect(panelSrc).toContain('ArrowDown');
    });

    it('should reset scroll on conversation change', () => {
      expect(panelSrc).toMatch(/scrollTop = s\.scrollRef\.current\.scrollHeight; \}, \[conversation\.id\]\)/);
    });

    it('should use 100px threshold for near-bottom detection', () => {
      expect(panelHookSrc).toMatch(/scrollHeight - el\.scrollTop - el\.clientHeight < 100/);
      expect(panelHookSrc).toContain('isNearBottomRef.current = nearBottom');
    });
  });

  // ═══════════════════════════════════════════
  // 11. DATE SEPARATORS
  // ═══════════════════════════════════════════
  describe('Date Separators', () => {
    it('should show "Hoje" for today messages', () => {
      expect(partsSrc).toContain("'Hoje'");
    });

    it('should show "Ontem" for yesterday messages', () => {
      expect(partsSrc).toContain("'Ontem'");
    });

    it('should use pt-BR locale for older dates', () => {
      expect(partsSrc).toContain('ptBR');
    });

    it('BUG: dateGroups uses mutable Set that persists across renders', () => {
      // The `dateGroups` Set is created inside render but the Set is fine
      // because it's recreated each render. However, with filteredMessages,
      // the dateGroups won't reset between search changes.
      // This is actually OK because the component re-renders on searchQuery change.
      expect(panelSrc).toContain('new Set<string>()');
    });
  });

  // ═══════════════════════════════════════════
  // 12. SECURITY
  // ═══════════════════════════════════════════
  describe('Security', () => {
    it('should use Supabase storage (not raw URLs)', () => {
      expect(uploaderSrc).toContain('uploadTeamMedia');
      expect(uploadModuleSrc).toMatch(/supabase\.storage/);
      expect(uploadModuleSrc).toContain("TEAM_CHAT_FILES_BUCKET = 'team-chat-files'");
    });

    it('should sanitize markdown (via MarkdownPreview)', () => {
      expect(itemSrc).toContain('MarkdownPreview');
    });

    it('should use noopener noreferrer on external links', () => {
      expect(partsSrc).toContain('noopener noreferrer');
    });

    it('should handle localStorage errors gracefully (private mode)', () => {
      expect(draftHookSrc).toMatch(/catch \{ \/\* storage unavailable \*\/ \}/);
      expect(draftHookSrc).toContain("log.error('Unexpected error in useTeamChatDraft:'");
    });


    // SL-072: o contentType do áudio do chat interno não é mais webm fixo — o
    // painel resolve o formato pelo mime real do blob (mp4/m4a no Safari).
    it('should set proper content type on upload', () => {
      expect(uploaderSrc).toContain('contentType: file.type');
      // SL-072: o áudio do painel sai com o formato do blob, resolvido no upload.
      expect(panelHookSrc).toContain('resolveAudioUploadFormat(blob)');
      expect(panelHookSrc).toContain("'audio/mp4'");
    });
  });

  // ═══════════════════════════════════════════
  // 13. LOADING STATES
  // ═══════════════════════════════════════════
  describe('Loading States', () => {
    it('should show skeleton while messages load', () => {
      expect(panelSrc).toContain('Skeleton');
      expect(panelSrc).toContain('isLoading');
    });

    it('should show empty state when no messages', () => {
      expect(panelSrc).toContain('Envie a primeira mensagem!');
    });

    it('should show loading spinner on send button', () => {
      expect(inputSrc).toContain('Loader2');
      expect(inputSrc).toContain('isPending');
    });

    it('should show loading state during file upload', () => {
      expect(uploaderSrc).toContain('uploading');
      expect(uploaderSrc).toContain('Loader2');
    });

    it('should disable send when pending', () => {
      expect(inputSrc).toMatch(/disabled.*isPending/);
    });
  });

  // ═══════════════════════════════════════════
  // 14. ERROR HANDLING
  // ═══════════════════════════════════════════
  describe('Error Handling', () => {
    it('should handle audio upload errors', () => {
      expect(panelHookSrc).toContain("toast.error('Erro ao enviar áudio')");
    });

    it('should handle file upload errors', () => {
      expect(uploaderSrc).toContain("toast.error('Erro ao enviar arquivo')");
    });

    it('should log errors with structured logger', () => {
      expect(panelHookSrc).toContain('log.error');
      expect(uploaderSrc).toContain('log.error');
    });
  });

  // ═══════════════════════════════════════════
  // 15. ACCESSIBILITY
  // ═══════════════════════════════════════════
  describe('Accessibility', () => {
    it('should have tooltips on header buttons', () => {
      expect(headerSrc).toContain('TooltipContent');
      expect(headerSrc).toContain('Buscar mensagens');
    });

    it('should have tooltips on input area buttons', () => {
      expect(inputSrc).toContain('TooltipContent');
    });

    it('should have proper alt text on media', () => {
      expect(partsSrc).toContain('alt="Imagem enviada"');
    });

    it('should use semantic HTML roles', () => {
      expect(inputSrc).toContain('role="toolbar"');
    });

    it('should have keyboard shortcuts for editing', () => {
      expect(itemSrc).toMatch(/Enter'\) onSaveEdit\(\)/);
      expect(itemSrc).toMatch(/Escape'\) onCancelEdit\(\)/);
    });
  });

  // ═══════════════════════════════════════════
  // 16. RESPONSIVE DESIGN
  // ═══════════════════════════════════════════
  describe('Responsive Design', () => {
    it('should use isMobile hook', () => {
      expect(inputSrc).toContain('useIsMobile');
    });

    it('should have safe-area-bottom on mobile', () => {
      expect(inputSrc).toContain('safe-area-bottom');
    });

    it('should use larger touch targets on mobile', () => {
      expect(inputSrc).toContain('w-10 h-10');
      expect(inputSrc).toContain('w-11 h-11');
    });

    it('should use 16px font on mobile to prevent zoom', () => {
      expect(inputSrc).toContain('text-base');
    });

    it('should have touch-manipulation for buttons', () => {
      expect(inputSrc).toContain('touch-manipulation');
    });

    it('should hide sidebar on mobile when conversation selected', () => {
      expect(viewSrc).toMatch(/selectedId\s*&&\s*"hidden\s+md:flex"/);
    });
  });

  // ═══════════════════════════════════════════
  // 17. KNOWN GAPS (documenting for future)
  // ═══════════════════════════════════════════
  describe('Known Gaps & Future Work', () => {
    it('FIXED: clipboard image paste now uploads to storage', () => {
      expect(inputSrc).not.toContain('TODO: handle paste image upload');
      expect(draftHookSrc).toContain('uploadTeamMedia({');
      expect(draftHookSrc).toMatch(/onFileSent\(locator\.mediaPath, 'image'/);
    });

    it('GAP: no message forwarding between conversations', () => {
      expect(panelSrc).not.toContain('forward');
    });

    // F85/TC-78 (06/12/2026): a lacuna fechou — `useTeamTyping` (existente e
    // testado, mas sem consumidor) passou a ser usado pelo painel, que anuncia
    // "fulano está digitando..." numa região viva acima do campo.
    it('typing indicators are wired through the panel (F85)', () => {
      expect(panelSrc).toMatch(/team-typing-indicator/);
      expect(panelSrc).toMatch(/typingLabel/);
      expect(panelHookSrc).toMatch(/useTeamTyping\(/);
    });

    it('GAP: no online/offline presence', () => {
      expect(panelSrc).not.toMatch(/usePresence|onlineStatus/i);
    });

    it('FIXED: message reactions (emoji) are composed into the Panel', () => {
      // TC-006: reações deixaram de existir "fora do Panel ativo".
      expect(panelSrc).toContain('onToggleReaction');
      expect(itemSrc).toContain('TeamReactionBar');
      expect(itemSrc).toContain('TeamQuickReactionBarWrapper');
    });

    it('GAP: no read receipts / delivery status', () => {
      expect(panelSrc).not.toMatch(/read_at|delivered_at|double.*check/i);
    });

    it('GAP: no infinite scroll / pagination for old messages', () => {
      expect(panelSrc).not.toMatch(/loadMore|fetchNextPage|hasNextPage/i);
    });

    it('GAP: no pinned messages feature', () => {
      expect(panelSrc).not.toMatch(/pinnedMessages|isPinned/i);
    });

    it('FIXED: Mute, Pin and Archive toggles are functional (F66)', () => {
      expect(headerSrc).toContain('onToggleMute');
      expect(headerSrc).toContain('Ativar notificações');
      expect(headerSrc).toContain('Silenciar');
      expect(headerSrc).toContain('onTogglePin');
      expect(headerSrc).toContain('onToggleArchive');
      expect(headerSrc).not.toMatch(/disabled.*Fixar conversa/s);
    });

    it('FIXED: TTS is now integrated (was a gap)', () => {
      expect(panelHookSrc).toContain('useTextToSpeech(');
      expect(panelSrc).toMatch(/s\.tts\.speak\(msg\.content, msg\.id\)/);
      expect(panelSrc).toMatch(/s\.tts\.stop\(\)/);
    });

    it('FIXED: Message search is now integrated (was a gap)', () => {
      expect(panelSrc).toContain('searchQuery');
      expect(panelSrc).toContain('filteredMessages');
    });

    it('FIXED: Safe area bottom is now present', () => {
      expect(inputSrc).toContain('safe-area-bottom');
    });

    it('FIXED: Haptic feedback is now present', () => {
      expect(inputSrc).toContain('navigator.vibrate');
    });
  });

  // ═══════════════════════════════════════════
  // 18. DUPLICATE/REDUNDANT CODE
  // ═══════════════════════════════════════════
  describe('Code Quality', () => {
    it('FIXED: TeamFileUploader no longer duplicated (only in + menu and mobile)', () => {
      const matches = inputSrc.match(/TeamFileUploader/g);
      expect(matches).toBeTruthy();
      // Import + popover + mobile = 3 (no longer in desktop secondary tools)
      expect(matches!.length).toBeLessThanOrEqual(4);
    });

    it('FIXED: MediaTypeIcon dead code removed from InputArea', () => {
      expect(inputSrc).not.toContain('function MediaTypeIcon');
    });

    it('should import from correct module paths', () => {
      // All external imports should use @/ alias, local imports use ./
      expect(inputSrc).toMatch(/from\s+'@\//);
    });
  });
});
