import { useState, useRef, useCallback, useEffect } from 'react';
import { log } from '@/lib/logger';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { validateFile, validateFileContent, FileValidationResult } from '@/utils/whatsappFileTypes';
import { compressImage, formatCompressionInfo } from '@/utils/imageCompression';
import { sendOutboundMessage, type OutboundMessageType } from '@/services/outbound-message.service';
import { scanFileForSecurity } from '@/services/fileSecurityScanner.service';
import {
  createStorageObjectId,
  removeStoredObjectBestEffort,
  sanitizeStorageFileName,
} from '@/lib/storage_object_upload';

interface FileMessageData {
  mediaUrl?: string;
  messageType?: string;
  [key: string]: unknown;
}

interface FilePreview {
  file: File;
  validation: FileValidationResult;
  preview?: string;
}

interface UploadedPrivateObject {
  locatorUrl: string;
  storagePath: string;
}

interface PendingMediaUpload extends UploadedPrivateObject {
  /** Id de idempotencia estavel mantido entre o envio e o retry do mesmo arquivo. */
  clientMessageId: string;
}

interface QueuedFile extends FilePreview {
  id: string;
  status: 'pending' | 'uploading' | 'sending' | 'done' | 'error';
  progress: number;
  error?: string;
}

const categoryOrder: Record<string, number> = { image: 0, video: 1, audio: 2, document: 3, sticker: 4 };
const MAX_FILES = 10;

/**
 * Reconciliacao da fila por `(contact_id, client_message_id)` — mesmo contrato de
 * `useForwardMedia`: `true` = existe linha apontando para o objeto; `false` = provado
 * ausente (objeto orfao); `null` = estado indeterminado (a consulta falhou). Somente
 * `false` autoriza remover o objeto do Storage (R2-INB-006).
 */
async function outboundRowExists(contactId: string, clientMessageId: string): Promise<boolean | null> {
  try {
    const { data, error } = await supabase
      .from('messages')
      .select('id')
      .eq('contact_id', contactId)
      .eq('client_message_id', clientMessageId)
      .limit(1);
    if (error) return null;
    return (data?.length ?? 0) > 0;
  } catch {
    return null;
  }
}

/**
 * Identidade do envio de um arquivo (contato + arquivo escolhido + papel na mensagem).
 * Mantem o MESMO objeto no Storage e o MESMO id logico enquanto o resultado da entrega
 * for incerto: o retry nao pode refazer o upload (URL novo mudaria a actionKey) nem criar
 * outra acao (R2-INB-006).
 */
function mediaActionKey(contactId: string, file: File, category: string | undefined): string {
  return JSON.stringify([contactId, category ?? null, file.name, file.size, file.lastModified]);
}

export type { FileMessageData, FilePreview, QueuedFile };

