import { useEffect, useRef, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { uniqueRealtimeTopic } from '@/lib/realtimeTopic';
import { useNotificationSettings } from '../system/useNotificationSettings';
import { showBrowserNotification } from '@/utils/notificationSounds';

interface WarRoomAlert {
  id: string;
  alert_type: string;
  title: string;
  message: string;
  source: string | null;
  is_read: boolean;
  created_at: string;
  dedupe_key?: string | null;
}

// R2-MOD-074: o monitor de SLA recriava o alerta a cada republicação da página de
// alertas quando as violações passavam de 50, porque decidia pela CONTAGEM de
// alertas visíveis numa consulta de APRESENTAÇÃO (limit 50) e gravava sem chave.
// Aqui as três peças da correção: (1) a identidade do incidente é o CONJUNTO das
// conversas violadas, não a contagem da página; (2) a leitura das violações pagina,
// para o conjunto nunca ser um pedaço da tabela; (3) o INSERT leva `dedupe_key`
// (índice único parcial `ux_warroom_alerts_dedupe_key`), então refetch, realtime e
// um segundo cliente admin esbarram em 23505 e não criam linha — logo, não disparam
// som nem push. Alerta já dispensado continua ocupando a chave: o incidente
// encerrado pelo operador não volta a alertar.
// SLA-MON: a chave saiu para `@/lib/slaIncidentKey` porque o monitor do servidor
// (pg_cron → `public.sla_monitor_check()`) precisa calcular exatamente a mesma.
export { slaIncidentKey } from '@/lib/slaIncidentKey';
import { SLA_MONITOR_SOURCE, slaIncidentKey } from '@/lib/slaIncidentKey';

const SLA_BREACH_PAGE = 1000; // teto de linhas do PostgREST numa resposta

/** Linha de `conversation_sla` com a 1ª resposta violada. */
type LinhaViolada = { id: string; contact_id: string | null };

/**
 * Lê TODAS as linhas com SLA violado, página a página: uma resposta truncada no
 * teto do PostgREST viraria um conjunto parcial — e conjunto parcial não é sinal de
 * incidente novo, é uma leitura incompleta.
 *
 * Traz `contact_id` junto porque `conversation_sla` guarda uma linha por CICLO, e o
 * mesmo contato aparece em vários: contar linhas e chamar isso de "conversas" infla
 * o alerta (medido em produção: 3.453 linhas para 923 conversas, e um único contato
 * respondendo por 129 delas).
 */
async function fetchBreachedSlaRows(): Promise<LinhaViolada[]> {
  const linhas: LinhaViolada[] = [];
  for (let de = 0; ; de += SLA_BREACH_PAGE) {
    const { data, error } = await supabase
      .from('conversation_sla')
      .select('id, contact_id')
      .eq('first_response_breached', true)
      .order('id', { ascending: true })
      .range(de, de + SLA_BREACH_PAGE - 1);
    if (error) throw error;

    const pagina = (data ?? []) as LinhaViolada[];
    linhas.push(...pagina);
    if (pagina.length < SLA_BREACH_PAGE) break;
  }
  return linhas;
}

/**
 * Quantas CONVERSAS as linhas violadas representam. Linha sem `contact_id` conta
 * como conversa própria — é melhor somar de mais do que sumir com um estouro.
 */
function contarConversas(linhas: readonly LinhaViolada[]): number {
  return new Set(linhas.map((linha) => linha.contact_id ?? `linha:${linha.id}`)).size;
}

export function useWarRoomAlerts(soundEnabled?: boolean) {
  const queryClient = useQueryClient();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // Segunda batida do alerta crítico (`setTimeout`), para cancelar no desmonte.
  const segundaBatida = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { settings, isQuietHours } = useNotificationSettings();
  // Sem valor explícito do chamador, o mudo vem da preferência do usuário (`user_settings`),
  // nunca de um `true` cravado.
  const soundGate = soundEnabled ?? settings.soundEnabled;

  // Initialize alert sound
  // Fora do controle de volume de MÍDIA por definição: é ALERTA (WebAudio/HTMLMedia
  // fora do inbox) e não deve entrar no `mediaVolumeStore`. O volume dele é o volume de
  // alerta do painel (`user_settings.sound_volume`, 10-100) — não um valor fixo.
  useEffect(() => {
    audioRef.current = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgip6LbUg3WX2OgGtLPE51g3lgSkRHZXVzYFRDSWBwaV5WTFFcaGReW1haYmhkYl9eYGVpZ2VkZGRnamlnZmZnaGlpaGdnaGhpaWhoaGhpaWhoaGlpaGlpaGhpaWlpaWlpaWlpaWlpaWlpaWlpaWlpaWlpaWlpaQ==');
  }, []);

  // Volume do alerta = volume de alerta do painel (10-100 -> 0.1-1.0).
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = settings.soundVolume / 100;
  }, [settings.soundVolume]);

  const playAlertSound = useCallback(() => {
    // Alerta do War Room também respeita o mudo do painel e o horário de silêncio.
    if (soundGate && !isQuietHours() && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
    }
  }, [soundGate, isQuietHours]);

  // Fetch existing alerts (página de APRESENTAÇÃO do painel: 50 mais recentes não lidos).
  const { data: alerts = [] } = useQuery({
    queryKey: ['warroom-alerts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('warroom_alerts')
        .select('*')
        .eq('is_read', false)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data || []) as WarRoomAlert[];
    },
    refetchInterval: 30000,
  });

  // Real-time subscription for new alerts
  useEffect(() => {
    const channel = supabase
      .channel(uniqueRealtimeTopic('warroom-alerts-realtime'))
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'warroom_alerts' },
        (payload) => {
          const alert = payload.new as WarRoomAlert;
          queryClient.invalidateQueries({ queryKey: ['warroom-alerts'] });

          // Play sound
          if (alert.alert_type === 'critical') {
            // Dupla batida: `playAlertSound` reinicia o `currentTime`, então duas
            // chamadas coladas soam como UMA batida. A segunda sai 250 ms depois.
            playAlertSound();
            if (segundaBatida.current) clearTimeout(segundaBatida.current);
            segundaBatida.current = setTimeout(() => playAlertSound(), 250);
          } else {
            playAlertSound();
          }

          // Aviso de desktop pela API `Notification` direta: o push exige Service Worker
          // de aplicação (desligado em `config/service_worker.ts`) e falhava em silêncio.
          // Respeita o "Alertas do navegador" do painel e o horário de silêncio.
          if (settings.browserNotifications && !isQuietHours()) {
            showBrowserNotification(`⚠️ ${alert.title}`, alert.message, {
              tag: `warroom-${alert.id}`,
              requireInteraction: alert.alert_type === 'critical',
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient, playAlertSound, settings.browserNotifications, isQuietHours]);

  // A segunda batida tem vida própria: este efeito (realtime) se refaz a cada mudança
  // de identidade de `playAlertSound`, e limpar o timer no cleanup
  // dele engolia a segunda batida no meio do caminho.
  useEffect(() => () => {
    if (segundaBatida.current) { clearTimeout(segundaBatida.current); segundaBatida.current = null; }
  }, []);

  // Dismiss alert. Devolve o erro do banco: engolir aqui fazia a tela mostrar o
  // alerta como dispensado quando o UPDATE tinha falhado (RLS/rede).
  const dismissAlert = async (alertId: string): Promise<{ error: { message?: string } | null }> => {
    const { error } = await supabase.from('warroom_alerts').update({ is_read: true }).eq('id', alertId);
    if (error) return { error };
    queryClient.invalidateQueries({ queryKey: ['warroom-alerts'] });
    return { error: null };
  };

  // SLA breach monitor — checa a cada 60 s e cria no máximo UM alerta por incidente.
  // Não depende da página de alertas: era essa dependência que rearmava a checagem a
  // cada republicação da página (realtime/refetch) e recriava o alerta das mesmas
  // violações. Depender da página também deixava a decisão nas mãos de um recorte de 50.
  useEffect(() => {
    let encerrado = false;

    const checkSLABreaches = async () => {
      let linhasVioladas: LinhaViolada[];
      try {
        linhasVioladas = await fetchBreachedSlaRows();
      } catch (error) {
        // Leitura que falha NÃO é sinal de violação nova: o ciclo é abandonado (nada é
        // gravado a partir de dado parcial) e o próximo intervalo tenta de novo.
        console.error('[useWarRoomAlerts] falha ao ler as violações de SLA', error);
        return;
      }
      if (encerrado || linhasVioladas.length === 0) return;

      // A chave do incidente continua sendo o conjunto de IDS DE LINHA: o formato
      // bate byte a byte com `public.sla_monitor_check()` (contrato conferido em
      // `src/lib/__tests__/slaIncidentKey.contract.test.ts`). Só o texto muda.
      const dedupeKey = slaIncidentKey(linhasVioladas.map((linha) => linha.id));
      const conversas = contarConversas(linhasVioladas);
      // Evita usar uma violação de unicidade como fluxo normal. Além de poupar o
      // POST, isto não produz um 409 no navegador quando o alerta já existe
      // (inclusive se foi dispensado). A constraint continua sendo a trava final
      // contra a corrida entre dois clientes.
      const { data: existing, error: lookupError } = await supabase
        .from('warroom_alerts')
        .select('id')
        .eq('dedupe_key', dedupeKey)
        .limit(1);
      if (lookupError) {
        console.error('[useWarRoomAlerts] falha ao verificar alerta de SLA existente', lookupError);
        return;
      }
      if (encerrado || (existing?.length ?? 0) > 0) return;

      const { error } = await supabase.from('warroom_alerts').insert({
        alert_type: 'critical',
        title: `${conversas} SLA(s) Violado(s)`,
        message: `Existem ${conversas} conversas com SLA violado que precisam de atenção imediata.`,
        source: SLA_MONITOR_SOURCE,
        dedupe_key: dedupeKey,
      });
      // 23505 = o incidente já tem alerta (inclusive dispensado): é o resultado
      // esperado da idempotência, não uma falha. Qualquer outro erro é registrado —
      // não é engolido — e como nenhuma linha entrou, o próximo ciclo tenta de novo.
      if (error && error.code !== '23505') {
        console.error('[useWarRoomAlerts] falha ao gravar o alerta de SLA', error);
      }
    };

    void checkSLABreaches();
    const interval = setInterval(() => { void checkSLABreaches(); }, 60000);
    return () => { encerrado = true; clearInterval(interval); };
  }, []);

  return { alerts, dismissAlert };
}
