/**
 * Malha de eventos — leitura e operação pelas RPCs `eventos_painel_*` / `eventos_admin_*`.
 *
 * A malha (outbox → outbox_entregas → destinos, mais o inbox de quem publica para o
 * Zapp) entrou em produção sem nenhuma tela: as tabelas têm RLS habilitada SEM policy
 * (só `service_role` lê) e as rotinas de conserto — reenfileirar, reprocessar entrada,
 * republicar o que ficou sem destino, reenviar uma janela — só tinham EXECUTE para
 * `postgres`/`service_role`. Resultado prático: fila parada, entrega morta ou evento
 * sem destino não apareciam em lugar nenhum e o conserto dependia de SQL manual.
 *
 * Quem barra é o banco: cada RPC chama `eventos_painel_guarda()`, que exige sessão e
 * `is_admin(auth.uid())` (senão 42501). O hook não acrescenta nem contorna papel.
 *
 * As RPCs são novas e ainda não estão em `integrations/supabase/types.ts` (regenerado
 * pelo `types-sync` depois do apply): a chamada passa pelo mesmo cast explícito que
 * `useTarefasAgendadas` usa, em vez de `any`.
 */
import { useCallback, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError, isAccessDeniedError } from '@/lib/rlsError';

export interface FilaDeEventos {
  destino: string;
  ativo: boolean | null;
  pendentes: number;
  com_erro: number;
  mortos: number;
  sem_destino: number;
  idade_minutos: number;
}

export interface EntregaDeEvento {
  evento_id: string;
  tipo: string | null;
  destino: string;
  status: string;
  tentativas: number;
  proxima_tentativa_em: string | null;
  reservado_em: string | null;
  entregue_em: string | null;
  ultimo_erro: string | null;
  ocorrido_em: string | null;
}

export interface EntradaDeEvento {
  evento_id: string;
  tipo: string | null;
  origem: string | null;
  ocorrido_em: string | null;
  recebido_em: string | null;
  processado_em: string | null;
}

export interface FalhaDeEvento {
  id: number;
  evento_id: string | null;
  tipo: string | null;
  origem: string | null;
  motivo: string | null;
  chave_negocio: string | null;
  versao: number | null;
  criado_em: string | null;
  republicado_em: string | null;
  tem_destino: boolean;
}

export interface SinalPodeFechar {
  id: string;
  gatilho: string | null;
  status: string | null;
  motivo: string | null;
  evento_id: string | null;
  conversa_id: string | null;
  telefone_mascarado: string | null;
  recebido_em: string | null;
  criado_em: string | null;
}

export const CHAVE_MALHA_EVENTOS = ['admin-malha-eventos'] as const;

type ChamadaRpc = (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: Error | null }>;

/** Uma porta só para as RPCs ainda ausentes do tipo gerado. */
function chamarRpc(fn: string, args?: Record<string, unknown>) {
  return (supabase.rpc as unknown as ChamadaRpc)(fn, args);
}

/**
 * `count(*)` volta como `bigint`: o driver entrega número ou texto conforme o caso.
 * O que não for número finito vira 0 — a tela soma esses valores e `NaN` apagaria o painel.
 */
export function inteiro(valor: unknown): number {
  if (typeof valor === 'number' && Number.isFinite(valor)) return Math.trunc(valor);
  if (typeof valor === 'string' && valor.trim() !== '') {
    const n = Number(valor);
    if (Number.isFinite(n)) return Math.trunc(n);
  }
  return 0;
}