export function useFileUploadLogic(opts: {
  instanceName?: string;
  recipientNumber?: string;
  contactId?: string;
  connectionId?: string;
  /** PK-28: citação pendente no compositor — acompanha a mídia no envio. */
  replyToId?: string | null;
  onFileSelect?: (file: File, category: string) => void;
  onFileSent?: (messageData: FileMessageData) => void;
  /**
   * Ref do `<input type="file">` escondido, de propriedade de quem renderiza o
   * componente. Fica FORA do objeto devolvido pelo hook de proposito: um objeto de
   * retorno que carrega uma ref e tratado como ref-like pelo compilador do React e
   * qualquer leitura de propriedade dele durante o render vira `react-hooks/refs`
   * (eram 75 achados so neste arquivo, SL-202).
   */
  fileInputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const { contactId, connectionId, replyToId, onFileSelect, onFileSent, fileInputRef } = opts;

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [filePreview, setFilePreview] = useState<FilePreview | null>(null);
  const [fileQueue, setFileQueue] = useState<QueuedFile[]>([]);
  const [isMultiMode, setIsMultiMode] = useState(false);
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  // E008: 'preparing' (comprimindo/validando bytes) e 'sending' nao tem percentual
  // confiavel; so 'uploading' mostra numero, porque o upload emite progresso de verdade.
  const [uploadStage, setUploadStage] = useState<'preparing' | 'uploading' | 'sending' | null>(null);
  // E008: falha de envio do arquivo unico fica na tela ate o usuario tentar de novo ou
  // fechar o dialogo (antes so havia um toast que sumia com o arquivo intacto).
  const [sendError, setSendError] = useState<string | null>(null);
  const [currentQueueIndex, setCurrentQueueIndex] = useState(0);
  // Objetos ja gravados + id logico por arquivo, ate a entrega confirmar. Sem isso o
  // retry refazia o upload (novo locator -> nova actionKey) e apagava o objeto que uma
  // linha ja enfileirada referencia (R2-INB-006).
  const pendingUploadsRef = useRef(new Map<string, PendingMediaUpload>());

  const apiLoading = false;

  // Registro das URLs de prévia criadas por ESTE hook: handleClose/removeFromQueue revogam
  // na hora e o cleanup de desmonte revoga o que ainda estiver vivo (antes, sair do
  // componente com itens na fila vazava os object URLs).
  const previewsRef = useRef<Set<string>>(new Set());
  // Desmonte seguro: marca o hook como fora de tela para não gravar estado depois de
  // sair, e guarda os temporizadores do lote para cancelá-los no cleanup.
  const mountedRef = useRef(true);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  const revokePreview = useCallback((url?: string) => {
    if (!url) return;
    URL.revokeObjectURL(url);
    previewsRef.current.delete(url);
  }, []);

  const wait = useCallback((ms: number) => new Promise<void>(resolve => {
    const timer = setTimeout(() => {
      timersRef.current.delete(timer);
      resolve();
    }, ms);
    timersRef.current.add(timer);
  }), []);

  useEffect(() => {
    mountedRef.current = true;
    const previews = previewsRef.current;
    const timers = timersRef.current;
    return () => {
      mountedRef.current = false;
      timers.forEach(timer => clearTimeout(timer));
      timers.clear();
      previews.forEach(url => URL.revokeObjectURL(url));
      previews.clear();
    };
  }, []);

  const processFilesToQueue = useCallback((files: File[]): QueuedFile[] => {
    const processed = files.slice(0, MAX_FILES).map((file) => {
      const validation = validateFile(file);
      let preview: string | undefined;
      if (validation.valid && (validation.category === 'image' || file.type === 'application/pdf')) {
        preview = URL.createObjectURL(file);
        previewsRef.current.add(preview);
      }
      return { id: createStorageObjectId(), file, validation, preview, status: 'pending' as const, progress: 0 };
    });
    return processed.sort((a, b) => (categoryOrder[a.validation.category || 'document'] ?? 99) - (categoryOrder[b.validation.category || 'document'] ?? 99));
  }, []);

  // E008: a API de upload do Storage instalada nao expoe progresso de bytes
  // (uploadToSignedUrl nao tem onUploadProgress nesta versao). Em vez de uma barra
  // travada em 0%, o upload roda como indeterminado: fase propria, sem percentual falso.
  const uploadWithProgress = useCallback(async (filePath: string, file: File) => {
    setUploadStage('uploading');
    setUploadProgress(0);
    const { error } = await supabase.storage.from('whatsapp-media').upload(filePath, file, { cacheControl: '31536000', upsert: false });
    if (mountedRef.current) setUploadStage('sending');
    return { error };
  }, []);

  const uploadFileToStorage = useCallback(async (file: File): Promise<UploadedPrivateObject> => {
    if (!contactId) throw new Error('Selecione uma conversa antes de enviar um arquivo.');
    if (mountedRef.current) setUploadStage('preparing');

    // U8: o tipo declarado (MIME/extensão) é do cliente e pode ser forjado. Antes de gravar,
    // confere os primeiros bytes do arquivo: `.exe` renomeado `.pdf` é recusado aqui e nada
    // chega ao Storage (a checagem por MIME de `validateFile` continua valendo na seleção).
    const content = await validateFileContent(file);
    if (!content.valid) throw new Error(content.error || 'O conteúdo do arquivo não corresponde ao tipo informado.');

    let fileToUpload = file;
    if (file.type.startsWith('image/') && file.type !== 'image/gif') {
      try {
        const result = await compressImage(file);
        if (result.wasCompressed) {
          log.debug('Image compressed:', formatCompressionInfo(result.originalSize, result.compressedSize));
          fileToUpload = result.file;
        }
      } catch (err) { log.warn('Image compression failed:', err); }
    }
    // E019: veredito antivirus ANTES de gravar no bucket. Bloqueio (malicioso,
    // suspeito, servico fora do ar, timeout) lanca e nada chega ao Storage.
    // Anexo grande leva dezenas de segundos para ser verificado: avisa que nao travou.
    toast.info('Verificando o arquivo...', { id: 'file-security-verificando', duration: 150000 });
    let veredito;
    try {
      veredito = await scanFileForSecurity(fileToUpload, contactId);
    } finally {
      toast.dismiss?.('file-security-verificando');
    }
    if (veredito.veredito === 'liberado_com_aviso' && veredito.motivo) {
      log.warn('Arquivo liberado sem verificacao antivirus:', veredito.motivo);
      toast.warning(veredito.motivo, { id: 'file-security-aviso', duration: 8000 });
    }

    const safeFileName = sanitizeStorageFileName(fileToUpload.name);
    // Escopado por contato: isola os arquivos de cada conversa no bucket
    // (antes era uma única pasta uploads/ compartilhada por todo mundo) e
    // torna qualquer limpeza/auditoria rastreável até o contato de origem.
    const filePath = `${contactId}/${createStorageObjectId()}-${safeFileName}`;

    const { error } = await uploadWithProgress(filePath, fileToUpload);
    if (error) throw new Error(`Erro ao fazer upload: ${error.message}`);

    const { data: locatorData } = supabase.storage.from('whatsapp-media').getPublicUrl(filePath);
    if (!locatorData?.publicUrl) {
      await removeStoredObjectBestEffort('whatsapp-media', filePath);
      throw new Error('Erro ao gerar referência durável do arquivo');
    }
    return { locatorUrl: locatorData.publicUrl, storagePath: filePath };
  }, [contactId, uploadWithProgress]);

  const handleClose = useCallback(() => {
    if (filePreview?.preview) revokePreview(filePreview.preview);
    fileQueue.forEach(f => revokePreview(f.preview));
    setFilePreview(null);
    setFileQueue([]);
    setIsMultiMode(false);
    setCaption('');
    setCurrentQueueIndex(0);
    setSendError(null);
    setIsDialogOpen(false);
  }, [filePreview, fileQueue, revokePreview]);

  const sendFileViaApi = useCallback(async (file: File, category: string | undefined, cap?: string) => {
    if (!contactId) throw new Error('Selecione uma conversa antes de enviar um arquivo.');
    const actionKey = mediaActionKey(contactId, file, category);

    // Retry de resultado incerto reaproveita o objeto ja gravado e o id logico:
    // reenviar o arquivo criaria outro objeto/locator e outra acao (R2-INB-006).
    let pending = pendingUploadsRef.current.get(actionKey);
    if (!pending) {
      const uploaded = await uploadFileToStorage(file);
      pending = { ...uploaded, clientMessageId: createStorageObjectId() };
      pendingUploadsRef.current.set(actionKey, pending);
    }
    const { locatorUrl, storagePath, clientMessageId } = pending;

    const messageContent = category === 'document' ? file.name : `[${category === 'image' ? 'Imagem' : category === 'video' ? 'Vídeo' : category === 'audio' ? 'Áudio' : category === 'sticker' ? 'Sticker' : 'Arquivo'}]`;
    const messageType: OutboundMessageType = category === 'image' || category === 'video' || category === 'audio' || category === 'sticker'
      ? category
      : 'document';
    try {
      const result = await sendOutboundMessage({
        contactId, content: messageContent, messageType, mediaUrl: locatorUrl,
        caption: cap?.trim() || null, whatsappConnectionId: connectionId ?? null,
        clientMessageId,
        // PK-28: a barra de resposta segue ativa com o diálogo de mídia aberto; sem
        // isto a imagem/documento saía sem a citação que o texto já carregava.
        ...(replyToId ? { replyToId } : {}),
      });
      pendingUploadsRef.current.delete(actionKey);
      return { result, mediaUrl: locatorUrl, category: messageType };
    } catch (error) {
      // `sendOutboundMessage` grava a linha ANTES de despachar: a falha depois do enqueue
      // nao prova que o objeto ficou orfao. So remove quando a reconciliacao responder
      // ZERO linhas; linha encontrada ou consulta falhando (estado indeterminado) mantem
      // o objeto e o id para o retry (R2-INB-006).
      const rowExists = await outboundRowExists(contactId, clientMessageId);
      if (rowExists === false) {
        await removeStoredObjectBestEffort('whatsapp-media', storagePath);
        pendingUploadsRef.current.delete(actionKey);
      }
      throw error;
    }
  }, [contactId, connectionId, replyToId, uploadFileToStorage]);

  const handleSendFile = useCallback(async () => {
    if (!filePreview || !filePreview.validation.valid) return;
    if (!contactId) {
      onFileSelect?.(filePreview.file, filePreview.validation.category || 'document');
      handleClose();
      return;
    }
    const file = filePreview.file;
    const category = filePreview.validation.category;
    const currentCaption = caption;
    setSendError(null);
    toast.info('Enviando arquivo...', { id: 'file-upload', duration: 30000 });
    try {
      const sent = await sendFileViaApi(file, category, currentCaption);
      if (!mountedRef.current) return;
      toast.success('Arquivo enviado!', { id: 'file-upload' });
      if (sent) onFileSent?.({ ...sent.result, mediaUrl: sent.mediaUrl, messageType: sent.category });
      // Fecha SÓ depois do sucesso. Em falha, arquivo, legenda e o cache de upload
      // continuam na tela: "Enviar" de novo reaproveita o MESMO objeto e id (R2-INB-006).
      handleClose();
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Unknown error');
      log.error('Error sending file:', error);
      toast.error(error.message || 'Erro ao enviar arquivo', { id: 'file-upload' });
      if (mountedRef.current) setSendError(error.message || 'Nao foi possivel enviar o arquivo.');
    }
  }, [filePreview, contactId, caption, handleClose, sendFileViaApi, onFileSelect, onFileSent]);

  const sendSingleQueueFile = useCallback(async (queuedFile: QueuedFile, index: number): Promise<boolean> => {
    if (!queuedFile.validation.valid || !contactId) return false;
    setFileQueue(prev => prev.map((f, i) => i === index ? { ...f, status: 'uploading', progress: 0 } : f));
    try {
      const sent = await sendFileViaApi(queuedFile.file, queuedFile.validation.category, undefined);
      setFileQueue(prev => prev.map((f, i) => i === index ? { ...f, status: 'done', progress: 100 } : f));
      if (sent) onFileSent?.({ ...sent.result, mediaUrl: sent.mediaUrl, messageType: sent.category });
      return true;
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Unknown error');
      log.error('Error sending queued file:', error);
      setFileQueue(prev => prev.map((f, i) => i === index ? { ...f, status: 'error', error: error.message } : f));
      return false;
    }
  }, [contactId, sendFileViaApi, onFileSent]);

  const handleSendAllFiles = useCallback(async () => {
    // Reenvia só o que ainda não foi: itens 'done' já estão entregues e reenviá-los
    // criaria mensagem duplicada. Restam, portanto, os pendentes e os que falharam.
    const remaining = fileQueue.filter(f => f.status !== 'done');
    if (remaining.length === 0) { handleClose(); return; }
    setUploading(true);
    setUploadStage('uploading');
    let successCount = 0, errorCount = 0;
    const failedIds = new Set<string>();
    for (let i = 0; i < fileQueue.length; i++) {
      const qf = fileQueue[i];
      if (qf.status === 'done') continue;
      if (!qf.validation.valid) { errorCount++; failedIds.add(qf.id); continue; }
      setCurrentQueueIndex(i);
      const success = await sendSingleQueueFile(qf, i);
      if (!mountedRef.current) return;
      if (success) successCount++;
      else { errorCount++; failedIds.add(qf.id); }
      if (i < fileQueue.length - 1) await wait(500);
    }
    if (!mountedRef.current) return;
    setUploading(false);
    setUploadStage(null);
    // Progresso percentual so existe no envio em lote (item a item). Zerar aqui evita
    // que a proxima abertura mostre a barra do lote anterior (E008).
    setUploadProgress(0);

    if (errorCount === 0) {
      // Fecha SÓ quando tudo passou (antes o setTimeout(handleClose, 1000) descartava
      // também os que falharam, sem chance de tentar de novo).
      if (successCount > 0) toast.success(`${successCount} arquivo(s) enviado(s) com sucesso!`);
      handleClose();
      return;
    }
    // Falhou algo: mantém na fila SÓ os itens com erro (os enviados saem) para
    // "Tentar de novo", preservando o arquivo e o cache de upload de cada um (R2-INB-006).
    fileQueue.forEach(f => { if (!failedIds.has(f.id)) revokePreview(f.preview); });
    // Atualização funcional: preserva o status 'error' gravado durante a rodada pelo
    // sendSingleQueueFile (filtrar o array do closure devolveria os itens a 'pending').
    setFileQueue(prev => prev.filter(f => failedIds.has(f.id)));
    if (successCount > 0) toast.success(`${successCount} arquivo(s) enviado(s) com sucesso!`);
    toast.error(`${errorCount} arquivo(s) falharam ao enviar`);
  }, [fileQueue, sendSingleQueueFile, handleClose, revokePreview, wait]);

  const retryQueueFile = useCallback(async (id: string) => {
    const index = fileQueue.findIndex(f => f.id === id);
    if (index < 0) return;
    const qf = fileQueue[index];
    setUploading(true);
    setCurrentQueueIndex(index);
    let success = false;
    try {
      success = await sendSingleQueueFile(qf, index);
    } finally {
      if (mountedRef.current) { setUploading(false); setUploadStage(null); }
    }
    if (!mountedRef.current || !success) return;
    // Retry do item por item: sai da fila o que foi entregue; fecha quando não sobra nada.
    revokePreview(qf.preview);
    const restCount = fileQueue.length - 1;
    if (restCount === 0) {
      toast.success('Arquivo enviado!');
      handleClose();
      return;
    }
    setFileQueue(prev => prev.filter(f => f.id !== id));
  }, [fileQueue, sendSingleQueueFile, handleClose, revokePreview]);

  const handleExternalFile = useCallback((file: File) => {
    const validation = validateFile(file);
    let preview: string | undefined;
    if (validation.valid && (validation.category === 'image' || file.type === 'application/pdf')) {
      preview = URL.createObjectURL(file);
      previewsRef.current.add(preview);
    }
    setFilePreview({ file, validation, preview });
    setIsMultiMode(false);
    setFileQueue([]);
    setCaption('');
    setIsDialogOpen(true);
  }, []);

  const handleExternalFiles = useCallback((files: File[]) => {
    if (files.length > MAX_FILES) toast.warning(`Limite de ${MAX_FILES} arquivos por vez.`);
    if (files.length === 1) {
      handleExternalFile(files[0]);
    } else {
      setFileQueue(processFilesToQueue(files));
      setIsMultiMode(true);
      setFilePreview(null);
    }
    setCaption('');
    setCurrentQueueIndex(0);
    setIsDialogOpen(true);
  }, [handleExternalFile, processFilesToQueue]);

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    // O input nativo e `multiple`: aproveita TODOS os arquivos escolhidos pelo mesmo
    // pipeline do drag/paste/chip (`handleExternalFiles`). Antes so `files[0]` entrava
    // no preview/envio e o resto era descartado em silencio (R2-INB-011).
    const files = Array.from(e.target.files ?? []);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (files.length === 0) return;
    handleExternalFiles(files);
  }, [handleExternalFiles, fileInputRef]);

  const removeFromQueue = useCallback((id: string) => {
    setFileQueue(prev => {
      const file = prev.find(f => f.id === id);
      if (file?.preview) revokePreview(file.preview);
      return prev.filter(f => f.id !== id);
    });
  }, [revokePreview]);

  const canSend = !!contactId;
  const validFilesCount = fileQueue.filter(f => f.validation.valid).length;
  const totalQueueProgress = fileQueue.length > 0 ? Math.round(fileQueue.reduce((acc, f) => acc + f.progress, 0) / fileQueue.length) : 0;

  return {
    isDialogOpen, filePreview, fileQueue, isMultiMode, caption, setCaption,
    uploading, uploadProgress, uploadStage, currentQueueIndex, sendError,
    apiLoading, canSend, validFilesCount, totalQueueProgress,
    handleClose, handleSendFile, handleSendAllFiles, handleFileChange,
    handleExternalFile, handleExternalFiles, removeFromQueue, retryQueueFile,
  };
}
