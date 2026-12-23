/**
 * IA-151 — Briefing comercial extraído da conversa.
 *
 * Chama `ai-briefing-comercial` com o histórico da conversa para extrair finalidade,
 * público, quantidade e orçamento citados pelo cliente — sem inventar o que não foi dito.
 */
import { useState, useCallback } from 'react';
import { invokeEdge } from '@/lib/invokeEdge';

export interface BriefingComercialResult {
  finalidade: string;
  publico: string;
  quantidade: string;
  orcamento: string;
  isLoading: boolean;
  error: string | null;
}

export function useBriefingComercial(): BriefingComercialResult & {
  gerar: (params: { messages: Array<{ content: string; sender: string; created_at?: string }> }) => Promise<void>;
} {
  const [finalidade, setFinalidade] = useState('');
  const [publico, setPublico] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [orcamento, setOrcamento] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const gerar = useCallback(async (params: {
    messages: Array<{ content: string; sender: string; created_at?: string }>;
  }) => {
    if (!params.messages.length) return;
    setIsLoading(true);
    setError(null);
    try {
      const { data, error: invokeError } = await invokeEdge<{
        finalidade: string;
        publico: string;
        quantidade: string;
        orcamento: string;
      }>('ai-briefing-comercial', { body: params });
      if (invokeError || !data) {
        setError(invokeError?.message ?? 'Erro ao gerar briefing');
      } else {
        setFinalidade(data.finalidade ?? '');
        setPublico(data.publico ?? '');
        setQuantidade(data.quantidade ?? '');
        setOrcamento(data.orcamento ?? '');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  return { finalidade, publico, quantidade, orcamento, isLoading, error, gerar };
}
