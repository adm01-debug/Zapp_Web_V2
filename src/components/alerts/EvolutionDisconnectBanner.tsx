import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { motion, AnimatePresence } from 'framer-motion';
import { WifiOff, RefreshCw, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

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

  const fetchStatus = async () => {
    const { data } = await supabase
      .from('whatsapp_connections')
      .select('id, instance_id, phone_number, status')
      .eq('status', 'disconnected');
    if (data && data.length > 0) {
      setDisconnected(data as DisconnectedInstance[]);
      setDismissed(false); // Re-show if new disconnections
    } else {
      setDisconnected([]);
    }
  };

  useEffect(() => {
    void fetchStatus();

    // Real-time updates on connection status changes
    const channel = supabase
      .channel('disconnect-banner')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'whatsapp_connections' },
        () => { void fetchStatus(); }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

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

  if (disconnected.length === 0 || dismissed) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -40 }}
        // Faixa de status do app: sem papel de landmark, o axe acusa todo o texto do aviso como
        // "conteúdo fora de landmark" em todas as telas. `region` + rótulo resolve a estrutura e
        // `aria-live` faz o aviso ser anunciado quando aparece.
        role="region"
        aria-label="Status das conexões do WhatsApp"
        aria-live="polite"
        // E100-2 · contraste medido no navegador: branco sobre `bg-destructive` do tema padrao
        // (hsl(0 84% 60%) = RGB 239,67,67) da 3.78:1 — abaixo dos 4.5:1 exigidos para texto normal
        // (WCAG AA). `bg-red-700` da 6.47:1 e nao depende do tema. Ver e2e/inbox-contraste.spec.ts.
        className="fixed top-0 left-0 right-0 z-[90] bg-red-700 text-white shadow-lg"
      >
        <div className="flex items-center justify-center gap-3 py-2.5 px-4 max-w-screen-xl mx-auto">
          <WifiOff className="w-5 h-5 shrink-0 animate-pulse" />
          <span className="text-sm font-semibold">
            {disconnected.length === 1
              ? `⚠️ Conexão "${disconnected[0].instance_id}" está desconectada!`
              : `⚠️ ${disconnected.length} conexões estão desconectadas!`}
          </span>
          <span className="text-xs hidden sm:inline">
            Mensagens não serão enviadas/recebidas.
          </span>
          {disconnected.length === 1 && (
            <button
              onClick={() => handleReconnect(disconnected[0])}
              disabled={reconnecting === disconnected[0].instance_id}
              className="ml-2 px-3 py-1 bg-white text-red-800 hover:bg-red-100 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={cn('w-3 h-3', reconnecting && 'animate-spin')} />
              Reconectar
            </button>
          )}
          <button
            onClick={() => setDismissed(true)}
            className="ml-auto p-1 rounded hover:bg-white/20 transition-colors shrink-0"
            aria-label="Fechar alerta"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
