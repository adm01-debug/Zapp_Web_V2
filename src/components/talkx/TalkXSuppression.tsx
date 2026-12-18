import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports
import { supabase } from '@/integrations/supabase/client';
import { fromTable } from '@/lib/supabaseHelpers';
import { escapeOrFilterValue } from '@/lib/postgrestFilters';
import { useDebounce } from '@/hooks/performance/useTimingHooks';
import { useAuth } from '@/hooks/auth/useAuth';
import { useDownloadPermission } from '@/hooks/system/useDownloadPermission';
// X181: "Ver contato" usa o mesmo mecanismo de produto que as Tarefas e o
// Catálogo já usam (evento `open-contact-chat` + view do inbox). O TalkXView
// pode sobrescrever passando `onOpenContact`.
import { openContactChat } from '@/components/catalog/useSendProduct';
import { toast } from 'sonner';
import { ShieldBan, Plus, Trash2, Search, UserX, ShieldCheck, Settings, ListChecks, X, AlertTriangle, UserPlus, UserMinus, PencilLine, FileInput, FileOutput, Activity, Pencil, Eye, Megaphone, RotateCcw, Save, History } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { TalkXDialogShell } from './kit/dialogs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DashboardKpiCard } from '@/components/dashboard/overview/DashboardKpiCard';
import { PrimaryButton, GhostButton, InitialsAvatar, Pill } from '@/components/dashboard/overview/DashboardCard';
import { cn } from '@/lib/utils';
import { IconTile, RailCard, RailAction, MetaRow, StatusPill, TalkXEmptyState, TalkXSkeletonRows, TalkXNoData, FilterBarV2, TalkXPagination, TalkXBulkBar, RowActionsMenu, TalkXConfirmDialog, SUPPRESSION_ORIGIN, Th, Td, fmtInt, fmtDateTime, fmtRelativeDay, type RowAction } from './talkxShared';
import { TalkXQueryBoundary } from './kit/states';
import { useTalkXFilterState } from './kit/useFilterState';
import {
  useTalkXSuppressionActivity, useTalkXSuppressionStats, SUPPRESSION_ACTIVITY_EVENT_TYPES,
  type SuppressionActivityAction, type SuppressionActivityEventType, type SuppressionActivityItem,
  type TalkXSuppressionStat,
} from '@/hooks/integrations/useTalkXSuppression';
import { fetchAllTalkXPages } from '@/hooks/talkx/paginacao';
import {
  fetchTodaTalkXSuppressionList,
  useTalkXSuppressionList,
  type TalkXSuppressionListRow,
} from '@/hooks/integrations/useTalkXSuppression';
import { ProtectionGauge } from './suppression/ProtectionGauge';
import { SuppressionReasonsDialog } from './suppression/SuppressionReasonsDialog';
import { TalkXSuppressionLedgerDialog } from './suppression/TalkXSuppressionLedgerDialog';
import { SuppressionImportDialog, type SuppressionImportPayload } from './suppression/SuppressionImportDialog';
import { baixarListaDeSupressao, chaveDoTelefone } from './suppression/talkxSuppressionFile';
import { useTalkXSuppressionReasons } from '@/hooks/integrations/useTalkXSuppressionReasons';
import { PRESETS_DO_MOCK } from './kit/dialogPresets';

type ReasonCode = 'opt_out' | 'invalid_number' | 'manual' | 'lgpd' | 'no_commercial_permission' | 'bounce';
/** X070: `reason_code` aponta para o catálogo `talkx_suppression_reasons`, que aceita motivos novos. */
type ReasonCodeValue = ReasonCode | (string & {});
type SuppressionStatus = 'suprimido' | 'expirado' | 'removido';
type ExpiryChoice = 'never' | '30' | '90' | 'date';
type EditReasonChoice = ReasonCodeValue | 'keep';
type EditExpiryChoice = ExpiryChoice | 'keep';

interface BlacklistEntry {
  id: string;
  contact_id: string | null;
  /** Telefone da própria supressão: preenchido quando o bloqueio é feito sem contato (eixo do telefone). */
  phone: string | null;
  reason: string | null;
  reason_code: ReasonCodeValue | null;
  blocked_by: string | null;
  created_at: string;
  origin: string;
  campaign_id: string | null;
  /** Nome da campanha de origem (vem da RPC da lista). */
  campaign_name?: string | null;
  expires_at: string | null;
  removed_by: string | null;
  removed_at: string | null;
  /** Rótulo do motivo calculado no servidor (fallback do `reason`). */
  reason_label?: string | null;
  contacts: { name: string; phone: string; company: string | null; avatar_url: string | null } | null;
}

/** Opção "Outro" do seletor do Adicionar: texto livre, sem `reason_code` (o gatilho deriva da origem). */
const OTHER_REASON = '__outro';

// Motivos do enum do banco (`talkx_blacklist_reason`, M:20260910090000) com os
// rótulos que esta tela já usa. A edição grava os dois: `reason_code` (enum, o
// que o motor lê) e `reason` (texto, o que a coluna Motivo mostra).
const REASON_CODES: { code: ReasonCode; label: string }[] = [
  { code: 'opt_out', label: 'Opt-out solicitado' },
  { code: 'invalid_number', label: 'Número inválido / bounce' },
  { code: 'bounce', label: 'Bounce do provedor' },
  { code: 'no_commercial_permission', label: 'Sem permissão comercial' },
  { code: 'lgpd', label: 'LGPD / revogação de consentimento' },
  { code: 'manual', label: 'Bloqueio manual' },
];

// Suprimido/Expirado/Removido — só as cores que o sistema já tem (tokens do Pill).
const SUPPRESSION_STATUS: Record<SuppressionStatus, { label: string; tone: 'danger' | 'warning' | 'muted' }> = {
  suprimido: { label: 'Suprimido', tone: 'danger' },
  expirado: { label: 'Expirado', tone: 'warning' },
  removido: { label: 'Removido', tone: 'muted' },
};

// Teto de contatos devolvidos na busca do modal (mesmo padrão do SLARuleFormDialog)
// e espera antes de ir ao servidor, para não disparar uma consulta por tecla.
const ADD_CONTACT_LIST_LIMIT = 50;
const CONTACT_SEARCH_DEBOUNCE_MS = 300;

/**
 * Situação da linha: removida (soft delete `removed_at`) vence a expiração;
 * `expires_at` no passado é Expirado (não conta como supressão ativa).
 */
function suppressionStatus(entry: Pick<BlacklistEntry, 'removed_at' | 'expires_at'>, now: number = Date.now()): SuppressionStatus {
  if (entry.removed_at) return 'removido';
  if (entry.expires_at && new Date(entry.expires_at).getTime() <= now) return 'expirado';
  return 'suprimido';
}

/** Opt-out/LGPD exige confirmação explícita na remoção (decisão N13). */
function requiresRemovalConfirmation(entry: Pick<BlacklistEntry, 'origin' | 'reason_code'>): boolean {
  return entry.origin === 'optout' || entry.origin === 'lgpd'
    || entry.reason_code === 'opt_out' || entry.reason_code === 'lgpd';
}

/** Telefone do contato vinculado; cai no telefone gravado quando a linha é avulsa. */
function displayPhone(entry: Pick<BlacklistEntry, 'phone' | 'contacts'>): string {
  const digits = (entry.contacts?.phone ?? entry.phone ?? '').replace(/\D/g, '');
  return digits ? `+${digits}` : '—';
}

function displayName(entry: Pick<BlacklistEntry, 'phone' | 'contacts'>): string {
  return entry.contacts?.name ?? displayPhone(entry);
}

