import { useState } from 'react';
import { ChevronDown, ChevronRight, Lock } from 'lucide-react';
import { GhostButton } from '@/components/dashboard/overview/DashboardCard';
import { maskPhone, useTalkXCrm360Universe } from '@/hooks/integrations/useTalkXCrm360Universe';
import { TalkXEmptyState, TalkXQueryBoundary, TalkXSkeletonRows } from './kit/states';

interface Props {
  audienceSource: string;
  /** Contagem do servidor (`talkx_crm360_contact_count`); sem universo, não há o que prever. */
  total: number;
}

/**
 * C8 / X125 — prévia do universo CRM 360° no passo "Público". Só abre (e só consulta)
 * quando a pessoa expande o bloco; o total elegível continua vindo do resumo do servidor.
 */
export function TalkXCrm360UniversePreview({ audienceSource, total }: Props) {
  if (audienceSource !== 'crm360' || total <= 0) return null;
  return <Crm360UniverseBlock />;
}

function Crm360UniverseBlock() {
  const [open, setOpen] = useState(false);
  const query = useTalkXCrm360Universe(open);

  const contacts = query.data?.pages.flatMap((p) => p.contacts) ?? [];
  const code = (query.error as { code?: string } | null)?.code;

  return (
    <div className="mt-4 rounded-xl border border-border/70 bg-input/20">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="talkx-crm360-universe"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-foreground"
      >
        {open ? <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
        Ver contatos do CRM 360°
      </button>
      {open && (
        <div id="talkx-crm360-universe" className="border-t border-border/60 px-3 py-3">
          {query.isError && !query.data && code === '42501' ? (
            <p role="alert" className="flex items-center gap-2 text-xs text-muted-foreground">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Apenas admin e supervisor veem o universo CRM 360°
            </p>
          ) : (
            <TalkXQueryBoundary
              query={{ isLoading: query.isLoading, isFetching: query.isFetching && !query.isFetchingNextPage, isError: query.isError && !query.data, error: query.error }}
              entity="o universo CRM 360°"
              onRetry={() => void query.refetch()}
              skeleton={<TalkXSkeletonRows rows={4} />}
              isEmpty={contacts.length === 0}
              empty={<TalkXEmptyState title="Nenhum contato vinculado elegível" />}
            >
              <ul className="divide-y divide-border/50" aria-label="Contatos do CRM 360°">
                {contacts.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5 text-xs">
                    <span className="font-medium text-foreground">{c.name?.trim() || 'Sem nome'}</span>
                    <span className="font-mono text-muted-foreground">{maskPhone(c.phone)}</span>
                    {c.company && <span className="text-muted-foreground">{c.company}</span>}
                  </li>
                ))}
              </ul>
              {query.isFetchNextPageError && (
                <p role="alert" className="mt-2 text-xs text-dash-red">Não foi possível carregar mais contatos.</p>
              )}
              {query.hasNextPage && (
                <div className="mt-2">
                  <GhostButton onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>
                    {query.isFetchingNextPage ? 'Carregando…' : 'Carregar mais'}
                  </GhostButton>
                </div>
              )}
              <p className="mt-3 text-2xs text-muted-foreground">
                Prévia do universo; o total elegível é calculado ao congelar o público
              </p>
            </TalkXQueryBoundary>
          )}
        </div>
      )}
    </div>
  );
}
