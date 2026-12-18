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
import { supabase } from '@/integrations/supabase/client';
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
  missing_campaignId: 'Campanha não informada. Reabra o relatório e tente de novo.',
  campaign_not_found: 'Esta campanha não existe mais.',
  forbidden: 'Só quem criou a campanha pode receber o relatório por e-mail.',
  no_recipient_email: 'O perfil de quem criou a campanha está sem e-mail. Cadastre o e-mail no perfil.',
  recipients_query_failed: 'Não foi possível ler os destinatários agora. Tente de novo em instantes.',
  recipients_count_failed: 'Não foi possível contar os destinatários agora. Tente de novo em instantes.',
  resend_not_configured: 'O envio de e-mail não está configurado no servidor. Fale com o administrador.',
  resend_error: 'O provedor de e-mail recusou o envio. Tente de novo em instantes.',
};

const GENERICA = 'Não foi possível enviar o relatório por e-mail. Tente de novo.';

/**
 * Mensagem em PT-BR do erro de `functions.invoke`. O `FunctionsHttpError` do
 * supabase-js guarda o corpo da resposta em `context` (um `Response`): sem lê-lo,
 * o operador só veria "Edge Function returned a non-2xx status code" e não saberia
 * se o problema é o e-mail do perfil, a permissão ou o provedor.
 */
export async function talkxReportEmailErrorMessage(error: unknown): Promise<string> {
  const context = (error as { context?: unknown } | null)?.context;
  if (context && typeof (context as Response).text === 'function') {
    try {
      const texto = await (context as Response).text();
      const corpo = texto ? (JSON.parse(texto) as { reason?: unknown }) : null;
      const motivo = typeof corpo?.reason === 'string' ? corpo.reason : null;
      // `recipients_count_failed:<status>:<detalhe>` vem com sufixo; só o prefixo importa.
      const chave = motivo?.split(':')[0] as TalkXReportEmailReason | undefined;
      if (chave && chave in MENSAGENS) return MENSAGENS[chave];
    } catch {
      // corpo vazio ou não-JSON: cai na mensagem genérica
    }
  }
  return GENERICA;
}

export interface TalkXReportEmailResult {
  /** `true` quando a edge respondeu 200; `to` é o e-mail que recebeu. */
  ok: boolean;
  to?: string;
  /** Mensagem pronta para o operador quando `ok` é `false`. */
  message?: string;
}

/**
 * Dispara `talkx-report` para uma campanha. Devolve `{ ok, to }` no sucesso e
 * `{ ok: false, message }` no erro — quem chama decide como mostrar (toast).
 */
export function useTalkXReportEmail() {
  const [sending, setSending] = useState(false);

  const sendReport = useCallback(async (campaignId: string): Promise<TalkXReportEmailResult> => {
    if (!campaignId) return { ok: false, message: MENSAGENS.missing_campaignId };
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('talkx-report', {
        body: { campaignId },
      });
      if (error) {
        log.error('[TALKX] falha ao enviar relatório por e-mail', error);
        return { ok: false, message: await talkxReportEmailErrorMessage(error) };
      }
      const corpo = data as { ok?: boolean; to?: string } | null;
      if (!corpo?.ok) return { ok: false, message: GENERICA };
      return { ok: true, to: typeof corpo.to === 'string' ? corpo.to : undefined };
    } finally {
      setSending(false);
    }
  }, []);

  return { sendReport, sending };
}
