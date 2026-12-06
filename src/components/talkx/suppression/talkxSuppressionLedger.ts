// talkxSuppressionLedger.ts — regras de texto e formato do "Histórico da supressão".
//
// A lista principal da tela (TalkXSuppression) lê `talkx_blacklist` direto e filtra
// `removed_at IS NULL`: quem SAIU da lista de supressão nunca aparece no painel, e
// não há filtro por origem, motivo, campanha ou data no servidor.
//
// A RPC `public.talkx_suppression_list` já faz tudo isso (admin/supervisor, paginada,
// com o nome do contato e da campanha prontos) e não tinha nenhum chamador no
// repositório. Este arquivo guarda o CÁLCULO e os rótulos; o componente é o
// `TalkXSuppressionLedgerDialog.tsx` (o lint só admite componente em arquivo .tsx).

import type { PillTone } from '../kit/constants';

/** Os quatro recortes que a RPC aceita em `p_status`. */
export const LEDGER_STATUS = ['suprimido', 'expirado', 'removido', 'todos'] as const;
export type LedgerStatus = (typeof LEDGER_STATUS)[number];

export const ROTULO_STATUS: Record<LedgerStatus, string> = {
  suprimido: 'Na lista',
  expirado: 'Expirados',
  removido: 'Removidos',
  todos: 'Todos',
};

/** Status de uma linha: a RPC nunca devolve `todos` aqui. */
export type LedgerRowStatus = Exclude<LedgerStatus, 'todos'>;

export const TOM_DO_STATUS: Record<LedgerRowStatus, PillTone> = {
  suprimido: 'danger',
  expirado: 'warning',
  removido: 'success',
};

export const ROTULO_DA_LINHA: Record<LedgerRowStatus, string> = {
  suprimido: 'Na lista',
  expirado: 'Expirou',
  removido: 'Removido',
};

export interface LedgerRow {
  id: string;
  contactId: string | null;
  contactName: string | null;
  contactEmail: string | null;
  contactAvatar: string | null;
  phone: string | null;
  origin: string | null;
  reasonCode: string | null;
  reasonLabel: string | null;
  reasonTone: PillTone;
  reason: string | null;
  campaignId: string | null;
  campaignName: string | null;
  createdAt: string | null;
  expiresAt: string | null;
  removedAt: string | null;
  status: LedgerRowStatus;
}

export interface LedgerPayload {
  total: number;
  rows: LedgerRow[];
}

export const LEDGER_VAZIO: LedgerPayload = { total: 0, rows: [] };

/**
 * Tom do motivo: a RPC devolve o vocabulário do banco (`destructive`, `primary`),
 * o kit do Talk X usa o dele (`danger`, `violet`). Sem tradução o Pill cairia no
 * `muted` e a tela perderia a severidade que o banco já calculou.
 */
export function tomDoMotivo(tone: unknown): PillTone {
  switch (tone) {
    case 'destructive':
      return 'danger';
    case 'primary':
      return 'violet';
    case 'warning':
      return 'warning';
    case 'info':
      return 'info';
    case 'success':
      return 'success';
    default:
      return 'muted';
  }
}

function texto(valor: unknown): string | null {
  return typeof valor === 'string' && valor.trim() !== '' ? valor : null;
}

function statusDaLinha(valor: unknown): LedgerRowStatus {
  return valor === 'expirado' || valor === 'removido' ? valor : 'suprimido';
}

function inteiro(valor: unknown): number {
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
  if (typeof valor === 'string' && valor.trim() !== '') {
    const n = Number(valor);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

/**
 * `jsonb` da RPC → formato da tela. Linha sem `id` é descartada (não dá para
 * renderizar nem abrir), e resposta fora do formato vira lista vazia em vez de
 * quebrar o painel.
 */
export function mapSuppressionLedger(raw: unknown): LedgerPayload {
  if (raw === null || typeof raw !== 'object') return LEDGER_VAZIO;
  const bruto = raw as { total?: unknown; rows?: unknown };
  const linhas = Array.isArray(bruto.rows) ? bruto.rows : [];

  const rows: LedgerRow[] = [];
  for (const item of linhas) {
    if (item === null || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const id = texto(r.id);
    if (!id) continue;
    rows.push({
      id,
      contactId: texto(r.contact_id),
      contactName: texto(r.contact_name),
      contactEmail: texto(r.contact_email),
      contactAvatar: texto(r.contact_avatar),
      phone: texto(r.phone),
      origin: texto(r.origin),
      reasonCode: texto(r.reason_code),
      reasonLabel: texto(r.reason_label),
      reasonTone: tomDoMotivo(r.reason_tone),
      reason: texto(r.reason),
      campaignId: texto(r.campaign_id),
      campaignName: texto(r.campaign_name),
      createdAt: texto(r.created_at),
      expiresAt: texto(r.expires_at),
      removedAt: texto(r.removed_at),
      status: statusDaLinha(r.status),
    });
  }

  return { total: inteiro(bruto.total), rows };
}

/** Quem é a linha: nome do contato, telefone avulso ou, em último caso, o id. */
export function nomeDaLinha(row: LedgerRow): string {
  return row.contactName ?? row.phone ?? 'Contato sem cadastro';
}

/**
 * A frase do rodapé de cada linha. O motivo escrito à mão (`reason`) só entra
 * quando diz algo diferente do rótulo do código, para a linha não repetir texto.
 */
export function detalheDaLinha(row: LedgerRow): string {
  const partes: string[] = [];
  if (row.reason && row.reason.trim() !== (row.reasonLabel ?? '').trim()) partes.push(row.reason.trim());
  if (row.campaignName) partes.push(`Campanha: ${row.campaignName}`);
  return partes.join(' · ');
}

/** Resumo do recorte, sem inventar número: `total` é o que a RPC contou. */
export function resumoDoRecorte(status: LedgerStatus, total: number): string {
  if (total === 0) {
    return status === 'removido'
      ? 'Ninguém saiu da lista de supressão neste recorte.'
      : 'Nenhuma supressão neste recorte.';
  }
  const plural = total === 1 ? 'registro' : 'registros';
  return `${total} ${plural} em ${ROTULO_STATUS[status].toLowerCase()}, contados no banco.`;
}
