// TalkXRecipientsTable.tsx — N-131/X150: tabela única de destinatários da campanha.
// Lista os destinatários por paginação de cursor (keyset) via RPC
// `talkx_campaign_recipients_page` (hook `useTalkXRecipientsPage`), com filtro por
// status, busca por nome/telefone, "Carregar mais" e KPIs calculados no servidor
// (nunca contados sobre a página carregada). Usada na campanha em andamento (modo
// autônomo, polling de 15 s) e no Monitor (X150: `source` + filtros controlados +
// ações por linha). Sem selo de origem/canal.
import React, { useCallback, useState, type ReactNode } from 'react';
import { Users, Search } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { InitialsAvatar } from '@/components/dashboard/overview/DashboardCard';
import {
  useTalkXRecipientsPage,
  type TalkXRecipientPageRow,
  type UseTalkXRecipientsPageResult,
} from '@/hooks/integrations/useTalkXRecipientsPage';
import { RailCard, StatusPill, RECIPIENT_STATUS, fmtInt, TalkXQueryBoundary, TalkXSkeletonRows } from '../talkxShared';

export type RecipientRow = {
  id: string;
  campaign_id: string;
  contact_id: string;
  status: string;
  /** Coluna "Segmento" — resolvida no container; opcional no cliente. */
  segment_id?: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  error_message: string | null;
  contacts: { name: string | null; phone: string | null } | null;
};

export type RecipientKpis = {
  total: number;
  sent: number;
  delivered: number;
  failed: number;
  pending: number;
  outcome_unknown: number;
};

export type RecipientsPage = {
  rows: RecipientRow[];
  next_cursor: string | null;
  total: number;
  kpis: RecipientKpis;
};

const KPI_CELLS: { key: keyof RecipientKpis; label: string; tone: string }[] = [
  { key: 'total', label: 'Total', tone: 'text-foreground' },
  { key: 'sent', label: 'Enviadas', tone: 'text-dash-green' },
  { key: 'delivered', label: 'Entregues', tone: 'text-primary' },
  { key: 'pending', label: 'Na fila', tone: 'text-foreground-secondary' },
  { key: 'failed', label: 'Falhas', tone: 'text-dash-red' },
  { key: 'outcome_unknown', label: 'A confirmar', tone: 'text-dash-amber' },
];

export type SegmentOption = { id: string; name: string };

interface TalkXRecipientsTableProps {
  campaignId: string;
  /** Resolve o nome legível do segmento (coluna "Segmento"); a base ganhou essa coluna. */
  segmentName?: (id: string | null) => string | null;
  /** Lista de segmentos disponíveis para o filtro de segmento. */
  segments?: SegmentOption[];
  /**
   * X150 — resultado de `useTalkXRecipientsPage` já aberto pelo chamador (o Monitor,
   * que controla o ritmo pelo canal ao vivo e o "Atualizar"). Com ele a tabela não
   * busca nada; os filtros devem vir controlados (`status`, `search`).
   */
  source?: UseTalkXRecipientsPageResult;
  /** Filtro de status controlado (`all` = todos); sem ele a tabela guarda o próprio. */
  status?: string;
  onStatusChange?: (value: string) => void;
  /** Busca controlada; sem ela a tabela guarda a própria. */
  search?: string;
  onSearchChange?: (value: string) => void;
  /** Painel de KPIs da campanha (o Monitor já tem a faixa de KPIs própria). */
  showKpis?: boolean;
  /** Nome acessível do filtro de status. */
  statusAriaLabel?: string;
  /** Avatar do contato na coluna Contato. */
  showAvatar?: boolean;
  /** Linha extra sob o nome (mensagem personalizada, erro do envio). */
  renderContactExtra?: (row: TalkXRecipientPageRow) => ReactNode;
  /** Ações por linha (reenviar, bloquear, abrir conversa); liga a coluna "Ações". */
  renderRowActions?: (row: TalkXRecipientPageRow) => ReactNode;
}

const fmtTime = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—');

