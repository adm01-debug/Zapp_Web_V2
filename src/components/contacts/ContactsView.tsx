import { useEffect, useMemo, useState } from 'react';
import { useExternalContact360Batch } from '@/hooks/crm/useExternalContact360Batch';
import { useCRMAdminAccess } from '@/hooks/crm/useCRMAdminAccess';
import { ScrollToTopButton } from '@/components/ui/scroll-to-top';
import { useLayoutScroll } from '@/contexts/LayoutScrollContext';
import { useContactsV2Flags, contactsV2AreasLigadas } from '@/hooks/contacts/useContactsV2Flags';
import { useCRMIntegrationEnabled } from '@/hooks/system/useCRMIntegrationEnabled';
import { useUserRole } from '@/hooks/system/useUserRole';
import { BulkActionsBar } from '@/components/contacts/BulkActionsBar';
import { ContactsTitleBar } from './ContactsTitleBar';
import { ContactsTrashDialog } from './ContactsTrashDialog';
import { ContactStatsCards } from './ContactStatsCards';
import { ContactTypeTabs } from './ContactTypeTabs';
import { ContactMergeDialog } from './ContactMergeDialog';
import { ContactCompareDialog } from './ContactCompareDialog';
import { ContactBulkTagDialog } from './ContactBulkTagDialog';
import { ContactDialogs } from './ContactDialogs';
import { ContactToolbar } from './ContactToolbar';
import { ContactDetailPanel } from './ContactDetailPanel';
import { ContactContentArea } from './ContactContentArea';
import { ContactExploreRail } from './ContactExploreRail';
import { ContactResultsSummary } from './ContactResultsSummary';
import { ContactCRMDialog } from './ContactCRMDialog';
import { useContactsViewState } from './useContactsViewState';
import { resolvePageSize } from '@/hooks/crm/useContactsSearch';
import { canChangeSelectedContactsType, canDeleteSelectedContacts, canMergeContacts, canOpenContactTrash } from './contactPermissions';
import { useResolvedMergeContacts } from './resolveMergeContacts';

/** Rótulo da visão corrente no resumo de resultados (design: "Cards de contatos", "Lista", …). */
const VIEW_CAPTION: Record<string, string> = {
  grid: 'Cards de contatos',
  list: 'Lista de contatos',
  table: 'Tabela de contatos',
  kanban: 'Pipeline',
  map: 'Mapa',
  analytics: 'Analytics',
};

/** Rótulo do período no chip do filtro (mesmos valores de `ContactAdvancedFilters`). */
const DATE_RANGE_LABEL: Record<string, string> = {
  today: 'Hoje',
  week: 'Última semana',
  month: 'Último mês',
  quarter: 'Últimos 3 meses',
  year: 'Último ano',
};

