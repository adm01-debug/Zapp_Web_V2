import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ContactService, Contact } from '@/services/contact.service';
import { filterCustomTags } from '@/lib/tags';
import { registrarLeituraEmLote, ZAPP_BULK_READ_LIMIT } from '@/lib/trilhaLeitura';
import {
  CONTACTS_AGGREGATE_QUERY_OPTIONS,
  readShowLegacyPreference,
  writeShowLegacyPreference,
} from './contactsAggregates';

const PAGE_SIZE = 50;

/**
 * ZD-043 — quantidade de itens por página por visão, na regra do design:
 * grade = 1 linha (colunas efetivas), tabela = 8, lista = 4 e as visões
 * alternativas (pipeline/mapa/analytics) não paginam. Mantido aqui para o
 * `useContactsSearch` receber um número já resolvido pela tela.
 */
/**
 * ZAPP-11 — teto duro de linhas por leitura de contatos. Acima disso a chamada
 * vira leitura em lote: precisa passar pela trilha `registrar_leitura_em_lote`,
 * que recusa volume acima deste mesmo numero (ZAPP-08/09: 100).
 */
export const CONTACTS_READ_CHUNK = 100;

export function resolvePageSize(viewMode: string, columns: number): number {
  if (viewMode === 'pipeline' || viewMode === 'kanban' || viewMode === 'map' || viewMode === 'analytics') return CONTACTS_READ_CHUNK;
  if (viewMode === 'table') return 8;
  if (viewMode === 'list') return 4;
  return Math.min(50, Math.max(1, Math.floor(columns) || 1));
}

function parseSortOption(sortBy: string): { field: string; direction: string } {
  switch (sortBy) {
    case 'name_desc': return { field: 'name', direction: 'desc' };
    case 'created_desc': return { field: 'created_at', direction: 'desc' };
    case 'created_asc': return { field: 'created_at', direction: 'asc' };
    case 'updated_desc': return { field: 'updated_at', direction: 'desc' };
    default: return { field: 'name', direction: 'asc' };
  }
}

