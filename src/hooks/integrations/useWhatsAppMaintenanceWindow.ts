import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';

export interface WhatsAppMaintenanceWindow {
  /** Fim da janela em ISO, ou null quando não há janela válida. */
  until: string | null;
  /** true só com janela vigente (fim no futuro, pelo relógio deste navegador). */
  active: boolean;
}

const INATIVA: WhatsAppMaintenanceWindow = { until: null, active: false };

/**
 * SL-017 — janela de manutenção do WhatsApp (proteção contra bloqueio da Meta).
 *
 * O front não lê `global_settings` (SELECT só admin/supervisor): quem decide é a
 * edge `evolution-api/maintenance-status`, a mesma que bloqueia o connect. Qualquer
 * falha (transporte, corpo de erro, data inválida, exceção) vira "inativa": o
 * aviso some, mas o bloqueio de verdade continua na edge.
 *
 * `enabled` evita consultar a edge a cada minuto para quem não tem conexão caída
 * (o banner é montado em toda tela).
 */
export function useWhatsAppMaintenanceWindow(enabled: boolean): WhatsAppMaintenanceWindow {
  const { data } = useQuery({
    queryKey: ['whatsapp-maintenance-window'],
    enabled,
    staleTime: 60_000,
    refetchInterval: enabled ? 60_000 : false,
    retry: false,
    queryFn: async (): Promise<WhatsAppMaintenanceWindow> => {
      try {
        const { data: body, error } = await supabase.functions.invoke('evolution-api/maintenance-status', {
          method: 'POST',
          body: {},
        });
        if (error) {
          log.warn('maintenance-status falhou; banner sem aviso de janela', { error: String(error) });
          return INATIVA;
        }
        const until = typeof body?.until === 'string' ? body.until : null;
        // Confere também no relógio deste navegador: janela que a edge ainda dá
        // como ativa mas já passou aqui não segura o botão. O refetch de 60 s
        // libera o botão no máximo 1 min depois do fim da janela.
        const fim = until ? Date.parse(until) : Number.NaN;
        if (body?.active !== true || Number.isNaN(fim) || fim <= Date.now()) return INATIVA;
        return { until, active: true };
      } catch (err) {
        log.warn('maintenance-status indisponível; banner sem aviso de janela', { error: String(err) });
        return INATIVA;
      }
    },
  });

  if (!enabled || !data?.active || !data.until) return INATIVA;
  return data;
}
