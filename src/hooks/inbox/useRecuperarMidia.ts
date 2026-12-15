import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';

/**
 * Recuperação sob demanda de UMA mídia cuja URL do CDN do WhatsApp venceu.
 *
 * A edge `recover-message-media` já existia e nunca tinha chamador: o webhook só
 * troca a URL do CDN pela do bucket quando `persistIncomingMedia` dá certo, e
 * quando falha a mensagem fica com a URL efêmera (horas de validade). O botão
 * "Tentar de novo" dos previews só re-resolve URL do Storage — para uma URL de
 * CDN vencida ele é um no-op, e a mídia nunca volta.
 *
 * Contrato da edge (supabase/functions/recover-message-media/index.ts):
 *   200 { status: 'ok',            media_url }  recuperou agora
 *   200 { status: 'ja_permanente', media_url }  já estava no Storage
 *   200 { status: 'indisponivel' }              não recuperável agora (limite de
 *                                              10 min, sem chave/conexão, a
 *                                              Evolution não devolveu bytes)
 *   4xx { status: 'negado' }                    sem acesso/payload inválido
 */
export type RecuperacaoMidiaStatus = 'ok' | 'ja_permanente' | 'indisponivel' | 'negado' | 'erro';

export interface RecuperacaoMidiaResultado {
  status: RecuperacaoMidiaStatus;
  /** URL permanente do Storage; só vem em 'ok' e 'ja_permanente'. */
  mediaUrl?: string;
}

interface CorpoRecuperacao {
  status?: unknown;
  media_url?: unknown;
}

const STATUS_DO_CONTRATO: readonly string[] = ['ok', 'ja_permanente', 'indisponivel', 'negado'];

/** Status HTTP da falha do invoke (FunctionsHttpError carrega a Response em `context`). */
function statusHttpDaFalha(causa: unknown): number | undefined {
  const contexto = (causa as { context?: { status?: unknown } } | null)?.context;
  return typeof contexto?.status === 'number' ? contexto.status : undefined;
}

/** Aviso na tela — uma redação só, usada pelos três previews (imagem, vídeo, documento). */
function avisar(status: RecuperacaoMidiaStatus) {
  if (status === 'ok') {
    toast.success('Mídia recuperada.');
    return;
  }
  if (status === 'ja_permanente') {
    toast.success('A mídia já estava salva — recarregando.');
    return;
  }
  if (status === 'indisponivel') {
    toast.error('Não foi possível recuperar a mídia agora.', {
      description: 'O WhatsApp não devolveu o arquivo. Tente de novo em 10 minutos.',
    });
    return;
  }
  if (status === 'negado') {
    toast.error('Sem permissão para recuperar esta mídia.');
    return;
  }
  toast.error('Falha ao falar com o servidor.', { description: 'Tente de novo em instantes.' });
}

/**
 * `recuperar()` devolve SEMPRE um resultado (nunca lança) e já avisa na tela.
 * Quem chama só precisa olhar `mediaUrl`: presente = troque a fonte da mídia.
 */
export function useRecuperarMidia(messageId?: string) {
  const [recuperando, setRecuperando] = useState(false);

  const recuperar = useCallback(async (): Promise<RecuperacaoMidiaResultado> => {
    // Sem id não há o que pedir: a edge exige `message_id` e devolveria `negado`.
    if (!messageId) return { status: 'negado' };

    setRecuperando(true);
    try {
      const { data, error } = await supabase.functions.invoke<CorpoRecuperacao>(
        'recover-message-media',
        { body: { message_id: messageId } },
      );

      if (error) {
        const http = statusHttpDaFalha(error);
        // 4xx é a negação do contrato (sem acesso, apagada, tipo recusado);
        // qualquer outra coisa é falha de infraestrutura.
        const status: RecuperacaoMidiaStatus =
          http !== undefined && http >= 400 && http < 500 ? 'negado' : 'erro';
        log.warn('Recuperacao de midia recusada', { http, status });
        avisar(status);
        return { status };
      }

      const bruto = typeof data?.status === 'string' ? data.status : '';
      const status = (STATUS_DO_CONTRATO.includes(bruto) ? bruto : 'erro') as RecuperacaoMidiaStatus;
      const mediaUrl =
        typeof data?.media_url === 'string' && data.media_url.length > 0 ? data.media_url : undefined;
      avisar(status);
      return { status, mediaUrl };
    } catch (causa) {
      log.error('Falha ao recuperar midia', causa);
      avisar('erro');
      return { status: 'erro' };
    } finally {
      setRecuperando(false);
    }
  }, [messageId]);

  return { recuperar, recuperando };
}