export function useContactsSearch() {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activeTab, setActiveTab] = useState('all');
  const [filterCompany, setFilterCompany] = useState('');
  const [filterJobTitle, setFilterJobTitle] = useState('');
  const [filterTag, setFilterTag] = useState('');
  const [filterDateRange, setFilterDateRange] = useState('all');
  const [sortBy, setSortBy] = useState('name_asc');
  const [page, setPage] = useState(0);
  const [showLegacy, setShowLegacyState] = useState(readShowLegacyPreference);
  const [pageSize, setPageSizeState] = useState(PAGE_SIZE);
  const debounceRef = useRef<NodeJS.Timeout | undefined>(undefined);

  const handleSearchChange = useCallback((value: string) => {
    setSearchInput(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(value);
      setPage(0);
    }, 400);
  }, []);

  useEffect(() => {
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, []);

  const handleTabChange = useCallback((v: string) => { setActiveTab(v); setPage(0); }, []);
  const handleCompanyChange = useCallback((v: string) => { setFilterCompany(v); setPage(0); }, []);
  const handleJobTitleChange = useCallback((v: string) => { setFilterJobTitle(v); setPage(0); }, []);
  const handleTagChange = useCallback((v: string) => { setFilterTag(v); setPage(0); }, []);
  const handleDateRangeChange = useCallback((v: string) => { setFilterDateRange(v); setPage(0); }, []);
  const handleSortChange = useCallback((v: string) => { setSortBy(v); setPage(0); }, []);
  /** ZD-043 — a tela informa a visão/colunas; troca de página volta ao início. */
  const setPageSize = useCallback((next: number) => {
    const valor = Number.isFinite(next) && next > 0 ? Math.floor(next) : PAGE_SIZE;
    setPageSizeState(prev => (prev === valor ? prev : valor));
    setPage(0);
  }, []);
  const handleShowLegacyChange = useCallback((v: boolean) => {
    writeShowLegacyPreference(v);
    setShowLegacyState(v);
    setPage(0);
  }, []);

  const dateFrom = useMemo(() => {
    const now = new Date();
    // Recua meses de calendário sem transbordar: 31/03 - 1 mês = 28/02, não 03/03.
    const mesesAtras = (meses: number) => {
      const alvo = new Date(now.getTime());
      const dia = alvo.getDate();
      alvo.setDate(1);
      alvo.setMonth(alvo.getMonth() - meses);
      const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
      alvo.setDate(Math.min(dia, ultimoDia));
      return alvo.toISOString();
    };
    switch (filterDateRange) {
      case 'today': return new Date(now.getTime() - 86400000).toISOString();
      case 'week': return new Date(now.getTime() - 7 * 86400000).toISOString();
      case 'month': return mesesAtras(1);
      case 'quarter': return mesesAtras(3);
      case 'year': return mesesAtras(12);
      default: return null;
    }
  }, [filterDateRange]);

  const { field: sortField, direction: sortDirection } = parseSortOption(sortBy);

  const queryKey = [
    'contacts-search',
    debouncedSearch,
    activeTab,
    filterCompany,
    filterJobTitle,
    filterTag,
    dateFrom,
    sortField,
    sortDirection,
    page,
    pageSize,
    showLegacy,
  ];

  const { data, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await ContactService.searchContacts({
        search_term: debouncedSearch,
        contact_type_filter: activeTab === 'all' ? null : activeTab,
        company_filter: filterCompany,
        job_title_filter: filterJobTitle,
        tag_filter: filterTag,
        date_from: dateFrom,
        sort_field: sortField,
        sort_direction: sortDirection,
        page_size: pageSize,
        page_offset: page * pageSize,
        include_legacy: showLegacy,
      });
      if (error) throw error;
      // ZAPP-11: leitura acima do limiar deixa rastro (quem, quando, quantas
      // linhas). Nao bloqueia a tela: falha da trilha vai para o console; quem
      // nao registrou aparece no alerta zapp_leituras_nao_registradas.
      const linhasLidas = data?.length ?? 0;
      if (linhasLidas > ZAPP_BULK_READ_LIMIT) {
        void registrarLeituraEmLote('contacts', linhasLidas);
      }
      return data as (Contact & { total_count: number })[];
    },
    // Lista, `totalCount` e contadores revalidam juntos ao abrir a tela: senão as
    // abas mostram um contato criado fora de Contatos que a lista ainda omite.
    ...CONTACTS_AGGREGATE_QUERY_OPTIONS,
  });

  const contacts = useMemo(() => data ?? [], [data]);
  const totalCount = contacts.length > 0 ? Number(contacts[0].total_count) : 0;
  const hasMore = (page + 1) * pageSize < totalCount;

  const { data: typeCounts } = useQuery({
    queryKey: ['contacts-type-counts', showLegacy],
    queryFn: async () => {
      const { data, error } = await ContactService.getCountsByType(showLegacy);
      if (error) throw error;
      return (data as { contact_type: string; count: number }[]) ?? [];
    },
    staleTime: 30000,
    ...CONTACTS_AGGREGATE_QUERY_OPTIONS,
  });

  const contactCountByType = useMemo(() => {
    const map: Record<string, number> = {};
    let total = 0;
    typeCounts?.forEach((row) => {
      map[row.contact_type] = Number(row.count);
      total += Number(row.count);
    });
    map['all'] = total;
    return map;
  }, [typeCounts]);

  // ─── Último contato: RPC get_last_message_dates (GROUP BY contact_id) ───
  const contactIds = useMemo(() => contacts.map(c => c.id), [contacts]);

  const { data: lastMsgMap, isSuccess: lastMsgSuccess } = useQuery({
    queryKey: ['contacts-last-message', contactIds],
    queryFn: async () => {
      const { data, error } = await ContactService.getLastMessageDates(contactIds);
      if (error) throw error;
      const map: Record<string, string> = {};
      (data ?? []).forEach((row) => {
        map[row.contact_id] = row.last_message_at;
      });
      return map;
    },
    enabled: contactIds.length > 0,
    staleTime: 30_000,
  });

  // ────────────────────────────────────────────────────────────────────────

  // ─── Permissão de exclusão por linha (RPC can_delete_contacts) ───────────
  // Mesma RPC-por-página do "último contato": o servidor responde com o MESMO
  // predicado que a exclusão usa (`can_edit_contact`), então a lista nunca
  // oferece "Excluir" em contato que o banco vai recusar. Contrato SEC-RLS-03:
  // a RPC só devolve linha para contato que o usuário pode excluir, então
  // id ausente numa resposta bem-sucedida = não pode excluir (`false`).
  // `can_delete` só fica indefinido enquanto a resposta não chega ou se a RPC
  // falhar -- aí o item continua aparecendo, como antes.
  const { data: canDeleteMap } = useQuery({
    queryKey: ['contacts-can-delete', contactIds],
    queryFn: async () => {
      const { data, error } = await ContactService.getDeletableContacts(contactIds);
      if (error) throw error;
      const map: Record<string, boolean> = Object.fromEntries(
        contactIds.map((id) => [id, false]),
      );
      (data ?? []).forEach((row) => {
        map[row.contact_id] = row.can_delete;
      });
      return map;
    },
    enabled: contactIds.length > 0,
    staleTime: 30_000,
  });

  const contactsEnriched = useMemo(() =>
    contacts.map(c => ({
      ...c,
      ...(lastMsgSuccess && { last_message_at: lastMsgMap?.[c.id] ?? null }),
      can_delete: canDeleteMap?.[c.id],
    })),
    [contacts, lastMsgMap, lastMsgSuccess, canDeleteMap]
  );
  // ────────────────────────────────────────────────────────────────────────

  const uniqueCompanies = useMemo(() => [...new Set(contacts.map(c => c.company).filter(Boolean))] as string[], [contacts]);
  const uniqueJobTitles = useMemo(() => [...new Set(contacts.map(c => c.job_title).filter(Boolean))] as string[], [contacts]);
  const uniqueTags = useMemo(() => filterCustomTags([...new Set(contacts.flatMap(c => c.tags || []))]), [contacts]);

  const activeFiltersCount = [filterCompany, filterJobTitle, filterTag, filterDateRange !== 'all' ? filterDateRange : ''].filter(Boolean).length;

  const clearFilters = useCallback(() => {
    setFilterCompany('');
    setFilterJobTitle('');
    setFilterTag('');
    setFilterDateRange('all');
    setSortBy('name_asc');
    setPage(0);
  }, []);

  const clearSearch = useCallback(() => {
    setSearchInput('');
    setDebouncedSearch('');
    setPage(0);
  }, []);

  return {
    contacts: contactsEnriched,
    totalCount,
    loading: isLoading,
    error,
    hasMore,
    contactCountByType,
    uniqueCompanies,
    uniqueJobTitles,
    uniqueTags,
    searchInput,
    debouncedSearch,
    handleSearchChange,
    clearSearch,
    activeTab,
    setActiveTab: handleTabChange,
    filterCompany,
    setFilterCompany: handleCompanyChange,
    filterJobTitle,
    setFilterJobTitle: handleJobTitleChange,
    filterTag,
    setFilterTag: handleTagChange,
    filterDateRange,
    setFilterDateRange: handleDateRangeChange,
    sortBy,
    setSortBy: handleSortChange,
    showLegacy,
    setShowLegacy: handleShowLegacyChange,
    activeFiltersCount,
    clearFilters,
    page,
    setPage,
    pageSize,
    setPageSize,
    loadMore: () => setPage(p => p + 1),
    loadPrevious: () => setPage(p => Math.max(0, p - 1)),
    refetch,
  };
}
