import type { QueryKey } from '@tanstack/react-query';
import { gravouDesde } from '@/lib/escritasRecentes';
import { log } from '@/lib/logger';
import { queryClient } from '@/lib/queryClient';
import { isPermanentQueryError } from '@/lib/queryRetry';

/**
 * Várias consultas que nascem juntas (abrir a conversa, abrir o app) atendidas por um pedido só.
 *
 * É só um ADIANTAMENTO da primeira leitura: cada consulta mantém a própria chave e o próprio
 * caminho direto. A leitura conjunta responde quando foi pedida há poucos segundos e nada do
 * que ela carrega mudou desde então (gravação desta aba, ou aviso de tempo real que chamou
 * `descartar`); fora disso, ou se ela falhar, a consulta vai ao banco como sempre foi.
 */
const VALIDADE_MS = 10_000;

interface Lida<L> { inicio: number; linha: L | null }

/** `abreSozinha`: a primeira consulta que chegar pede a leitura para todas (senão, só `abrir`). */
export function criarLeituraConjunta<L>(
  nome: string,
  ler: (id: string) => PromiseLike<{ data: unknown; error: unknown }>,
  abreSozinha = false,
) {
  const chaveDe = (id: string) => [nome, id] as const;
  const descartadas = new Map<string, number>();
  /** Recusa permanente (permissão, coluna): não insiste nesta sessão. */
  let indisponivel = false;

  const buscar = (id: string): Promise<Lida<L>> => queryClient.fetchQuery({
    queryKey: chaveDe(id),
    queryFn: async (): Promise<Lida<L>> => {
      const inicio = Date.now();
      const { data, error } = await ler(id);
      if (error) throw error;
      return { inicio, linha: (data ?? null) as L | null };
    },
    staleTime: VALIDADE_MS,
    gcTime: 60_000,
    retry: false,
  });

  /** Pede a leitura conjunta: as consultas que montarem em seguida a encontram a caminho. */
  function abrir(id: string): void {
    if (indisponivel) return;
    void buscar(id).catch((falha: unknown) => {
      if (isPermanentQueryError(falha)) indisponivel = true;
      log.warn(`Leitura conjunta (${nome}) falhou; cada consulta segue sozinha:`, falha);
    });
  }

  /** Aviso de tempo real sobre este registro: o que foi lido antes não vale (só `tabela`, se vier). */
  function descartar(id: string, tabela = ''): void {
    if (queryClient.getQueryState(chaveDe(id))) descartadas.set(`${id}|${tabela}`, Date.now());
  }

  /**
   * Parte da leitura conjunta para a PRIMEIRA leitura de uma consulta, ou `null` quando ela
   * deve ir ao banco.
   *
   * @param tabelas o que a parte pedida lê; gravação em qualquer uma delas invalida a resposta.
   * @param chave chave da consulta que está lendo: se ela já leu antes, isto é uma releitura.
   * @param pegar devolve `undefined` quando a leitura conjunta não traz a parte pedida.
   */
  async function parte<T>(
    id: string,
    tabelas: readonly string[],
    chave: QueryKey,
    pegar: (linha: L) => T | undefined,
  ): Promise<{ valor: T } | null> {
    const consulta = queryClient.getQueryState(chave);
    if (consulta && (consulta.dataUpdateCount > 0 || consulta.errorUpdateCount > 0 || consulta.isInvalidated)) return null;
    if (abreSozinha) abrir(id);
    const guardada = queryClient.getQueryState<Lida<L>>(chaveDe(id));
    // Sem leitura recente nem a caminho, não vale abrir uma só para uma parte dela.
    if (!guardada || (guardada.fetchStatus === 'idle' && Date.now() - guardada.dataUpdatedAt > VALIDADE_MS)) return null;
    const lida = await buscar(id).catch(() => null);
    if (!lida?.linha || gravouDesde(lida.inicio, tabelas)) return null;
    if (['', ...tabelas].some((tabela) => (descartadas.get(`${id}|${tabela}`) ?? 0) >= lida.inicio)) return null;
    const valor = pegar(lida.linha);
    return valor === undefined ? null : { valor };
  }

  return { abrir, descartar, parte };
}
