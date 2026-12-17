import { useState, useRef, useEffect, useCallback, type Dispatch, type SetStateAction } from 'react';
import { log } from '@/lib/logger';
import { supabase } from '@/integrations/supabase/client';
import { undoToast } from '@/lib/undoToast';
import {
  archiveConversations,
  isWaitingArchiveError,
  WAITING_CANNOT_ARCHIVE_MESSAGE,
  restoreConversationStatuses,
} from '@/hooks/inbox/conversationArchive';
import { normalizeOperationalPriority } from '@/lib/ai-vocabulary';
import { Message, InteractiveMessage, InteractiveButton, LocationMessage } from '@/types/chat';
import { SlashCommand } from '../SlashCommands';
import { toast } from '@/hooks/ui/use-toast';
import { sendOutboundMessage, sendRichOutboundMessage } from '@/services/outbound-message.service';
import {
  createForwardRunState,
  forwardMediaMessages,
  type ForwardMediaItem,
  type ForwardNonForwardable,
  type ForwardPairOutcome,
  type ForwardResult,
  type ForwardRunState,
} from '@/hooks/chat/useForwardMedia';
import type { ForwardCallback } from '@/hooks/chat/useForwardMessage';
import { useConversationActions } from '@/hooks/chat/useConversationActions';
import { useWhisperMessagesMutation, type MotivoRecusaSussurro } from '@/hooks/chat/useWhisperMessagesMutation';
import { useMyWorkItems, tomorrowAtNine } from '@/integrations/promo-tarefas';
import { navigateToView } from '@/hooks/system/useNavigationHistory';
import { CHAR_LIMIT } from './useChatInputLogic';
import { sendQueue } from '@/hooks/chat/sendQueue';
import { describeWhatsAppDisconnected } from '@/lib/whatsapp/sendConnection';
import { useCopilotFeedback } from '@/hooks/copilot/useCopilotFeedback';
import { takeAiDraftOrigin, restoreAiDraftOrigin, clearAiDraftOrigin } from '@/lib/aiDraftOrigin';
import { copiarTexto } from '@/lib/clipboard';

/** Tipos de mensagem do chat com representação textual direta no transporte. */
const TEXTUAL_FORWARD_TYPES: ReadonlySet<Message['type']> = new Set(['text', 'interactive']);

/** Tipo do chat → tipo de mídia do encaminhamento; `null` = forma sem representação segura. */
function forwardMediaKind(type: Message['type']): ForwardMediaItem['type'] | null {
  if (type === 'file') return 'document';
  if (type === 'image' || type === 'video' || type === 'audio' || type === 'document') return type;
  return null;
}

function summarizeForward(
  pairOutcomes: ForwardPairOutcome[],
  nonForwardable: ForwardNonForwardable[],
): ForwardResult {
  const sent = pairOutcomes.filter((outcome) => outcome.ok).length;
  return {
    pairOutcomes,
    nonForwardable,
    attempted: pairOutcomes.length,
    sent,
    failed: pairOutcomes.length - sent,
  };
}

interface UseChatPanelHandlersOptions {
  conversationId: string;
  contactId: string;
  contactPhone: string;
  instanceName?: string;
  onSendMessage: (content: string, replyToId?: string | null) => Promise<void> | void;
  editMessageApi: (instance: string, params: { number: string; messageId: string; text: string }) => Promise<unknown>;
  applySignature: (text: string) => string;
  handleTypingStart: () => void;
  handleTypingStop: () => void;
  openDialog: (key: string) => void;
  closeDialog: (key: string) => void;
  handleSetActiveTool: (tool: 'chatSearch' | 'objections' | 'university' | 'aiAssistant' | 'summary' | null) => void;
  /**
   * Sussurro do compositor: informa se há anexo esperando envio. Sussurro é texto
   * puro (não transporta mídia); com anexo pendente o envio como sussurro é recusado.
   * Ausente = sem anexo (a barra de composição informa quando houver).
   */
  temAnexoPendente?: () => boolean;
}

interface WhisperModeState {
  conversationId: string;
  enabled: boolean;
}

/**
 * R2-INB-003 (item 82) — o construtor de mensagens interativas confirmava o envio
 * sem transporte. O transporte canônico agora existe: `enqueue_rich_outbound_message`
 * aceita 'buttons'/'list' e a edge `message-delivery` monta sendButtons/sendList a
 * partir do payload imutável em media_meta->outbound_delivery_payload. O contrato
 * continua explícito: o handler resolve SÓ com o aceite do transporte e rejeita em
 * falha, então o builder só fecha/limpa depois do aceite.
 */
function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  }, [value]);
  return ref;
}

/** Janela (em minutos) em que uma mensagem já enviada ainda pode ser editada. */
const EDIT_WINDOW_MINUTES = 15;

/**
 * Mensagem ainda dentro da janela de edição. Checado ao ABRIR a edição e de novo no
 * ENVIO — com o editor aberto, o prazo pode vencer antes de o usuário salvar, e o
 * WhatsApp já recusaria a edição.
 */
