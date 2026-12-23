import { useCallback, useState } from 'react';
import { toast } from 'sonner';

import { supabase } from '@/lib/supabaseHelpers';

/**
 * Chamador da edge `talkx-report` — a edge monta o relatório consolidado da campanha
 * e envia por e-mail para quem a criou. Ela existe e responde em produção desde E81,
 * mas o repositório não tinha nenhum ponto que a disparasse: ficava na lista de órfãs
 * do `ESTADO.md` (grupo E) e o botão nunca existiu na tela. Este hook é esse chamador.
 *
 * A edge recusa de propósito quando o solicitante não é o criador da campanha
 * (`forbidden`, 403) — a conferência é dela, não daqui; a UI só precisa explicar.
 */

/** Motivos que a edge devolve em `{ ok: false, reason }` (ver `supabase/functions/talkx-report/index.ts`). */
const MENSAGEM_POR_MOTIVO: Record<string, string> = {
  unauthorized: 'Sua sessão expirou. Entre de novo e tente outra vez.',
  missing_campaignId: 'Campanha não identificada. Recarregue a tela e tente de novo.',
  campaign_not_found: 'Esta campanha não existe mais.',
  forbidden: 'Só quem criou a campanha pode receber o relatório dela por e-mail.',
  no_recipient_email: 'O criador da campanha está sem e-mail cadastrado. Cadastre em Configurações e tente de novo.',
  recipients_query_failed: 'Não foi possível fechar as contagens da campanha agora. Tente de novo em alguns minutos.',
  resend_not_configured: 'O envio de e-mail não está configurado no servidor. Fale com o administrador.',
  resend_error: 'O provedor de e-mail recusou o envio. Tente de novo em alguns minutos.',
};

const ERRO_GENERICO = 'Não foi possível enviar o relatório. Tente de novo em alguns minutos.';

type CorpoDeErro = { reason?: unknown } | null;

/**
 * `functions.invoke` devolve `error` em resposta não-2xx e deixa o corpo HTTP em
 * `error.context` (Response) — sem ler esse corpo o motivo da recusa se perde e a tela
 * só saberia dizer "falhou". Mesmo padrão de `src/components/agents/inviteErrors.ts`.
 */
async function motivoDoErro(error: unknown): Promise<string | null> {
  const context = (error as { context?: { json?: () => Promise<unknown> } } | null)?.context;
  if (!context || typeof context.json !== 'function') return null;
  try {
    const corpo = (await context.json()) as CorpoDeErro;
    const reason = corpo && typeof corpo === 'object' ? corpo.reason : null;
    return typeof reason === 'string' && reason ? reason : null;
  } catch {
    // Corpo não-JSON (ex.: "Internal server error"): segue sem motivo e cai no genérico.
    return null;
  }
}

export interface UseTalkXReportEmailResult {
  /** Dispara o envio. Resolve `true` quando a edge confirmou o envio. */
  enviar: (campaignId: string) => Promise<boolean>;
  isSending: boolean;
}

export function useTalkXReportEmail(): UseTalkXReportEmailResult {
  const [isSending, setIsSending] = useState(false);

  const enviar = useCallback(async (campaignId: string): Promise<boolean> => {
    if (!campaignId) {
      toast.error(MENSAGEM_POR_MOTIVO.missing_campaignId);
      return false;
    }
    setIsSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('talkx-report', {
        body: { campaignId },
      });
      if (error) {
        const reason = await motivoDoErro(error);
        toast.error((reason && MENSAGEM_POR_MOTIVO[reason]) || ERRO_GENERICO);
        return false;
      }
      const corpo = data as { ok?: unknown; to?: unknown } | null;
      // Resposta 200 com `ok: false` não deve virar sucesso silencioso.
      if (!corpo || corpo.ok !== true) {
        const reason = corpo && typeof (corpo as { reason?: unknown }).reason === 'string'
          ? (corpo as { reason: string }).reason
          : null;
        toast.error((reason && MENSAGEM_POR_MOTIVO[reason]) || ERRO_GENERICO);
        return false;
      }
      const destino = typeof corpo.to === 'string' && corpo.to ? corpo.to : null;
      toast.success(destino ? `Relatório enviado para ${destino}.` : 'Relatório enviado por e-mail.');
      return true;
    } catch {
      // Falha de rede antes de chegar na edge.
      toast.error(ERRO_GENERICO);
      return false;
    } finally {
      setIsSending(false);
    }
  }, []);

  return { enviar, isSending };
}
