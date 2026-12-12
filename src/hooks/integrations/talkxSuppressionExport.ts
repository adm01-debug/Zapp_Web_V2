import {
  fetchTalkXSuppressionList,
  type FetchTalkXSuppressionListOptions,
  type TalkXSuppressionListRow,
} from './useTalkXSuppression';

/**
 * X183 (remanescente) — exportação da lista INTEIRA filtrada.
 *
 * A tela pede a RPC em páginas de 25 e o "Exportar lista" mandava para o CSV
 * só a página atual, com subtítulo "suprimidos de hoje": quem tem 1.200
 * opt-outs recebia 25 linhas e achava que tinha exportado tudo.
 *
 * A RPC aceita no máximo 200 linhas por chamada, então a exportação pagina
 * sozinha até fechar o `total` do filtro. O teto existe para uma exportação
 * não virar 500 requisições de um clique — quando ele é atingido, o
 * resultado diz que truncou e a tela orienta a refinar o filtro.
 */
export const TALKX_SUPPRESSION_EXPORT_PAGE = 200;
export const TALKX_SUPPRESSION_EXPORT_MAX = 20000;

export interface TalkXSuppressionExportResult {
  rows: TalkXSuppressionListRow[];
  /** Total que o filtro tem no servidor (não o que coube no teto). */
  total: number;
  /** `true` quando o teto cortou a exportação. */
  truncado: boolean;
}

export async function fetchTodasAsSuprimidas(
  filtros: Omit<FetchTalkXSuppressionListOptions, 'limite' | 'offset'> = {},
): Promise<TalkXSuppressionExportResult> {
  const rows: TalkXSuppressionListRow[] = [];
  let total = 0;
  let offset = 0;

  for (;;) {
    const limite = Math.min(TALKX_SUPPRESSION_EXPORT_PAGE, TALKX_SUPPRESSION_EXPORT_MAX - rows.length);
    const pagina = await fetchTalkXSuppressionList({ ...filtros, limite, offset });
    total = pagina.total;
    rows.push(...pagina.rows);

    // Página vazia = a RPC acabou (ou o recorte mudou durante a leitura).
    if (pagina.rows.length === 0) break;
    offset += pagina.rows.length;
    if (offset >= total) break;
    if (rows.length >= TALKX_SUPPRESSION_EXPORT_MAX) break;
  }

  return { rows, total: Math.max(total, rows.length), truncado: rows.length < total };
}