function dentroDaJanelaDeEdicao(message: Message, agora: number = Date.now()): boolean {
  return (agora - message.timestamp.getTime()) / 60000 <= EDIT_WINDOW_MINUTES;
}

/**
 * A RPC `edit_message` recusa com código próprio (janela vencida no servidor, mensagem
 * não editável, sem permissão). Sem este mapa o atendente via só "Não foi possível
 * editar" e não sabia se era prazo, permissão ou mensagem apagada.
 */
const MOTIVOS_DE_RECUSA_DA_EDICAO: Array<[string, string]> = [
  ['message_edit_window_expired', `O WhatsApp aceitou, mas o prazo de ${EDIT_WINDOW_MINUTES} minutos venceu antes de salvar.`],
  ['message_not_editable', 'Esta mensagem não pode mais ser editada (apagada ou ainda sem confirmação do WhatsApp).'],
  ['message_not_found_or_not_authorized', 'Você não tem acesso a esta mensagem para editá-la.'],
  ['send_messages_permission_required', 'Seu perfil não tem permissão para enviar/editar mensagens.'],
  ['message_edit_content_too_long', 'O texto passou do limite aceito pelo servidor.'],
  ['invalid_message_content', 'O texto da mensagem não pode ficar vazio.'],
];

function descreverRecusaDaEdicao(err: unknown): string {
  const texto = err instanceof Error ? err.message : String((err as { message?: string } | null)?.message ?? '');
  const achado = MOTIVOS_DE_RECUSA_DA_EDICAO.find(([codigo]) => texto.includes(codigo));
  return achado ? achado[1] : 'Não foi possível editar a mensagem.';
}

/**
 * Avisos do sussurro recusado. O envio nunca chama o canal; quando não há a quem
 * endereçar (ou o contato/perfil ainda não está pronto) o texto é preservado e a
 * causa é dita ao usuário.
 */
const RECUSAS_SUSSURRO: Record<MotivoRecusaSussurro, { title: string; description: string; variant: 'destructive' }> = {
  contato_invalido: {
    title: 'Sussurro indisponível',
    description: 'Esta conversa ainda não tem um contato confirmado. O texto foi mantido.',
    variant: 'destructive',
  },
  sem_responsavel: {
    title: 'Conversa sem responsável',
    description: 'Atribua a conversa a um atendente antes de sussurrar. O texto foi mantido.',
    variant: 'destructive',
  },
  sem_perfil: {
    title: 'Perfil não carregado',
    description: 'Não foi possível identificar seu perfil. Tente novamente. O texto foi mantido.',
    variant: 'destructive',
  },
  falha: {
    title: 'Erro ao sussurrar',
    description: 'O sussurro não foi registrado. O texto foi mantido.',
    variant: 'destructive',
  },
};

