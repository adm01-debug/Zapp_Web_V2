import { useMutation, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError } from '@/lib/rlsError';

/**
 * Vozes do Multiplix (F64/F65) — a porta de entrada que faltava.
 *
 * O backend está inteiro: a edge `supabase/functions/multiplix-voices/index.ts` expõe
 * `voices.list` (só as vozes com grant vivo que alcança quem chama, por papel ou perfil) e
 * `assets.sign` (assina o áudio do bucket privado `multiplix-voice` por um TTL). A revogação
 * corta as duas pontas e ativo invalidado (F45) não é assinado. Medido em 21/12/2026:
 * **nenhuma tela chamava essa edge**, então ninguém no sistema conseguia nem ver quais vozes
 * tem permissão para usar.
 *
 * Esta camada só lê: as policies de `multiplix_voice_assets`/`multiplix_voice_grants` dão
 * apenas SELECT, porque ativo e grant são gravados pela edge com `service_role`. Cadastrar
 * voz e conceder grant continua fora da tela — está registrado em
 * `docs/pendencias/objetos-de-banco-sem-tela.md` como decisão de arquitetura.
 */

/** Uma voz que o usuário atual pode usar, como a edge devolve. */
export interface VozLiberada {
  voiceId: string;
  titular: string;
  origem: string | null;
}

/** Um áudio já gerado, como a RLS deixa o usuário ver. */
export interface AtivoDeVoz {
  id: string;
  voiceId: string;
  modelo: string | null;
  caracteres: number | null;
  duracaoMs: number | null;
  /** Ativo invalidado (F45: roteiro, voz ou parâmetro mudou) não é assinado nem reusado. */
  invalidado: boolean;
  criadoEm: string | null;
}

/** Teto de áudios lidos: a lista é histórico, não paginação. */
export const LIMITE_DE_ATIVOS = 50;

function texto(valor: unknown): string | null {
  return typeof valor === 'string' && valor.length > 0 ? valor : null;
}

function inteiro(valor: unknown): number | null {
  return typeof valor === 'number' && Number.isFinite(valor) ? valor : null;
}

/** Converte a resposta de `voices.list`, descartando o que não tem identificação. */
export function montarVozes(resposta: unknown): VozLiberada[] {
  const corpo = resposta as { voices?: unknown } | null;
  const linhas = Array.isArray(corpo?.voices) ? corpo.voices : [];
  return linhas.flatMap((linha): VozLiberada[] => {
    if (typeof linha !== 'object' || linha === null) return [];
    const registro = linha as Record<string, unknown>;
    const voiceId = texto(registro.voice_id);
    if (!voiceId) return [];
    return [{ voiceId, titular: texto(registro.titular) ?? voiceId, origem: texto(registro.origem) }];
  });
}

/** Converte as linhas de `multiplix_voice_assets`. */
export function montarAtivos(linhas: unknown): AtivoDeVoz[] {
  const registros = Array.isArray(linhas) ? linhas : [];
  return registros.flatMap((linha): AtivoDeVoz[] => {
    if (typeof linha !== 'object' || linha === null) return [];
    const registro = linha as Record<string, unknown>;
    const id = texto(registro.id);
    const voiceId = texto(registro.voice_id);
    if (!id || !voiceId) return [];
    return [{
      id,
      voiceId,
      modelo: texto(registro.modelo),
      caracteres: inteiro(registro.caracteres),
      duracaoMs: inteiro(registro.duracao_ms),
      invalidado: texto(registro.invalidated_at) !== null,
      criadoEm: texto(registro.created_at),
    }];
  });
}

/**
 * Texto legível de um erro de `functions.invoke`: a Edge responde non-2xx com `{ error }` no
 * corpo e o `FunctionsHttpError` do supabase-js esconde o corpo em `context` — sem ler, o
 * operador só veria "Edge Function returned a non-2xx status code".
 */
export async function mensagemDaEdge(error: unknown): Promise<string> {
  const context = (error as { context?: unknown } | null)?.context;
  if (context && typeof (context as Response).text === 'function') {
    try {
      const bruto = await (context as Response).text();
      const corpo = bruto ? (JSON.parse(bruto) as { error?: unknown }) : null;
      if (typeof corpo?.error === 'string') {
        // A edge distingue os dois motivos de recusa para o operador saber o que fazer.
        if (corpo.error === 'multiplix_voice_asset_invalidated') {
          return 'Este áudio foi invalidado (o roteiro ou a voz mudou) — é preciso gerar de novo.';
        }
        return corpo.error;
      }
    } catch {
      // corpo vazio ou não-JSON: cai na mensagem do próprio erro
    }
  }
  return error instanceof Error && error.message ? error.message : 'Erro desconhecido';
}

export function useMultiplixVoices() {
  const vozes = useQuery({
    queryKey: ['multiplix', 'voices-list'],
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<VozLiberada[]> => {
      const { data, error } = await supabase.functions.invoke('multiplix-voices', {
        body: { action: 'voices.list' },
      });
      if (error) throw new Error(await mensagemDaEdge(error));
      return montarVozes(data);
    },
  });

  const ativos = useQuery({
    queryKey: ['multiplix', 'voice-assets'],
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<AtivoDeVoz[]> => {
      const { data, error } = await supabase
        .from('multiplix_voice_assets')
        .select('id, voice_id, modelo, caracteres, duracao_ms, invalidated_at, created_at')
        .order('created_at', { ascending: false })
        .limit(LIMITE_DE_ATIVOS);
      if (error) throw new Error(describeAccessError(error));
      return montarAtivos(data);
    },
  });

  /** Assina o áudio por um TTL e devolve a URL para ouvir. */
  const assinar = useMutation({
    mutationFn: async (assetId: string): Promise<string> => {
      const { data, error } = await supabase.functions.invoke('multiplix-voices', {
        body: { action: 'assets.sign', params: { asset_id: assetId } },
      });
      if (error) throw new Error(await mensagemDaEdge(error));
      const url = (data as { url?: unknown } | null)?.url;
      if (typeof url !== 'string' || url.length === 0) throw new Error('A edge não devolveu o endereço do áudio.');
      return url;
    },
  });

  return {
    vozes: vozes.data ?? [],
    ativos: ativos.data ?? [],
    loading: vozes.isLoading || ativos.isLoading,
    isError: vozes.isError || ativos.isError,
    erro:
      (vozes.error instanceof Error ? vozes.error.message : null) ??
      (ativos.error instanceof Error ? ativos.error.message : null),
    refetch: async () => {
      await Promise.all([vozes.refetch(), ativos.refetch()]);
    },
    isRefetching: vozes.isRefetching || ativos.isRefetching,
    assinarAtivo: assinar.mutateAsync,
    assinando: assinar.isPending,
  };
}