export function ContactsView() {
  const crmIntegrationEnabled = useCRMIntegrationEnabled();

  /**
   * CT-005 — chave `contacts.v2`, ponto ÚNICO de leitura no módulo Contatos.
   *
   * Cada área do módulo tem a sua sub-chave (`contacts.v2.toolbar`, `.cards`,
   * `.detalhe`, `.empresa`, `.edicao`, `.protecao`) e a chave geral desliga todas
   * de uma vez, sem versão nova do sistema (a infraestrutura de flags revalida a
   * leitura sozinha). As telas v2 ainda não existem (chegam a partir de CT-006),
   * então a leitura não troca nem tira nenhuma peça da tela: a experiência nova
   * só entra quando a área v2 correspondente existir e o ramo dela for trocado
   * aqui. Desligada, a tela é exatamente a atual.
   *
   * O elemento raiz publica quais áreas estão ligadas (`data-contacts-v2`, lista
   * vazia = tela atual), para a liberação por partes ser conferida e revertida
   * sem abrir o banco.
   */
  /** CT-086 — lixeira: restaurar e apagar de vez sem sair do módulo. */
  const [isTrashOpen, setIsTrashOpen] = useState(false);

  const contactsV2 = useContactsV2Flags();
  const areasV2Ligadas = contactsV2AreasLigadas(contactsV2);

  const {
    crud, viewMode, setViewMode, gridColumns, setGridColumns,
    isMergeOpen, setIsMergeOpen,
    isCompareOpen, setIsCompareOpen, groupByCompany, setGroupByCompany,
    isBulkTagOpen, setIsBulkTagOpen, detailContact, setDetailContact,
    handleApplyPreset, handleToggleSelect, handleSelectAll,
    handleContactClick,
  } = useContactsViewState();

  const {
    contacts: filteredContacts, totalCount, loading, hasMore,
    contactCountByType, uniqueCompanies, uniqueJobTitles, uniqueTags,
    searchInput, debouncedSearch: search, handleSearchChange, clearSearch,
    activeTab, setActiveTab, filterCompany, setFilterCompany,
    filterJobTitle, setFilterJobTitle, filterTag, setFilterTag,
    filterDateRange, setFilterDateRange, sortBy, setSortBy,
    showLegacy, setShowLegacy,
    activeFiltersCount, clearFilters, page, setPage, pageSize, setPageSize,
    loadMore, loadPrevious, refetch,
    profile, scrollContainerRef,
    isSubmitting, deleteTarget, setDeleteTarget,
    showSuccess, setShowSuccess,
    isAddDialogOpen, setIsAddDialogOpen,
    isEditDialogOpen, setIsEditDialogOpen,
    editingContact, showFilters, setShowFilters,
    isCRMSearchOpen, setIsCRMSearchOpen,
    selectedIds, setSelectedIds,
    newContact, openContactChat,
    handleAddContact, handleEditContact, handleDeleteContact,
    openEditDialog, handleCancelForm,
    handleNewContactChange, handleEditContactChange,
    invalidateContactAggregates,
  } = crud;

  /**
   * ZD-043 — tamanho da página por visão/colunas, como no design: grade mostra
   * uma linha, tabela 8, lista 4 e as visões alternativas não paginam. A tela
   * avisa o hook sempre que a visão ou a contagem de colunas muda.
   */
  useEffect(() => {
    setPageSize?.(resolvePageSize(viewMode, gridColumns));
  }, [viewMode, gridColumns, setPageSize]);

  const { isSupervisor } = useUserRole();
  const crmContacts = useMemo(() => filteredContacts.map(c => ({ id: c.id, phone: c.phone })), [filteredContacts]);
  const { lookup } = useExternalContact360Batch(crmContacts);
  const getCRMData = (phone: string) => lookup(phone) ?? null;
  const layoutScrollRef = useLayoutScroll();

  /**
   * ZD-044 — chips dos filtros ativos, cada um removível no seu próprio
   * controle. A lista é derivada do MESMO estado que alimenta a busca, então
   * remover um chip limpa exatamente o filtro que ele representa.
   */
  const filterChips = useMemo(() => {
    const chips: { key: string; label: string; onRemove: () => void }[] = [];
    if (activeTab !== 'all') {
      chips.push({ key: 'tipo', label: `Tipo: ${activeTab}`, onRemove: () => setActiveTab('all') });
    }
    if (filterCompany) {
      chips.push({ key: 'empresa', label: `Empresa: ${filterCompany}`, onRemove: () => setFilterCompany('') });
    }
    if (filterJobTitle) {
      chips.push({ key: 'cargo', label: `Cargo: ${filterJobTitle}`, onRemove: () => setFilterJobTitle('') });
    }
    if (filterTag) {
      chips.push({ key: 'etiqueta', label: `Etiqueta: ${filterTag}`, onRemove: () => setFilterTag('') });
    }
    if (filterDateRange && filterDateRange !== 'all') {
      const rotulo = DATE_RANGE_LABEL[filterDateRange] ?? filterDateRange;
      chips.push({ key: 'periodo', label: `Período: ${rotulo}`, onRemove: () => setFilterDateRange('all') });
    }
    return chips;
  }, [activeTab, filterCompany, filterJobTitle, filterTag, filterDateRange,
      setActiveTab, setFilterCompany, setFilterJobTitle, setFilterTag, setFilterDateRange]);

  /**
   * `can_delete` chega do banco por contato (RPC `can_delete_contacts`). A seleção
   * sobrevive à troca de página/filtro, então um contato selecionado pode não estar
   * na lista carregada agora: nesse caso não há informação sobre ele e o botão NÃO
   * deve ser bloqueado -- mesma semântica do item avulso (`undefined` = segue
   * visível). Antes, o cálculo era feito sobre a página visível e desabilitava o
   * botão com a mensagem errada ("nenhum pode ser excluído") só por paginar.
   */
  const canDeleteSelection = useMemo(
    () => canDeleteSelectedContacts(selectedIds, filteredContacts),
    [filteredContacts, selectedIds],
  );

  /**
   * "Alterar tipo em massa" usa o mesmo predicado do banco que a exclusão
   * (`can_edit_contact`: admin/supervisor OU responsável pelo contato) — o
   * UPDATE de `contacts` é governado pela policy "Users can update their
   * assigned contacts". Mesma semântica da exclusão em lote: um conhecido com
   * permissão habilita; seleção sem informação não bloqueia.
   */
  const canChangeTypeSelection = useMemo(
    () => canChangeSelectedContactsType(selectedIds, filteredContacts),
    [filteredContacts, selectedIds],
  );

  /**
   * Mesclar não tem permissão por contato: a RPC `merge_contacts_atomic` recusa
   * com `42501` quem não é admin/supervisor (`is_admin_or_supervisor`), e o merge
   * faz DELETE físico dos secundários. O dado vem do mesmo predicado do servidor
   * (`useCRMAdminAccess`); `null` (consulta em andamento) não bloqueia — mesma
   * semântica da série de exclusão.
   */
  const adminAccess = useCRMAdminAccess();
  const canMerge = canMergeContacts(adminAccess);

  /**
   * CT-086 — a lixeira fica no mesmo gate do servidor: sem admin/supervisor o
   * botão nem aparece, para o usuário não abrir um painel cujas RPCs de expurgo
   * recusam com `42501`.
   * recusam com `42501`. Restaurar refaz a lista e os agregados, porque o
   * contato volta a contar em Total/tipo/KPIs.
   */
  const canOpenTrash = canOpenContactTrash(adminAccess);

  /**
   * "Mesclar" resolve os 2 selecionados PELO ID, não pela página atual:
   * `filteredContacts.filter(...)` perdia quem veio de outra página/filtro
   * (seleção some da lista renderizada) e o diálogo, que exige 2+ contatos,
   * não abria nada. Ver `resolveMergeContacts.ts`.
   */
  const mergeContacts = useResolvedMergeContacts(isMergeOpen, selectedIds, filteredContacts);

  return (
    <div className="relative bg-background w-full min-w-0" data-contacts-v2={areasV2Ligadas.join(' ')}>
      {/* Título acessível: único h1 da tela, fora do fluxo visual. O título do
          redesign (ContactsTitleBar) é aria-hidden para não duplicar o anúncio. */}
      <h1 className="sr-only">Contatos</h1>
      <ScrollToTopButton
        scrollRef={layoutScrollRef}
        className="bottom-[calc(228px+env(safe-area-inset-bottom,0px))] md:bottom-[168px] md:right-8"
      />

      {/* ZD-012/ZD-016 - barra de título do redesign: tile, título, subtítulo, selo
          de origem e ações. O título visual é aria-hidden; o `h1` "Contatos"
          continua único e `sr-only` (contrato de acessibilidade do módulo). */}
      <ContactsTitleBar
        onAddContact={() => setIsAddDialogOpen(true)}
        onOpenCRM={() => setIsCRMSearchOpen(true)}
        crmIntegrationEnabled={crmIntegrationEnabled}
        onOpenTrash={canOpenTrash ? () => setIsTrashOpen(true) : undefined}
      />

      {/* CT-086 — montada só com o gate, fora da lista para não depender de
          página/carregamento. */}
      {canOpenTrash && (
        <ContactsTrashDialog
          open={isTrashOpen}
          onOpenChange={setIsTrashOpen}
          onChanged={() => { refetch(); invalidateContactAggregates(); }}
        />
      )}

      {/* ContactDialogs vive fora de qualquer condição de lista vazia/carregamento:
          uma única instância preserva os quatro diálogos e o gatilho verde flutuante. */}
      <ContactDialogs
        isAddDialogOpen={isAddDialogOpen} setIsAddDialogOpen={setIsAddDialogOpen}
        newContact={newContact} handleNewContactChange={handleNewContactChange}
        handleAddContact={handleAddContact} handleCancelForm={handleCancelForm}
        isSubmitting={isSubmitting}
        isEditDialogOpen={isEditDialogOpen} setIsEditDialogOpen={setIsEditDialogOpen}
        editingContact={editingContact} handleEditContactChange={handleEditContactChange}
        handleEditContact={handleEditContact}
        showSuccess={showSuccess} setShowSuccess={setShowSuccess}
        deleteTarget={deleteTarget} setDeleteTarget={setDeleteTarget}
        handleDeleteContact={handleDeleteContact}
      />

      <div className="space-y-4">
      {canMerge && (
        <ContactMergeDialog
          open={isMergeOpen} onOpenChange={setIsMergeOpen}
          contacts={mergeContacts}
          onMergeComplete={() => { setSelectedIds([]); refetch(); invalidateContactAggregates(); }}
        />
      )}
      <ContactCompareDialog
        open={isCompareOpen} onOpenChange={setIsCompareOpen}
        contacts={filteredContacts.filter(c => selectedIds.includes(c.id))}
      />
      <ContactBulkTagDialog
        open={isBulkTagOpen} onOpenChange={setIsBulkTagOpen}
        contactIds={selectedIds} allTags={uniqueTags}
        onComplete={() => { setSelectedIds([]); refetch(); invalidateContactAggregates(); }}
        onPartialComplete={(refused) => { setSelectedIds(refused); refetch(); invalidateContactAggregates(); }}
      />

      <ContactStatsCards
        totalAll={contactCountByType['all'] ?? 0}
        fornecedoresAll={contactCountByType['fornecedor'] ?? 0}
        includeLegacy={showLegacy}
      />

      <ContactTypeTabs activeTab={activeTab} setActiveTab={setActiveTab} contactCountByType={contactCountByType} />

      <ContactToolbar
        searchInput={searchInput} onSearchChange={handleSearchChange}
        sortBy={sortBy} setSortBy={setSortBy}
        showLegacy={showLegacy} setShowLegacy={setShowLegacy}
        showFilters={showFilters} setShowFilters={setShowFilters}
        activeFiltersCount={activeFiltersCount} clearFilters={clearFilters}
        activeTab={activeTab}
        filterCompany={filterCompany} setFilterCompany={setFilterCompany}
        filterJobTitle={filterJobTitle} setFilterJobTitle={setFilterJobTitle}
        filterTag={filterTag} setFilterTag={setFilterTag}
        filterDateRange={filterDateRange} setFilterDateRange={setFilterDateRange}
        uniqueCompanies={uniqueCompanies} uniqueJobTitles={uniqueJobTitles} uniqueTags={uniqueTags}
        onApplyPreset={handleApplyPreset}
        groupByCompany={groupByCompany} setGroupByCompany={setGroupByCompany}
        selectedIds={selectedIds}
        onBulkTag={() => setIsBulkTagOpen(true)}
        onCompare={() => setIsCompareOpen(true)}
        canMerge={canMerge}
        onMerge={() => setIsMergeOpen(true)}
        viewMode={viewMode} setViewMode={setViewMode}
        gridColumns={gridColumns} setGridColumns={setGridColumns}
        totalCount={totalCount}
        crmIntegrationEnabled={crmIntegrationEnabled}
        onOpenCRM={() => setIsCRMSearchOpen(true)}
      />
      </div>

      <div className="space-y-3 mt-3 pb-[calc(160px+env(safe-area-inset-bottom,0px))]">
      {/* ZD-099 — anúncio do resultado para leitores de tela; o resumo visual
          já existe em ContactResultsSummary, mas não é anunciado. */}
      <p className="sr-only" role="status" aria-live="polite" data-contacts-live="">
        {loading
          ? 'Carregando contatos'
          : `${filteredContacts.length} ${filteredContacts.length === 1 ? 'contato' : 'contatos'} na tela, de ${totalCount} no total`}
      </p>
      {!loading && (
        <ContactResultsSummary
          totalCount={totalCount}
          filteredCount={filteredContacts.length}
          selectedCount={selectedIds.length}
          activeFiltersCount={activeFiltersCount}
          search={search}
          onSelectAll={handleSelectAll}
          allSelected={selectedIds.length === filteredContacts.length}
          page={page}
          pageSize={pageSize}
          loadMore={loadMore}
          loadPrevious={loadPrevious}
          hasMore={hasMore}
          loading={loading}
          viewCaption={VIEW_CAPTION[viewMode] ?? 'Cards de contatos'}
          activeFilterChips={filterChips}
          /* ZD-086/ZD-087 — comparar e limpar a seleção sem sair da tela. */
          onCompare={() => setIsCompareOpen(true)}
          onClearSelection={() => setSelectedIds([])}
        />
      )}

      <ContactContentArea
        loading={loading}
        contacts={filteredContacts}
        viewMode={viewMode}
        gridColumns={gridColumns}
        groupByCompany={groupByCompany}
        selectedIds={selectedIds}
        search={search}
        activeFiltersCount={activeFiltersCount}
        onToggleSelect={handleToggleSelect}
        onContactClick={handleContactClick}
        onOpenChat={openContactChat}
        onEdit={openEditDialog}
        onDelete={setDeleteTarget}
        onSelectIds={setSelectedIds}
        onAddContact={() => setIsAddDialogOpen(true)}
        onClearSearch={search ? clearSearch : undefined}
        onClearFilters={activeFiltersCount > 0 ? clearFilters : undefined}
        getCRMData={getCRMData}
        totalCount={totalCount}
      />

      {/* ZD-081..084 — carrossel "Explore seus contatos": navegação rápida
          pelos contatos do recorte atual, abrindo a ficha ao clicar. */}
      <ContactExploreRail
        contatos={filteredContacts}
        onAbrirContato={(id) => {
          const alvo = filteredContacts.find((item) => item.id === id);
          if (alvo) setDetailContact(alvo);
        }}
      />
      </div>

      {detailContact && (
        <ContactDetailPanel
          contact={detailContact}
          onClose={() => setDetailContact(null)}
          onOpenChat={openContactChat}
          onEdit={openEditDialog}
          /* ZD-078 — navegação anterior/próximo dentro do recorte filtrado que
             o operador está vendo (nunca na base inteira). */
          resultadoAtual={filteredContacts}
          onNavigate={(id) => {
            const alvo = filteredContacts.find((item) => item.id === id);
            if (alvo) setDetailContact(alvo);
          }}
          /* ZD-075 — a ficha só afirma "Origem dos dados: Singu CRM" quando a
             integração está realmente ligada. */
          singuOrigem={crmIntegrationEnabled}
          onBuscarCRM={crmIntegrationEnabled ? () => setIsCRMSearchOpen(true) : undefined}
          /* CT-082 — troca de responsável 1 a 1 na ficha. */
          onResponsavelAlterado={() => { refetch(); invalidateContactAggregates(); }}
        />
      )}

      {crmIntegrationEnabled && (
        <ContactCRMDialog
          open={isCRMSearchOpen}
          onOpenChange={setIsCRMSearchOpen}
          onContactSelected={openContactChat}
          onImported={invalidateContactAggregates}
        />
      )}

      <BulkActionsBar
        selectedIds={selectedIds}
        onClearSelection={() => setSelectedIds([])}
        onActionComplete={() => { setSelectedIds([]); refetch(); invalidateContactAggregates(); }}
        onPartialComplete={(refused) => { setSelectedIds(refused); refetch(); invalidateContactAggregates(); }}
        onCountersChanged={invalidateContactAggregates}
        availableTags={uniqueTags}
        canDeleteSelection={canDeleteSelection}
        canChangeType={isSupervisor}
        canChangeTypeSelection={canChangeTypeSelection}
      />
    </div>
  );
}
