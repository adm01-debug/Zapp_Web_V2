/**
 * A-04: perda com motivo. A fonte que sabe a lista fechada de motivos (tabela
 * `tarefas`) liga a escolha do motivo ao cancelar e a coluna "Perdido /
 * Cancelado"; a do Zapp não tem e o cancelar segue como sempre.
 */
import { useQuery } from '@tanstack/react-query';
import { obterAdaptadorTarefas } from '../../adapter';
import { toWorkItem } from './useMyWorkItems';
import type { WorkItem } from './workItem.types';

export const JANELA_PERDIDOS_DIAS = 30;
export const perdidosKey = (usuarioId: string) => ['tarefas-perdidos', usuarioId] as const;
export const motivosKey = (quadroId: string | null) => ['tarefas-motivos-cancelamento', quadroId ?? 'padrao'] as const;

/** A fonte desta instalação pede motivo ao cancelar? */
export function usePedeMotivo(): boolean {
  return typeof obterAdaptadorTarefas().fonte.motivosCancelamento === 'function';
}

/** Lista fechada do quadro (ou a padrão). Só lê quando `ativo` (diálogo aberto). */
export function useMotivosCancelamento(quadroId: string | null, ativo: boolean) {
  const { fonte } = obterAdaptadorTarefas();
  const ler = fonte.motivosCancelamento;
  const { data, isLoading, isError } = useQuery({
    queryKey: motivosKey(quadroId),
    queryFn: () => ler!.call(fonte, quadroId),
    enabled: ativo && typeof ler === 'function',
    staleTime: 5 * 60_000,
  });
  return { motivos: data ?? [], carregando: ativo && isLoading, erro: isError };
}

/** Canceladas dos últimos 30 dias (a RLS recorta o que a pessoa vê). `null` = fonte sem a coluna. */
export function usePerdidos(): WorkItem[] | null {
  const adaptador = obterAdaptadorTarefas();
  const usuarioId = adaptador.useUsuarioId();
  const ler = adaptador.fonte.listarCanceladas;
  const { data } = useQuery({
    queryKey: perdidosKey(usuarioId),
    queryFn: async () => {
      const desde = new Date(Date.now() - JANELA_PERDIDOS_DIAS * 86_400_000).toISOString();
      return (await ler!.call(adaptador.fonte, desde)).map(toWorkItem);
    },
    enabled: !!usuarioId && typeof ler === 'function',
    staleTime: 30_000,
  });
  if (typeof ler !== 'function') return null;
  return data ?? [];
}
