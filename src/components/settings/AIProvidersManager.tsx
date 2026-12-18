import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertTriangle, Brain, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import { useUserRole } from '@/hooks/system/useUserRole';
import { useAIProviders } from './ai-providers/useAIProviders';
import { AIProviderCard } from './ai-providers/AIProviderCard';
import { purposesLosingDefaultProvider } from './ai-providers/deletionImpact';
import { AIProviderFormDialog } from './ai-providers/AIProviderFormDialog';
import { AIProviderHealthPanel } from './ai-providers/AIProviderHealthPanel';
import { AIProviderCredentialAlert } from './ai-providers/AIProviderCredentialAlert';

/**
 * IA-149 — separa administração de operação. A aba "Gestão IA" monta para staff
 * (SettingsView), mas a CONFIGURAÇÃO de provedores é só do admin: é o que a RLS
 * de `ai_providers` já exige (has_role admin). O supervisor continua com o
 * painel de saúde (operação), que lê `ai_usage_logs` e é liberado a ele.
 */
export function AIProvidersManager() {
  const { isAdmin, loading, rolesLoadError, refetch } = useUserRole();

  return (
    <div className="space-y-6">
      {loading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Carregando permissões">
          <Skeleton className="h-7 w-72" />
          <Skeleton className="h-4 w-96" />
        </div>
      ) : rolesLoadError ? (
        // Falha ao ler user_roles não é "sem permissão" (PE-96): mostra o erro e deixa tentar de novo.
        <Card className="border-destructive/40" role="alert">
          <CardContent className="p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
            <div className="space-y-2">
              <p className="font-medium">Não foi possível verificar suas permissões</p>
              <p className="text-sm text-muted-foreground">
                A configuração de provedores depende do seu papel. Tente de novo; se persistir, recarregue a página.
              </p>
              <Button variant="outline" size="sm" className="gap-2" onClick={() => { void refetch(); }}>
                <RefreshCw className="w-4 h-4" />
                Tentar de novo
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : isAdmin ? (
        <AIProvidersConfigSection />
      ) : (
        <Card className="border-border/60">
          <CardContent className="p-4 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
            <div>
              <p className="font-medium">Configuração de provedores restrita a administradores</p>
              <p className="text-sm text-muted-foreground mt-1">
                Você acompanha a saúde dos provedores abaixo. Para criar, editar ou remover um provedor, fale com um administrador.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Credencial recusada vem ANTES do painel de saúde: é o diagnóstico que
          explica a taxa de erro, e o painel de 24 h a esconde. */}
      <AIProviderCredentialAlert />

      {/* Health Monitoring */}
      <AIProviderHealthPanel />
    </div>
  );
}

/** CRUD de provedores — só montado para admin (o hook nem roda para os demais). */
function AIProvidersConfigSection() {
  const {
    providers, isLoading, dialogOpen, setDialogOpen, editingId,
    form, setForm, testing, saveMutation, deleteMutation,
    handleTest, openEdit, openNew, toggleUseFor,
  } = useAIProviders();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Brain className="w-5 h-5 text-primary" />
            Gestão de Provedores de IA
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Configure provedores de IA externos, agentes treinados ou APIs customizadas.
          </p>
        </div>
        <Button onClick={openNew} className="gap-2 rounded-xl">
          <Plus className="w-4 h-4" />
          Novo Provedor
        </Button>
      </div>

      {isLoading ? (
        <div className="grid gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="border-border/60">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <Skeleton className="w-10 h-10 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-5 w-40" />
                    <Skeleton className="h-3 w-64" />
                    <div className="flex gap-1.5">
                      <Skeleton className="h-5 w-16 rounded-full" />
                      <Skeleton className="h-5 w-20 rounded-full" />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : providers.length === 0 ? (
        <Card className="border-dashed border-2 border-border/40">
          <CardContent className="py-12 text-center">
            <Brain className="w-12 h-12 mx-auto mb-3 text-muted-foreground/30" />
            <p className="text-muted-foreground font-medium">Nenhum provedor configurado.</p>
            <p className="text-xs text-muted-foreground/70 mt-1">
              Adicione um provedor de IA para começar a usar funcionalidades inteligentes.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {providers.map((p, i) => (
            <AIProviderCard
              key={p.id}
              provider={p}
              testing={testing}
              onTest={handleTest}
              onEdit={openEdit}
              onDelete={(id) => deleteMutation.mutate(id)}
              index={i}
              affectedPurposes={purposesLosingDefaultProvider(providers, p)}
            />
          ))}
        </div>
      )}

      <AIProviderFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        form={form}
        setForm={setForm}
        editingId={editingId}
        isPending={saveMutation.isPending}
        onSave={() => saveMutation.mutate(form)}
        toggleUseFor={toggleUseFor}
      />
    </div>
  );
}
