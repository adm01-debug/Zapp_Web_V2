import { useState, useRef, useCallback } from 'react';
import { log } from '@/lib/logger';
import { supabase } from '@/integrations/supabase/client';
import { daFicha } from '@/lib/fichaDaConversa';
import { normalizeMediaUrl } from '@/utils/normalizeMediaUrl';
import { toast } from '@/hooks/ui/use-toast';
import { sendOutboundMessage } from '@/services/outbound-message.service';
import {
  isTestFixtureConnection,
  withoutTestFixtureConnections,
  WHATSAPP_DISCONNECTED_DESCRIPTION,
  WHATSAPP_DISCONNECTED_TITLE,
} from '@/lib/whatsapp/sendConnection';

/** Motivo único da recusa quando a conexão WhatsApp não resolve: mesmo texto no toast e na rejeição. */
const CONEXAO_WHATSAPP_INDISPONIVEL = 'Conexão WhatsApp não disponível.';

/**
 * Encapsulates WhatsApp instance resolution and media-message sending
 * (stickers, custom emojis, audio memes) to keep ChatPanel lean.
 */
export function useChatMediaSending(contactId: string, contactPhone: string | undefined) {
  const [instanceName, setInstanceName] = useState('');
  const [whatsappConnectionId, setWhatsappConnectionId] = useState<string | null>(null);
  const resolvedRef = useRef(false);
  // P0-1: a conexão do contato existe mas caiu — o envio NÃO troca de número.
  const contactConnectionDownRef = useRef(false);

  const resolveInstance = useCallback(async (aoAbrir = false): Promise<string> => {
    if (instanceName) return instanceName;

    try {
      // Ao abrir a conversa a ficha basta; quem vai ENVIAR sempre confere no banco.
      const ficha = aoAbrir
        ? await daFicha(contactId, ['contacts', 'whatsapp_connections'], ['resolve-instance', contactId], (f) => (f.conexao === undefined ? undefined : f))
        : null;
      const { data: contact, error: contactError } = ficha
        ? { data: { whatsapp_connection_id: ficha.valor.whatsapp_connection_id }, error: null }
        : await supabase
          .from('contacts')
          .select('whatsapp_connection_id')
          .eq('id', contactId)
          .maybeSingle();

      if (contactError) throw contactError;

      contactConnectionDownRef.current = false;
      if (contact?.whatsapp_connection_id) {
        setWhatsappConnectionId(contact.whatsapp_connection_id);
        const { data: conn, error: connError } = ficha
          ? { data: ficha.valor.conexao ?? null, error: null }
          : await supabase
            .from('whatsapp_connections')
            .select('instance_id, status, name')
            .eq('id', contact.whatsapp_connection_id)
            .maybeSingle();
        // Falha de leitura não é "sem conexão": seguir adiante mandaria por outro número.
        if (connError) throw connError;
        if (conn) {
          // Conexão do contato fora do ar (ou a de teste do E2E): avisa "WhatsApp
          // desconectado" em vez de mandar por outro número sem ninguém saber.
          if (conn.status === 'connected' && conn.instance_id && !isTestFixtureConnection(conn)) {
            setInstanceName(conn.instance_id);
            return conn.instance_id;
          }
          contactConnectionDownRef.current = true;
          return '';
        }
      }

      // Contato sem conexão própria (legado): a conexão viva mais recente, nunca a
      // de teste do E2E — mesma regra do banco (resolve_outbound_whatsapp_connection).
      const { data: fallbackConns, error: fallbackError } = await supabase
        .from('whatsapp_connections')
        .select('instance_id, name')
        .eq('status', 'connected')
        .order('updated_at', { ascending: false })
        .limit(10);
      if (fallbackError) throw fallbackError;

      const fallbackConn = withoutTestFixtureConnections(fallbackConns).find((c) => c.instance_id);
      if (fallbackConn?.instance_id) {
        setInstanceName(fallbackConn.instance_id);
        return fallbackConn.instance_id;
      }
    } catch (err) {
      // Propaga: engolir aqui devolvia '' (a mesma resposta de "sem conexao") e o
      // chamador tratava falha de rede como ausencia de instancia.
      log.error('Failed to resolve WhatsApp instance:', err);
      throw err;
    }
    return '';
  }, [contactId, instanceName]);

  const initResolve = useCallback(async () => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    try {
      await resolveInstance(true);
    } catch (err) {
      // initResolve roda de efeito, sem quem trate a rejeicao: o erro ja esta
      // logado e o caminho interativo (ensureInstance) tenta de novo.
      log.warn('Falha ao resolver a instancia na inicializacao:', err);
    }
  }, [resolveInstance]);

  const ensureInstance = useCallback(async (): Promise<string | null> => {
    let resolved = instanceName;
    if (!resolved) {
      try {
        resolved = await resolveInstance();
      } catch (err) {
        log.warn('Instancia do WhatsApp nao resolvida:', err);
        resolved = '';
      }
    }
    if (!resolved && contactConnectionDownRef.current) {
      toast({ title: WHATSAPP_DISCONNECTED_TITLE, description: WHATSAPP_DISCONNECTED_DESCRIPTION, variant: 'destructive' });
      return null;
    }
    if (!resolved || !contactPhone) {
      toast({ title: 'Erro', description: CONEXAO_WHATSAPP_INDISPONIVEL });
      return null;
    }
    return resolved;
  }, [instanceName, resolveInstance, contactPhone]);

  const handleSendSticker = useCallback(async (stickerUrl: string, replyToId?: string | null) => {
    const inst = await ensureInstance();
    if (!inst) return;

    try {
      void inst;
      await sendOutboundMessage({
        contactId, content: '[Sticker]', messageType: 'sticker', mediaUrl: stickerUrl,
        // PK-28: a barra de resposta continua ativa durante o anexo; sem isto a
        // figurinha saía sem a citação que o texto já carregava.
        ...(replyToId ? { replyToId } : {}),
      });

      // Auto-save da figurinha: best-effort. Antes a cadeia `.then(async ...)` nao
      // tinha catch e uma falha aqui virava rejeicao nao tratada (o envio ja
      // tinha acontecido).
      void (async () => {
        try {
          const { data: existing, error } = await supabase
            .from('stickers').select('id').eq('image_url', stickerUrl).maybeSingle();
          if (error) {
            log.warn('Nao foi possivel verificar a figurinha enviada:', error);
            return;
          }
          if (existing) return;
          const { data: { user } } = await supabase.auth.getUser();
          const { error: insertError } = await supabase.from('stickers').insert({
            name: `Enviada ${new Date().toLocaleDateString('pt-BR')}`,
            image_url: stickerUrl, category: 'enviadas', is_favorite: false, use_count: 1, uploaded_by: user?.id || null,
          });
          if (insertError) log.warn('Nao foi possivel salvar a figurinha enviada:', insertError);
        } catch (err) {
          log.warn('Nao foi possivel salvar a figurinha enviada:', err);
        }
      })();

      toast({ title: 'Figurinha enviada!' });
    } catch {
      toast({ title: 'Erro ao enviar figurinha', variant: 'destructive' });
    }
  }, [ensureInstance, contactId]);

  const handleSendCustomEmoji = useCallback(async (emojiUrl: string, replyToId?: string | null) => {
    const inst = await ensureInstance();
    if (!inst) return;

    try {
      const isUrl = emojiUrl.startsWith('http');
      void inst;
      await sendOutboundMessage({
        contactId,
        content: isUrl ? '[Emoji]' : emojiUrl,
        messageType: isUrl ? 'image' : 'text',
        mediaUrl: isUrl ? emojiUrl : null,
        ...(replyToId ? { replyToId } : {}),
      });
      toast({ title: 'Emoji enviado!' });
    } catch {
      toast({ title: 'Erro ao enviar emoji', variant: 'destructive' });
    }
  }, [ensureInstance, contactId]);

  // R2-INB-058 (#350-A): o chamador do inbox (`onSendAudio` do VoiceChangerPicker/AudioMemePicker)
  // faz `await onSendAudio(...)` dentro do próprio try e só entende REJEIÇÃO. Sair em silêncio
  // quando a conexão não resolve (antes: `if (!inst) return;`) e engolir o erro do transporte
  // (antes: `catch {}`) transformava a falha em sucesso — o popover fechava e a prévia era
  // descartada sem a mensagem ter ido. Contrato: REJEITA em falha (depois do toast de erro) e
  // resolve só quando o envio confirma.
  const handleSendAudioMeme = useCallback(async (audioUrl: string, replyToId?: string | null) => {
    const inst = await ensureInstance();
    if (!inst) throw new Error(CONEXAO_WHATSAPP_INDISPONIVEL);

    try {
      const normalizedAudioUrl = normalizeMediaUrl(audioUrl);
      void inst;
      await sendOutboundMessage({
        contactId, content: '[Áudio Meme]', messageType: 'audio', mediaUrl: normalizedAudioUrl,
        ...(replyToId ? { replyToId } : {}),
      });
      toast({ title: '🔊 Áudio meme enviado!' });
    } catch (err) {
      toast({ title: 'Erro ao enviar áudio meme', variant: 'destructive' });
      throw err;
    }
  }, [ensureInstance, contactId]);

  return {
    instanceName,
    whatsappConnectionId,
    initResolve,
    resolveInstance,
    handleSendSticker,
    handleSendCustomEmoji,
    handleSendAudioMeme,
  };
}
