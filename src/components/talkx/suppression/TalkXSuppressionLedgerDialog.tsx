// TalkXSuppressionLedgerDialog.tsx — "Histórico da supressão" (RPC talkx_suppression_list).
//
// A lista principal da tela mostra só quem ESTÁ na lista (`removed_at IS NULL`) e
// pagina no navegador. Este modal mostra os quatro recortes que o banco já sabe
// separar — na lista, expirados, removidos e todos — com busca e paginação feitas
// no servidor e o nome da campanha que causou a supressão.
//
// As regras de texto e o formato estão em ./talkxSuppressionLedger.ts.

import { useState } from 'react';
import { InitialsAvatar, Pill } from '@/components/dashboard/overview/DashboardCard';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TalkXDialogShell } from '../kit/dialogs';
import { TalkXQueryBoundary, TalkXSkeletonRows } from '../kit/states';
import { TalkXPagination } from '../kit/table';
import { SUPPRESSION_ORIGIN } from '../kit/constants';
import { fmtDateTime } from '../kit/format';
import {
  TALKX_SUPPRESSION_LIST_PAGE_SIZE,
  useTalkXSuppressionList,
} from '@/hooks/integrations/useTalkXSuppressionList';
import {
  LEDGER_STATUS,
  ROTULO_DA_LINHA,
  ROTULO_STATUS,
  TOM_DO_STATUS,
  detalheDaLinha,
  nomeDaLinha,
  resumoDoRecorte,
  type LedgerPayload,
  type LedgerRow,
  type LedgerStatus,
} from './talkxSuppressionLedger';

export interface TalkXSuppressionLedgerListProps {
  payload: LedgerPayload;
  status: LedgerStatus;
}

/** A lista do recorte: uma linha por supressão, com status, motivo e data. */
export function TalkXSuppressionLedgerList({ payload, status }: TalkXSuppressionLedgerListProps) {
  return (
    <div className="space-y-2" data-talkx-suppression-ledger={payload.rows.length > 0 ? 'dados' : 'vazio'}>
      <p className="text-2xs text-foreground-secondary">{resumoDoRecorte(status, payload.total)}</p>
      <ul
        className="flex max-h-[45vh] flex-col divide-y divide-border/50 overflow-auto rounded-lg border border-border/70"
        aria-label="Histórico da supressão medido no servidor"
      >
        {payload.rows.map((row: LedgerRow) => {
          const origem = row.origin ? SUPPRESSION_ORIGIN[row.origin] : undefined;
          const detalhe = detalheDaLinha(row);
          return (
            <li key={row.id} className="flex items-start gap-3 px-3 py-2.5">
              <InitialsAvatar name={nomeDaLinha(row)} size={28} src={row.contactAvatar ?? undefined} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-foreground">{nomeDaLinha(row)}</p>
                <p className="text-2xs text-muted-foreground">
                  {row.phone ?? 'Sem telefone'} · {fmtDateTime(row.createdAt)}
                </p>
                {detalhe !== '' && <p className="mt-0.5 text-2xs text-muted-foreground">{detalhe}</p>}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Pill label={ROTULO_DA_LINHA[row.status]} tone={TOM_DO_STATUS[row.status]} dot />
                <Pill label={row.reasonLabel ?? 'Não informado'} tone={row.reasonTone} />
                {origem && <Pill label={origem.label} tone={origem.tone} />}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface TalkXSuppressionLedgerDialogProps {
  open: boolean;
  onClose: () => void;
}

export function TalkXSuppressionLedgerDialog({ open, onClose }: TalkXSuppressionLedgerDialogProps) {
  const [status, setStatus] = useState<LedgerStatus>('removido');
  const [busca, setBusca] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(TALKX_SUPPRESSION_LIST_PAGE_SIZE);

  const query = useTalkXSuppressionList({ status, busca, page, pageSize, enabled: open });
  const payload = query.data ?? null;

  return (
    <TalkXDialogShell
      open={open}
      onClose={onClose}
      title="Histórico da supressão"
      description="Contado no banco: quem está na lista, quem expirou e quem saiu dela."
      className="max-w-2xl"
    >
      <div className="space-y-3 py-1">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v as LedgerStatus);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Recorte do histórico" className="bg-input/40 border-border/70 sm:w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LEDGER_STATUS.map((s) => (
                <SelectItem key={s} value={s}>
                  {ROTULO_STATUS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por nome, e-mail ou telefone"
            aria-label="Buscar no histórico da supressão"
            className="bg-input/40 border-border/70"
          />
        </div>

        <TalkXQueryBoundary
          query={query}
          entity="histórico da supressão"
          onRetry={() => void query.refetch()}
          skeleton={<TalkXSkeletonRows rows={4} />}
          isEmpty={payload !== null && payload.rows.length === 0}
          empty={
            <p className="py-6 text-center text-xs text-foreground-secondary" data-talkx-suppression-ledger="vazio">
              {resumoDoRecorte(status, 0)}
            </p>
          }
        >
          {payload && <TalkXSuppressionLedgerList payload={payload} status={status} />}
        </TalkXQueryBoundary>

        {payload && payload.total > 0 && (
          <TalkXPagination
            page={page}
            pageSize={pageSize}
            total={payload.total}
            onPage={setPage}
            onPageSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
            noun="registros"
            pageSizes={[10, 25, 50]}
          />
        )}
      </div>
    </TalkXDialogShell>
  );
}
