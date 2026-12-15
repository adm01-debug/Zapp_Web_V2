/**
 * CRM360ExplorerView — Full CRM 360° data explorer
 */
import { useState, useCallback } from 'react';
import { MotionConfig } from 'framer-motion';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Building2, Pencil } from 'lucide-react';
import { useCRMIntegrationEnabled } from '@/hooks/system/useCRMIntegrationEnabled';
import { CRM360StatsCards } from './CRM360StatsCards';
import { CompanyFormDialog } from './CompanyFormDialog';
import { ContactFormDialog } from './ContactFormDialog';
import { DataExplorerTable } from './DataExplorerTable';
import { TABS } from './crm360TabsConfig';
import { useUserRole } from '@/hooks/system/useUserRole';
import { PageHeader } from '@/components/layout/PageHeader';

export function CRM360ExplorerView() {
  const { isSupervisor, loading: roleLoading } = useUserRole();
  const crmIntegrationEnabled = useCRMIntegrationEnabled();
  // ES-30: "Abrir no CRM" (e-mail, contatos, qualquer módulo) chega aqui como
  // `/?view=crm360&crmCompany=<nome>`; a busca inicial usa o mesmo filtro do campo
  // de busca da aba, para a empresa abrir já localizada em vez de lista completa.
  const [initialSearch] = useState(() => new URLSearchParams(window.location.search).get('crmCompany')?.trim() ?? '');
  const [activeTab, setActiveTab] = useState<string>(() => (initialSearch ? 'companies' : TABS[0].id));
  const [companyDialogOpen, setCompanyDialogOpen] = useState(false);
  const [contactDialogOpen, setContactDialogOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Record<string, unknown> | null>(null);
  const [editingContact, setEditingContact] = useState<Record<string, unknown> | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const handleRowClick = useCallback((tabId: string, row: Record<string, unknown>) => {
    if (tabId === 'companies') { setEditingCompany(row); setCompanyDialogOpen(true); }
    else if (tabId === 'contacts') { setEditingContact(row); setContactDialogOpen(true); }
  }, []);

  const handleCreateClick = useCallback((tabId: string) => {
    if (tabId === 'companies') { setEditingCompany(null); setCompanyDialogOpen(true); }
    else if (tabId === 'contacts') { setEditingContact(null); setContactDialogOpen(true); }
  }, []);

  const handleSuccess = useCallback(() => setRefreshKey(k => k + 1), []);

  // Enquanto a permissão de supervisor é checada, mostra um esqueleto do
  // conteúdo (mesmo padrão de QueuesView.tsx) em vez de tela em branco.
  if (roleLoading) {
    return (
      <div className="space-y-4 h-full flex flex-col w-full min-w-0" role="status" aria-label="Carregando CRM 360">
        <div className="flex items-center justify-between">
          <div>
            <Skeleton className="h-8 w-64 mb-2" />
            <Skeleton className="h-4 w-96" />
          </div>
          <Skeleton className="h-6 w-24" />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-24 w-full rounded-lg" />)}
        </div>
        <Skeleton className="h-10 w-full" />
        <Skeleton className="flex-1 w-full min-h-[200px] rounded-lg" />
      </div>
    );
  }

  if (!isSupervisor) {
    return (
      <div className="flex items-center justify-center h-full w-full">
        <Card className="max-w-md"><CardContent className="pt-6 text-center">
          <Building2 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="font-semibold text-lg mb-2">Acesso restrito</h3>
          <p className="text-muted-foreground text-sm">O CRM 360° está disponível apenas para administradores e supervisores.</p>
        </CardContent></Card>
      </div>
    );
  }

  if (!crmIntegrationEnabled) {
    return (
      <div className="flex items-center justify-center h-full w-full">
        <Card className="max-w-md">
          <CardContent className="pt-6 text-center">
            <Building2 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="font-semibold text-lg mb-2">CRM Externo Não Configurado</h3>
            <p className="text-muted-foreground text-sm">Configure as variáveis de ambiente para acessar os dados do CRM 360°.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="space-y-4 h-full flex flex-col w-full min-w-0">
      <PageHeader
        title="CRM 360° Explorer"
        subtitle="Acesso completo a todas as tabelas do banco de dados CRM externo"
        breadcrumbs={[{ label: 'Gestão' }, { label: 'CRM 360°' }]}
        topRight={<Badge variant="outline" className="text-xs">{TABS.length} tabelas</Badge>}
      />

      <CRM360StatsCards />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col min-h-0">
        <ScrollArea className="w-full overflow-x-auto">
          <TabsList className="inline-flex w-auto h-auto p-1 gap-0.5 flex-nowrap">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <TabsTrigger key={tab.id} value={tab.id} className="flex items-center gap-1 text-2xs px-2.5 py-1.5 whitespace-nowrap min-h-[44px]">
                  <Icon className="h-3 w-3" />{tab.label}
                  {tab.editable && <Pencil className="h-2.5 w-2.5 text-primary/60" />}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </ScrollArea>

        <div className="flex-1 min-h-0 mt-3">
          {TABS.map((tab) => {
            if (tab.id !== activeTab) return null;
            return (
              <TabsContent key={tab.id} value={tab.id} className="h-full mt-0">
                <Card className="h-full">
                  <CardHeader className="py-2.5 px-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-sm font-semibold leading-none tracking-tight flex items-center gap-2">
                          {(() => { const Icon = tab.icon; return <Icon className="h-4 w-4 text-primary" />; })()}
                          {tab.label}
                          {tab.editable && <Badge variant="secondary" className="text-[9px] px-1.5 py-0"><Pencil className="h-2.5 w-2.5 mr-0.5" /> Editável</Badge>}
                        </h2>
                        <CardDescription className="text-2xs mt-0.5">{tab.description}</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="px-4 pb-4">
                    <DataExplorerTable
                      key={refreshKey}
                      tabConfig={tab}
                      onRowClick={tab.editable ? (row) => handleRowClick(tab.id, row) : undefined}
                      onCreateClick={tab.editable ? () => handleCreateClick(tab.id) : undefined}
                      initialSearch={tab.id === 'companies' ? initialSearch : undefined}
                    />
                  </CardContent>
                </Card>
              </TabsContent>
            );
          })}
        </div>
      </Tabs>

      <CompanyFormDialog open={companyDialogOpen} onOpenChange={setCompanyDialogOpen} company={editingCompany} onSuccess={handleSuccess} />
      <ContactFormDialog open={contactDialogOpen} onOpenChange={setContactDialogOpen} contact={editingContact} onSuccess={handleSuccess} />
    </div>
    </MotionConfig>
  );
}
