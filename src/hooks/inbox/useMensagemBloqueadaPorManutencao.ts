import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { APP_TIMEZONE } from '@/lib/localDay';

/**
 * E02 — trava honesta do compositor durante a janela de manutenção do WhatsApp.
 *
 * A janela (`global_settings.whatsapp_maintenance_until`) existe para proteger a
 * conexão do bloqueio da Meta: a edge `evolution-api` já recusa o connect e o
 * banner de reconexão já avisa ANTES do clique. Faltava o compositor: o agente
 * escrevia, apertava Enter, a mensagem não saía e ele não sabia por quê.
 *
 * Aqui o envio é barrado no próprio botão com o motivo e o horário do fim. O
 * rascunho continua sendo gravado (`inboxDraftSession`) — nada do que o agente
 * digitou se perde; quando a janela fecha, o refetch de 60 s libera o botão.
 *
 * Mesma fonte do banner de reconexão (`evolution-api/maintenance-status`): o
 * front não lê `global_settings` porque a RLS da tabela só libera admin/supervisor.
 * Qualquer falha vira "liberado" — o bloqueio de verdade continua na edge, e um
 * erro de transporte não pode calar o atendente.
 */
export interface MensagemBloqueada {
  /** true só dentro da janela, pelo relógio deste navegador. */
  bloqueada: boolean;
  /** Fim da janela em ISO, ou null. */
  until: string | null;
  /** Texto pronto para o aviso, com o fim no fuso do app. */
  motivo: string | null;
}

export const MENSAGEM_BLOQUEADA_POLL_MS = 60_000;

const LIBERADA: MensagemBloqueada = { bloqueada: false, until: null, motivo: null };

/** Texto do aviso: `até dd/mm/aaaa às HH:MM (horário de Brasília)`. */
export function motivoDaManutencao(until: string): string {
  const quando = new Intl.DateTimeFormat('pt-BR', {
    timeZone: APP_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(until));
  return `WhatsApp em manutenção até ${quando} (horário de Brasília) — o envio volta sozinho. Seu rascunho está salvo.`;
}

/** Decide se a resposta da edge trava o compositor (janela futura, relógio local). */
export function avaliarManutencao(
  body: { active?: boolean; until?: string | null } | null | undefined,
  agoraMs: number = Date.now(),
): MensagemBloqueada {
  const until = typeof body?.until === 'string' ? body.until : null;
  const fim = until ? Date.parse(until) : Number.NaN;
  if (body?.active !== true || !until || Number.isNaN(fim) || fim <= agoraMs) return LIBERADA;
  return { bloqueada: true, until, motivo: motivoDaManutencao(until) };
}

export function useMensagemBloqueadaPorManutencao(enabled: boolean): MensagemBloqueada {
  const [estado, setEstado] = useState<MensagemBloqueada>(LIBERADA);

  useEffect(() => {
    // Desabilitado: nada a consultar. O retorno abaixo já entrega `LIBERADA`, então
    // limpar o estado aqui só provocaria render em cascata.
    if (!enabled) return;
    let vivo = true;
    let timer: ReturnType<typeof setInterval> | null = null;

    const consultar = async () => {
      try {
        const { data, error } = await supabase.functions.invoke('evolution-api/maintenance-status', {
          method: 'POST',
          body: {},
        });
        if (!vivo) return;
        setEstado(error ? LIBERADA : avaliarManutencao(data));
      } catch {
        if (vivo) setEstado(LIBERADA);
      }
    };

    void consultar();
    timer = setInterval(() => { void consultar(); }, MENSAGEM_BLOQUEADA_POLL_MS);
    return () => {
      vivo = false;
      if (timer) clearInterval(timer);
    };
  }, [enabled]);

  return enabled ? estado : LIBERADA;
}
