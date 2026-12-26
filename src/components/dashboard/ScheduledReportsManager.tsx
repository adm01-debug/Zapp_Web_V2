/**
 * ScheduledReportsManager — redesign navy
 * Preserva integralmente:
 *  - Queries diretas a Supabase (sem hook customizado)
 *  - REPORT_TYPE_LABELS e FREQUENCY_LABELS existentes
 *  - Mutations createConfig, toggleActive, deleteConfig
 *  - Self-contained state: formName, formType, formFrequency, formRecipients
 *  - recipients como texto livre separado por vírgula (não chips)
 */
import { useEffect, useState } from 'react';
import { FileText, Plus, Trash2, RefreshCw, Calendar, LayoutTemplate, Lightbulb, BarChart3, Users, Heart, MessageSquare, X, Search, ArrowUpDown, ChevronRight, Clock, Sparkles, Loader2, CheckCircle2, AlertTriangle, ShieldAlert, Circle, Unlock } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { DashboardCard, SectionHeader, PrimaryButton, Pill, VerTodasButton } from './overview/DashboardCard';
import { useScheduledReportConfigs } from '@/hooks/dashboard/useScheduledReportConfigs';
import { useUserRole } from '@/hooks/system/useUserRole';
import {
  MAX_RECIPIENTS_PER_REPORT,
  parseRecipientList,
  validateScheduledReportForm,
  type ScheduledReportFormErrors,
} from '@/lib/scheduledReportValidation';

const FREQUENCY_LABELS: Record<string, string> = {
  daily: 'Diário', weekly: 'Semanal', biweekly: 'Quinzenal', monthly: 'Mensal',
  custom: 'Personalizada',
};
const REPORT_TYPE_LABELS: Record<string, string> = {
  performance: 'Desempenho da Equipe', satisfaction: 'Satisfação', sla: 'Métricas SLA',
  conversations: 'Volume de Atendimentos', agents: 'Agentes', full: 'Resumo Executivo',
};
const TYPE_ICONS: Record<string, React.ElementType> = {
  performance: Users, satisfaction: Heart, sla: BarChart3,
  conversations: MessageSquare, agents: Users, full: FileText,
};
const TYPE_TILES: Record<string, string> = {
  performance: 'bg-dash-tile-green', satisfaction: 'bg-dash-tile-red',
  sla: 'bg-violeta', conversations: 'bg-dash-tile-amber',
  agents: 'bg-dash-tile-blue', full: 'bg-dash-tile-blue',
};
const TEMPLATES = [
  { key: 'full', label: 'Resumo Executivo', desc: 'Visão geral do atendimento, principais métricas e destaques do período.' },
  { key: 'performance', label: 'Desempenho da Equipe', desc: 'Produtividade, tempo de resposta e ranking de agentes.' },
  { key: 'sla', label: 'Métricas de SLA', desc: 'Cumprimento de SLA, tempos médios e análise de filas.' },
  { key: 'conversations', label: 'Volume de Atendimentos', desc: 'Total de conversas, por canal e por período.' },
  { key: 'satisfaction', label: 'Satisfação do Cliente', desc: 'NPS, CSAT e análise de sentimentos.' },
];

/**
 * DASH-085 — o resultado do último envio, na lista.
 *
 * Antes o cartão só mostrava a quantidade de destinatários: um relatório ativo
 * que falhava no Resend (ou cujo dono perdeu permissão) parecia saudável. O
 * status vem das colunas `last_delivery_*` que a edge grava a cada ciclo.
 */
const DELIVERY_VIEW: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' | 'muted'; Icon: React.ElementType }> = {
  sent: { label: 'Último envio OK', tone: 'success', Icon: CheckCircle2 },
  partial: { label: 'Envio parcial', tone: 'warning', Icon: AlertTriangle },
  failed: { label: 'Falhou', tone: 'danger', Icon: AlertTriangle },
  forbidden: { label: 'Bloqueado', tone: 'danger', Icon: ShieldAlert },
};