export function TalkXRecipientsTable({
  campaignId, segmentName, segments, source, status: statusProp, onStatusChange, search: searchProp, onSearchChange,
  showKpis = true, statusAriaLabel = 'Filtrar por status', showAvatar = false, renderContactExtra, renderRowActions,
}: TalkXRecipientsTableProps) {
  const [localStatus, setLocalStatus] = useState('all');
  const [segmentFilter, setSegmentFilter] = useState('all');
  const [localSearch, setLocalSearch] = useState('');
  const statusFilter = statusProp ?? localStatus;
  const search = searchProp ?? localSearch;

  // Modo autônomo: a própria tabela abre a paginação (polling de 15 s, como antes).
  // Com `source`, o hook interno fica desligado (campaignId null) — sem RPC duplicada.
  const own = useTalkXRecipientsPage({
    campaignId: source ? null : campaignId,
    status: statusFilter,
    segmentId: segmentFilter,
    search,
    refetchInterval: 15_000,
  });
  const page = source ?? own;
  const { rows, total, kpis, hasMore, isLoading, isFetching, isFetchingMore, isError, error } = page;

  // Trocar filtro volta à primeira página: o hook zera os cursores quando o filtro muda.
  const handleStatusChange = useCallback((v: string) => { (onStatusChange ?? setLocalStatus)(v); }, [onStatusChange]);
  const handleSearchChange = useCallback((v: string) => { (onSearchChange ?? setLocalSearch)(v); }, [onSearchChange]);
  const columns = ['Contato', 'Telefone', 'Segmento', 'Status', 'Enviada em', 'Entregue em', ...(renderRowActions ? ['Ações'] : [])];

  return (
    <RailCard title="Destinatários">
      {/* Filtros — sempre visíveis */}
      <div className="px-4 py-3 border-b border-border/40 flex flex-wrap items-center gap-2">
        <div className="flex-1 min-w-[180px] relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <input
            type="text"
            aria-label="Buscar destinatário por nome ou telefone"
            placeholder="Buscar por nome ou telefone..."
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-input/40 border border-border/70 rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        <Select value={statusFilter} onValueChange={handleStatusChange}>
          <SelectTrigger aria-label={statusAriaLabel} className="h-8 w-auto bg-input/40 border-border/70 text-xs min-w-[130px]">
            <SelectValue placeholder="Todos" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os status</SelectItem>
            {Object.entries(RECIPIENT_STATUS).map(([v, m]) => <SelectItem key={v} value={v}>{m.label}</SelectItem>)}
          </SelectContent>
        </Select>
        {segments && segments.length > 0 && (
          <Select value={segmentFilter} onValueChange={setSegmentFilter}>
            <SelectTrigger aria-label="Filtrar por segmento" className="h-8 w-auto bg-input/40 border-border/70 text-xs min-w-[140px]">
              <SelectValue placeholder="Todos os segmentos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os segmentos</SelectItem>
              {segments.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <p className="text-xs text-foreground-secondary">{`${fmtInt(total)} destinatários`}</p>
      </div>

      <TalkXQueryBoundary
        query={{ isLoading, isFetching, isError, error }}
        entity="as informações dos destinatários"
        onRetry={() => page.refetch()}
        skeleton={<div className="p-4"><TalkXSkeletonRows rows={5} /></div>}
        isEmpty={rows.length === 0}
        empty={(
          <div className="p-8 text-center">
            <Users className="w-7 h-7 mx-auto text-muted-foreground mb-2" />
            <p className="text-xs font-semibold text-foreground">Nenhum destinatário nesta campanha.</p>
          </div>
        )}
      >
        {/* Painel KPI — vem pronto do servidor (toda a campanha), nunca das linhas carregadas */}
        {showKpis && (
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 px-4 py-3 border-b border-border/40">
            {KPI_CELLS.map((c) => (
              <div key={c.key} className="text-center">
                <p className={`text-lg font-bold ${c.tone}`}>{fmtInt(kpis[c.key])}</p>
                <p className="text-2xs text-foreground-secondary">{c.label}</p>
              </div>
            ))}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse">
            <thead><tr>
              {columns.map((h) => (
                <th key={h} className="text-left text-2xs font-semibold text-foreground-secondary px-4 py-2">{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-border/40 hover:bg-muted/10">
                  <td className="px-4 py-2.5 text-xs max-w-[220px]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {showAvatar && <InitialsAvatar name={r.contacts?.name || '?'} src={r.contacts?.avatar_url} size={28} />}
                      <div className="min-w-0">
                        <p className="font-medium text-foreground truncate">{r.contacts?.name ?? '—'}</p>
                        {renderContactExtra?.(r)}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-foreground-secondary font-mono">{r.contacts?.phone ?? '—'}</td>
                  <td className="px-4 py-2.5 text-xs text-foreground-secondary truncate max-w-[160px]">{segmentName?.(r.segment_id ?? null) ?? '—'}</td>
                  <td className="px-4 py-2.5 text-xs"><StatusPill status={r.status} map={RECIPIENT_STATUS} /></td>
                  <td className="px-4 py-2.5 text-2xs text-muted-foreground">{fmtTime(r.sent_at)}</td>
                  <td className="px-4 py-2.5 text-2xs text-muted-foreground">{fmtTime(r.delivered_at)}</td>
                  {renderRowActions && <td className="px-4 py-2.5 text-right">{renderRowActions(r)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {hasMore && (
            <div className="p-3 text-center">
              <button type="button" onClick={page.loadMore} disabled={isFetchingMore} className="text-xs font-semibold text-primary hover:underline disabled:opacity-60">
                {isFetchingMore ? 'Carregando…' : 'Carregar mais'}
              </button>
            </div>
          )}
        </div>
      </TalkXQueryBoundary>
    </RailCard>
  );
}
