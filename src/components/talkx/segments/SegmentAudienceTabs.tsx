// X109 — sub-abas "Prévia e Contatos" e "Sobreposição" do painel de detalhes do
// segmento. Os dados vêm dos hooks (useAudiencePage / useSegmentOverlap); o
// componente não fala com o banco (regra do lint: só hook importa o client).
// O conteúdo de cada aba só monta com a aba ativa (Radix desmonta a inativa), então
// as contagens da Sobreposição — que varrem a base — só rodam quando o operador abre a aba.
import { useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  SEGMENT_OVERLAP_MAX,
  useAudiencePage,
  useSegmentOverlap,
  type TalkXSegment,
} from '@/hooks/integrations/useTalkXSegments';
import { fmtInt } from '../talkxShared';

const PREVIEW_PAGE_SIZE = 25;

interface Props {
  segment: TalkXSegment;
  /** Demais segmentos da biblioteca (sem o próprio). */
  others: TalkXSegment[];
}

function Loading({ label }: { label: string }) {
  return (
    <div className="space-y-1" aria-busy="true" aria-label={label}>
      <div className="h-5 w-full rounded bg-muted/40 animate-pulse" />
      <div className="h-5 w-3/4 rounded bg-muted/40 animate-pulse" />
    </div>
  );
}

function ErrorRetry({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <p className="text-2xs text-muted-foreground">{message}</p>
      <button type="button" onClick={onRetry} className="text-2xs text-primary inline-flex items-center gap-1 hover:underline">
        <RefreshCw className="w-3 h-3" /> Tentar de novo
      </button>
    </div>
  );
}

function PreviewPanel({ segment }: { segment: TalkXSegment }) {
  const page = useAudiencePage(segment.rules, PREVIEW_PAGE_SIZE, true);
  if (page.isLoading) return <Loading label="Carregando contatos do público" />;
  if (page.isError) return <ErrorRetry message="Não foi possível carregar os contatos do público." onRetry={page.refetch} />;
  if (page.data?.notComputable) {
    return (
      <p className="text-2xs text-muted-foreground">
        Prévia indisponível: este segmento {page.data.notComputableReason ?? 'não pode ser calculado'}.
      </p>
    );
  }
  const rows = page.data?.rows ?? [];
  if (rows.length === 0 && !page.canPrev) {
    return <p className="text-2xs text-muted-foreground">Nenhum contato elegível para este segmento.</p>;
  }
  // A RPC marca has_more quando a página veio cheia; com público múltiplo exato do
  // tamanho da página, a "Próxima" leva a uma página vazia — dizemos que é o fim.
  const endOfList = rows.length === 0 && page.canPrev;
  return (
    <div className="flex flex-col gap-1">
      {endOfList && (
        <p className="text-2xs text-muted-foreground py-1.5">Fim da lista: não há mais contatos depois da página anterior.</p>
      )}
      <ul className="divide-y divide-border/40" aria-label="Contatos elegíveis">
        {rows.map((c) => (
          <li key={c.id} className="py-1.5 min-w-0">
            <p className="text-xs font-medium text-foreground truncate">{c.name || 'Sem nome'}</p>
            <p className="text-2xs text-foreground-secondary truncate">
              {[c.company, c.phone].filter(Boolean).join(' · ')}
            </p>
            {c.tags && c.tags.length > 0 && (
              <p className="text-3xs text-muted-foreground truncate">{c.tags.join(', ')}</p>
            )}
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={page.prev}
          disabled={!page.canPrev || page.isFetching}
          className="h-7 px-2 rounded-md border border-border/70 bg-input/40 text-2xs inline-flex items-center gap-1 disabled:opacity-50"
        >
          <ChevronLeft className="w-3 h-3" /> Anterior
        </button>
        <span className="text-2xs text-muted-foreground">Página {page.page}</span>
        <button
          type="button"
          onClick={page.next}
          disabled={!page.canNext || page.isFetching}
          className="h-7 px-2 rounded-md border border-border/70 bg-input/40 text-2xs inline-flex items-center gap-1 disabled:opacity-50"
        >
          Próxima <ChevronRight className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}

function OverlapPanel({ segment, others }: Props) {
  const overlap = useSegmentOverlap(segment, others, true);
  if (overlap.baseSkipReason) {
    return <p className="text-2xs text-muted-foreground">Sobreposição indisponível: este segmento {overlap.baseSkipReason}.</p>;
  }
  if (others.length === 0) {
    return <p className="text-2xs text-muted-foreground">Não há outros segmentos para comparar.</p>;
  }
  if (overlap.baseError) return <ErrorRetry message="Não foi possível contar o público deste segmento." onRetry={overlap.refetch} />;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-2xs text-muted-foreground">
        Contatos que também estão em cada segmento{overlap.baseCount != null ? ` (base: ${fmtInt(overlap.baseCount)})` : ''}.
      </p>
      <ul className="divide-y divide-border/40" aria-label="Sobreposição com outros segmentos">
        {overlap.rows.map((row) => (
          <li key={row.segment.id} className="py-1.5 flex items-center justify-between gap-2 min-w-0">
            <span className="text-xs text-foreground truncate">{row.segment.name}</span>
            {row.status === 'ok' && (
              <span className="text-2xs text-foreground-secondary shrink-0 tabular-nums">
                {fmtInt(row.intersection)} · {row.pctOfBase.toFixed(1).replace('.', ',')}%
              </span>
            )}
            {row.status === 'loading' && <span className="h-4 w-16 rounded bg-muted/40 animate-pulse shrink-0" aria-label="Contando" />}
            {row.status === 'skipped' && <span className="text-3xs text-muted-foreground text-right">Não calculável: {row.reason}</span>}
            {row.status === 'error' && (
              <button type="button" onClick={overlap.refetch} className="text-3xs text-primary inline-flex items-center gap-1 hover:underline shrink-0">
                <RefreshCw className="w-3 h-3" /> Falhou — tentar de novo
              </button>
            )}
          </li>
        ))}
      </ul>
      {overlap.truncated && (
        <p className="text-3xs text-muted-foreground">Mostrando os primeiros {SEGMENT_OVERLAP_MAX} segmentos.</p>
      )}
    </div>
  );
}

export function SegmentAudienceTabs({ segment, others }: Props) {
  const [tab, setTab] = useState<'preview' | 'overlap'>('preview');
  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v === 'overlap' ? 'overlap' : 'preview')}>
      <TabsList className="w-full">
        <TabsTrigger value="preview" className="flex-1 text-xs">Prévia e Contatos</TabsTrigger>
        <TabsTrigger value="overlap" className="flex-1 text-xs">Sobreposição</TabsTrigger>
      </TabsList>
      <TabsContent value="preview">
        <PreviewPanel segment={segment} />
      </TabsContent>
      <TabsContent value="overlap">
        <OverlapPanel segment={segment} others={others} />
      </TabsContent>
    </Tabs>
  );
}
