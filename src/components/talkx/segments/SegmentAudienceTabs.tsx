// X109 — sub-abas "Prévia e Contatos" e "Sobreposição" do painel de detalhes do
// segmento. Os dados vêm dos hooks (useAudiencePage / useSegmentOverlap); o
// componente não fala com o banco (regra do lint: só hook importa o client).
// O conteúdo de cada aba só monta com a aba ativa (Radix desmonta a inativa), então
// as contagens da Sobreposição — que varrem a base — só rodam quando o operador abre a aba.
import { useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, X } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  SEGMENT_OVERLAP_MAX,
  useAudiencePage,
  useSegmentOverlap,
  type AudienceContact,
  type TalkXSegment,
} from '@/hooks/integrations/useTalkXSegments';
import { fmtInt } from '../talkxShared';

/** Tamanhos de página oferecidos na Prévia (X109). */
export const PREVIEW_PAGE_SIZES = [25, 50, 100] as const;
/** Quantos segmentos a Sobreposição compara por vez (X109). */
export const OVERLAP_PICK_MAX = 3;

interface Props {
  segment: TalkXSegment;
  /** Demais segmentos da biblioteca (sem o próprio). */
  others: TalkXSegment[];
  /** Abre o contato (CRM) ao clicar na linha. Ausente = linha não clicável. */
  onOpenContact?: (contact: AudienceContact) => void;
  /** Sub-aba controlada (vem da URL no construtor); ausente = estado local. */
  activeTab?: 'preview' | 'overlap';
  onTabChange?: (tab: 'preview' | 'overlap') => void;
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

function PageSizeSelect({ pageSize, onChange }: { pageSize: number; onChange: (n: number) => void }) {
  return (
    <select
      value={pageSize}
      onChange={(e) => onChange(Number(e.target.value))}
      aria-label="Contatos por página"
      className="h-7 rounded-md border border-border/70 bg-input/40 px-1 text-2xs shrink-0"
    >
      {PREVIEW_PAGE_SIZES.map((n) => <option key={n} value={n}>{n}/pág.</option>)}
    </select>
  );
}

function PreviewPanel({ segment, onOpenContact }: { segment: TalkXSegment; onOpenContact?: (contact: AudienceContact) => void }) {
  const [pageSize, setPageSize] = useState<number>(PREVIEW_PAGE_SIZES[0]);
  const [search, setSearch] = useState('');
  const page = useAudiencePage(segment.rules, pageSize, true, search);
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
  if (rows.length === 0 && !page.canPrev && !search.trim()) {
    return (
      <div className="flex flex-col gap-1">
        <p className="text-2xs text-muted-foreground">Nenhum contato elegível para este segmento.</p>
        <PageSizeSelect pageSize={pageSize} onChange={setPageSize} />
      </div>
    );
  }
  // A RPC marca has_more quando a página veio cheia; com público múltiplo exato do
  // tamanho da página, a "Próxima" leva a uma página vazia — dizemos que é o fim.
  const endOfList = rows.length === 0 && page.canPrev && !search.trim();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome ou telefone"
          aria-label="Buscar contato na prévia"
          className="h-7 flex-1 min-w-0 rounded-md border border-border/70 bg-input/40 px-2 text-2xs"
        />
        <PageSizeSelect pageSize={pageSize} onChange={setPageSize} />
      </div>
      {search.trim() && rows.length === 0 && (
        <p className="text-2xs text-muted-foreground py-1.5">
          Nenhum contato desta página bate com “{search.trim()}”. Use Anterior/Próxima para procurar nas outras.
        </p>
      )}
      {endOfList && (
        <p className="text-2xs text-muted-foreground py-1.5">Fim da lista: não há mais contatos depois da página anterior.</p>
      )}
      <ul className="divide-y divide-border/40" aria-label="Contatos elegíveis">
        {rows.map((c) => {
          const body = (
            <>
              <p className="text-xs font-medium text-foreground truncate">{c.name || 'Sem nome'}</p>
              <p className="text-2xs text-foreground-secondary truncate">
                {[c.company, c.phone].filter(Boolean).join(' · ')}
              </p>
              {c.tags && c.tags.length > 0 && (
                <p className="text-3xs text-muted-foreground truncate">{c.tags.join(', ')}</p>
              )}
            </>
          );
          return (
            <li key={c.id} className="min-w-0">
              {onOpenContact ? (
                <button
                  type="button"
                  onClick={() => onOpenContact(c)}
                  title="Abrir o contato"
                  className="w-full text-left py-1.5 rounded-sm hover:bg-muted/40 focus:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                >
                  {body}
                </button>
              ) : (
                <div className="py-1.5">{body}</div>
              )}
            </li>
          );
        })}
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

function OverlapPanel({ segment, others, onExcludeSegment }: OverlapProps) {
  // X109: o operador escolhe até OVERLAP_PICK_MAX segmentos para comparar; sem
  // escolha, compara os primeiros (como antes), limitados por SEGMENT_OVERLAP_MAX.
  const [picked, setPicked] = useState<string[]>(() => others.slice(0, OVERLAP_PICK_MAX).map((o) => o.id));
  const selected = others.filter((o) => picked.includes(o.id));
  const compared = selected.length > 0 ? selected : others.slice(0, OVERLAP_PICK_MAX);
  const overlap = useSegmentOverlap(segment, compared, true);

  function toggle(id: string) {
    setPicked((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      if (cur.length >= OVERLAP_PICK_MAX) return cur;
      return [...cur, id];
    });
  }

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
      <div className="flex flex-wrap gap-1" role="group" aria-label="Segmentos comparados" aria-hidden="false">
        {others.map((o) => {
          const on = compared.some((c) => c.id === o.id);
          const full = !on && compared.length >= OVERLAP_PICK_MAX;
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => toggle(o.id)}
              disabled={full}
              aria-pressed={on}
              className={
                on
                  ? 'h-6 px-2 rounded-full bg-primary/15 text-primary text-3xs inline-flex items-center gap-1'
                  : 'h-6 px-2 rounded-full border border-border/70 text-3xs text-foreground-secondary inline-flex items-center gap-1 disabled:opacity-40'
              }
            >
              <span aria-hidden="true">{o.name}</span>
              <span className="sr-only">Comparar com {o.name}</span>
              {on && <X className="w-2.5 h-2.5" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      {compared.length >= OVERLAP_PICK_MAX && others.length > OVERLAP_PICK_MAX && (
        <p className="text-3xs text-muted-foreground">Comparando {OVERLAP_PICK_MAX} segmentos; desmarque um para comparar outro.</p>
      )}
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
            {row.status === 'ok' && onExcludeSegment && (
              <button
                type="button"
                onClick={() => onExcludeSegment(row.segment)}
                title={`Montar um novo segmento sem os contatos de ${row.segment.name}`}
                className="text-3xs text-primary inline-flex items-center gap-1 hover:underline shrink-0"
              >
                Excluir do público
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

interface OverlapProps extends Props {
  /** Cria um segmento novo = este público MENOS o comparado (`not_in_segment`). */
  onExcludeSegment?: (other: TalkXSegment) => void;
}

export function SegmentAudienceTabs({ segment, others, onOpenContact, onExcludeSegment, activeTab, onTabChange }: OverlapProps) {
  const [localTab, setLocalTab] = useState<'preview' | 'overlap'>('preview');
  const tab = activeTab ?? localTab;
  const setTab = (next: 'preview' | 'overlap') => {
    setLocalTab(next);
    onTabChange?.(next);
  };
  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v === 'overlap' ? 'overlap' : 'preview')}>
      <TabsList className="w-full">
        <TabsTrigger value="preview" className="flex-1 text-xs">Prévia e Contatos</TabsTrigger>
        <TabsTrigger value="overlap" className="flex-1 text-xs">Sobreposição</TabsTrigger>
      </TabsList>
      <TabsContent value="preview">
        <PreviewPanel segment={segment} onOpenContact={onOpenContact} />
      </TabsContent>
      <TabsContent value="overlap">
        <OverlapPanel segment={segment} others={others} onExcludeSegment={onExcludeSegment} />
      </TabsContent>
    </Tabs>
  );
}