function formatDeliveryAt(value: string | null | undefined): string {
  if (!value) return '';
  const data = new Date(value);
  if (Number.isNaN(data.getTime())) return '';
  return data.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function DeliveryBadge({ status, at, error }: { status: string | null; at: string | null; error: string | null }) {
  const view = status ? DELIVERY_VIEW[status] : undefined;
  const quando = formatDeliveryAt(at);
  if (!view) {
    return <Pill label="Ainda não enviado" tone="muted" dot />;
  }
  return (
    <span className="inline-flex items-center gap-1" title={[view.label, quando && `em ${quando}`, error].filter(Boolean).join(' — ')}>
      <Pill label={quando ? `${view.label} · ${quando.split(' ')[0]}` : view.label} tone={view.tone} dot />
    </span>
  );
}

const FREQ_TILES = [
  { value: 'daily', label: 'Diário', sub: 'Todo dia' },
  { value: 'weekly', label: 'Semanal', sub: 'Toda semana' },
  { value: 'monthly', label: 'Mensal', sub: 'Todo mês' },
  { value: 'custom', label: 'Personalizada', sub: 'Sob demanda' },
];

export function ScheduledReportsManager() {
  const { configs, isLoading, createConfig, toggleActive, sendNow, releaseClaim, deleteConfig } = useScheduledReportConfigs();
  // DASH-084: a RPC de liberar o ciclo só aceita admin/supervisor.
  const { isSupervisor } = useUserRole();
  // Relógio do lease do ciclo (DASH-084): o botão "Liberar ciclo" some quando ele vence.
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const [showCreate, setShowCreate] = useState(false);
  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState('performance');
  const [formFrequency, setFormFrequency] = useState('weekly');
  const [formRecipients, setFormRecipients] = useState('');
  const [formErrors, setFormErrors] = useState<ScheduledReportFormErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [tipDismissed, setTipDismissed] = useState(false);
  const [freqFilter, setFreqFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'name'>('recent');
  const [search, setSearch] = useState('');

  const openCreate = (presetType?: string) => {
    if (presetType) setFormType(presetType);
    setShowCreate(true);
  };

  // DASH-081: valida formato/domínio/limite antes de salvar — a edge só recusa
  // no envio, quando a config já está criada e o cron já pode disparar.
  const handleCreate = () => {
    setSubmitted(true);
    const values = { name: formName, report_type: formType, frequency: formFrequency, recipients: formRecipients };
    const errors = validateScheduledReportForm(values);
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;
    createConfig.mutate({ ...values, name: formName.trim(), recipients: parseRecipientList(formRecipients) }, {
      onSuccess: () => {
        setShowCreate(false);
        setFormName(''); setFormType('performance'); setFormFrequency('weekly'); setFormRecipients('');
        setFormErrors({}); setSubmitted(false);
      },
    });
  };

  /** Revalida enquanto o usuário corrige, depois da primeira tentativa de salvar. */
  const revalidate = (patch: Partial<Record<'name' | 'report_type' | 'frequency' | 'recipients', string>>) => {
    const values = { name: formName, report_type: formType, frequency: formFrequency, recipients: formRecipients, ...patch };
    if (submitted) setFormErrors(validateScheduledReportForm(values));
  };

  const filtered = configs
    .filter(c => {
      const matchSearch = !search || c.name.toLowerCase().includes(search.toLowerCase());
      const matchFreq = freqFilter === 'all' || c.frequency === freqFilter;
      const matchStatus = statusFilter === 'all' || (statusFilter === 'active' ? c.is_active : !c.is_active);
      return matchSearch && matchFreq && matchStatus;
    })
    .sort((a, b) => sortBy === 'name' ? a.name.localeCompare(b.name) : String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-[2fr_1fr] gap-4">
        {/* Principal */}
        <DashboardCard testid="reports-main-card" variant="comfortable">
          <SectionHeader icon={FileText} title="Relatórios Agendados" subtitle="Configure e gerencie relatórios automáticos enviados por email." tileSize={44} size="lg"
            right={<PrimaryButton icon={Plus} onClick={() => openCreate()}>Novo Relatório</PrimaryButton>}
          />
          {/* Filtros */}
          <div className="flex gap-3 flex-wrap items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input aria-label="Buscar relatórios" value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar relatórios..." className="h-10 pl-9 rounded-lg bg-input/40 border-border/70 text-[13px]" />
            </div>
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
              <SelectTrigger aria-label="Filtrar por status" className="h-10 w-[170px] text-[13px] rounded-lg bg-input/40 border-border/70"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os status</SelectItem>
                <SelectItem value="active">Ativos</SelectItem>
                <SelectItem value="paused">Pausados</SelectItem>
              </SelectContent>
            </Select>
            <Select value={freqFilter} onValueChange={setFreqFilter}>
              <SelectTrigger aria-label="Filtrar por frequência" className="h-10 w-[190px] text-[13px] rounded-lg bg-input/40 border-border/70"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as frequências</SelectItem>
                {Object.entries(FREQUENCY_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
              <SelectTrigger aria-label="Ordenar relatórios" className="h-10 w-[160px] text-[13px] rounded-lg bg-input/40 border-border/70 ml-auto gap-2"><ArrowUpDown className="w-4 h-4 text-muted-foreground" /><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">Mais recentes</SelectItem>
                <SelectItem value="name">Nome (A-Z)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {isLoading ? (
            <div className="mt-4 py-16 text-center text-[13px] text-muted-foreground">Carregando…</div>
          ) : filtered.length === 0 ? (
            <div className="mt-4 border border-dashed border-border/60 rounded-2xl py-16 flex flex-col items-center text-muted-foreground gap-3">
              <div className="relative">
                <FileText className="w-16 h-16 text-[hsl(var(--primary-text))]" strokeWidth={1.4} />
                <Sparkles className="w-5 h-5 text-[hsl(var(--primary-text))] absolute -top-1 -right-2" />
              </div>
              <p className="text-2xl font-bold text-foreground mt-2">{configs.length === 0 ? 'Nenhum relatório agendado ainda' : 'Nenhum relatório encontrado'}</p>
              <p className="text-sm text-center max-w-[460px] leading-relaxed">
                {configs.length === 0
                  ? 'Crie relatórios automáticos para receber insights do seu atendimento diretamente no seu email. Acompanhe métricas, produtividade da equipe, SLA e muito mais, de forma automática.'
                  : 'Ajuste a busca ou os filtros para encontrar o relatório desejado.'}
              </p>
              {configs.length === 0 && <PrimaryButton size="lg" icon={Plus} className="mt-2" onClick={() => openCreate()}>Criar meu primeiro relatório</PrimaryButton>}
            </div>
          ) : (
            <div className="mt-4 divide-y divide-border/50">
              {filtered.map(cfg => {
                const Ico = TYPE_ICONS[cfg.report_type] ?? FileText;
                return (
                  <div key={cfg.id} className="flex items-center gap-4 py-3.5">
                    <div className={cn('w-11 h-11 rounded-xl flex items-center justify-center shrink-0', TYPE_TILES[cfg.report_type] ?? 'bg-dash-tile-blue')}>
                      <Ico className={cn('w-5 h-5', TYPE_TILES[cfg.report_type] === 'bg-violeta' ? 'text-violeta-foreground' : 'text-white')} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-foreground truncate">{cfg.name}</span>
                        <Pill label={cfg.is_active ? 'Ativo' : 'Pausado'} tone={cfg.is_active ? 'success' : 'muted'} dot />
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                        <span>{REPORT_TYPE_LABELS[cfg.report_type] ?? cfg.report_type}</span>
                        <span>·</span><span className="flex items-center gap-1"><Clock className="w-3 h-3" />{FREQUENCY_LABELS[cfg.frequency] ?? cfg.frequency}</span>
                        <span>·</span><span>{cfg.recipients?.length ?? 0} destinatário(s)</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1 flex-wrap" data-testid={`report-delivery-${cfg.id}`}>
                        <DeliveryBadge status={cfg.last_delivery_status} at={cfg.last_delivery_at} error={cfg.last_delivery_error} />
                        {cfg.last_delivery_error && (
                          <span className="text-[11px] text-destructive truncate max-w-[320px]">{cfg.last_delivery_error}</span>
                        )}
                        {(cfg.consecutive_failures ?? 0) > 0 && (
                          <span className="text-[11px] text-destructive" data-testid={`report-failures-${cfg.id}`}>
                            {cfg.consecutive_failures} {cfg.consecutive_failures > 1 ? 'falhas seguidas' : 'falha seguida'}
                          </span>
                        )}
                        {cfg.last_attempt_error && cfg.last_attempt_error !== cfg.last_delivery_error && (
                          <span className="text-[11px] text-destructive truncate max-w-[320px]">{cfg.last_attempt_error}</span>
                        )}
                        {/* Só enquanto o lease da falha ainda vale (bloqueia o "Enviar agora"). */}
                        {isSupervisor && cfg.is_active && cfg.last_attempt_status === 'failed'
                          && !!cfg.claimed_until && new Date(cfg.claimed_until).getTime() > agora && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-6 gap-1 px-2 text-[11px]"
                            onClick={() => releaseClaim.mutate(cfg.id)}
                            disabled={releaseClaim.isPending}
                            aria-label={`Liberar ciclo ${cfg.name}`}
                            title="Devolve o ciclo preso pela última falha (libera um novo Enviar agora)"
                          >
                            {releaseClaim.isPending && releaseClaim.variables === cfg.id
                              ? <Loader2 className="w-3 h-3 animate-spin" />
                              : <Unlock className="w-3 h-3" />}
                            Liberar ciclo
                          </Button>
                        )}
                        {cfg.next_send_at && (
                          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                            <Circle className="w-2 h-2" />Próximo: {formatDeliveryAt(cfg.next_send_at)}
                          </span>
                        )}
                      </div>
                    </div>
                    <Switch aria-label={`Ativar relatório ${cfg.name}`} checked={cfg.is_active} onCheckedChange={() => toggleActive.mutate({ id: cfg.id, isActive: cfg.is_active, frequency: cfg.frequency })} />
                                        <Button
                                          variant="outline"
                                          size="icon-sm"
                                          onClick={() => sendNow.mutate(cfg.id)}
                                          disabled={sendNow.isPending}
                                          aria-label={`Enviar agora ${cfg.name}`}
                                          title="Enviar agora"
                                        >
                                          {sendNow.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                                        </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <button title="Excluir" aria-label={`Excluir relatório ${cfg.name}`} className="w-9 h-9 rounded-lg border border-border/60 hover:bg-destructive/10 hover:border-destructive/40 flex items-center justify-center shrink-0">
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Excluir relatório agendado</AlertDialogTitle>
                          <AlertDialogDescription>Tem certeza que deseja excluir <strong>"{cfg.name}"</strong>? Esta ação não pode ser desfeita.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction onClick={() => deleteConfig.mutate(cfg.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                );
              })}
            </div>
          )}
        </DashboardCard>

        {/* Rail */}
        <div className="space-y-4">
          <DashboardCard testid="reports-templates-card" variant="comfortable">
            <div className="flex items-start justify-between mb-3">
              <div>
                <p className="text-lg font-bold text-foreground tracking-[-0.01em]">Modelos de Relatórios</p>
                <p className="text-[13px] text-muted-foreground mt-0.5">Utilize nossos modelos prontos para começar mais rápido.</p>
              </div>
              <VerTodasButton onClick={() => openCreate()} />
            </div>
            <div className="space-y-2">
              {TEMPLATES.map((t) => {
                const Ico = TYPE_ICONS[t.key] ?? FileText;
                return (
                  <button key={t.key} onClick={() => openCreate(t.key)} className="w-full flex items-center gap-3 h-16 rounded-xl border border-border/60 bg-input/20 hover:bg-muted/40 hover:border-primary/40 transition-colors px-3 text-left">
                    <div className={cn('w-11 h-11 rounded-xl flex items-center justify-center shrink-0', TYPE_TILES[t.key] ?? 'bg-dash-tile-blue')}>
                      <Ico className={cn('w-5 h-5', TYPE_TILES[t.key] === 'bg-violeta' ? 'text-violeta-foreground' : 'text-white')} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold text-foreground truncate">{t.label}</div>
                      <div className="text-xs text-muted-foreground line-clamp-2 leading-snug">{t.desc}</div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                  </button>
                );
              })}
            </div>
          </DashboardCard>

          <DashboardCard testid="reports-freq-card" variant="comfortable">
            <p className="text-lg font-bold text-foreground tracking-[-0.01em]">Frequências Comuns</p>
            <p className="text-[13px] text-muted-foreground mt-0.5 mb-3">Escolha a periodicidade ideal para seu relatório.</p>
            <div className="grid grid-cols-4 gap-2.5">
              {FREQ_TILES.map(f => {
                const active = formFrequency === f.value;
                return (
                  <button key={f.value} onClick={() => { setFormFrequency(f.value); openCreate(); }}
                    className={cn('h-[84px] rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-colors',
                      active ? 'bg-primary/15 border-primary/60 text-[hsl(var(--primary-text))]' : 'border-border/60 bg-input/20 text-foreground hover:bg-muted/40')}>
                    {f.value === 'monthly' ? <Calendar className="w-5 h-5" /> : f.value === 'custom' ? <Clock className="w-5 h-5" /> : f.value === 'daily' ? <Calendar className="w-5 h-5" /> : <BarChart3 className="w-5 h-5" />}
                    <span className="text-[13px] font-semibold leading-none">{f.label}</span>
                    <span className={cn('text-2xs', active ? 'text-[hsl(var(--primary-text))]' : 'text-muted-foreground')}>{f.sub}</span>
                  </button>
                );
              })}
            </div>
          </DashboardCard>

          {!tipDismissed && (
            <DashboardCard testid="reports-tip-card" variant="comfortable" className="border-dash-amber/30">
              <div className="flex items-start gap-3">
                <Lightbulb className="w-6 h-6 text-dash-amber shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-foreground">Dica</p>
                  <p className="text-[13px] text-muted-foreground mt-0.5 leading-snug">Comece com o relatório semanal de Resumo Executivo para receber os principais indicadores da sua operação.</p>
                </div>
                <button onClick={() => setTipDismissed(true)} aria-label="Dispensar dica" className="shrink-0 w-7 h-7 rounded-md flex items-center justify-center hover:bg-muted/60">
                  <X className="w-4 h-4 text-muted-foreground" />
                </button>
              </div>
            </DashboardCard>
          )}
        </div>
      </div>

      {/* Dialog Criar */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="bg-card border-border max-w-md">
          <DialogHeader><DialogTitle>Novo Relatório Agendado</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div><label className="text-[13px] font-medium mb-1 block">Nome do relatório</label><Input aria-label="Nome do relatório" value={formName} aria-invalid={!!formErrors.name} onChange={e => { setFormName(e.target.value); revalidate({ name: e.target.value }); }} placeholder="Ex: Relatório semanal de performance" className="bg-input border-border" />
              {formErrors.name && <p role="alert" className="text-[12px] text-destructive mt-1">{formErrors.name}</p>}
            </div>
            <div><label className="text-[13px] font-medium mb-1 block">Tipo</label>
              <Select value={formType} onValueChange={(v) => { setFormType(v); revalidate({ report_type: v }); }}>
                <SelectTrigger aria-label="Tipo" className="bg-input border-border"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(REPORT_TYPE_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><label className="text-[13px] font-medium mb-1 block">Frequência</label>
              <Select value={formFrequency} onValueChange={(v) => { setFormFrequency(v); revalidate({ frequency: v }); }}>
                <SelectTrigger aria-label="Frequência" className="bg-input border-border"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(FREQUENCY_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><label className="text-[13px] font-medium mb-1 block">Destinatários</label><Input aria-label="Destinatários" value={formRecipients} aria-invalid={!!formErrors.recipients} onChange={e => { setFormRecipients(e.target.value); revalidate({ recipients: e.target.value }); }} placeholder="email1@promobrindes.com.br, email2@promobrindes.com.br" className="bg-input border-border" />
              {formErrors.recipients
                ? <p role="alert" className="text-[12px] text-destructive mt-1">{formErrors.recipients}</p>
                : <p className="text-[11px] text-muted-foreground mt-1">Separe por vírgula · até {MAX_RECIPIENTS_PER_REPORT} endereços · domínio @promobrindes.com.br</p>}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>Cancelar</Button>
            <Button onClick={handleCreate} disabled={createConfig.isPending} className="bg-primary">
              {createConfig.isPending ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}Criar relatório
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