export function useChatPanelHandlers(opts: UseChatPanelHandlersOptions) {
  const {
    conversationId, contactPhone, instanceName, onSendMessage, contactId,
    editMessageApi, applySignature, handleTypingStart, handleTypingStop,
    openDialog, closeDialog, handleSetActiveTool, temAnexoPendente,
  } = opts;

  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  // IA-080: mede, depois do aceite do envio, quanto o texto enviado difere da
  // sugestão de IA que originou o rascunho (copilot_feedback.edit_distance).
  const { recordEditDistance } = useCopilotFeedback({ conversationId, contactId });
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  // Sussurro (nota interna) ligado no compositor: o próximo envio grava em
  // `whisper_messages` e NÃO sai para o canal. Desligado por padrão.
  const [whisperMode, setWhisperMode] = useState<WhisperModeState>({ conversationId, enabled: false });
  const isWhisper = whisperMode.conversationId === conversationId ? whisperMode.enabled : false;
  const setIsWhisper = useCallback<Dispatch<SetStateAction<boolean>>>((value) => {
    setWhisperMode((previous) => {
      const current = previous.conversationId === conversationId ? previous.enabled : false;
      return {
        conversationId,
        enabled: typeof value === 'function' ? value(current) : value,
      };
    });
  }, [conversationId]);
  // R2-INB-022: guarda de reenvio. Como o gravador passa a continuar aberto quando o envio
  // falha, o usuário pode tocar "Enviar" de novo; este ref evita disparar dois envios
  // concorrentes da mesma gravação enquanto o primeiro ainda está em voo.
  const isSendingAudioRef = useRef(false);
  const [replyToMessage, setReplyToMessage] = useState<Message | null>(null);
  const [forwardMessage, setForwardMessage] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Ações reais (favoritar, adiar) para os comandos de barra — mesmo hook usado em
  // RealtimeInboxView/ContactHeaderSection; múltiplas instâncias ficam em sync via _favBus.
  const { isFavorite, favoriteContact, unfavoriteContact, snoozeConversation } = useConversationActions();

  // Etapa 68 (B10): `/remind` grava uma tarefa real com alarme pelo mesmo hook do
  // módulo de Tarefas (nada de insert cru). O ref mantém o callback de comandos
  // estável, como os demais handlers de mensagem.
  const { createAndGetId } = useMyWorkItems({ contactId });
  const criarTarefaRef = useLatest(createAndGetId);

  // ── Refs for stable callbacks (avoid re-renders on every keystroke) ──
  const inputValueRef = useLatest(inputValue);
  const isSendingRef = useLatest(isSending);
  const editingMessageRef = useLatest(editingMessage);
  const replyToMessageRef = useLatest(replyToMessage);
  const forwardMessageRef = useLatest(forwardMessage);
  const isWhisperRef = useLatest(isWhisper);

  // ── Sussurro do compositor (nota interna) ──
  // O envio vive no hook de mutação; o texto digitado só vira sussurro, nunca
  // mensagem de canal.
  const { enviarSussurro } = useWhisperMessagesMutation();
  const toggleWhisper = useCallback(() => setIsWhisper((ligado) => !ligado), [setIsWhisper]);

  const handleEditStart = useCallback((message: Message) => {
    if (!dentroDaJanelaDeEdicao(message)) {
      toast({ title: 'Tempo expirado', description: `Você só pode editar mensagens nos primeiros ${EDIT_WINDOW_MINUTES} minutos.`, variant: 'destructive' });
      return;
    }
    setEditingMessage(message);
    setInputValue(message.content);
    inputRef.current?.focus();
  }, []);

  const handleCancelEdit = useCallback(() => { setEditingMessage(null); setInputValue(''); }, []);

  /**
   * R2-INB-016 (item 312) — limite de caracteres do editor. O botão Enviar já era
   * desabilitado por `isOverLimit`, mas o Enter chamava `handleSend` direto: o mesmo
   * payload acima do limite anunciado saía sem resistência. A recusa (com aviso, sem
   * descartar o texto) vive aqui, no comando de envio compartilhado, para que botão,
   * Enter e edição tenham o mesmo resultado.
   */
  const recusarAcimaDoLimite = useCallback((tamanho: number) => {
    if (tamanho <= CHAR_LIMIT) return false;
    toast({
      title: 'Mensagem muito longa',
      description: `Reduza para até ${CHAR_LIMIT} caracteres para enviar.`,
      variant: 'destructive',
    });
    return true;
  }, []);

  /**
   * Envia o texto como sussurro (nota interna) e NUNCA chama `onSendMessage`.
   * O texto só sai do compositor no sucesso; na falha ele fica intacto para o
   * retry — assim um retry jamais vira mensagem de canal.
   */
  const enviarSussurroDoCompositor = useCallback(async (corpo: string) => {
    if (temAnexoPendente?.()) {
      toast({
        title: 'Sussurro indisponível com anexo',
        description: 'O sussurro é uma nota interna de texto. Remova o anexo para enviar.',
        variant: 'destructive',
      });
      return;
    }
    setIsSending(true);
    const resultado = await enviarSussurro({ contactId, content: corpo });
    setIsSending(false);
    if (resultado.ok) {
      setInputValue('');
      setReplyToMessage(null);
      setIsWhisper(false);
      handleTypingStop();
      toast({
        title: '🤫 Sussurro enviado',
        description: 'A nota interna ficou registrada para a equipe — não foi para o cliente.',
      });
      return;
    }
    toast(RECUSAS_SUSSURRO[resultado.motivo]);
  }, [contactId, enviarSussurro, handleTypingStop, setIsWhisper, temAnexoPendente]);

  // handleSend now reads from refs → deps are stable → no re-render cascade
  const handleSend = useCallback(async () => {
    const currentInput = inputValueRef.current;
    if (!currentInput.trim() || isSendingRef.current) return;

    const currentEditing = editingMessageRef.current;
    // R2-INB-016 (item 312): o limite mede o payload REAL deste envio — o mesmo número do
    // contador e do botão Enviar. O envio mede o corpo com a assinatura aplicada
    // (`medirPayloadDeEnvio` em useChatInputLogic: corpo sem espaços nas pontas + prefixo da
    // assinatura aplicável); a edição não passa por `applySignature` (ramo abaixo), então mede
    // o corpo do editor. O payload medido é o payload transportado: é ele que desce para
    // `onSendMessage`, em vez de ser recalculado depois da recusa.
    const corpoDoEnvio = currentInput.trim();
    const payloadDoEnvio = currentEditing ? corpoDoEnvio : applySignature(corpoDoEnvio);
    if (recusarAcimaDoLimite(payloadDoEnvio.length)) return;

    if (isWhisperRef.current && currentEditing) {
      toast({
        title: 'Sussurro indisponível durante edição',
        description: 'Conclua ou cancele a edição antes de gravar uma nota interna. O texto foi mantido.',
        variant: 'destructive',
      });
      return;
    }

    // Sussurro (nota interna): grava em `whisper_messages` e NUNCA chama
    // `onSendMessage` — nem neste envio, nem no retry. O ramo retorna antes de
    // qualquer caminho de canal.
    if (isWhisperRef.current) {
      // Nota interna não sai para o cliente: não conta como uso da sugestão de IA.
      clearAiDraftOrigin(contactId);
      await enviarSussurroDoCompositor(corpoDoEnvio);
      return;
    }

    if (currentEditing) {
      clearAiDraftOrigin(contactId);
      const externalId = currentEditing.external_id;
      const contactJid = contactPhone ? `${contactPhone}@s.whatsapp.net` : '';
      // R2-INB-014: sem instância, id externo ou JID NÃO existe edição a transportar — o
      // cliente continuaria vendo o texto antigo. Nada é gravado e o editor permanece aberto.
      if (!instanceName || !externalId || !contactJid) {
        toast({
          title: 'Edição indisponível',
          description: 'Esta mensagem ainda não foi confirmada pelo WhatsApp, tente editar em instantes.',
          variant: 'destructive',
        });
        return;
      }
      if (!dentroDaJanelaDeEdicao(currentEditing)) {
        toast({ title: 'Tempo expirado', description: `Você só pode editar mensagens nos primeiros ${EDIT_WINDOW_MINUTES} minutos.`, variant: 'destructive' });
        return;
      }
      setIsSending(true);
      try {
        // WhatsApp primeiro: só depois do aceite do transporte o espelho local é atualizado.
        await editMessageApi(instanceName, { number: contactJid, messageId: externalId, text: currentInput.trim() });
        // R2-INB-014: o PostgREST não lança exceção — o builder resolve em `{ error }`, e
        // `{ error }` OU registro nenhum NÃO são sucesso e não podem virar "Mensagem editada".
        // A gravação vai pela RPC `edit_message`, não por UPDATE direto: o gatilho
        // `trg_guard_message_immutable_columns` recusa qualquer troca de `messages.content`
        // fora dela (`message_content_edit_requires_rpc`, 42501) — o UPDATE antigo falhava
        // sempre, deixando o WhatsApp com o texto novo e o Zapp com o antigo. A RPC também
        // marca `is_edited`, revalida a janela no servidor e registra em `audit_logs`.
        const { data, error } = await supabase.rpc('edit_message', {
          p_message_id: currentEditing.id,
          p_new_content: currentInput.trim(),
        });
        if (error) throw error;
        if (!data) {
          toast({
            title: 'Edição não registrada',
            description: 'A mensagem foi alterada no WhatsApp, mas o registro local não pôde ser atualizado.',
            variant: 'destructive',
          });
          return;
        }
        toast({ title: '✏️ Mensagem editada', description: 'A mensagem foi atualizada com sucesso.' });
        // Só o sucesso sai do modo de edição — na falha o texto permanece no editor para retry.
        setEditingMessage(null); setInputValue('');
      } catch (err) {
        log.error('Failed to edit message:', err);
        toast({ title: 'Erro ao editar', description: descreverRecusaDaEdicao(err), variant: 'destructive' });
      } finally { setIsSending(false); }
      return;
    }

    // R2-INB-007: a assinatura é aplicada só no payload enviado. O editor (e o
    // Desfazer) guardam o texto ORIGINAL — restaurar o texto assinado fazia o
    // retry prefixar de novo (assinatura duplicada) e mudava o `content`, que
    // participa da chave de idempotência do serviço de envio.
    // R2-INB-016: os dois valores são os que o limite mediu no topo do comando.
    const originalText = corpoDoEnvio;
    const messageContent = payloadDoEnvio;
    const wasReply = replyToMessageRef.current;
    // IA-080: a origem é consumida ANTES de liberar o campo — uma sugestão nova
    // inserida durante o voo (PK-21) pertence ao próximo envio, não a este.
    const origemIA = takeAiDraftOrigin(contactId);
    setInputValue(''); setReplyToMessage(null); handleTypingStop();
    if (wasReply) log.debug('Sending reply to:', wasReply.id);

    // PK-21: fila SERIAL por conversa. O compositor NÃO espera o despacho no Edge
    // (nem os refetches que vinham depois): a mensagem entra na fila da conversa e
    // o editor já aceita a próxima digitação. A ordem é preservada — a segunda
    // mensagem só sai depois que a primeira terminou — e uma falha de enqueue
    // devolve o rascunho em vez de perdê-lo.
    try {
      // `enqueue` pode rejeitar de forma SÍNCRONA (o transporte aceita `void`): a
      // chamada vive DENTRO do try para que o rascunho volte em vez de se perder.
      await sendQueue.enqueue(conversationId, () =>
        onSendMessage(messageContent, wasReply?.id ?? null)
      );
      // IA-080: só o aceite do pipeline registra o uso da sugestão. Compara com o
      // texto sem assinatura (o que o atendente de fato editou).
      if (origemIA && contactId) recordEditDistance(origemIA.text, originalText);
      // A animação/som de "enviado" é do ACEITE do transporte, nunca da digitação.
      undoToast({
        message: 'Mensagem enviada', icon: '📨', delay: 3000,
        onUndo: () => {
          setInputValue(originalText);
          if (wasReply) setReplyToMessage(wasReply);
          toast({ title: '↩️ Mensagem restaurada', description: 'O texto foi restaurado no campo de entrada.' });
        },
      });
    } catch (err) {
      log.error('Failed to send message:', err);
      if (origemIA) restoreAiDraftOrigin(contactId, origemIA);
      // O rascunho volta ao editor SEM perder nada: sem texto novo, volta o que
      // falhou; com texto novo digitado durante o voo, o que falhou volta ACIMA do
      // texto novo — nada some e o toast "Tente novamente" tem o que reenviar.
      setInputValue((atual) => (atual === '' ? originalText : `${originalText}\n${atual}`));
      if (wasReply) setReplyToMessage((atual) => atual ?? wasReply);
      // P0-1: conexão do contato fora do ar — o serviço de envio já mostrou o aviso
      // "WhatsApp desconectado" (surfaceWhatsAppDisconnected); não repete com "tente novamente".
      if (!describeWhatsAppDisconnected(err)) {
        toast({ title: 'Erro ao enviar', description: 'Tente novamente.', variant: 'destructive' });
      }
    }
  }, [conversationId, contactId, contactPhone, instanceName, editMessageApi, applySignature, onSendMessage, handleTypingStop, editingMessageRef, inputValueRef, isSendingRef, replyToMessageRef, isWhisperRef, enviarSussurroDoCompositor, recusarAcimaDoLimite, recordEditDistance]);

  const handleReplyToMessage = useCallback((message: Message) => { setReplyToMessage(message); inputRef.current?.focus(); }, []);
  // R2-INB-014: `writeText` pode rejeitar (permissão negada / contexto inseguro). Sem
  // aguardar e tratar o erro, o toast "Copiado!" era incondicional e a V2 mentia.
  const handleCopyMessage = useCallback(async (content: string) => {
    try {
      // `copiarTexto` nunca lança: devolve `false` quando a escrita não é confirmada.
      const ok = await copiarTexto(content);
      if (!ok) throw new Error('clipboard não confirmou a escrita');
      toast({ title: 'Copiado!', description: 'Mensagem copiada para a área de transferência.' });
    } catch (err) {
      log.error('Failed to copy message:', err);
      toast({
        title: 'Não foi possível copiar',
        description: 'Selecione o texto e copie manualmente.',
        variant: 'destructive',
      });
    }
  }, []);

  // R2-INB-002: um novo encaminhamento começa com estado limpo — o retry dentro do
  // diálogo reusa o MESMO estado (pares concluídos), mas um encaminhamento novo não herda.
  const forwardRunStateRef = useRef<ForwardRunState | null>(null);

  const handleForwardMessage = useCallback((message: Message) => {
    forwardRunStateRef.current = null;
    setForwardMessage(message);
    openDialog('forwardDialog');
  }, [openDialog]);

  /**
   * R2-INB-002: transporta o encaminhamento do CHAT pelo caminho canônico e devolve o
   * resultado real por destino. Antes só existia `log.debug` e o hook anunciava sucesso
   * sem transporte. Grupo e formas sem representação segura falham explicitamente —
   * nada de sucesso fictício nem bypass.
   */
  const handleForwardToTargets = useCallback<ForwardCallback>(async (targetIds, targetType, onProgress) => {
    const message = forwardMessageRef.current;
    const pairOutcomes: ForwardPairOutcome[] = [];
    const nonForwardable: ForwardNonForwardable[] = [];

    const failEveryTarget = (reason: string) => {
      const itemId = message?.id ?? 'chat-forward';
      for (const targetId of targetIds) pairOutcomes.push({ itemId, targetId, targetType, ok: false, error: reason });
      return summarizeForward(pairOutcomes, nonForwardable);
    };

    if (!message) return failEveryTarget('Mensagem de origem indisponível para encaminhar.');

    // `enqueue_outbound_message` valida `contacts.id`: grupo não tem destino seguro.
    if (targetType === 'group') return failEveryTarget('Encaminhamento para grupos ainda não é suportado.');

    const mediaKind = forwardMediaKind(message.type);
    if (mediaKind) {
      if (!message.mediaUrl) return failEveryTarget('Mensagem sem arquivo de origem para encaminhar.');
      const state = forwardRunStateRef.current ?? createForwardRunState();
      forwardRunStateRef.current = state;
      const item: ForwardMediaItem = {
        id: message.id,
        url: message.mediaUrl,
        type: mediaKind,
        filename: message.media_filename || 'arquivo',
        caption: message.caption ?? null,
      };
      return forwardMediaMessages(
        [item],
        targetIds.map((id) => ({ id, type: 'contact' as const })),
        { state, onProgress },
      );
    }

    if (!TEXTUAL_FORWARD_TYPES.has(message.type)) {
      return failEveryTarget(`Mensagens do tipo "${message.type}" não podem ser encaminhadas.`);
    }

    // Texto/interactive textual: um envio canônico por contato, com o conteúdo original.
    const total = targetIds.length;
    onProgress?.(0, total);
    let done = 0;
    for (const targetId of targetIds) {
      try {
        await sendOutboundMessage({ contactId: targetId, content: message.content, messageType: 'text' });
        pairOutcomes.push({ itemId: message.id, targetId, targetType: 'contact', ok: true });
      } catch (error) {
        pairOutcomes.push({
          itemId: message.id,
          targetId,
          targetType: 'contact',
          ok: false,
          error: error instanceof Error && error.message ? error.message : 'Não foi possível encaminhar a mensagem.',
        });
      }
      done += 1;
      onProgress?.(done, total);
    }
    return summarizeForward(pairOutcomes, nonForwardable);
  }, [forwardMessageRef]);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setInputValue(value);
    // Campo apagado pelo atendente: o próximo texto não vem mais da sugestão de IA.
    if (value === '') clearAiDraftOrigin(contactId);
    if (value.startsWith('/')) { openDialog('slashCommands'); closeDialog('quickReplies'); } else { closeDialog('slashCommands'); }
    if (value.length > 0) handleTypingStart(); else handleTypingStop();
  }, [contactId, openDialog, closeDialog, handleTypingStart, handleTypingStop]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent, slashCommandsOpen: boolean) => {
    if (slashCommandsOpen && (e.key === 'Enter' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) return;
    if (e.altKey && e.key.toLowerCase() === 'w') { e.preventDefault(); toggleWhisper(); return; }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
    // R2-INB-017 (item 313): o textarea é o dono de Ctrl/Cmd+F e Ctrl+K quando o evento nasce
    // no composer. Sem consumir o evento (stopPropagation), o listener de window do ChatPanel
    // repetia o Ctrl+F — dois toggles devolviam a busca ao estado anterior — e o listener de
    // document (busca global da Inbox) abria um segundo painel no Ctrl+K. Consumido aqui, um
    // pressionamento produz uma única ação; fora do composer, os listeners globais seguem donos.
    if (e.key === 'k' && e.ctrlKey) { e.preventDefault(); e.stopPropagation(); openDialog('globalSearch'); }
    if (e.key === 'f' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); handleSetActiveTool('chatSearch'); }
    if (e.key === 'Escape' && slashCommandsOpen) closeDialog('slashCommands');
    // Esc também desliga o sussurro: sair do modo é sempre explícito e nunca
    // deixa a próxima mensagem saindo como nota interna sem intenção.
    if (e.key === 'Escape' && isWhisperRef.current) setIsWhisper(false);
  }, [handleSend, openDialog, closeDialog, handleSetActiveTool, isWhisperRef, setIsWhisper, toggleWhisper]);

  const handleSlashCommand = useCallback((command: SlashCommand, subCommand?: string) => {
    closeDialog('slashCommands'); setInputValue('');
    switch (command.id) {
      case 'transfer': openDialog('transferDialog'); break;
      // Mesma dialog do header ("Encerrar Conversa" → close_conversation_atomic), igual ao /transfer.
      case 'resolve': openDialog('closeDialog'); break;
      case 'template': toast({ title: '📝 Templates', description: 'Use o botão de templates no input para selecionar.' }); break;
      // R2-INB-021 (item 317): os cases 'note' e 'tag' saíram daqui junto com os
      // comandos. Eles só limpavam o input e mostravam um aviso — a lista
      // anunciava "adicionar nota" e "adicionar/remover tag" sem nenhum editor
      // de nota ou seletor de tag atrás. Comando volta quando o destino existir.
      case 'priority': {
        // Sem argumento o comando terminava em silêncio: avisa o formato esperado.
        if (!subCommand) {
          toast({ title: '⚡ Definir prioridade', description: 'Use /priority alta, /priority média ou /priority baixa.' });
          break;
        }
        const labels: Record<string, string> = { high: 'Alta', medium: 'Média', low: 'Baixa' };
        const priorityValue = normalizeOperationalPriority(subCommand).value;
        if (!priorityValue) {
          toast({
            title: '⚠️ Prioridade inválida',
            description: `"${subCommand}" não é uma prioridade válida — use baixa, média ou alta.`,
            variant: 'destructive',
          });
          break;
        }
        void (async () => {
          const { error } = await supabase.from('contacts').update({ ai_priority: priorityValue }).eq('id', contactId);
          if (error) {
            log.error('Failed to set priority:', error);
            toast({ title: 'Erro ao definir prioridade', description: 'Não foi possível atualizar a prioridade.', variant: 'destructive' });
          } else {
            toast({ title: '⚡ Prioridade Definida', description: `Prioridade definida como ${labels[subCommand] || subCommand}.` });
          }
        })();
        break;
      }
      case 'assign': openDialog('transferDialog'); break;
      // useConversationActions.snoozeConversation já grava em conversation_snoozes e mostra o toast.
      // Sem argumento, o comando terminava em silêncio: avisa o formato esperado.
      case 'snooze': {
        if (!subCommand) {
          toast({ title: '⏰ Adiar conversa', description: 'Use /snooze 1h, /snooze 3h, /snooze amanhã ou /snooze próxima semana.' });
          break;
        }
        snoozeConversation(contactId, subCommand);
        break;
      }
      // useConversationActions já grava em favorite_contacts e mostra o toast.
      case 'star': (isFavorite(contactId) ? unfavoriteContact : favoriteContact)(contactId); break;
      case 'archive': {
        void (async () => {
          // Semântica única (helper canônico): arquivar é o estado de FSM em
          // `conversation_status` — o MESMO que a lista, o painel de detalhes e o
          // lote usam. `assigned_to = null` devolvia à fila e não arquivava.
          try {
            const anteriores = await archiveConversations([contactId]);
            toast({ title: '📦 Conversa Arquivada', description: 'A conversa foi arquivada.' });
            undoToast({
              message: 'Conversa arquivada',
              icon: '📦',
              onUndo: async () => {
                await restoreConversationStatuses(anteriores);
              },
            });
          } catch (error) {
            log.error('Failed to archive contact:', error);
            toast({
              title: 'Erro ao arquivar',
              description: isWaitingArchiveError(error) ? WAITING_CANNOT_ARCHIVE_MESSAGE : 'Não foi possível arquivar a conversa.',
              variant: 'destructive',
            });
          }
        })();
        break;
      }
      // Etapa 68 (B10): o lembrete vira tarefa real (alarme amanhã 9h) e abre a aba
      // Tarefas já no item criado, pelo deep-link `?task=<id>` da etapa 27.
      case 'remind': {
        void (async () => {
          const quando = tomorrowAtNine();
          const { data: contato } = await supabase
            .from('contacts')
            .select('name')
            .eq('id', contactId)
            .maybeSingle();
          const nome = contato?.name?.trim();
          const titulo = nome ? `Lembrete: ${nome}` : 'Lembrete';
          let novoId: string | null = null;
          try {
            novoId = await criarTarefaRef.current({ title: titulo, remindAt: quando.toISOString(), contactId, status: 'todo' });
          } catch (err) {
            log.error('Failed to create reminder task:', err);
            toast({ title: 'Erro ao criar lembrete', description: 'Não foi possível criar a tarefa.', variant: 'destructive' });
            return;
          }
          // `createAndGetId` devolve o id da tarefa criada: sem leitura extra para
          // descobrir qual linha acabou de nascer.
          if (novoId) {
            const url = new URL(window.location.href);
            url.searchParams.set('task', novoId);
            window.history.replaceState(null, '', url.pathname + url.search);
          }
          navigateToView('tasks');
          toast({
            title: '🔔 Lembrete criado',
            description: `Tarefa com alarme para ${quando.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}.`,
          });
        })();
        break;
      }
      // Reaproveita o popover de respostas rápidas já ligado a dialogs.quickReplies em ChatPanel.
      case 'quick': openDialog('quickReplies'); break;
      case 'summary': handleSetActiveTool('aiAssistant'); break;
      case 'produto': openDialog('catalogDirect'); break;
      // L8 (paridade V3→V2, doc 11): o mesmo caminho do Alt+W do compositor
      // (useChatPanelHandlers.ts:461) — o comando alterna, não liga só.
      case 'whisper': toggleWhisper(); break;
      default: toast({ title: `Comando: ${command.label}`, description: command.description }); break;
    }
  }, [closeDialog, openDialog, handleSetActiveTool, contactId, isFavorite, favoriteContact, unfavoriteContact, snoozeConversation, criarTarefaRef, toggleWhisper]);

  // Contrato explícito (R2-INB-003): resolve só quando o transporte aceitou a
  // composição; rejeita quando o envio não foi confirmado — o builder mantém a
  // composição. O payload vai para a fila atômica no shape canônico
  // (media_meta->outbound_delivery_payload); "CTA URL" é botão type='url',
  // não um tipo novo.
  const handleSendInteractiveMessage = useCallback(async (interactive: InteractiveMessage) => {
    const title = interactive.header?.type === 'text' ? interactive.header.text : undefined;
    try {
      if (interactive.type === 'list') {
        const sections = (interactive.sections ?? []).map((section) => ({
          title: section.title,
          rows: section.rows.map((row) => ({
            id: row.id,
            title: row.title,
            ...(row.description ? { description: row.description } : {}),
          })),
        }));
        await sendRichOutboundMessage({
          contactId,
          displayContent: `📋 *Lista:* ${interactive.body}\n${sections.flatMap((section) => section.rows.map((row) => `• ${row.title}`)).join('\n')}`,
          messageType: 'list',
          deliveryPayload: {
            ...(title ? { title } : {}),
            body: interactive.body,
            ...(interactive.footer ? { footer: interactive.footer } : {}),
            buttonText: interactive.listButtonText ?? '',
            sections,
          },
        });
      } else {
        const buttons = (interactive.buttons ?? []).map((button) => ({
          type: button.type ?? 'reply',
          displayText: button.title ?? button.text ?? '',
          ...(button.id ? { id: button.id } : {}),
          ...(button.url ? { url: button.url } : {}),
          ...(button.phoneNumber ? { phoneNumber: button.phoneNumber } : {}),
        }));
        await sendRichOutboundMessage({
          contactId,
          displayContent: `🔘 *Botões:* ${interactive.body}\n${buttons.map((button) => `• ${button.displayText}`).join('\n')}`,
          messageType: 'buttons',
          deliveryPayload: {
            ...(title ? { title } : {}),
            body: interactive.body,
            ...(interactive.footer ? { footer: interactive.footer } : {}),
            buttons,
          },
        });
      }
      toast({ title: 'Mensagem interativa enviada!' });
    } catch (error) {
      log.error('Failed to send interactive message:', error);
      throw error;
    }
  }, [contactId]);

  const handleInteractiveButtonClick = useCallback((button: InteractiveButton) => {
    toast({ title: 'Botão clicado', description: `Resposta: ${button.title}` });
  }, []);

  // Espelha o clique em botão (IB1): o item da lista registra a resposta uma vez.
  const handleInteractiveListItemClick = useCallback((sectionTitle: string, _rowId: string, rowTitle: string) => {
    toast({ title: 'Item da lista clicado', description: `${sectionTitle}: ${rowTitle}` });
  }, []);

  const handleSendLocation = useCallback(async (location: LocationMessage) => {
    try {
      // PK-28: `location` é um tipo de envio como os outros — a citação pendente vai junto.
      const replyTo = replyToMessageRef.current?.id ?? null;
      await sendOutboundMessage({
        contactId,
        content: JSON.stringify({
          latitude: location.latitude,
          longitude: location.longitude,
          ...(location.name ? { name: location.name } : {}),
          ...(location.address ? { address: location.address } : {}),
        }),
        messageType: 'location',
        ...(replyTo ? { replyToId: replyTo } : {}),
      });
      toast({ title: 'Localização enviada!', description: location.name || 'Localização compartilhada' });
    } catch (error) {
      log.error('Failed to send location:', error);
      toast({ title: 'Erro ao enviar localização', description: 'Tente novamente.', variant: 'destructive' });
      throw error;
    }
  }, [contactId, replyToMessageRef]);

  // R2-INB-022: só fecha o gravador quando o envio CONFIRMA. Em falha, mantém o AudioRecorder
  // montado — o blob vive no estado dele, então fechar descartaria uma gravação ainda recuperável.
  // Devolve true/false para o chamador (o ChatPanel hoje ignora; os testes pinam o contrato).
  const handleAudioSend = useCallback(async (audioBlob: Blob, onSendAudio?: (blob: Blob, replyToId?: string | null) => Promise<boolean>): Promise<boolean> => {
    if (!onSendAudio) {
      toast({ title: 'Erro', description: 'Envio de áudio não configurado.', variant: 'destructive' });
      return false;
    }
    if (isSendingAudioRef.current) return false;
    isSendingAudioRef.current = true;
    try {
      // PK-28: a barra de resposta segue ativa durante a gravação; a citação pendente
      // acompanha o áudio (é o mesmo caminho que `handleSend` já faz para o texto).
      const replyPendente = replyToMessageRef.current?.id ?? null;
      const enviado = replyPendente
        ? await onSendAudio(audioBlob, replyPendente)
        : await onSendAudio(audioBlob);
      // A ponte sinaliza falha com `false` (ela mesma já avisa o usuário); ausência de retorno
      // também conta como falha — o padrão seguro é NÃO descartar a gravação.
      if (enviado) {
        setIsRecordingAudio(false);
        return true;
      }
      return false;
    } catch (err) {
      log.error('Error sending audio:', err);
      toast({ title: 'Erro ao enviar áudio', description: 'Tente novamente.', variant: 'destructive' });
      return false;
    } finally {
      isSendingAudioRef.current = false;
    }
  }, [replyToMessageRef]);

  return {
    inputValue, setInputValue, isSending, isRecordingAudio, setIsRecordingAudio,
    isWhisper, setIsWhisper, toggleWhisper,
    replyToMessage, setReplyToMessage, forwardMessage, editingMessage,
    inputRef,
    handleEditStart, handleCancelEdit, handleSend,
    handleReplyToMessage, handleCopyMessage, handleForwardMessage, handleForwardToTargets,
    handleInputChange, handleKeyDown, handleSlashCommand,
    handleSendInteractiveMessage,
    handleInteractiveButtonClick,
    handleInteractiveListItemClick,
    handleSendLocation, handleAudioSend,
  };
}
