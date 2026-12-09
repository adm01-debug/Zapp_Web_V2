import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseHelpers';

/**
 * Prazos de retenção (em dias) que `lgpd_purge_por_prazo()` consulta em
 * `talkx_settings`. `null` = chave ausente ou valor que não é número finito.
 * Só leitura: a RLS `authenticated_read_talkx_settings` já libera o SELECT.
 */
export interface RetencaoLgpd {
  diasContatos: number | null;
  diasMensagens: number | null;
}

export const CHAVE_RETENCAO_LGPD = ['admin-retencao-lgpd'] as const;

// O valor é jsonb: pode chegar como número (36500) ou texto ("36500").
function diasOuNulo(valor: unknown): number | null {
  const numero = typeof valor === 'string' && valor.trim() !== '' ? Number(valor) : valor;
  return typeof numero === 'number' && Number.isFinite(numero) ? numero : null;
}

// O erro cru (com nome de tabela/policy) nunca vai para a tela.
const MENSAGEM_ERRO = 'Não foi possível consultar a retenção de dados. Tente novamente.';

export function useRetencaoLgpd() {
  const { data, error, isLoading } = useQuery({
    queryKey: CHAVE_RETENCAO_LGPD,
    queryFn: async (): Promise<RetencaoLgpd> => {
      const { data: linhas, error: erroConsulta } = await supabase
        .from('talkx_settings')
        .select('key, value')
        .in('key', ['retention_days_contacts', 'retention_days_messages']);
      if (erroConsulta) throw erroConsulta;

      const porChave = new Map((linhas ?? []).map((linha) => [linha.key, linha.value]));
      const valorDe = (chave: string) => porChave.get(chave);
      return {
        diasContatos: diasOuNulo(valorDe('retention_days_contacts')),
        diasMensagens: diasOuNulo(valorDe('retention_days_messages')),
      };
    },
    staleTime: 30_000,
  });

  return {
    retencao: data ?? null,
    carregando: isLoading,
    erro: error ? MENSAGEM_ERRO : null,
  };
}