function numero(valor: unknown): number {
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
  if (typeof valor === 'string' && valor.trim() !== '') {
    const n = Number(valor);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function texto(valor: unknown): string | null {
  return typeof valor === 'string' && valor.trim() !== '' ? valor : null;
}

function linhas(raw: unknown): Record<string, unknown>[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is Record<string, unknown> => item !== null && typeof item === 'object');
}

export function mapFila(raw: unknown): FilaDeEventos[] {
  return linhas(raw).flatMap((r) => {
    const destino = texto(r.destino);
    if (!destino) return [];
    return [{
      destino,
      ativo: typeof r.ativo === 'boolean' ? r.ativo : null,
      pendentes: inteiro(r.pendentes),
      com_erro: inteiro(r.com_erro),
      mortos: inteiro(r.mortos),
      sem_destino: inteiro(r.sem_destino),
      idade_minutos: numero(r.idade_minutos),
    }];
  });
}

export function mapEntregas(raw: unknown): EntregaDeEvento[] {
  return linhas(raw).flatMap((r) => {
    const eventoId = texto(r.evento_id);
    const destino = texto(r.destino);
    if (!eventoId || !destino) return [];
    return [{
      evento_id: eventoId,
      destino,
      tipo: texto(r.tipo),
      status: texto(r.status) ?? 'desconhecido',
      tentativas: inteiro(r.tentativas),
      proxima_tentativa_em: texto(r.proxima_tentativa_em),
      reservado_em: texto(r.reservado_em),
      entregue_em: texto(r.entregue_em),
      ultimo_erro: texto(r.ultimo_erro),
      ocorrido_em: texto(r.ocorrido_em),
    }];
  });
}

export function mapEntradas(raw: unknown): EntradaDeEvento[] {
  return linhas(raw).flatMap((r) => {
    const eventoId = texto(r.evento_id);
    if (!eventoId) return [];
    return [{
      evento_id: eventoId,
      tipo: texto(r.tipo),
      origem: texto(r.origem),
      ocorrido_em: texto(r.ocorrido_em),
      recebido_em: texto(r.recebido_em),
      processado_em: texto(r.processado_em),
    }];
  });
}

export function mapFalhas(raw: unknown): FalhaDeEvento[] {
  return linhas(raw).flatMap((r) => {
    const id = inteiro(r.id);
    if (id === 0) return [];
    return [{
      id,
      evento_id: texto(r.evento_id),
      tipo: texto(r.tipo),
      origem: texto(r.origem),
      motivo: texto(r.motivo),
      chave_negocio: texto(r.chave_negocio),
      versao: typeof r.versao === 'number' ? r.versao : null,
      criado_em: texto(r.criado_em),
      republicado_em: texto(r.republicado_em),
      tem_destino: r.tem_destino === true,
    }];
  });
}

export function mapSinais(raw: unknown): SinalPodeFechar[] {
  return linhas(raw).flatMap((r) => {
    const id = texto(r.id);
    if (!id) return [];
    return [{
      id,
      gatilho: texto(r.gatilho),
      status: texto(r.status),
      motivo: texto(r.motivo),
      evento_id: texto(r.evento_id),
      conversa_id: texto(r.conversa_id),
      telefone_mascarado: texto(r.telefone_mascarado),
      recebido_em: texto(r.recebido_em),
      criado_em: texto(r.criado_em),
    }];
  });
}

/** Erro cru (nome de função/policy) nunca chega à tela. */
export function mensagemDeErro(error: unknown): string {
  if (isAccessDeniedError(error)) return describeAccessError(error);
  return 'Não foi possível ler a malha de eventos. Tente novamente.';
}

export interface ResumoDaMalha {
  pendentes: number;
  comErro: number;
  mortos: number;
  semDestino: number;
  destinosInativos: number;
  /** Maior idade de item esperando na fila, em minutos. */
  idadeMaxMinutos: number;
}

export function resumirMalha(fila: FilaDeEventos[], falhas: FalhaDeEvento[]): ResumoDaMalha {
  return {
    pendentes: fila.reduce((s, f) => s + f.pendentes, 0),
    comErro: fila.reduce((s, f) => s + f.com_erro, 0),
    mortos: fila.reduce((s, f) => s + f.mortos, 0),
    // `sem_destino` é um total global repetido em cada linha da view: usar o maior,
    // nunca a soma (somar multiplicaria o número pela quantidade de destinos).
    semDestino: fila.length > 0
      ? Math.max(...fila.map((f) => f.sem_destino))
      : falhas.filter((f) => f.motivo === 'sem_destino' && !f.republicado_em).length,
    destinosInativos: fila.filter((f) => f.ativo === false).length,
    idadeMaxMinutos: fila.reduce((s, f) => Math.max(s, f.idade_minutos), 0),
  };
}

export function useMalhaDeEventos(habilitado: boolean) {
  const queryClient = useQueryClient();
  const [executando, setExecutando] = useState<string | null>(null);
  // Trava de reentrada: dois cliques não disparam duas vezes a mesma operação.
  const emAndamento = useRef(false);

  const consulta = useQuery({
    queryKey: CHAVE_MALHA_EVENTOS,
    queryFn: async () => {
      const [fila, entregas, entradas, falhas, sinais] = await Promise.all([
        chamarRpc('eventos_painel_fila'),
        chamarRpc('eventos_painel_entregas', { p_status: null, p_limite: 50 }),
        chamarRpc('eventos_painel_entradas', { p_limite: 50 }),
        chamarRpc('eventos_painel_falhas', { p_limite: 50 }),
        chamarRpc('eventos_painel_sinais', { p_limite: 50 }),
      ]);
      const primeiroErro = [fila, entregas, entradas, falhas, sinais].find((r) => r.error)?.error;
      if (primeiroErro) throw primeiroErro;
      return {
        fila: mapFila(fila.data),
        entregas: mapEntregas(entregas.data),
        entradas: mapEntradas(entradas.data),
        falhas: mapFalhas(falhas.data),
        sinais: mapSinais(sinais.data),
      };
    },
    enabled: habilitado,
    staleTime: 30_000,
  });

  const recarregar = useCallback(async () => {
    if (!habilitado) return;
    await consulta.refetch();
  }, [consulta, habilitado]);

  const executar = useCallback(
    async (chave: string, fn: string, args: Record<string, unknown>, sucesso: (resultado: unknown) => string) => {
      if (emAndamento.current) return false;
      emAndamento.current = true;
      setExecutando(chave);

      const { data, error } = await chamarRpc(fn, args);

      emAndamento.current = false;
      setExecutando(null);

      if (error) {
        toast.error(mensagemDeErro(error));
        return false;
      }

      toast.success(sucesso(data));
      await queryClient.invalidateQueries({ queryKey: CHAVE_MALHA_EVENTOS });
      return true;
    },
    [queryClient],
  );

  const reenfileirar = useCallback(
    (eventoId: string, destino: string | null) =>
      executar(
        `reenfileirar:${eventoId}:${destino ?? '*'}`,
        'eventos_admin_reenfileirar',
        { p_evento_id: eventoId, p_destino: destino },
        (resultado) => {
          const n = inteiro(resultado);
          return n > 0 ? `${n} entrega(s) de volta na fila.` : 'Nenhuma entrega estava em erro ou morta.';
        },
      ),
    [executar],
  );

  const reprocessarEntrada = useCallback(
    (eventoId: string) =>
      executar(
        `reprocessar:${eventoId}`,
        'eventos_admin_reprocessar_entrada',
        { p_evento_id: eventoId },
        (resultado) => (resultado === true ? 'Evento marcado para processar de novo.' : 'O evento já estava sem carimbo de processamento.'),
      ),
    [executar],
  );

  const republicarSemDestino = useCallback(
    (tipo: string | null) =>
      executar(
        `republicar:${tipo ?? '*'}`,
        'eventos_admin_republicar_sem_destino',
        { p_tipo: tipo, p_limite: 100 },
        (resultado) => {
          const n = inteiro(resultado);
          return n > 0 ? `${n} evento(s) republicado(s).` : 'Nada a republicar: nenhuma falha sem destino tem destino ativo hoje.';
        },
      ),
    [executar],
  );

  const reenviarJanela = useCallback(
    (destino: string, de: string, ate: string) =>
      executar(
        `janela:${destino}`,
        'eventos_admin_reenviar_janela',
        { p_destino: destino, p_de: de, p_ate: ate },
        (resultado) => {
          const n = inteiro(resultado);
          return n > 0 ? `${n} entrega(s) marcada(s) para reenvio.` : 'Nenhuma entrega concluída nessa janela.';
        },
      ),
    [executar],
  );

  const dados = consulta.data;

  return {
    fila: dados?.fila ?? [],
    entregas: dados?.entregas ?? [],
    entradas: dados?.entradas ?? [],
    falhas: dados?.falhas ?? [],
    sinais: dados?.sinais ?? [],
    resumo: resumirMalha(dados?.fila ?? [], dados?.falhas ?? []),
    carregando: consulta.isLoading,
    erro: consulta.error ? mensagemDeErro(consulta.error) : null,
    executando,
    recarregar,
    reenfileirar,
    reprocessarEntrada,
    republicarSemDestino,
    reenviarJanela,
  };
}
