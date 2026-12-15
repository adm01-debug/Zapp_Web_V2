/**
 * X157 — Tela 13 (Campanha Pausada) · aba "Mensagens".
 *
 * Mesma fonte da tela 12 (`useTalkXCampaignMessagesPage`, X141): o snapshot
 * imutável gravado antes do disparo. Nunca reconstitui o texto a partir do
 * template atual — a campanha pode ter sido editada depois de iniciada.
 */
import React, { useState } from 'react';
import { Send } from 'lucide-react';
import { useTalkXCampaignMessagesPage } from '@/hooks/integrations/useTalkXCampaignMessagesPage';
import { fmtDateTime, fmtInt, TalkXQueryBoundary } from '../talkxShared';
import { talkXMessageSnapshotDisplay } from '../talkxMessageSnapshot';

const STATUS_TONE: Record<string, string> = {
  sent: 'text-dash-green', failed: 'text-dash-red', pending: 'text-foreground-secondary',
  delivered: 'text-primary', outcome_unknown: 'text-dash-amber',
};
const STATUS_LABEL: Record<string, string> = {
  sent: 'Enviado', failed: 'Falha', pending: 'Pendente', delivered: 'Entregue',
  outcome_unknown: 'Confirmação pendente',
};

export function TalkXPausedMessagesTab({ campaignId }: { campaignId: string }) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const {
    items: messages, isLoading, isFetching, isError, error, refetch,
    hasMore, isLoadingMore, loadMore,
  } = useTalkXCampaignMessagesPage(campaignId);

  const snapshotCount = messages.filter((message) => Boolean(message.personalized_message?.trim())).length;
  const toggleExpanded = (id: string) => {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="rounded-2xl bg-card border border-border/70 overflow-hidden">
      <TalkXQueryBoundary
        query={{ isLoading, isFetching, isError, error }}
        entity="as mensagens"
        onRetry={() => { void refetch(); }}
        skeleton={<div className="space-y-3 p-4">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-24 bg-muted/40 rounded-xl animate-pulse" />)}</div>}
        isEmpty={messages.length === 0}
        empty={(
          <div className="p-8 text-center">
            <Send className="w-7 h-7 mx-auto text-muted-foreground mb-2" />
            <p className="text-xs font-semibold text-foreground">Nenhum destinatário nesta campanha.</p>
          </div>
        )}
      >
        <div className="px-4 py-3 border-b border-border/40 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[13px] font-bold text-foreground">Mensagens por destinatário</p>
            <p className="text-2xs text-foreground-secondary mt-0.5">Snapshots personalizados e imutáveis gravados antes do disparo.</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-muted/30 px-2.5 py-1 text-2xs font-semibold text-foreground-secondary">
            <Send className="h-3.5 w-3.5 text-primary" />
            {`${snapshotCount} com conteúdo`}
          </span>
        </div>
        <div className="divide-y divide-border/40">
          {messages.map((message) => {
            const materialized = message.personalized_message?.trim() ?? '';
            const canExpand = materialized.length > 360;
            const isExpanded = expandedIds.has(message.id);
            const content = talkXMessageSnapshotDisplay(message.personalized_message, message.status);
            const shownContent = canExpand && !isExpanded ? `${content.slice(0, 360)}…` : content;
            const eventAt = message.delivered_at ?? message.sent_at;

            return (
              <article key={message.id} className="px-4 py-3 hover:bg-muted/10">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <p className="text-xs font-semibold text-foreground">{message.contacts?.name ?? 'Contato indisponível'}</p>
                  <span className="text-2xs font-mono text-foreground-secondary">{message.contacts?.phone ?? '—'}</span>
                  <span className={`ml-auto text-2xs font-semibold ${STATUS_TONE[message.status] ?? 'text-foreground-secondary'}`}>
                    {STATUS_LABEL[message.status] ?? message.status}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-5 text-foreground-secondary">{shownContent}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-3xs text-muted-foreground">
                  {eventAt && <span>{message.delivered_at ? 'Entregue' : 'Enviada'} em {fmtDateTime(eventAt)}</span>}
                  {canExpand && (
                    <button type="button" onClick={() => toggleExpanded(message.id)} className="font-semibold text-primary hover:underline">
                      {isExpanded ? 'Mostrar menos' : 'Ler mensagem completa'}
                    </button>
                  )}
                </div>
                {message.error_message && <p className="mt-2 text-2xs text-dash-red break-words">Falha: {message.error_message}</p>}
              </article>
            );
          })}
        </div>
        <div className="border-t border-border/40 p-3 text-center">
          {hasMore ? (
            <button
              type="button"
              onClick={loadMore}
              disabled={isLoadingMore}
              className="text-2xs font-semibold text-primary hover:underline disabled:opacity-60 disabled:no-underline"
            >
              {isLoadingMore ? 'Carregando…' : 'Carregar mais'}
            </button>
          ) : (
            <p className="text-2xs text-muted-foreground">{`Fim da lista · ${fmtInt(messages.length)} mensagens`}</p>
          )}
        </div>
      </TalkXQueryBoundary>
    </div>
  );
}
