import { supabase } from '@/integrations/supabase/client';
import { nomeDoDocumento, type HistoricoRow } from '@/lib/historicoWhaticket';

/** Banco ainda sem a migration do histórico: as telas seguem como eram. */
const SEM_HISTORICO = new Set(['PGRST202', '42883']);

/** `types.ts` é gerado do banco e só conhece estas funções depois que a migration for aplicada. */
export async function rpcHistorico<T>(nome: string, args: Record<string, unknown>): Promise<T[]> {
  const banco = supabase as unknown as {
    rpc: (nome: string, args: Record<string, unknown>) => PromiseLike<{ data: T[] | null; error: { code?: string; message: string } | null }>;
  };
  const { data, error } = await banco.rpc(nome, args);
  if (error) {
    if (SEM_HISTORICO.has(error.code ?? '')) return [];
    throw new Error(error.message);
  }
  return data ?? [];
}

export type TipoArquivoHistorico = 'image' | 'video' | 'audio' | 'document' | 'sticker';

export interface ArquivoHistoricoRow {
  id: string;
  criada_em: string;
  autor: HistoricoRow['autor'];
  atendente_nome: string | null;
  tipo: TipoArquivoHistorico;
  conteudo: string;
  arquivo_caminho: string;
  arquivo_mimetype: string;
  arquivo_bytes: number;
}

/** Mesmo cursor da galeria, `(data, id)`: é o que permite juntar as duas listas página a página. */
export function buscarArquivosHistorico(contactId: string, antes: { createdAt: string; id: string } | null, limite: number) {
  return rpcHistorico<ArquivoHistoricoRow>('historico_arquivos_do_contato', {
    p_contact_id: contactId, p_antes_de: antes?.createdAt ?? null, p_antes_id: antes?.id ?? null, p_limite: limite,
  });
}

export const nomeArquivoHistorico = (row: ArquivoHistoricoRow) =>
  row.tipo === 'document' ? nomeDoDocumento(row.criada_em, row.arquivo_caminho) : null;

export type ContagemHistorico = Record<TipoArquivoHistorico, number>;

export async function contarArquivosHistorico(contactId: string): Promise<ContagemHistorico> {
  const total: ContagemHistorico = { image: 0, video: 0, audio: 0, document: 0, sticker: 0 };
  for (const { tipo, total: n } of await rpcHistorico<{ tipo: TipoArquivoHistorico; total: number }>(
    'historico_contar_arquivos', { p_contact_id: contactId },
  )) total[tipo] = Number(n);
  return total;
}

export interface BuscaHistoricoRow {
  id: string;
  contact_id: string;
  contato_nome: string;
  tipo: HistoricoRow['tipo'];
  conteudo: string;
  criada_em: string;
}

export function buscarNoHistorico(filtro: { termo: string; tipo: string | null; soLinks: boolean; desde: Date | null; tags: string[]; limite: number }) {
  return rpcHistorico<BuscaHistoricoRow>('historico_buscar', {
    p_termo: filtro.termo.length >= 2 ? filtro.termo : null, p_tipo: filtro.tipo, p_so_links: filtro.soLinks,
    p_desde: filtro.desde?.toISOString() ?? null, p_tags: filtro.tags.length > 0 ? filtro.tags : null, p_limite: filtro.limite,
  });
}
