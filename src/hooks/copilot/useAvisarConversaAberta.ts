import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getLogger } from '@/lib/logger';

const log = getLogger('CopilotoConversaAberta');

/** Dia em São Paulo (AAAA-MM-DD): o mesmo recorte que o banco usa. */
export function diaEmSaoPaulo(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);
}

/**
 * Avisa o banco que uma pessoa abriu a conversa. Sem esse aviso no dia, mensagem nova não gera
 * análise de IA: a análise tem dono, e é quem abriu. Um aviso por conversa e por dia; a tela que
 * vira a noite aberta avisa de novo na primeira mensagem do dia seguinte. Falha não atrapalha o
 * atendimento: só o painel do copiloto deixa de se atualizar.
 */
export function useAvisarConversaAberta(contactId: string, ativo: boolean, lastContactMessageId?: string): void {
  const avisado = useRef<string | null>(null);

  useEffect(() => {
    if (!ativo || !contactId || document.visibilityState === 'hidden') return;
    const chave = `${contactId}:${diaEmSaoPaulo()}`;
    if (avisado.current === chave) return;
    avisado.current = chave;
    void (async () => {
      try {
        // RPC ainda fora do types.ts: entra pelo types-sync depois da migration.
        const { error } = await (supabase.rpc as unknown as (
          nome: string, args: { p_contact_id: string },
        ) => PromiseLike<{ error: { message: string } | null }>)('copilot_conversa_aberta', { p_contact_id: contactId });
        if (error) throw new Error(error.message);
      } catch (erro) {
        avisado.current = null;
        log.warn('Abertura da conversa não registrada para o copiloto', erro instanceof Error ? erro.message : String(erro));
      }
    })();
  }, [contactId, ativo, lastContactMessageId]);
}
