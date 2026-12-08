// X110 — histórico de revisões publicadas no painel de detalhes do segmento.
//
// A tabela `talkx_segment_versions` era gravada desde a X101 e nunca tinha leitor:
// o operador não conseguia ver o que estava no ar antes nem voltar atrás depois de
// uma publicação errada. Carregar uma revisão antiga grava um RASCUNHO — publicar
// continua sendo um ato separado, com a revisão checada no servidor.
import { History, RefreshCw } from 'lucide-react';
import { useTalkXSegmentVersions, type TalkXSegmentVersion } from '@/hooks/integrations/useTalkXSegmentVersions';
import { GhostButton } from '@/components/dashboard/overview/DashboardCard';
import { fmtDateTime, fmtInt } from '../talkxShared';

interface Props {
  segmentId: string;
  /** Revisão que está no ar hoje: a linha dela não oferece "carregar como rascunho". */
  currentRevision?: number | null;
  onRestore: (version: TalkXSegmentVersion) => void;
  restoring?: boolean;
}

/**
 * Lista curta (as 20 que o banco mantém, da mais nova para a mais antiga). O
 * estado vazio explica que a lista nasce na primeira publicação — sem isso o
 * operador pode achar que a tela quebrou num segmento novo.
 */
export function SegmentVersionsBlock({ segmentId, currentRevision, onRestore, restoring }: Props) {
  const { versions, isLoading, isError, refetch } = useTalkXSegmentVersions(segmentId);

  return (
    <div>
      <p className="text-xs font-semibold text-foreground mb-1 inline-flex items-center gap-1">
        <History className="w-3.5 h-3.5" /> Histórico de versões
      </p>
      {isLoading ? (
        <div className="space-y-1" aria-busy="true" aria-label="Carregando histórico de versões">
          <div className="h-6 w-40 rounded bg-muted/40 animate-pulse" />
          <div className="h-6 w-36 rounded bg-muted/40 animate-pulse" />
        </div>
      ) : isError ? (
        <div className="flex items-center gap-2">
          <p className="text-2xs text-muted-foreground">Não foi possível carregar o histórico.</p>
          <button type="button" onClick={refetch} className="text-2xs text-primary inline-flex items-center gap-1 hover:underline">
            <RefreshCw className="w-3 h-3" /> Tentar de novo
          </button>
        </div>
      ) : !versions || versions.length === 0 ? (
        <p className="text-2xs text-muted-foreground">
          Nenhuma versão publicada ainda. O histórico começa na primeira publicação deste segmento.
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {versions.map((v) => {
            const noAr = typeof currentRevision === 'number' && v.version_no === currentRevision;
            return (
              <li key={v.id} className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-muted/20 px-2 py-1">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground">
                    v{v.version_no}
                    {noAr && <span className="ml-1 text-3xs px-1 py-0.5 rounded bg-primary/15 text-[hsl(var(--primary-text))] border border-primary/25">no ar</span>}
                  </p>
                  <p className="text-3xs text-foreground-secondary truncate">
                    {v.created_at ? fmtDateTime(v.created_at) : '—'} · {fmtInt(v.estimated_count)} contato{v.estimated_count === 1 ? '' : 's'}
                    {v.note ? ` · ${v.note}` : ''}
                  </p>
                </div>
                {/* A versão que está no ar não vira rascunho: seria um no-op que
                    apagaria qualquer edição pendente do operador. */}
                {!noAr && (
                  <GhostButton size="sm" onClick={() => onRestore(v)} disabled={restoring} className="shrink-0">
                    Carregar como rascunho
                  </GhostButton>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
