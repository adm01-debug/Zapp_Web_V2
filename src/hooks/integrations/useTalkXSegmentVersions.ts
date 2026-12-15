// X110 — histórico de revisões publicadas de um segmento.
//
// As versões já eram gravadas desde a X101 (`talkx_segment_versions`, mantidas as
// 20 últimas por `talkx_segment_versions_trim`), mas nenhuma tela lia: quem
// precisava saber "o que estava no ar antes" não tinha como. O bloco de detalhes
// agora lista e permite carregar uma revisão antiga como rascunho — publicar
// continua sendo um ato separado, com revisão checada.
import { useQuery } from '@tanstack/react-query';
import { fromTable } from '@/lib/supabaseHelpers';
import type { SegmentRules } from './useTalkXSegments';

export interface TalkXSegmentVersion {
  id: string;
  segment_id: string;
  version_no: number;
  rules: SegmentRules;
  estimated_count: number;
  note: string | null;
  created_by: string | null;
  created_at: string;
}

/** O histórico é curto de propósito: o banco guarda 20 e o rail cabe ~5. */
export const SEGMENT_VERSIONS_LIMIT = 20;

export interface UseTalkXSegmentVersionsResult {
  versions: TalkXSegmentVersion[] | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
}

function parseVersion(row: unknown): TalkXSegmentVersion | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.version_no !== 'number') return null;
  if (!r.rules || typeof r.rules !== 'object') return null;
  const n = Number(r.estimated_count);
  return {
    id: r.id,
    segment_id: typeof r.segment_id === 'string' ? r.segment_id : '',
    version_no: r.version_no,
    rules: r.rules as SegmentRules,
    estimated_count: Number.isFinite(n) ? Math.trunc(n) : 0,
    note: typeof r.note === 'string' && r.note.trim() ? r.note : null,
    created_by: typeof r.created_by === 'string' ? r.created_by : null,
    created_at: typeof r.created_at === 'string' ? r.created_at : '',
  };
}

/** Lê as revisões publicadas de um segmento, da mais nova para a mais antiga. */
export function useTalkXSegmentVersions(segmentId: string | null | undefined): UseTalkXSegmentVersionsResult {
  const query = useQuery({
    queryKey: ['talkx-segment-versions', segmentId],
    queryFn: async (): Promise<unknown> => {
      const { data, error } = await fromTable('talkx_segment_versions')
        .select('id,segment_id,version_no,rules,estimated_count,note,created_by,created_at')
        .eq('segment_id', segmentId)
        .order('version_no', { ascending: false })
        .limit(SEGMENT_VERSIONS_LIMIT);
      if (error) throw new Error('talkx-segment-versions: falha ao consultar talkx_segment_versions');
      return data;
    },
    enabled: !!segmentId,
    staleTime: 30_000,
  });

  const versions = query.data === undefined
    ? undefined
    : (Array.isArray(query.data) ? query.data : []).map(parseVersion).filter((v): v is TalkXSegmentVersion => v !== null);

  return {
    versions,
    isLoading: query.isLoading,
    isError: query.isError,
    error: (query.error as Error | null) ?? null,
    refetch: () => { void query.refetch(); },
  };
}
