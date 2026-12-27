import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useConnectionsRealtime, type ConnectionsChange } from '@/hooks/inbox/useConnectionsRealtime';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { WifiOff, RefreshCw, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useConnectionAlertPreferences } from '@/hooks/system/useConnectionAlertPreferences';
import { useWhatsAppMaintenanceWindow } from '@/hooks/integrations/useWhatsAppMaintenanceWindow';
import { conexoesAoAbrir } from '@/lib/conexoesAoAbrir';
import { APP_TIMEZONE } from '@/lib/localDay';

interface DisconnectedInstance {
  id: string;
  instance_id: string;
  phone_number: string | null;
  status: string;
}

export function EvolutionDisconnectBanner() {
  const [disconnected, setDisconnected] = useState<DisconnectedInstance[]>([]);
  const [dismissed, setDismissed] = useState(false);
  const [reconnecting, setReconnecting] = useState<string | null>(null);
  const reduceMotion = useReducedMotion() ?? false;
  // PD-38: o aviso de conexao caida respeita a preferencia do usuario. O TIPO
  // `alert_on_disconnected` e o interruptor mestre (os canais push/e-mail so escolhem
  // por onde o aviso sai). A faixa espera essa leitura; se ela falhar, vale o padrao
  // LIGADO, igual a coluna no banco — um aviso real nao some por causa de um erro.
  // Sem conexao caida nao ha faixa a esconder: a preferencia so e lida quando ha.
  const { preferences, isLoading: lendoPreferencia } = useConnectionAlertPreferences(disconnected.length > 0);
  // SL-017: a janela de manutenção (proteção contra bloqueio da Meta) aparece
  // ANTES do clique. Só consulta a edge quando a faixa está visível.
  const janela = useWhatsAppMaintenanceWindow(
    disconnected.length > 0 && !dismissed && preferences.alert_on_disconnected,
  );

  const fetchStatus = async (aoAbrir = false) => {
    const lidas = aoAbrir ? await conexoesAoAbrir((conexao) => conexao.status === 'disconnected') : null;
    const { data, error } = lidas ? { data: lidas, error: null } : await supabase
      .from('whatsapp_connections')
      .select('id, instance_id, phone_number, status')
      .eq('status', 'disconnected');
    if (error) return;
    if (data && data.length > 0) {
      setDisconnected(data as DisconnectedInstance[]);
      setDismissed(false); // Re-show if new disconnections
    } else {
      setDisconnected([]);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount padrão do banner, sem estado derivado de props para sincronizar.
    void fetchStatus(true);
  }, []);

  // Real-time das mudanças de status. Antes o canal tinha nome FIXO
  // ('disconnect-banner') e, como o gerente de conexões abria o mesmo tipo de
  // canal, as duas telas brigavam pela assinatura; agora o tópico é único por
  // montagem e o cleanup fecha o canal.
  //
  // Filtro por conexão ANTES do refetch: a faixa só exibe `status =
  // 'disconnected'`, então INSERT/UPDATE de outra situação (ex.: 'connected',
  // 'connecting', QR renovado) não disparam `fetchStatus` — sem tempestade de
  // refetch a cada evento da tabela. UPDATE que ENTRA ou SAI de 'disconnected'
  // refaz a leitura; DELETE só refaz quando era uma das conexões exibidas.
  const desconectadasRef = useRef<DisconnectedInstance[]>([]);
  useEffect(() => { desconectadasRef.current = disconnected; }, [disconnected]);
  useConnectionsRealtime({
    // Sem o aviso "conectado": a faixa só precisa do refetch filtrado; o dono
    // do aviso é o gerente de conexões (duas montagens anunciavam em dobro).
    announce: false,
    onChange: (payload: ConnectionsChange) => {
      if (payload.eventType === 'INSERT') {
        if ((payload.new as { status?: string } | null)?.status !== 'disconnected') return;
      } else if (payload.eventType === 'UPDATE') {
        const antes = (payload.old as { status?: string } | null)?.status;
        const agora = (payload.new as { status?: string } | null)?.status;
        if (agora !== 'disconnected' && antes !== 'disconnected') return;
      } else {
        const idRemovido = (payload.old as { id?: string } | null)?.id;
        if (idRemovido && !desconectadasRef.current.some((d) => d.id === idRemovido)) return;
      }
      void fetchStatus();
    },
  });

  const handleReconnect = async (conn: DisconnectedInstance) => {
    setReconnecting(conn.instance_id);
    try {
      const { data, error } = await supabase.functions.invoke('evolution-api/instance/connect', {
        method: 'POST',
        body: { instanceName: conn.instance_id },
      });
      if (error) throw error;
      // R2-API-042: a Edge Function responde HTTP 200 também nas falhas LÓGICAS — o erro vem no
      // CORPO (`{ error: true, message }`), não no campo `error` do invoke. Olhando só o
      // transporte, o banner anunciava "Reconectando..." como se a solicitação tivesse sido aceita.
      // O motivo tem de chegar ao operador: é a edge que sabe da janela de manutenção
      // (`global_settings.whatsapp_maintenance_until` — o front não a lê, o SELECT dessa tabela é
      // admin/supervisor) e põe o bloqueio da Meta na mensagem. Com o texto genérico, um bloqueio
      // virava "Erro ao reconectar" e o operador insistia no login em loop, que é justamente o que
      // estende o bloqueio (docs/runbooks/bloqueio-meta.md).
      if (data?.error) {
        toast.error(
          typeof data.error === 'string' ? data.error : data.message ?? `Erro ao reconectar ${conn.instance_id}`,
        );
        return;
      }
      toast.success(`Reconectando ${conn.instance_id}... Escaneie o QR Code na tela de conexões.`);
    } catch {
      toast.error(`Erro ao reconectar ${conn.instance_id}`);
    } finally {
      setReconnecting(null);
    }
  };

  // PD-38: tipo desligado, a faixa nao aparece — independentemente do canal.
  if (disconnected.length === 0 || dismissed || lendoPreferencia || !preferences.alert_on_disconnected) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: reduceMotion ? 0 : 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: reduceMotion ? 0 : 16 }}
        // SL-076: era `fixed top-0 left-0 right-0 z-[90]` — faixa de largura total no topo do
        // viewport que cobria 44 dos 53px (83%) da barra de abas do inbox e engolia os cliques de
        // SalesView/Journey (`subtree intercepts pointer events` em 19 tentativas, medido em
        // 02/10). Os avisos globais do shell já vivem no rodapé (MfaAdminNudge z-[80], ConnectionToast
        // z-50): esta faixa passa a seguir o mesmo lugar — acima do compositor e abaixo dos outros
        // avisos — e não intercepta ponteiro nenhum fora do próprio aviso (`pointer-events-none`
        // no wrapper, `pointer-events-auto` só no cartão).
        // Faixa de status do app: sem papel de landmark, o axe acusa todo o texto do aviso como
        // "conteúdo fora de landmark" em todas as telas. `region` + rótulo resolve a estrutura e
        // `aria-live` faz o aviso ser anunciado quando aparece.
        role="region"
        aria-label="Status das conexões do WhatsApp"
        aria-live="polite"
        className="pointer-events-none fixed bottom-24 left-0 right-0 z-[90] mx-auto w-[min(28rem,calc(100%-2rem))]"
      >
        {/* E100-2 · contraste medido no navegador: branco sobre `bg-destructive` do tema padrao
            (hsl(0 84% 60%) = RGB 239,67,67) da 3.78:1 — abaixo dos 4.5:1 exigidos para texto normal
            (WCAG AA). `bg-red-700` da 6.47:1 e nao depende do tema. Ver e2e/inbox-contraste.spec.ts. */}
        <div className="pointer-events-auto flex items-center gap-3 rounded-lg bg-red-700 px-4 py-2.5 text-white shadow-lg">
          <WifiOff className="w-5 h-5 shrink-0 motion-safe:animate-pulse" aria-hidden="true" />
          <div className="min-w-0 flex-1 text-sm">
            <span className="font-semibold">
              {disconnected.length === 1
                ? `⚠️ Conexão "${disconnected[0].instance_id}" está desconectada!`
                : `⚠️ ${disconnected.length} conexões estão desconectadas!`}
            </span>{' '}
            {janela.active && janela.until ? (
              <span className="text-xs" id="evolution-banner-janela" data-testid="evolution-banner-janela">
                WhatsApp em pausa de proteção contra bloqueio da Meta até{' '}
                {new Date(janela.until).toLocaleString('pt-BR', {
                  timeZone: APP_TIMEZONE, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
                })}{' '}
                — não tente reconectar.
              </span>
            ) : (
              <span className="text-xs">Mensagens não serão enviadas/recebidas.</span>
            )}
          </div>
          {disconnected.length === 1 && (
            <button
              onClick={() => handleReconnect(disconnected[0])}
              disabled={reconnecting === disconnected[0].instance_id || janela.active}
              aria-describedby={janela.active ? 'evolution-banner-janela' : undefined}
              className="shrink-0 px-3 py-1 bg-white text-red-800 hover:bg-red-100 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={cn('w-3 h-3', reconnecting === disconnected[0].instance_id && 'animate-spin')} />
              Reconectar
            </button>
          )}
          <button
            onClick={() => setDismissed(true)}
            className="shrink-0 p-1 rounded hover:bg-white/20 transition-colors"
            aria-label="Fechar alerta"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
