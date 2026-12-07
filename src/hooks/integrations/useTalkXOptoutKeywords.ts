import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * Palavras que o contato escreve para sair das campanhas (`talkx_optout_keywords`, X029).
 *
 * O webhook do WhatsApp compara a mensagem recebida com esta lista (cache de 5 min) e a
 * RPC `public.talkx_match_optout` é a autoridade. Nenhuma tela lia nem escrevia a tabela:
 * o checklist do Talk X só CONTAVA as palavras, então o dono via "10 palavras-chave" sem
 * poder saber quais são nem corrigir uma.
 *
 * RLS já existente (nada de DDL aqui): `SELECT` para admin/supervisor e escrita (`ALL`)
 * só para admin. Supervisor que tentar salvar recebe `42501` do banco, e a tela traduz.
 */
export type TalkXOptoutMatchMode = 'exact' | 'contains';

export interface TalkXOptoutKeyword {
  keyword: string;
  matchMode: TalkXOptoutMatchMode;
  active: boolean;
  createdAt: string | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as any;

function texto(valor: unknown): string | null {
  return typeof valor === 'string' && valor.trim() !== '' ? valor : null;
}

/**
 * Converte as linhas do banco no formato da tela.
 *
 * `match_mode` fora do contrato (`exact`/`contains`) NÃO vira `exact`: a linha é
 * descartada, porque mostrar o modo errado faria o dono acreditar numa regra de
 * comparação que o banco não usa. O CHECK da tabela já impede esse caso.
 */
export function mapOptoutKeywords(raw: unknown): TalkXOptoutKeyword[] {
  if (!Array.isArray(raw)) return [];
  const linhas: TalkXOptoutKeyword[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const palavra = texto(row.keyword);
    const modo = row.match_mode;
    if (palavra === null || (modo !== 'exact' && modo !== 'contains')) continue;
    linhas.push({
      keyword: palavra,
      matchMode: modo,
      active: row.active === true,
      createdAt: texto(row.created_at),
    });
  }
  return linhas;
}

export const CHAVE_PALAVRAS_SAIDA = ['talkx-optout-keywords'] as const;

async function buscarPalavras(): Promise<TalkXOptoutKeyword[]> {
  const { data, error } = await db
    .from('talkx_optout_keywords')
    .select('keyword, match_mode, active, created_at')
    .order('keyword');
  // O erro sobe cru: quem separa recusa de acesso (`42501`) de falha de leitura é o
  // `TalkXQueryBoundary` pelo `code` do PostgREST.
  if (error) throw error;
  return mapOptoutKeywords(data);
}

export function useTalkXOptoutKeywords() {
  return useQuery<TalkXOptoutKeyword[], Error>({
    queryKey: CHAVE_PALAVRAS_SAIDA,
    queryFn: buscarPalavras,
    staleTime: 60_000,
  });
}

/** Normaliza o que foi digitado: o banco compara em minúsculas e sem espaço nas pontas. */
export function normalizarPalavra(valor: string): string {
  return valor.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function useTalkXOptoutKeywordMutations() {
  const qc = useQueryClient();
  const invalidar = () => {
    void qc.invalidateQueries({ queryKey: CHAVE_PALAVRAS_SAIDA });
  };

  const adicionar = useMutation({
    mutationFn: async ({ keyword, matchMode }: { keyword: string; matchMode: TalkXOptoutMatchMode }) => {
      const palavra = normalizarPalavra(keyword);
      if (palavra === '') throw new Error('palavra_vazia');
      const { error } = await db
        .from('talkx_optout_keywords')
        .insert({ keyword: palavra, match_mode: matchMode, active: true });
      if (error) throw error;
      return palavra;
    },
    onSuccess: invalidar,
  });

  const alterar = useMutation({
    mutationFn: async ({
      keyword,
      campos,
    }: {
      keyword: string;
      campos: { active?: boolean; match_mode?: TalkXOptoutMatchMode };
    }) => {
      const { error } = await db
        .from('talkx_optout_keywords')
        .update(campos)
        .eq('keyword', keyword);
      if (error) throw error;
      return keyword;
    },
    onSuccess: invalidar,
  });

  const excluir = useMutation({
    mutationFn: async (keyword: string) => {
      const { error } = await db.from('talkx_optout_keywords').delete().eq('keyword', keyword);
      if (error) throw error;
      return keyword;
    },
    onSuccess: invalidar,
  });

  return { adicionar, alterar, excluir };
}