/** X176 — linha de `talkx_suppression_list` no formato que a tabela já desenha. */
function listRowToEntry(row: TalkXSuppressionListRow): BlacklistEntry {
  return {
    id: row.id,
    contact_id: row.contact_id,
    phone: row.phone,
    reason: row.reason,
    reason_code: row.reason_code as ReasonCodeValue | null,
    blocked_by: null,
    created_at: row.created_at,
    origin: row.origin,
    campaign_id: row.campaign_id,
    campaign_name: row.campaign_name,
    expires_at: row.expires_at,
    removed_by: null,
    removed_at: row.removed_at,
    reason_label: row.reason_label,
    contacts: row.contact_id || row.contact_name
      ? { name: row.contact_name ?? '', phone: row.phone ?? '', company: null, avatar_url: row.contact_avatar }
      : null,
  };
}

function localDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function todayDateInput(now: number = Date.now()): string {
  return localDateInput(new Date(now));
}

function localDateFromIso(iso: string): string {
  return localDateInput(new Date(iso));
}

function parseEndOfLocalDay(date: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [year, month, day] = date.split('-').map(Number);
  const parsed = new Date(year, month - 1, day, 23, 59, 59, 999);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isPastDateInput(date: string, now: number = Date.now()): boolean {
  return date < todayDateInput(now);
}

/** Expiração escolhida no modal → valor de `expires_at` (null = nunca expira). */
function expiryToIso(choice: ExpiryChoice, date: string, now: number = Date.now()): string | null {
  if (choice === 'never') return null;
  if (choice === 'date') {
    if (!date || isPastDateInput(date, now)) return null;
    return parseEndOfLocalDay(date)?.toISOString() ?? null;
  }
  return new Date(now + Number(choice) * 24 * 60 * 60 * 1000).toISOString();
}

function isProtectedReason(code: ReasonCodeValue): boolean {
  return code === 'opt_out' || code === 'lgpd';
}

function editWeakensProtectedSuppression(entries: BlacklistEntry[], reason: EditReasonChoice, expiry: EditExpiryChoice): boolean {
  if (!entries.some(requiresRemovalConfirmation)) return false;
  const changesProtectedReason = reason !== 'keep' && !isProtectedReason(reason);
  const addsFiniteExpiry = expiry !== 'keep' && expiry !== 'never';
  return changesProtectedReason || addsFiniteExpiry;
}

// Telefone avulso do modal: o banco guarda só dígitos e o aceita de 10 a 15
// (trigger de talkx_blacklist), então a tela valida a mesma faixa antes de
// habilitar o envio e aplica a máscara brasileira durante a digitação.
const PHONE_MIN_DIGITS = 10;
const PHONE_MAX_DIGITS = 15;

/** Só os dígitos — é a forma que o banco guarda em `talkx_blacklist.phone`. */
function phoneDigits(value: string): string {
  return value.replace(/\D/g, '');
}

/** Máscara brasileira durante a digitação: (11) 91234-5678. */
function formatPhoneMask(digits: string): string {
  const d = phoneDigits(digits).slice(0, PHONE_MAX_DIGITS);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  const base = `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7, 11)}`;
  return d.length > 11 ? `${base} ${d.slice(11)}` : base;
}

/**
 * Chave de comparação de telefone — SÓ para achar duplicado e habilitar o
 * botão; nunca é o que vai para o banco. O DDD + número são os últimos 11
 * dígitos tanto no telefone avulso quanto no telefone do contato cadastrado
 * (que vem com o +55), então comparar o fim não acusa duplicado errado nem
 * deixa passar o repetido. Abaixo de 10 dígitos não é telefone válido: não
 * gera chave.
 */
function phoneKey(value: string | null | undefined): string | null {
  const d = phoneDigits(value ?? '');
  if (d.length < PHONE_MIN_DIGITS) return null;
  return d.length >= 11 ? d.slice(-11) : d;
}

/* ------------------------------------------------------------------ */
/* X184 — Atividade recente: trilha de supressão lida dos eventos de  */
/* entidade gravados em `talkx_campaign_events`                       */
/* ------------------------------------------------------------------ */

/** Itens do rail ("os 5 últimos") e do histórico paginado do modal. */
const ACTIVITY_RAIL_LIMIT = 5;
const ACTIVITY_HISTORY_PAGE_SIZE = 20;

/** Rótulo do filtro de tipo do histórico, na linguagem da tela. */
const ACTIVITY_FILTER_LABELS: Record<SuppressionActivityEventType, string> = {
  suppression_add: 'Adicionado',
  suppression_remove: 'Removido',
  suppression_update: 'Motivo atualizado',
  suppression_import: 'Importação',
  suppression_export: 'Exportação',
};

/** Ícone e cor por ação da trilha — só tokens que o sistema já tem. */
const ACTIVITY_ICON: Record<SuppressionActivityAction | 'other', LucideIcon> = {
  add: UserPlus, remove: UserMinus, update: PencilLine, import: FileInput, export: FileOutput, other: Activity,
};
const ACTIVITY_STYLE: Record<SuppressionActivityAction | 'other', string> = {
  add: 'bg-dash-green/10 text-dash-green',
  remove: 'bg-dash-red/10 text-dash-red',
  update: 'bg-dash-amber/10 text-dash-amber',
  import: 'bg-primary/10 text-primary',
  export: 'bg-violeta/15 text-[hsl(var(--violeta-text))]',
  other: 'bg-muted/40 text-foreground-secondary',
};

const activityKey = (item: SuppressionActivityItem) => item.action ?? 'other';

/** Uma linha da trilha: ação (ícone), título, contato e data relativa. */
function ActivityLine({ item, showActor = false }: { item: SuppressionActivityItem; showActor?: boolean }) {
  const key = activityKey(item);
  const Icon = ACTIVITY_ICON[key];
  return (
    <div className="flex gap-2.5 min-w-0">
      <span className={cn('w-6 h-6 rounded-full flex items-center justify-center shrink-0', ACTIVITY_STYLE[key])}>
        <Icon className="w-3.5 h-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-foreground truncate">{item.title}</p>
        <p className="text-2xs text-foreground-secondary truncate">{item.contactLabel ?? '—'}</p>
        <p className="text-2xs text-muted-foreground truncate">
          {fmtRelativeDay(item.createdAt)}{showActor && item.actorName ? ` · ${item.actorName}` : ''}
        </p>
      </div>
    </div>
  );
}

export function TalkXSuppression({ onOpenContact, onOpenCampaign }: {
  /** Abre a conversa do contato; vem do TalkXView (padrão: mecanismo do produto). */
  onOpenContact?: (contactId: string) => void;
  /** Abre a campanha de origem; vem do TalkXView. Sem ele a ação fica desabilitada. */
  onOpenCampaign?: (campaignId: string) => void;
} = {}) {
  const qc = useQueryClient();
  const { values: filterValues, setValue: setFilterValue, query: search, setQuery: setSearch, hasActive, clear: clearFilters } = useTalkXFilterState('talkx.suppression.filters', { origin: 'all', motivo: 'all' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [showAdd, setShowAdd] = useState(false);
  const [removing, setRemoving] = useState<{ ids: string[]; entries: BlacklistEntry[] } | null>(null);
  const [editing, setEditing] = useState<{ ids: string[]; bulk: boolean } | null>(null);
  const [addTab, setAddTab] = useState<'contact' | 'phone'>('contact');
  const [addContactId, setAddContactId] = useState('');
  const [addPhone, setAddPhone] = useState('');
  // Code do motivo escolhido no Adicionar ('' = o primeiro ativo do catálogo).
  const [addReason, setAddReason] = useState('');
  const [addCustomReason, setAddCustomReason] = useState('');
  const [addOrigin, setAddOrigin] = useState<'manual'|'lgpd'>('manual');
  const [contactSearch, setContactSearch] = useState('');
  const [showReasons, setShowReasons] = useState(false);
  const [editReason, setEditReason] = useState<EditReasonChoice>('keep');
  const [editExpiry, setEditExpiry] = useState<EditExpiryChoice>('keep');
  const [editDate, setEditDate] = useState('');
  const debouncedContactSearch = useDebounce(contactSearch.trim(), CONTACT_SEARCH_DEBOUNCE_MS);

  // A seleção em massa vale para a página visitada: guardar a chave (página,
  // tamanho, busca e filtros) junto dos ids faz a marcação sumir sozinha quando
  // qualquer um muda — sem efeito de sincronização.
  const selectionKey = `${page}|${pageSize}|${search}|${filterValues.origin}|${filterValues.motivo}`;
  const [selection, setSelection] = useState<{ key: string; ids: Set<string> }>({ key: selectionKey, ids: new Set<string>() });
  const selected: ReadonlySet<string> = selection.key === selectionKey ? selection.ids : new Set<string>();
  const setSelectedIds = (ids: Set<string>) => setSelection({ key: selectionKey, ids });

  /**
   * Limpa o formulário do modal Adicionar. É o MESMO reset nos três caminhos
   * que fecham o modal: `onOpenChange` (Esc, clique fora), o botão Cancelar e o
   * sucesso do envio — antes o Cancelar fechava com `setShowAdd(false)` e
   * deixava aba, telefone e busca preenchidos para a próxima abertura.
   */
  const resetAddForm = () => {
    setAddTab('contact');
    setAddPhone('');
    setAddContactId('');
    setContactSearch('');
    setAddReason('');
    setAddCustomReason('');
    setAddOrigin('manual');
  };

  // X184 — trilha da lista: os 5 últimos itens no rail e o histórico do modal.
  // O filtro e a página entram na chave da consulta, então cada recorte tem o
  // seu próprio resultado (a resposta de uma página antiga não sobrescreve a nova).
  const [showHistory, setShowHistory] = useState(false);
  const [showLedger, setShowLedger] = useState(false);
  // X176 — "Saiba mais" era `href="#"` (link morto): agora abre a explicação do comportamento.
  const [showHelp, setShowHelp] = useState(false);
  // E53 — importar/exportar a lista em CSV (o inventário marcava só o "Adicionar"
  // individual; quem chega com planilha de opt-outs não tinha por onde entrar).
  const [showImport, setShowImport] = useState(false);
  /** X176 — a exportação varre a lista inteira no servidor; trava o botão enquanto isso. */
  const [exportando, setExportando] = useState(false);
  // X183 — exportar a lista expõe telefones; mesma guarda de LGPD que os outros
  // exports do Talk X (TalkXTemplates, TalkXCampaignReport).
  const { canDownload } = useDownloadPermission();
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(ACTIVITY_HISTORY_PAGE_SIZE);
  const [historyType, setHistoryType] = useState<SuppressionActivityEventType | 'all'>('all');
  const activity = useTalkXSuppressionActivity({ limit: ACTIVITY_RAIL_LIMIT });
  const history = useTalkXSuppressionActivity({
    limit: historyPageSize, page: historyPage - 1, eventType: historyType, enabled: showHistory,
  });

  // X176 — a lista vem de `talkx_suppression_list` (busca, origem, motivo,
  // ordenação, status e paginação no servidor). Antes a tela puxava a tabela
  // inteira em páginas de 1000 e não abria acima do teto do PostgREST.
  const debouncedSearch = useDebounce(search.trim(), CONTACT_SEARCH_DEBOUNCE_MS);
  // Os filtros entram na chave da consulta como estão (origem/motivo), então a
  // RPC repete exatamente o que a tela mostra.
  const list = useTalkXSuppressionList({
    busca: debouncedSearch || null,
    origens: filterValues.origin !== 'all' ? [filterValues.origin] : null,
    motivos: filterValues.motivo !== 'all' ? [filterValues.motivo] : null,
    status: 'suprimido',
    ordenacao: 'data',
    direcao: 'desc',
    limite: pageSize,
    offset: (page - 1) * pageSize,
  });
  const { isLoading, isError, error, refetch } = list;
  const total = list.total;
  // A tabela, a seleção e os modais seguem trabalhando com a lista de linhas;
  // o que vem do servidor é só a página atual (o `total` cuida da paginação).
  const blacklist: BlacklistEntry[] = useMemo(() => list.rows.map(listRowToEntry), [list.rows]);

  const { data: availableContacts = [] } = useQuery({
    queryKey: ['contacts-for-blacklist', debouncedContactSearch],
    queryFn: async () => {
      let query = supabase.from('contacts').select('id, name, phone, company').not('phone', 'is', null);
      if (debouncedContactSearch) {
        const term = escapeOrFilterValue(`%${debouncedContactSearch}%`);
        query = query.or(`name.ilike.${term},phone.ilike.${term}`);
      }
      const { data } = await query.order('name').limit(ADD_CONTACT_LIST_LIMIT);
      return data || [];
    },
    enabled: showAdd,
  });

  const blacklistedIds = useMemo(() => new Set(blacklist.map((b) => b.contact_id)), [blacklist]);
  const nonBlocked = useMemo(() => availableContacts.filter((c) => !blacklistedIds.has(c.id)), [availableContacts, blacklistedIds]);

  // Telefone avulso: válido a partir de 10 dígitos; duplicado é o telefone que
  // já está na lista (avulso ou do contato cadastrado), antes mesmo de enviar.
  // `addPhoneKey` existe SÓ para isso — o envio grava os dígitos completos.
  const addPhoneKey = useMemo(() => phoneKey(addPhone), [addPhone]);
  const addPhoneDuplicate = useMemo(
    () => (addPhoneKey ? blacklist.some((b) => phoneKey(b.phone) === addPhoneKey || phoneKey(b.contacts?.phone) === addPhoneKey) : false),
    [blacklist, addPhoneKey],
  );

  // X070 — catálogo de motivos (`talkx_suppression_reasons`): seletor do
  // Adicionar e modal "Gerenciar motivos". Sem catálogo, os motivos do sistema.
  const reasonsCatalog = useTalkXSuppressionReasons();
  const { reasons: catalogReasons, activeReasons } = reasonsCatalog;
  const addReasonCode = addReason === OTHER_REASON || activeReasons.some((r) => r.code === addReason)
    ? addReason
    : (activeReasons[0]?.code ?? OTHER_REASON);

  /**
   * Uso por motivo: registros ativos por `reason_code`. Linha antiga sem code
   * cai no motivo de mesmo rótulo — os rótulos do seed diferem do texto
   * histórico, então contar só pelo texto zerava o uso.
   */
  const reasonUsage = useMemo(() => {
    const usage = new Map<string, number>();
    for (const b of blacklist) {
      const text = (b.reason ?? '').trim();
      const code = b.reason_code ?? catalogReasons.find((r) => r.label === text)?.code;
      if (code) usage.set(code, (usage.get(code) ?? 0) + 1);
    }
    return usage;
  }, [blacklist, catalogReasons]);

  const filterDefs = useMemo(() => [
    { key: 'origin', label: 'Todas as origens', allLabel: 'Todas as origens', options: Object.entries(SUPPRESSION_ORIGIN).map(([v, m]) => ({ value: v, label: m.label })) },
  ], []);

  // X176 — a busca já foi aplicada no servidor, então "nenhum resultado" depende
  // de haver termo OU filtro ativo: sem isso o vazio seria o estado da consulta.
  const filteredOrSearched = Boolean(search.trim()) || hasActive;
  const paged = blacklist;
  const pageIds = paged.map((b) => b.id);
  const allOnPageSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const toggleAllOnPage = () => {
    const next = new Set(selected);
    if (allOnPageSelected) pageIds.forEach((id) => next.delete(id)); else pageIds.forEach((id) => next.add(id));
    setSelectedIds(next);
  };
  const toggleOne = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelectedIds(next);
  };
  const selectedEntries = blacklist.filter((b) => selected.has(b.id));


  // X179 — os quatro KPIs e o Centro de proteção leem `talkx_suppression_stats`
  // (X176): valor da janela, mini-barras da série e variação contra o período
  // anterior. A variação fica oculta quando o período anterior é zero.
  const { data: stats, isLoading: statsLoading } = useTalkXSuppressionStats();
  // Sem resposta do servidor (`stats` indefinido no carregamento ou no erro da
  // RPC, ou `data: null`) nenhum número é inventado: o ausente vira "—", nunca 0
  // — nem no rail ("0 campanhas protegidas") nem na fração do medidor.
  const fmtStat = (stat: TalkXSuppressionStat | undefined) => (stat ? fmtInt(stat.value) : '—');
  const kpiProps = (stat: TalkXSuppressionStat | undefined) => ({
    value: fmtStat(stat),
    delta: stat && stat.previous > 0
      ? { pct: Math.round(((stat.value - stat.previous) / stat.previous) * 100), label: 'vs. período anterior' }
      : null,
    bars: stat && stat.series.length >= 2 ? stat.series : null,
  });
  const protectedCount = stats?.protected?.value ?? null;
  const protectedStarted = stats?.protected?.total_started ?? null;
  const railNumbers = [
    { label: 'Suprimidos', value: fmtStat(stats?.active), icon: UserX, color: 'red' as const },
    { label: 'Opt-outs', value: fmtStat(stats?.optouts), icon: ShieldBan, color: 'red' as const },
    { label: 'Manuais', value: fmtStat(stats?.manual), icon: UserMinus, color: 'amber' as const },
    { label: 'Protegidas', value: fmtStat(stats?.protected), icon: ShieldCheck, color: 'green' as const },
  ];

  // Autoria sai do perfil ativo (profiles.id), como em useTalkXSegments: as
  // colunas blocked_by/removed_by referenciam profiles(id) e o id do
  // auth.users nao e o mesmo id — 0 dos 6 perfis tem id = user_id (conferido
  // no banco canonico), entao gravar auth.uid() violava a FK e o "Adicionar
  // contato" da supressao falhava em producao (P1-4 da auditoria).
  const { profile } = useAuth();

  const invalidateList = () => {
    qc.invalidateQueries({ queryKey: ['talkx-blacklist'] });
    qc.invalidateQueries({ queryKey: ['talkx-suppression-activity'] });
  };

  const addMutation = useMutation({
    mutationFn: async () => {
      const chosen = activeReasons.find((r) => r.code === addReasonCode);
      const finalReason = chosen ? chosen.label : addCustomReason.trim() || 'Outro';
      // X070: o motivo do catálogo vai como `reason_code`. Origem LGPD continua
      // gravando 'lgpd' (o que o motor lê); "Outro" deixa o gatilho derivar da origem.
      const reasonCode = addOrigin === 'lgpd' ? 'lgpd' : chosen?.code;
      // Telefone avulso vai com TODOS os dígitos válidos (10 a 15). `addPhoneKey`
      // corta para os últimos 11 só para comparar duplicado — usá-lo aqui salvava
      // `5511998877665` truncado e a supressão não batia nas funções de banco que
      // comparam o telefone inteiro.
      const payload = addTab === 'phone'
        ? { phone: phoneDigits(addPhone), contact_id: null, reason: finalReason, blocked_by: profile?.id ?? null, origin: addOrigin }
        : { contact_id: addContactId, reason: finalReason, blocked_by: profile?.id ?? null, origin: addOrigin };
      const { error } = await fromTable('talkx_blacklist').insert(reasonCode ? { ...payload, reason_code: reasonCode } : payload);
      if (error) throw error;
    },
    onSuccess: () => { invalidateList(); toast.success('Contato adicionado à lista de supressão'); setShowAdd(false); resetAddForm(); },
    onError: (e: Error & { code?: string }) => toast.error(e.code === '23505' ? 'Este contato já está na lista de supressão' : `Erro: ${e.message}`),
  });

  /**
   * E53 — gravação em massa. Usa o MESMO formato do "Adicionar" (`phone` com
   * todos os dígitos, `blocked_by` do perfil, `reason` + `reason_code`), em lotes
   * de 100. O lote pode bater no índice único de telefone ativo quando outra
   * aba suprimiu o número no meio do caminho; nesse caso cai linha a linha para
   * não perder o arquivo inteiro por causa de um repetido.
   */
  const importMutation = useMutation({
    mutationFn: async ({ rows, reasonCode }: { rows: SuppressionImportPayload[]; reasonCode: string }) => {
      const code = reasonCode || undefined;
      const linhas = rows.map((r) => ({
        phone: r.telefone.replace(/\D/g, ''),
        contact_id: null,
        reason: r.motivo || 'Importado de planilha',
        blocked_by: profile?.id ?? null,
        origin: 'list',
        ...(code ? { reason_code: code } : {}),
      }));
      let inseridos = 0;
      let falhas = 0;
      const LOTE = 100;
      for (let i = 0; i < linhas.length; i += LOTE) {
        const lote = linhas.slice(i, i + LOTE);
        const { error } = await fromTable('talkx_blacklist').insert(lote);
        if (!error) { inseridos += lote.length; continue; }
        if (error.code !== '23505') throw error;
        for (const linha of lote) {
          const { error: erroLinha } = await fromTable('talkx_blacklist').insert(linha);
          if (erroLinha) falhas++; else inseridos++;
        }
      }
      return { inseridos, falhas };
    },
    onSuccess: () => { invalidateList(); },
  });

  /** Chaves já suprimidas — o diálogo usa para não contar duas vezes o mesmo número. */
  const chavesSuprimidas = useMemo(() => {
    const set = new Set<string>();
    for (const b of blacklist) {
      const chave = chaveDoTelefone(b.contacts?.phone ?? b.phone ?? '');
      if (chave) set.add(chave);
    }
    return set;
  }, [blacklist]);

  /**
   * E53 — a planilha sai com os campos que a própria tela mostra, para auditar/migrar.
   *
   * X176 — e sai com a lista INTEIRA do recorte, não com a página aberta. A tela
   * lê 25 linhas por vez; antes o CSV era montado a partir dessas 25, então quem
   * tivesse 800 suprimidos baixava 25 e levava o arquivo como se fosse a lista.
   * Numa lista de supressão isso é grave: é ela que prova quem pediu para não
   * ser contatado. Os filtros abertos (busca, origem, motivo) vão junto, para a
   * planilha corresponder ao que está na tela.
   */
  const exportarLista = async () => {
    if (exportando) return;
    setExportando(true);
    try {
      const { rows } = await fetchTodaTalkXSuppressionList({
        busca: debouncedSearch || null,
        origens: filterValues.origin !== 'all' ? [filterValues.origin] : null,
        motivos: filterValues.motivo !== 'all' ? [filterValues.motivo] : null,
        status: 'suprimido',
        ordenacao: 'data',
        direcao: 'desc',
      });
      const ativos = rows.map(listRowToEntry).filter((b) => suppressionStatus(b) === 'suprimido');
      if (ativos.length === 0) { toast.error('Não há contatos suprimidos para exportar'); return; }
      baixarListaDeSupressao(ativos.map((b) => ({
        telefone: (b.contacts?.phone ?? b.phone ?? '').replace(/\D/g, ''),
        nome: b.contacts?.name ?? null,
        motivo: b.reason_label ?? b.reason ?? null,
        origem: SUPPRESSION_ORIGIN[b.origin as keyof typeof SUPPRESSION_ORIGIN]?.label ?? b.origin,
        expiraEm: b.expires_at,
        adicionadoEm: b.created_at,
      })));
      toast.success(`${ativos.length} contato(s) exportado(s)`);
    } catch (e) {
      // Falhou no meio = planilha incompleta. Não baixa nada: é melhor não ter
      // arquivo do que ter um que parece a lista e não é.
      toast.error(`Não foi possível exportar a lista: ${(e as Error).message}`);
    } finally {
      setExportando(false);
    }
  };

  const addReady = addTab === 'phone' ? Boolean(addPhoneKey) && !addPhoneDuplicate : Boolean(addContactId);

  /** Toda alteração da lista é uma única atualização por ids (1 ou N linhas). */
  const updateEntries = async (ids: string[], payload: Record<string, unknown>) => {
    const { error } = await fromTable('talkx_blacklist').update(payload).in('id', ids);
    if (error) throw error;
  };

  // "Desfazer" do aviso de remoção (10 s): devolve a linha ao estado ativo.
  const restoreMutation = useMutation({
    mutationFn: async (ids: string[]) => updateEntries(ids, { removed_by: null, removed_at: null, removal_reason: null }),
    onSuccess: () => { invalidateList(); toast.success('Contato de volta à lista de supressão'); },
    onError: (e: Error) => toast.error(`Erro: ${e.message}`),
  });

  // X071 — a remoção é soft delete (o banco recusa DELETE) e grava o motivo
  // digitado em `removal_reason`, que fica na linha e na trilha de auditoria.
  const removeMutation = useMutation({
    mutationFn: async ({ ids, reason }: { ids: string[]; reason: string }) => updateEntries(ids, {
      removed_by: profile?.id ?? null,
      removed_at: new Date().toISOString(),
      removal_reason: reason.trim() || null,
    }),
    onSuccess: (_data, { ids }) => {
      invalidateList();
      setRemoving(null);
      setSelectedIds(new Set<string>());
      toast.success(ids.length > 1 ? `${ids.length} contatos removidos da lista de supressão` : 'Contato removido da lista de supressão', {
        duration: 10000,
        action: { label: 'Desfazer', onClick: () => restoreMutation.mutate(ids) },
      });
    },
    onError: (e: Error) => { setRemoving(null); toast.error(`Erro: ${e.message}`); },
  });

  // Reativar vale para Removido e Expirado: volta a ativo sem prazo (nunca expira).
  const reactivateMutation = useMutation({
    mutationFn: async (entry: BlacklistEntry) => updateEntries([entry.id], { removed_by: null, removed_at: null, expires_at: null, removal_reason: null }),
    onSuccess: () => { invalidateList(); toast.success('Supressão reativada'); },
    onError: (e: Error) => toast.error(`Erro: ${e.message}`),
  });

  const editMutation = useMutation({
    mutationFn: async (input: { ids: string[]; payload: Record<string, unknown> }) => updateEntries(input.ids, input.payload),
    onSuccess: () => { invalidateList(); setEditing(null); toast.success('Supressão atualizada'); },
    onError: (e: Error) => toast.error(`Erro: ${e.message}`),
  });

  const openEdit = (entry: BlacklistEntry) => {
    setEditReason(entry.reason_code ?? 'manual');
    if (entry.expires_at) {
      setEditExpiry('date');
      setEditDate(localDateFromIso(entry.expires_at));
    } else {
      setEditExpiry('never');
      setEditDate('');
    }
    setEditing({ ids: [entry.id], bulk: false });
  };

  const openBulkEdit = () => {
    setEditReason('keep');
    setEditExpiry('keep');
    setEditDate('');
    setEditing({ ids: [...selected], bulk: true });
  };

  const saveEdit = () => {
    if (!editing) return;
    if (editExpiry === 'date' && (!editDate || isPastDateInput(editDate))) {
      toast.error('Escolha uma data de expiração de hoje em diante.');
      return;
    }
    const targets = blacklist.filter((b) => editing.ids.includes(b.id));
    if (editWeakensProtectedSuppression(targets, editReason, editExpiry)) {
      toast.error('Opt-out/LGPD não pode ser afrouxado pela edição; remova com a confirmação obrigatória.');
      return;
    }
    const payload: Record<string, unknown> = {};
    if (editReason !== 'keep') {
      const label = REASON_CODES.find((r) => r.code === editReason)?.label
        ?? catalogReasons.find((r) => r.code === editReason)?.label ?? editReason;
      payload.reason = label;
      payload.reason_code = editReason;
    }
    if (editExpiry !== 'keep') payload.expires_at = expiryToIso(editExpiry, editDate);
    if (Object.keys(payload).length === 0) { setEditing(null); return; }
    editMutation.mutate({ ids: editing.ids, payload });
  };

  const openRemove = (entries: BlacklistEntry[]) => setRemoving({ ids: entries.map((e) => e.id), entries });

  const rowActions = (b: BlacklistEntry): RowAction[] => {
    const status = suppressionStatus(b);
    const actions: RowAction[] = [
      { label: 'Editar motivo e expiração', icon: Pencil, onSelect: () => openEdit(b) },
      // Telefone avulso não tem contato para abrir.
      { label: 'Ver contato', icon: Eye, onSelect: () => (onOpenContact ?? openContactChat)(b.contact_id as string), disabled: !b.contact_id },
    ];
    if (b.campaign_id) actions.push({ label: 'Ver campanha', icon: Megaphone, onSelect: () => onOpenCampaign?.(b.campaign_id as string), disabled: !onOpenCampaign });
    if (status !== 'suprimido') actions.push({ label: 'Reativar', icon: RotateCcw, onSelect: () => reactivateMutation.mutate(b) });
    actions.push({ label: 'Remover da lista', icon: Trash2, danger: true, onSelect: () => openRemove([b]) });
    return actions;
  };

  const removingEntries = removing?.entries ?? [];
  const removingIsBulk = removingEntries.length > 1;
  const removingNeedsCheck = removingEntries.some(requiresRemovalConfirmation);
  const removingDetails = removing && !removingIsBulk
    ? [
        { label: 'Contato', value: displayName(removingEntries[0]) },
        { label: 'Telefone', value: displayPhone(removingEntries[0]) },
        { label: 'Motivo', value: removingEntries[0].reason ?? '—' },
      ]
    : [];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_280px] gap-4 min-w-0">
      <div className="min-w-0 space-y-4">
        {/* X179 — os 4 KPIs leem `talkx_suppression_stats`: valor da janela,
            mini-barras da série e variação contra o período anterior. Período
            anterior zerado esconde a variação; sem campanha iniciada,
            "Campanhas protegidas" mostra o estado "Sem dados ainda" do kit (A9). */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <DashboardKpiCard size="hero" index={0} label="Contatos suprimidos" tile="red" icon={UserX} barsColor="red" isLoading={statsLoading} {...kpiProps(stats?.active)} />
          <DashboardKpiCard size="hero" index={1} label="Opt-outs 30 dias" tile="red" icon={ShieldBan} barsColor="red" isLoading={statsLoading} {...kpiProps(stats?.optouts)} />
          <DashboardKpiCard size="hero" index={2} label="Bloqueios manuais" tile="amber" icon={UserMinus} barsColor="amber" isLoading={statsLoading} {...kpiProps(stats?.manual)} />
          {stats?.protected?.total_started === 0 ? (
            <div className="min-h-[132px]"><TalkXNoData hint="Campanhas protegidas" /></div>
          ) : (
            <DashboardKpiCard size="hero" index={3} label="Campanhas protegidas" tile="green" icon={ShieldCheck} barsColor="green" isLoading={statsLoading} {...kpiProps(stats?.protected)} />
          )}
        </div>

        <FilterBarV2
          search={search} onSearch={(v) => { setSearch(v); setPage(1); }} placeholder="Buscar por contato, telefone ou e-mail…"
          filters={filterDefs} values={filterValues} onFilter={(k, v) => { setFilterValue(k as 'origin' | 'motivo', v); setPage(1); }}
          hasActive={hasActive} onClear={() => { clearFilters(); setPage(1); }}
        />

        <TalkXBulkBar
          count={selected.size}
          onClear={() => setSelectedIds(new Set<string>())}
          actions={
            <>
              <GhostButton size="sm" icon={Pencil} onClick={openBulkEdit}>Alterar motivo</GhostButton>
              <GhostButton size="sm" icon={Trash2} onClick={() => openRemove(selectedEntries)}>Remover</GhostButton>
            </>
          }
        />

        <section className="rounded-2xl bg-card border border-border/70 overflow-hidden">
          <TalkXQueryBoundary
            query={{ isLoading, isError, error }}
            entity="os contatos suprimidos"
            onRetry={() => refetch()}
            skeleton={<div className="p-4"><TalkXSkeletonRows rows={5} /></div>}
            isEmpty={blacklist.length === 0 && !filteredOrSearched}
            empty={<div className="p-4"><TalkXEmptyState icon={ShieldCheck} title="Nenhum contato na lista de supressão" description="Contatos suprimidos são automaticamente excluídos de todos os envios de campanhas, segmentos e automações." /></div>}
          >
           {paged.length === 0 ? (<div className="p-4"><TalkXEmptyState icon={Search} title="Nenhum resultado" /></div>)
           : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse">
                <thead className="bg-muted/20 border-b border-border/60"><tr>
                  <Th className="w-10"><input type="checkbox" checked={allOnPageSelected} onChange={toggleAllOnPage} aria-label="Selecionar todos os contatos da página" className="w-3.5 h-3.5 accent-primary cursor-pointer" /></Th>
                  <Th>Contato</Th><Th>Telefone</Th><Th>Origem</Th><Th>Motivo</Th><Th>Campanha</Th><Th>Data</Th><Th>Status</Th><Th className="text-right">Ações</Th>
                </tr></thead>
                <tbody>
                  {paged.map((b) => {
                    const om = SUPPRESSION_ORIGIN[b.origin] ?? { label: b.origin, tone: 'muted' as const };
                    const status = SUPPRESSION_STATUS[suppressionStatus(b)];
                    const name = displayName(b);
                    return (
                      <tr key={b.id} className={cn('border-b border-border/40 transition-colors', selected.has(b.id) ? 'bg-primary/5' : 'hover:bg-muted/20')}>
                        <Td><input type="checkbox" checked={selected.has(b.id)} onChange={() => toggleOne(b.id)} aria-label={`Selecionar ${name}`} className="w-3.5 h-3.5 accent-primary cursor-pointer" /></Td>
                        <Td>
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-dash-red/10 flex items-center justify-center text-xs font-bold text-dash-red shrink-0">{b.contacts?.avatar_url ? <img src={b.contacts.avatar_url} alt="" className="w-full h-full rounded-full object-cover" loading="lazy" decoding="async" /> : (b.contacts?.name || '?')[0].toUpperCase()}</div>
                            <div className="min-w-0"><p className="text-[13px] font-medium text-foreground truncate">{b.contacts?.name || 'Sem contato vinculado'}</p><p className="text-2xs text-foreground-secondary truncate">{b.contacts?.company}</p></div>
                          </div>
                        </Td>
                        <Td><span className="text-xs text-foreground-secondary">{displayPhone(b)}</span></Td>
                        <Td><Pill label={om.label} tone={om.tone} /></Td>
                        <Td><span className="text-xs text-foreground-secondary max-w-[180px] block truncate">{b.reason || '—'}</span></Td>
                        <Td><span className="text-2xs text-foreground-secondary">{b.campaign_name ?? (b.campaign_id ? 'Campanha' : '—')}</span></Td>
                        <Td><span className="text-xs text-foreground-secondary">{fmtDateTime(b.created_at)}</span></Td>
                        <Td><Pill label={status.label} tone={status.tone} dot /></Td>
                        <Td className="text-right">
                          <div className="flex justify-end"><RowActionsMenu actions={rowActions(b)} label={`Ações de ${name}`} /></div>
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          </TalkXQueryBoundary>
          {total > 0 && <div className="px-4 pb-4 pt-2 border-t border-border/50"><TalkXPagination page={page} pageSize={pageSize} total={total} onPage={setPage} onPageSize={(n) => { setPageSize(n); setPage(1); }} noun="contatos suprimidos" /></div>}
        </section>
      </div>

      {/* Rail: ações da lista (SH:242) + proteção + trilha */}
      <div className="space-y-4 min-w-0">
        <RailCard icon={ListChecks} color="violet" title="Ações da lista" subtitle="Adicionar contatos e personalizar os motivos">
          <div className="flex flex-col gap-2">
            <RailAction icon={Plus} color="blue" title="Adicionar contato" subtitle="Inserir manualmente" onClick={() => setShowAdd(true)} />
            <RailAction icon={Settings} color="violet" title="Gerenciar motivos" subtitle="Personalizar categorias" onClick={() => setShowReasons(true)} />
            {/* X176 — a lista acima mostra só quem ESTÁ suprimido (`removed_at IS NULL`).
                A RPC `talkx_suppression_list` separa no banco os expirados e os
                removidos, com busca e paginação no servidor. */}
            <RailAction icon={History} color="blue" title="Histórico da supressão" subtitle="Expirados e quem saiu da lista" onClick={() => setShowLedger(true)} />
            {/* E53 — planilha: importar em massa e levar a lista para auditar. */}
            <RailAction icon={FileInput} color="blue" title="Importar lista" subtitle="Planilha CSV de telefones" onClick={() => setShowImport(true)} />
            {canDownload && (
              <RailAction
                icon={FileOutput}
                color="green"
                title={exportando ? 'Exportando…' : 'Exportar lista'}
                subtitle={exportando ? 'Buscando a lista inteira no servidor' : 'CSV com todos os suprimidos do filtro'}
                onClick={() => { void exportarLista(); }}
                disabled={exportando}
              />
            )}
          </div>
        </RailCard>

        <RailCard icon={ShieldCheck} color="green" title="Centro de proteção" subtitle="Mais segurança para suas campanhas" glow>
          <div className="rounded-xl bg-dash-green/10 border border-dash-green/30 p-3 text-center">
            <ProtectionGauge protectedCount={protectedCount} totalStarted={protectedStarted} />
            <p data-testid="rail-protected-value" className="text-4xl font-bold text-foreground tabular-nums">{protectedCount === null ? '—' : fmtInt(protectedCount)}</p>
            <p className="text-xs text-foreground-secondary">campanhas protegidas</p>
            <p className="text-2xs text-foreground-secondary leading-snug mt-1.5">Contatos da lista de supressão são automaticamente excluídos de todos os envios.</p>
          </div>
          <div className="grid grid-cols-4 gap-2 text-center">
            {railNumbers.map(({ value, label, icon, color }) => (
              <div key={label} className="rounded-xl bg-muted/30 border border-border/50 py-2 flex flex-col items-center gap-1.5 min-w-0">
                <IconTile icon={icon} color={color} size={32} soft />
                <p className="text-sm font-bold text-foreground tabular-nums">{value}</p>
                <p className="text-3xs text-foreground-secondary truncate max-w-full">{label}</p>
              </div>
            ))}
          </div>
        </RailCard>
        <div className="rounded-xl border border-dash-amber/30 bg-dash-amber/10 p-3 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-dash-amber shrink-0 mt-0.5" />
          <p className="text-xs text-foreground-secondary">Contatos suprimidos são automaticamente excluídos de <b className="text-foreground">todos</b> os envios de campanhas, segmentos e automações. <a href="#" onClick={(e) => { e.preventDefault(); setShowHelp(true); }} className="text-[hsl(var(--primary-text))] underline">Saiba mais →</a></p>
        </div>

        <RailCard icon={Activity} color="violet" title="Atividade recente" subtitle="Últimas mudanças na lista de supressão">
          {activity.isLoading ? (
            <TalkXSkeletonRows rows={3} variant="rail" />
          ) : activity.isError ? (
            <div role="alert" className="rounded-xl border border-dash-red/40 bg-dash-red/5 p-3">
              <p className="text-xs text-foreground">Não foi possível carregar a atividade da lista.</p>
              <button type="button" onClick={() => { void activity.refetch(); }} className="mt-1 text-2xs font-semibold text-foreground-secondary hover:text-foreground">Tentar novamente</button>
            </div>
          ) : activity.items.length === 0 ? (
            <p className="text-xs text-foreground-secondary">Nenhuma atividade ainda</p>
          ) : (
            <ol className="flex flex-col gap-3">
              {activity.items.map((item, i) => {
                const key = activityKey(item);
                const Icon = ACTIVITY_ICON[key];
                return (
                  <li key={item.id} className="flex gap-2.5 min-w-0">
                    <div className="flex flex-col items-center shrink-0">
                      <span className={cn('w-6 h-6 rounded-full flex items-center justify-center', ACTIVITY_STYLE[key])}>
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      {i < activity.items.length - 1 && <span className="w-px flex-1 bg-border/60 my-1" aria-hidden="true" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-foreground truncate">{item.title}</p>
                      <p className="text-2xs text-foreground-secondary truncate">{item.contactLabel ?? '—'}</p>
                      <p className="text-2xs text-muted-foreground">{fmtRelativeDay(item.createdAt)}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          <button
            type="button"
            onClick={() => { setHistoryPage(1); setHistoryType('all'); setShowHistory(true); }}
            className="self-start text-xs font-medium text-[hsl(var(--primary-text))] hover:underline"
          >
            Ver todas
          </button>
        </RailCard>
      </div>

      {/* Modal adicionar: contato existente ou telefone avulso (duas abas) */}
      <TalkXDialogShell
        open={showAdd}
        onClose={() => { setShowAdd(false); resetAddForm(); }}
        title="Adicionar à Lista de Supressão"
        footer={<><GhostButton onClick={() => { setShowAdd(false); resetAddForm(); }}>Cancelar</GhostButton><PrimaryButton icon={ShieldBan} onClick={() => addMutation.mutate()} disabled={!addReady || addMutation.isPending}>Bloquear</PrimaryButton></>}
      >
          <Tabs value={addTab} onValueChange={(v) => setAddTab(v as 'contact' | 'phone')}>
            <TabsList className="grid w-full grid-cols-2 h-auto">
              <TabsTrigger value="contact">Contato existente</TabsTrigger>
              <TabsTrigger value="phone">Telefone avulso</TabsTrigger>
            </TabsList>
            <TabsContent value="contact" className="mt-3">
              <Label className="text-xs text-foreground-secondary">Buscar contato</Label>
              <Input value={contactSearch} onChange={(e) => setContactSearch(e.target.value)} placeholder="Nome ou telefone…" className="mt-1.5 bg-input/40 border-border/70" />
              <div className="max-h-40 overflow-auto mt-2 rounded-lg border border-border/60 divide-y divide-border/50">
                {nonBlocked.length === 0 ? <p className="text-xs text-muted-foreground text-center py-4">Nenhum contato encontrado</p>
                  : nonBlocked.map((c) => (
                    <button key={c.id} onClick={() => setAddContactId(c.id)} className={cn('w-full text-left px-3 py-2 text-sm transition-colors', addContactId === c.id ? 'bg-primary/10' : 'hover:bg-muted/50')}>
                      <span className="font-medium">{c.name}</span><span className="text-muted-foreground ml-2 text-xs">{c.phone}</span>
                    </button>
                  ))}
              </div>
            </TabsContent>
            <TabsContent value="phone" className="mt-3">
              <Label htmlFor="talkx-suppress-phone" className="text-xs text-foreground-secondary">Telefone</Label>
              <Input id="talkx-suppress-phone" value={addPhone} onChange={(e) => setAddPhone(formatPhoneMask(e.target.value))} inputMode="tel" placeholder="(11) 91234-5678" className="mt-1.5 bg-input/40 border-border/70" />
              <p className="text-2xs text-foreground-secondary mt-1.5">DDD + número, de 10 a 15 dígitos. O contato não precisa estar cadastrado.</p>
              {addPhoneDuplicate && <p className="mt-2 rounded-lg border border-dash-amber/30 bg-dash-amber/10 p-2.5 text-2xs text-foreground-secondary">Este contato já está na lista de supressão.</p>}
            </TabsContent>
          </Tabs>
          <div className="space-y-4 py-2">
            <div>
              <Label className="text-xs text-foreground-secondary">Origem</Label>
              <div className="flex gap-2 mt-1.5">
                {(['manual', 'lgpd'] as const).map((o) => <button key={o} type="button" onClick={() => setAddOrigin(o)} className={cn('h-8 px-3 rounded-lg border text-xs font-medium', addOrigin === o ? 'border-primary bg-primary/10 text-foreground' : 'border-border/70 text-muted-foreground hover:bg-muted/50')}>{o === 'manual' ? 'Manual' : 'LGPD'}</button>)}
              </div>
            </div>
            <div>
              <Label className="text-xs text-foreground-secondary">Motivo</Label>
              <Select value={addReasonCode} onValueChange={setAddReason}>
                <SelectTrigger aria-label="Motivo" className="mt-1.5 bg-input/40 border-border/70"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {activeReasons.map((r) => <SelectItem key={r.code} value={r.code}>{r.label}</SelectItem>)}
                  <SelectItem value={OTHER_REASON}>Outro</SelectItem>
                </SelectContent>
              </Select>
              {addReasonCode === OTHER_REASON && <Textarea value={addCustomReason} onChange={(e) => setAddCustomReason(e.target.value)} placeholder="Descreva o motivo…" className="mt-2 bg-input/40 border-border/70" rows={2} />}
            </div>
          </div>
      </TalkXDialogShell>

      {/* Modal editar motivo e expiração (1 linha ou a seleção) */}
      <TalkXDialogShell
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.bulk ? `Editar ${editing.ids.length} contatos suprimidos` : 'Editar supressão'}
        footer={<><GhostButton onClick={() => setEditing(null)}>Cancelar</GhostButton><PrimaryButton icon={Save} onClick={saveEdit} disabled={editExpiry === 'date' && !editDate} className={cn(editMutation.isPending && 'opacity-50 pointer-events-none')}>Salvar</PrimaryButton></>}
      >
          <div className="space-y-4 py-2">
            <div>
              <Label className="text-xs text-foreground-secondary">Motivo</Label>
              <Select value={editReason} onValueChange={(v) => setEditReason(v as EditReasonChoice)}>
                <SelectTrigger className="mt-1.5 bg-input/40 border-border/70" aria-label="Motivo"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {editing?.bulk && <SelectItem value="keep">Manter atual</SelectItem>}
                  {REASON_CODES.map((r) => <SelectItem key={r.code} value={r.code}>{r.label}</SelectItem>)}
                  {/* Linha com motivo criado no catálogo: mantém o motivo atual como opção. */}
                  {editReason !== 'keep' && !REASON_CODES.some((r) => r.code === editReason) && (
                    <SelectItem value={editReason}>{catalogReasons.find((r) => r.code === editReason)?.label ?? editReason}</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-foreground-secondary">Expiração</Label>
              <Select value={editExpiry} onValueChange={(v) => setEditExpiry(v as EditExpiryChoice)}>
                <SelectTrigger className="mt-1.5 bg-input/40 border-border/70" aria-label="Expiração"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {editing?.bulk && <SelectItem value="keep">Manter atual</SelectItem>}
                  <SelectItem value="never">Nunca expira</SelectItem>
                  <SelectItem value="30">30 dias</SelectItem>
                  <SelectItem value="90">90 dias</SelectItem>
                  <SelectItem value="date">Em uma data</SelectItem>
                </SelectContent>
              </Select>
              {editExpiry === 'date' && <Input type="date" min={todayDateInput()} value={editDate} onChange={(e) => setEditDate(e.target.value)} aria-label="Data de expiração" className="mt-2 bg-input/40 border-border/70" />}
            </div>
          </div>
      </TalkXDialogShell>

      {/* Modal remover (kit, X050) — texto do preset `removerSupressao` (tile e
          botão violeta, nome do contato nas linhas de detalhe). Opt-out/LGPD exige
          a confirmação marcada e o modal só fecha quando a mutation volta. */}
      <TalkXConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={({ reason }) => (removing ? removeMutation.mutateAsync({ ids: removing.ids, reason }) : false)}
        title={removingIsBulk ? `Remover ${removingEntries.length} contatos da lista?` : PRESETS_DO_MOCK.removerSupressao.title}
        subtitle={removingIsBulk ? `Remover ${removingEntries.length} contatos da lista` : PRESETS_DO_MOCK.removerSupressao.subtitle}
        description={removingIsBulk ? `Deseja remover ${removingEntries.length} contatos da lista de supressão?` : PRESETS_DO_MOCK.removerSupressao.description}
        consequence={removingIsBulk ? 'Os contatos poderão receber mensagens nas próximas campanhas.' : PRESETS_DO_MOCK.removerSupressao.consequence}
        tone={PRESETS_DO_MOCK.removerSupressao.tone}
        icon={PRESETS_DO_MOCK.removerSupressao.icon}
        iconColor={PRESETS_DO_MOCK.removerSupressao.iconColor}
        details={removingDetails}
        checks={removingNeedsCheck ? [{ id: 'confirmacao', label: removingIsBulk ? 'Confirmo que esta seleção pediu para sair ou revogou o consentimento (LGPD).' : 'Confirmo que este contato pediu para sair ou revogou o consentimento (LGPD).' }] : []}
        reasonField={{ label: 'Motivo da remoção', placeholder: 'Ex.: cliente pediu para voltar a receber', required: true }}
        confirmLabel={PRESETS_DO_MOCK.removerSupressao.confirmLabel}
        cancelLabel={PRESETS_DO_MOCK.removerSupressao.cancelLabel}
        loading={removeMutation.isPending}
      />

      {/* X184 — "Ver todas": histórico paginado da trilha (20 por página) */}
      <TalkXDialogShell open={showHistory} onClose={() => setShowHistory(false)} title="Atividade recente" className="max-w-xl">
        <div className="space-y-3 py-1">
          <Select value={historyType} onValueChange={(v) => { setHistoryType(v as SuppressionActivityEventType | 'all'); setHistoryPage(1); }}>
            <SelectTrigger aria-label="Tipo de atividade" className="bg-input/40 border-border/70"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os tipos</SelectItem>
              {SUPPRESSION_ACTIVITY_EVENT_TYPES.map((t) => <SelectItem key={t} value={t}>{ACTIVITY_FILTER_LABELS[t]}</SelectItem>)}
            </SelectContent>
          </Select>
          {history.isLoading ? <TalkXSkeletonRows rows={4} />
            : history.isError ? (
              <div role="alert" className="rounded-xl border border-dash-red/40 bg-dash-red/5 p-3">
                <p className="text-xs text-foreground">Não foi possível carregar a atividade da lista.</p>
                <button type="button" onClick={() => { void history.refetch(); }} className="mt-1 text-2xs font-semibold text-foreground-secondary hover:text-foreground">Tentar novamente</button>
              </div>
            ) : history.items.length === 0 ? (
              <p className="py-6 text-center text-xs text-foreground-secondary">Nenhuma atividade ainda</p>
            ) : (
              <ul className="flex max-h-[45vh] flex-col divide-y divide-border/50 overflow-auto">
                {history.items.map((item) => <li key={item.id} className="py-2.5"><ActivityLine item={item} showActor /></li>)}
              </ul>
            )}
          {history.total > 0 && (
            <TalkXPagination
              page={historyPage} pageSize={historyPageSize} total={history.total}
              onPage={setHistoryPage} onPageSize={(n) => { setHistoryPageSize(n); setHistoryPage(1); }}
              noun="atividades"
            />
          )}
        </div>
      </TalkXDialogShell>

      {/* X176 — "Saiba mais": explicação do comportamento real da lista (origens, prazo e estado) */}
      <TalkXDialogShell open={showHelp} onClose={() => setShowHelp(false)} title="Como funciona a lista de supressão" className="max-w-xl">
        <div className="space-y-3 py-1 text-xs text-foreground-secondary">
          <p>Quem está nesta lista é excluído dos envios de campanhas, segmentos e automações — a exclusão vale no momento do disparo, não é só uma marcação visual.</p>
          <ul className="list-disc space-y-1.5 pl-4">
            <li><b className="text-foreground">Origem:</b> bloqueio manual, opt-out solicitado, opt-out automático, número inválido, LGPD ou sem permissão comercial.</li>
            <li><b className="text-foreground">Prazo:</b> a entrada pode expirar em uma data escolhida, em N dias, ou nunca expirar.</li>
            <li><b className="text-foreground">Situação:</b> só conta como supressão ativa enquanto não expirou e não foi removida; Expirado e Removido saem do bloqueio.</li>
            <li><b className="text-foreground">Motivos protegidos:</b> opt-out e LGPD exigem confirmação extra para remover ou reduzir o bloqueio.</li>
            <li><b className="text-foreground">Reativar:</b> devolve a entrada ao estado ativo, sem prazo de expiração.</li>
          </ul>
          <p>O histórico completo — quem entrou, quem saiu e o que expirou — fica em <b className="text-foreground">Histórico da supressão</b>.</p>
        </div>
      </TalkXDialogShell>

      {/* X176 — histórico da supressão pelo servidor (RPC `talkx_suppression_list`) */}
      {showLedger && <TalkXSuppressionLedgerDialog open onClose={() => setShowLedger(false)} />}
      {showImport && (
        <SuppressionImportDialog
          open
          onClose={() => setShowImport(false)}
          reasons={activeReasons}
          jaSuprimidos={chavesSuprimidas}
          onImport={(rows, reasonCode) => importMutation.mutateAsync({ rows, reasonCode })}
        />
      )}

      {/* Modal gerenciar motivos (X070: catálogo `talkx_suppression_reasons`) */}
      {showReasons && (
        <SuppressionReasonsDialog open onClose={() => setShowReasons(false)} catalog={reasonsCatalog} usage={reasonUsage} />
      )}
    </div>
  );
}
