// useTalkXReportEmail.ts — manda o relatório da campanha por e-mail.
//
// A edge `talkx-report` (E81 / R2-API-038) monta o HTML do relatório com contagens
// exatas por status e o envia pelo Resend para quem criou a campanha. Ela estava
// implantada e sem NENHUM chamador no front: `grep -rn "talkx-report" src/` só
// achava `id` de gradiente de gráfico e `queryKey`. Sem botão, o único jeito de
// receber o relatório por e-mail era um POST manual na função.
//
// A edge recusa quem não criou a campanha (403 `forbidden`, conferindo
// `profiles.user_id` do `created_by` contra o JWT). O botão fica visível para
// todos e esse 403 vira uma frase que explica o motivo: o front não tem o id do
// perfil nesta tela (o `TalkXView` não carrega o usuário logado) e duplicar a
// checagem de dono no cliente custaria uma consulta a mais por abertura.

import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabaseHelpers';
import { log } from '@/lib/logger';

/** Motivos que a edge devolve em `{ ok: false, reason }` (ver `supabase/functions/talkx-report/index.ts`). */
export type TalkXReportEmailReason =
  | 'unauthorized'
  | 'missing_campaignId'
  | 'campaign_not_found'
  | 'forbidden'
  | 'no_recipient_email'
  | 'recipients_query_failed'
  | 'recipients_count_failed'
  | 'resend_not_configured'
  | 'resend_error';

const MENSAGENS: Record<TalkXReportEmailReason, string> = {
  unauthorized: 'Sua sessão expirou. Entre de novo para enviar o relatório.',
  missing_campaignId: 'Campanha não identificada. Recarregue a tela e tente de novo.',
  campaign_not_found: 'Esta campanha não existe mais.',
  forbidden: 'Só quem criou a campanha pode receber o relatório dela por e-mail.',
  no_recipient_email: 'O criador da campanha está sem e-mail cadastrado. Cadastre em Configurações e tente de novo.',
  recipients_query_failed: 'Não foi possível ler os destinatários agora. Tente de novo em alguns minutos.',
  recipients_count_failed: 'Não foi possível contar os destinatários agora. Tente de novo em alguns minutos.',
  resend_not_configured: 'O envio de e-mail não está configurado no servidor. Fale com o administrador.',
  resend_error: 'O provedor de e-mail recusou o envio. Tente de novo em alguns minutos.',
};

const GENERICA = 'Não foi possível enviar o relatório. Tente de novo em alguns minutos.';

/**
 * Mensagem em PT-BR do erro de `functions.invoke`. O `FunctionsHttpError` do
 * supabase-js guarda o corpo da resposta em `context` (um `Response`): sem lê-lo,
 * o operador só veria "Edge Function returned a non-2xx status code" e não saberia
 * se o problema é o e-mail do perfil, a permissão ou o provedor.
 */
async function motivoDoErro(error: unknown): Promise<string> {
  const context = (error as { context?: unknown } | null)?.context;
  const corpo = context as { json?: () => Promise<unknown> } | null;
  if (corpo && typeof corpo.json === 'function') {
    try {
      const dados = (await corpo.json()) as { reason?: unknown } | null;
      const motivo = typeof dados?.reason === 'string' ? dados.reason : null;
      // `recipients_count_failed:<status>:<detalhe>` vem com sufixo; só o prefixo importa.
      const chave = motivo?.split(':')[0] as TalkXReportEmailReason | undefined;
      if (chave && chave in MENSAGENS) return MENSAGENS[chave];
    } catch {
      // corpo vazio ou não-JSON: cai na mensagem genérica
    }
  }
  return GENERICA;
}

/**
 * Dispara `talkx-report` para uma campanha. Avisa por toast e devolve `true`
 * quando a edge respondeu 200 — o componente só usa o retorno para saber se
 * precisa recarregar nada.
 */
export function useTalkXReportEmail() {
  const [isSending, setIsSending] = useState(false);

  const enviar = useCallback(async (campaignId: string): Promise<boolean> => {
    if (!campaignId) {
      toast.error(MENSAGENS.missing_campaignId);
      return false;
    }
    setIsSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('talkx-report', {
        body: { campaignId },
      });
      if (error) {
        log.error('[TALKX] falha ao enviar relatório por e-mail', error);
        toast.error(await motivoDoErro(error));
        return false;
      }
      const corpo = data as { ok?: boolean; to?: string; reason?: unknown } | null;
      if (!corpo?.ok) {
        const motivo = typeof corpo?.reason === 'string' ? corpo.reason.split(':')[0] : null;
        const chave = motivo as TalkXReportEmailReason | null;
        toast.error(chave && chave in MENSAGENS ? MENSAGENS[chave] : GENERICA);
        return false;
      }
      toast.success(
        typeof corpo.to === 'string' && corpo.to
          ? `Relatório enviado para ${corpo.to}.`
          : 'Relatório enviado por e-mail.',
      );
      return true;
    } catch (erro) {
      log.error('[TALKX] falha de rede ao enviar relatório por e-mail', erro);
      toast.error(GENERICA);
      return false;
    } finally {
      setIsSending(false);
    }
  }, []);

  return { enviar, isSending };
}
