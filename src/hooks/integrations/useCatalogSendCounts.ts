/**
 * CT-49 — "Envios hoje / 7 dias" do rail do Catálogo, lendo a view
 * `catalog_send_stats` (CT-48, grão `dia`, janela de 30 dias).
 *
 * A view é `security_invoker`: o agente vê só os próprios envios e
 * admin/supervisor a equipe, como no resto do rail. Conta `enviados` +
 * `parciais` — `failed` não chegou ao contato (mesma regra de "Mais enviados").
 * O dia da view é `created_at::date` no fuso do banco (UTC), então "hoje"
 * também é o dia UTC.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface CatalogSendCounts {
  today: number;
  last7Days: number;
}

interface DiaRow {
  chave: string | null;
  enviados: number | null;
  parciais: number | null;
}

/** Puro e exportado para teste: soma hoje e os últimos 7 dias (hoje incluso). */
export function sumSendCounts(rows: DiaRow[], nowMs: number): CatalogSendCounts {
  const dayMs = 24 * 60 * 60 * 1000;
  const today = new Date(nowMs).toISOString().slice(0, 10);
  const since = new Date(nowMs - 6 * dayMs).toISOString().slice(0, 10);
  let todayCount = 0;
  let last7Days = 0;
  for (const r of rows) {
    if (!r.chave) continue;
    const n = Number(r.enviados ?? 0) + Number(r.parciais ?? 0);
    if (r.chave >= since && r.chave <= today) last7Days += n;
    if (r.chave === today) todayCount += n;
  }
  return { today: todayCount, last7Days };
}

export function useCatalogSendCounts() {
  return useQuery({
    // Mesmo prefixo de CATALOG_SEND_EVENTS_KEY: invalidar os envios atualiza os contadores.
    queryKey: ['catalog-send-events', 'counts'],
    queryFn: async (): Promise<CatalogSendCounts> => {
      const { data, error } = await supabase
        .from('catalog_send_stats')
        .select('chave, enviados, parciais')
        .eq('grao', 'dia');
      if (error) throw error;
      return sumSendCounts((data || []) as DiaRow[], Date.now());
    },
    staleTime: 60 * 1000,
    // O cliente global desliga refetch em foco/remontagem; contador de envios
    // precisa refletir envios de outros agentes e a virada do dia.
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: 5 * 60 * 1000,
  });
}
