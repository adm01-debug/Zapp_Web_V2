import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Zap, FileText, Users, Database, Bookmark, Filter, MessageSquare, Image, Video, Music,
  Paperclip, X, Wand2, BookOpen, Save, Check, Clock, CalendarDays, Ban, Smartphone, Sparkles, RefreshCw, ChevronDown,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { PrimaryButton, GhostButton, Pill } from '@/components/dashboard/overview/DashboardCard';
import { cn } from '@/lib/utils';
import type { TalkXCampaign } from '@/hooks/integrations/useTalkX';
import { useAudienceEstimate } from '@/hooks/integrations/useTalkXSegments';
import { useTalkXCampaignSummary } from '@/hooks/integrations/useTalkXCampaignSummary';
import { useCampaignEditor, completedRules, explainDraftSaveError, VARIABLES, MORE_VARIABLES, MESSAGE_LIMIT, MESSAGE_TEMPLATES, MEDIA_TYPES, CAMPAIGN_NAME_MIN_LENGTH, CAMPAIGN_NAME_MAX_LENGTH, type WizardStep } from './useCampaignEditor';
import { TalkXContactSelector } from './TalkXContactSelector';
import { TalkXAudienceFilters } from './TalkXAudienceFilters';
import { TalkXWizardDelivery, TalkXWizardReview } from './TalkXWizardDelivery';
import { TalkXMessageEditor, type TalkXMessageEditorHandle } from './TalkXMessageEditor';
import { TalkXLinksManager } from './links/TalkXLinksManager';
import { buildTalkxLinkPlaceholder, useTalkXLinks } from '@/hooks/integrations/useTalkXLinks';
import { useCRMAdminAccess } from '@/hooks/crm/useCRMAdminAccess';
import { useTalkxAi } from '@/hooks/talkx/useTalkxAi';
import { TalkXMediaDropzone } from './TalkXMediaDropzone';
import { TalkXInteractiveEditor } from './TalkXInteractiveEditor';
import { validateTalkxInteractive } from './talkxInteractive';
import type { TalkxMediaValue } from './useTalkXMediaUpload';
import { IconTile, ModuleBreadcrumb, WhatsAppBubble, OBJECTIVES, VARIABLE_KEYS, fmtInt, fmtPct, fmtAgo, personalizePreview, RailCard, MetaRow, fmtDateTime, TalkXWhatsAppDisconnectedState } from './talkxShared';
import { InitialsAvatar } from '@/components/dashboard/overview/DashboardCard';
import { useContactCustomFields } from '@/hooks/crm/useContactCustomFields';
import { navigateToView } from '@/hooks/system/useNavigationHistory';
import { toast } from 'sonner';

const MEDIA_ICONS = { image: Image, video: Video, document: FileText, audio: Music } as const;

const STEPS: { n: WizardStep; label: string; hint: string }[] = [
  { n: 1, label: 'Público', hint: 'Segmentos e filtros' },
  { n: 2, label: 'Mensagem', hint: 'Template e conteúdo' },
  { n: 3, label: 'Entrega', hint: 'Agendamento' },
  { n: 4, label: 'Revisão', hint: 'Confira e lance' },
];

interface Props {
  campaign: TalkXCampaign | null;
  onClose: () => void;
  onLaunched?: (campaignId: string, status: 'scheduled' | 'sending') => void;
  initial?: { segmentIds?: string[]; templateId?: string; step?: WizardStep };
  /** URL state is owned by TalkXView; this component only requests transitions. */
  routeStep?: WizardStep;
  /**
   * X134 — quando o passo atual foi aberto pelo "Editar" da revisão, a rota
   * carrega `return=N`; é para esse passo que o botão principal volta.
   */
  routeReturnTo?: WizardStep;
  onRouteStepChange?: (step: WizardStep, replace?: boolean, returnTo?: WizardStep) => void;
  onDraftIdentity?: (campaignId: string) => void;
}

export type WizardState = ReturnType<typeof useCampaignEditor>;

export function TalkXCampaignWizard({ campaign, onClose, onLaunched, initial, routeStep, routeReturnTo, onRouteStepChange, onDraftIdentity }: Props) {
  const ed = useCampaignEditor(campaign, onClose, initial);
  const { hasUnsavedChanges } = ed;

  // E61/E73: avisa na saída da ABA apenas quando existe alteração realmente
  // pendente. Antes bastava ter nome ou contato selecionado — um rascunho já
  // salvo era anunciado como não salvo — e, ao mesmo tempo, nada protegia a
  // navegação interna (Voltar/histórico), que não dispara beforeunload.
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsavedChanges]);
  const step = ed.step;

  // TL-138 — saída com pendência (o modal só abre quando `hasUnsavedChanges` é verdadeiro).
  const [exitDialogOpen, setExitDialogOpen] = useState(false);

  const maximumAllowedStep = (() => {
    if (!ed.canProceed[1]) return 1;
    if (!ed.canProceed[2]) return 2;
    if (!ed.canProceed[3]) return 3;
    return 4;
  })() as WizardStep;

  const requestStep = (requestedStep: WizardStep, replace = false, returnTo?: WizardStep) => {
    const safeStep = Math.min(requestedStep, maximumAllowedStep) as WizardStep;
    ed.setStep(safeStep);
    onRouteStepChange?.(safeStep, replace || safeStep !== requestedStep, returnTo);
  };

  // TL-138 — o stepper passa a ser navegável por teclado: as setas andam entre os
  // passos até o último JÁ liberado (o mesmo teto do clique, `maximumAllowedStep`,
  // então o teclado não pula validação), o foco acompanha e `aria-current="step"`
  // marca onde o operador está. Enter/Espaço seguem acionando o clique nativo.
  const stepButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleStepKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const backward = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    if (!forward && !backward) return;
    event.preventDefault();
    const lastAllowedIndex = Math.max(0, STEPS.findIndex((item) => item.n === maximumAllowedStep));
    const targetIndex = Math.min(Math.max(index + (forward ? 1 : -1), 0), lastAllowedIndex);
    stepButtonRefs.current[targetIndex]?.focus();
    requestStep(STEPS[targetIndex].n);
  };

  // X134 — "Editar" da revisão: abre o passo pedido deixando na rota o destino
  // de volta (`step=N&return=4`), em vez de trocar só o estado local.
  const openStepFromReview = (target: 1 | 2 | 3, returnTo: 4) => requestStep(target, false, returnTo);

  /** O passo atual foi aberto pela revisão e o botão principal volta para lá. */
  const returnTo = step < 4 ? routeReturnTo : undefined;

  // O estado da URL pode mudar por histórico do navegador ou por um link
  // copiado. Nunca aceita salto acima do último pré-requisito válido.
  useEffect(() => {
    if (routeStep === undefined || routeStep === step) return;
    requestStep(routeStep, true);
  // `requestStep` is intentionally rebuilt from the latest form validity.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeStep, maximumAllowedStep, step]);

  useEffect(() => {
    if (ed.draftCampaignId) onDraftIdentity?.(ed.draftCampaignId);
  }, [ed.draftCampaignId, onDraftIdentity]);

  const next = () => {
    if (!ed.canProceed[step]) return;
    requestStep(Math.min(4, step + 1) as WizardStep);
  };
  const prev = () => requestStep(Math.max(1, step - 1) as WizardStep);

  const saveDraft = async () => {
    try {
      const id = await ed.handleSave('draft');
      if (id) onClose();
    } catch (error) {
      const message = error instanceof Error ? error.message : null;
      toast.error(explainDraftSaveError(message) ?? message ?? 'Não foi possível salvar o rascunho.');
    }
  };

  // TL-138 — saída com pendência: o `beforeunload` já só disparava com alteração
  // real, mas sair pelo botão do wizard (ou pela trilha) desmontava o editor sem
  // nenhum aviso. Sem pendência a saída continua imediata.
  const requestExit = () => {
    if (!ed.hasUnsavedChanges()) { onClose(); return; }
    setExitDialogOpen(true);
  };

  const confirmSaveAndExit = async () => {
    setExitDialogOpen(false);
    await saveDraft();
  };

  const confirmDiscardAndExit = () => {
    setExitDialogOpen(false);
    // Sem descartar a pendência aqui, o flush de desmontagem (E73) gravaria
    // exatamente a edição que o operador acabou de mandar jogar fora.
    ed.discardPendingChanges();
    onClose();
  };

  // X123: os códigos técnicos da RPC viram frase com ação no aviso de salvamento.
  const draftSaveError = explainDraftSaveError(ed.autosaveError);

  return (
    <div className="w-full min-w-0 space-y-4">
      {/* X053: a trilha saiu daqui para o componente do kit (nav com aria-label). */}
      <ModuleBreadcrumb
        items={(() => {
          const nomeCampanha = campaign ? `Editar ${campaign.name}` : 'Nova campanha';
          const stepLabel = STEPS.find((s) => s.n === step)?.label;
          return stepLabel ? ['Talk X', 'Campanhas', nomeCampanha, stepLabel] : ['Talk X', 'Campanhas', nomeCampanha];
        })()}
      />

            {/* Header + stepper */}
      <div className="rounded-2xl bg-card border border-border/70 p-4 flex flex-col xl:flex-row xl:items-center gap-4">
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <button type="button" onClick={requestExit} className="h-9 w-9 rounded-lg border border-border/70 bg-input/40 flex items-center justify-center hover:bg-muted/50 shrink-0" aria-label="Voltar"><ArrowLeft className="w-4 h-4" /></button>
          <IconTile icon={step === 4 ? Check : Zap} color={step === 4 ? 'green' : 'blue'} size={48} />
          <div className="min-w-0">
            <h1 className="text-2xl font-bold font-display text-foreground tracking-[-0.02em] leading-tight truncate">{step === 4 ? 'Revisão Final' : campaign ? 'Editar campanha' : 'Nova campanha'}</h1>
            <p className="text-xs text-foreground-secondary">{step === 4 ? 'Confira todos os detalhes da sua campanha antes de lançar.' : 'Configure público, mensagem e entrega com segurança.'}</p>
          </div>
        </div>
        <ol aria-label="Passos da campanha" className="flex items-center gap-2 xl:gap-0 flex-wrap">
          {STEPS.map((s, i) => {
            const done = step > s.n; const active = step === s.n;
            return (
              <li key={s.n} className="flex items-center">
                <button
                  type="button"
                  ref={(node) => { stepButtonRefs.current[i] = node; }}
                  onClick={() => (done || s.n < step) && requestStep(s.n)}
                  onKeyDown={(event) => handleStepKeyDown(event, i)}
                  tabIndex={active ? 0 : -1}
                  aria-current={active ? 'step' : undefined}
                  className="flex items-center gap-2.5 group"
                >
                  <span className={cn('w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-bold border transition-colors', active ? 'bg-primary border-primary text-white shadow-[0_0_0_4px_hsl(var(--primary)/.2)]' : done ? 'bg-dash-green border-dash-green text-white' : 'border-border/70 text-muted-foreground bg-input/40')}>
                    {done ? <Check className="w-4 h-4" /> : s.n}
                  </span>
                  <span className="hidden md:block text-left">
                    <span className={cn('block text-[13px] font-semibold leading-tight', active ? 'text-foreground' : 'text-foreground-secondary')}>{s.label}</span>
                    <span className="block text-2xs text-muted-foreground">{s.hint}</span>
                  </span>
                </button>
                {i < STEPS.length - 1 && <span className={cn('hidden xl:block h-px w-10 mx-3', done ? 'bg-dash-green' : 'bg-border')} />}
              </li>
            );
          })}
        </ol>
      </div>

      <div className={cn('grid gap-4 min-w-0', step === 4 ? 'grid-cols-1' : 'grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px]')}>
        <div className="min-w-0 space-y-4">
          {step === 1 && <StepAudience ed={ed} />}
          {step === 2 && <StepMessage ed={ed} />}
          {step === 3 && <TalkXWizardDelivery ed={ed} />}
          {step === 4 && <TalkXWizardReview ed={ed} campaign={campaign} onLaunched={(id, status) => onLaunched?.(id, status)} onEditStep={openStepFromReview} />}

          {/* TL-138: rodapé fixo — Voltar / Salvar rascunho / Continuar sempre à vista */}
          <div className="sticky bottom-0 z-20 flex items-center justify-between gap-3 flex-wrap rounded-xl border border-border/70 bg-background/95 px-3 py-2.5 backdrop-blur">
            <div className="flex items-center gap-2">
              {step > 1 && <GhostButton icon={ArrowLeft} onClick={prev}>Voltar</GhostButton>}
              <GhostButton icon={Save} onClick={saveDraft}>{ed.saving ? 'Salvando…' : 'Salvar rascunho'}</GhostButton>
              {ed.autosaveStatus === 'saving' && <span className="text-3xs text-muted-foreground" role="status">Salvando alterações…</span>}
              {ed.autosaveStatus === 'offline' && (
                <button type="button" onClick={() => { void ed.retryAutosave(); }} className="text-3xs text-dash-amber hover:underline">
                  Sem conexão — tentar novamente
                </button>
              )}
              {ed.autosaveStatus === 'error' && (
                <button type="button" onClick={() => { void ed.retryAutosave(); }} className="max-w-[320px] truncate text-3xs text-dash-red hover:underline" title={draftSaveError ?? ed.autosaveError ?? undefined}>
                  {draftSaveError ?? 'Não salvo — tentar novamente'}
                </button>
              )}
              {ed.autosaveIsDirty && ed.autosaveStatus === 'idle' && <span className="text-3xs text-dash-amber">Alterações não salvas</span>}
              {ed.lastAutosave && !ed.autosaveIsDirty && ed.autosaveStatus === 'idle' && (
                <span className="text-3xs text-muted-foreground">{`Rascunho salvo ${fmtAgo(ed.lastAutosave.toISOString())}`}</span>
              )}
            </div>
            {step < 4 && (
              returnTo ? (
                <PrimaryButton size="lg" icon={ArrowLeft} onClick={() => requestStep(returnTo)} disabled={ed.saving}>
                  Voltar à revisão
                </PrimaryButton>
              ) : (
                <PrimaryButton size="lg" onClick={next} disabled={!ed.canProceed[step] || ed.saving}>
                  Continuar <ArrowRight className="w-4 h-4" />
                </PrimaryButton>
              )
            )}
          </div>
        </div>

        {step < 4 && <WizardRail ed={ed} />}
      </div>

      {/* TL-138 — saída com pendência: o modal do kit só aparece quando existe
          alteração real ainda não confirmada no servidor (mesmo critério que o
          `beforeunload` desta tela já usava). */}
      <AlertDialog open={exitDialogOpen} onOpenChange={setExitDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Você tem alterações não salvas</AlertDialogTitle>
            <AlertDialogDescription>
              {campaign
                ? `As alterações em "${campaign.name}" ainda não foram salvas. Salve o rascunho antes de sair ou descarte o que foi alterado.`
                : 'Esta campanha ainda não foi salva. Salve o rascunho antes de sair ou descarte o que foi digitado.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setExitDialogOpen(false)}>Continuar editando</AlertDialogCancel>
            <GhostButton icon={X} onClick={confirmDiscardAndExit} className="text-destructive hover:bg-destructive/10 border-destructive/30">Descartar rascunho</GhostButton>
            <AlertDialogAction onClick={() => { void confirmSaveAndExit(); }}>Salvar e sair</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Passo 1 — Público                                                  */
/* ------------------------------------------------------------------ */

function SectionCard({ icon, title, subtitle, right, children }: { icon: React.ElementType; title: string; subtitle?: string; right?: React.ReactNode; children: React.ReactNode }) {
  const Icon = icon;
  return (
    <section className="rounded-2xl bg-card border border-border/70 p-4 md:p-5">
      <div className="flex items-center gap-3 mb-4">
        <IconTile icon={Icon as never} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold text-foreground">{title}</p>
          {subtitle && <p className="text-xs text-foreground-secondary">{subtitle}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

function SourceCard({ icon, title, desc, active, onClick, disabled, badge }: { icon: React.ElementType; title: string; desc: string; active: boolean; onClick: () => void; disabled?: boolean; badge?: string }) {
  const Icon = icon;
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={active} className={cn('relative text-left rounded-xl border p-3.5 transition-all flex items-start gap-3', active ? 'border-primary bg-primary/10 shadow-[0_0_0_1px_hsl(var(--primary)/.5)]' : 'border-border/70 bg-input/30 hover:border-primary/40', disabled && 'opacity-50 cursor-not-allowed')}>
      <IconTile icon={Icon as never} size={40} color="blue" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="text-2xs text-foreground-secondary leading-snug mt-0.5">{desc}</p>
        {badge && <span className="inline-block mt-1.5 text-3xs font-semibold px-1.5 py-0.5 rounded bg-muted/60 text-muted-foreground">{badge}</span>}
      </div>
      <span className={cn('w-4 h-4 rounded-full border-2 shrink-0 mt-0.5', active ? 'border-primary bg-primary shadow-[inset_0_0_0_3px_hsl(var(--card))]' : 'border-border')} />
    </button>
  );
}

function StepAudience({ ed }: { ed: WizardState }) {
  // V25 — o passo 1 só oferece segmentos ATIVOS (a página de gestão de
  // segmentos continua mostrando todos). O filtro fica no ponto de uso: a
  // lista vem do hook compartilhado sem alteração.
  const activeSegments = ed.segments.filter((s) => s.status === 'active');
  const segmentSearchTerm = (ed.segmentSearch ?? '').trim().toLowerCase();
  const filteredSegments = useMemo(
    () => activeSegments.filter((s) => !segmentSearchTerm || s.name.toLowerCase().includes(segmentSearchTerm)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- activeSegments deriva de ed.segments (nova ref a cada render do hook)
    [ed.segments, segmentSearchTerm],
  );
  // X124 — o nome tem faixa (3–200): o aviso aparece logo abaixo do campo e o
  // mesmo limite bloqueia "Continuar" no hook (uma régua só, sem divergir).
  const nameLength = ed.name.trim().length;
  const nameTooShort = nameLength > 0 && nameLength < CAMPAIGN_NAME_MIN_LENGTH;
  const nameTooLong = nameLength > CAMPAIGN_NAME_MAX_LENGTH;
  const selectedObjective = OBJECTIVES.find((o) => o.value === ed.objective);
  return (
    <>
      <SectionCard icon={FileText} title="Informações da campanha">
        <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr] gap-3">
          <div>
            <Label htmlFor="talkx-campaign-name" className="text-xs text-foreground-secondary">Nome da campanha</Label>
            <Input id="talkx-campaign-name" value={ed.name} onChange={(e) => ed.setName(e.target.value)} placeholder="Ex: Lançamento Linha Office" aria-invalid={nameTooShort || nameTooLong} className="mt-1.5 h-10 bg-input/40 border-border/70" />
            {nameTooShort && (
              <p role="alert" className="mt-1.5 text-2xs text-dash-red">O nome precisa de pelo menos {CAMPAIGN_NAME_MIN_LENGTH} caracteres</p>
            )}
            {nameTooLong && (
              <p role="alert" className="mt-1.5 text-2xs text-dash-red">O nome pode ter no máximo {CAMPAIGN_NAME_MAX_LENGTH} caracteres</p>
            )}
          </div>
          <div>
            <Label className="text-xs text-foreground-secondary">Objetivo</Label>
            <Select value={ed.objective} onValueChange={ed.setObjective}>
              <SelectTrigger aria-label="Objetivo" className="mt-1.5 h-10 bg-input/40 border-border/70">
                {/* O gatilho mostra só ícone + rótulo; a descrição do objetivo
                    existe nas opções (e na revisão), não na caixa fechada. */}
                <SelectValue>
                  {selectedObjective ? (
                    <span className="flex items-center gap-2">
                      <selectedObjective.icon className="w-4 h-4 text-muted-foreground" />
                      {selectedObjective.label}
                    </span>
                  ) : ed.objective}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {OBJECTIVES.map(({ value, label, icon: ObjectiveIcon, description }) => (
                  <SelectItem key={value} value={value}>
                    <span className="flex items-start gap-2">
                      <ObjectiveIcon className="mt-0.5 w-4 h-4 text-muted-foreground shrink-0" />
                      <span className="flex min-w-0 flex-col">
                        <span>{label}</span>
                        <span className="text-3xs text-muted-foreground">{description}</span>
                      </span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-foreground-secondary">Conexão WhatsApp</Label>
            <Select value={ed.connectionId} onValueChange={ed.setConnectionId}>
              <SelectTrigger aria-label="Conexão WhatsApp" className="mt-1.5 h-10 bg-input/40 border-border/70"><SelectValue placeholder="Selecione…" /></SelectTrigger>
              <SelectContent>
                {(ed.connections ?? []).map((c) => <SelectItem key={c.id} value={c.id}>{c.name} ({c.phone_number || 'sem número'})</SelectItem>)}
              </SelectContent>
            </Select>
            {ed.connectionQueryError && (
              <div className="mt-1.5 flex items-center gap-2">
                <p role="alert" className="text-2xs text-dash-red">Não foi possível validar as conexões ativas: {ed.connectionQueryError.message}</p>
                <button type="button" className="shrink-0 text-2xs underline" onClick={() => void ed.refetchConnections()}>Tentar novamente</button>
              </div>
            )}
            {!ed.connectionQueryError && ed.connectionQueryLoading && (
              <p role="status" className="mt-1.5 text-2xs text-muted-foreground">Validando conexões ativas…</p>
            )}
          </div>
        </div>
        <div className="mt-3 grid grid-cols-1 md:grid-cols-[2fr_1fr] gap-3">
          <div><Label htmlFor="talkx-campaign-description" className="text-xs text-foreground-secondary">Descrição (opcional)</Label><Input id="talkx-campaign-description" value={ed.description} onChange={(e) => ed.setDescription(e.target.value)} placeholder="Produtos em destaque para escritórios" className="mt-1.5 h-10 bg-input/40 border-border/70" /></div>
          <div>
            <Label className="text-xs text-foreground-secondary">Responsável</Label>
            <Select value={ed.owner ?? ''} onValueChange={ed.setOwner}>
              <SelectTrigger aria-label="Responsável" className="mt-1.5 h-10 bg-input/40 border-border/70"><SelectValue placeholder="Selecione…" /></SelectTrigger>
              <SelectContent>
                {(ed.owners ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {/* X124 — a lista traz o avatar e o nome do perfil; sem nome
                        cadastrado o e-mail continua sendo a identificação. */}
                    <span className="flex items-center gap-2">
                      <InitialsAvatar name={p.name || p.email || '?'} size={24} />
                      <span className="min-w-0 truncate">{p.name || p.email || 'Sem nome'}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        {(ed.connections ?? []).length === 0 && !ed.connectionQueryLoading && !ed.connectionQueryError && (
          <div className="mt-3">
            <TalkXWhatsAppDisconnectedState onConnect={() => navigateToView('connections')} />
          </div>
        )}
      </SectionCard>

      <SectionCard icon={Users} title="Origem do público" subtitle="Escolha de onde virão os contatos para esta campanha.">
        {ed.audienceQueryError && (
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <p role="alert" className="text-xs text-dash-red">Não foi possível validar a audiência: {ed.audienceQueryError.message}</p>
            <button type="button" className="text-xs underline" onClick={() => void ed.refetchAudience()}>Tentar novamente</button>
          </div>
        )}
        {!ed.audienceQueryError && ed.audienceQueryLoading && (
          <p role="status" className="mb-3 text-xs text-muted-foreground">Validando filtros e tamanho do público…</p>
        )}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <SourceCard icon={Users} title="Contatos ZAPP" desc="Use seus contatos da plataforma com filtros avançados." active={ed.audienceSource === 'contacts'} onClick={() => ed.setAudienceSource('contacts')} />
          <SourceCard icon={Bookmark} title="Segmento salvo" desc="Utilize um segmento de audiência já salvo." active={ed.audienceSource === 'segment'} onClick={() => ed.setAudienceSource('segment')} disabled={activeSegments.length === 0} badge={activeSegments.length === 0 ? 'Nenhum segmento salvo' : `${activeSegments.length} segmentos`} />
          <SourceCard icon={Database} title="CRM 360°" desc="Selecione contatos do seu CRM com base em negócios e estágios." active={ed.audienceSource === 'crm360'} onClick={() => ed.setAudienceSource('crm360')} disabled badge="Vinculação CRM 360° não configurada" />
        </div>
        {ed.audienceSource === 'segment' && (
          <>
            <div className="mt-4 mb-2">
              <label htmlFor="talkx-seg-search" className="sr-only">Buscar segmentos por nome</label>
              <input id="talkx-seg-search" type="search" placeholder="Buscar segmento por nome…" aria-label="Buscar segmentos por nome" value={ed.segmentSearch ?? ''} onChange={(e) => ed.setSegmentSearch(e.target.value)} className="w-full rounded-lg border border-input bg-input/30 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/20" />
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {filteredSegments.map((s) => {
                const active = ed.segmentIds.includes(s.id);
                const perSegment = ed.segmentEstimates?.[s.id] ?? s.estimated_count ?? null;
                return (
                  <button key={s.id} type="button" onClick={() => ed.toggleSegmentId(s.id)} aria-pressed={active} className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all', active ? 'border-primary bg-primary/10 text-primary' : 'border-border/70 bg-input/30 text-foreground hover:border-primary/40')}>
                    {s.name}
                    {perSegment != null && <span className="font-normal opacity-80">({fmtInt(perSegment)})</span>}
                    {active && <X className="h-3 w-3 text-primary" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
            {filteredSegments.length === 0 && !ed.audienceQueryLoading && !ed.audienceQueryError && (
              <p className="mt-3 text-xs text-muted-foreground">Nenhum segmento encontrado.</p>
            )}
            {filteredSegments.length === 0 && !ed.audienceQueryError && ed.audienceQueryLoading && (
              <p role="status" className="mt-3 text-xs text-muted-foreground">Carregando segmentos e estimativa…</p>
            )}
            {ed.selectedSegments.length > 0 && (
              <div className="mt-3">
                <p id="talkx-seg-chosen" className="mb-1.5 text-xs font-medium text-foreground-secondary">Segmentos escolhidos:</p>
                <div role="group" aria-labelledby="talkx-seg-chosen" className="flex flex-wrap gap-1.5">
                  {ed.selectedSegments.map((s) => (
                    <span key={s.id} className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                      {s.name}
                      <button type="button" onClick={() => ed.toggleSegmentId(s.id)} className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-primary/20" aria-label={`Remover ${s.name} dos escolhidos`} title="Remover dos escolhidos">
                        <X className="h-3 w-3" aria-hidden="true" />
                        <span className="sr-only">Remover dos escolhidos</span>
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </SectionCard>

      {ed.audienceSource === 'contacts' && (
        <SectionCard icon={Filter} title="Filtros de audiência" subtitle="Refine seu público com regras (mesmas dos segmentos) e selecione os contatos."
          right={<span className="text-3xs text-muted-foreground">{ed.audienceQueryError ? 'Contagem indisponível' : typeof ed.audienceCount === 'number' ? `${fmtInt(ed.audienceCount)} contatos atendem aos filtros` : 'Contando público…'}</span>}>
          <TalkXAudienceFilters
            rules={ed.audienceRules}
            onChange={ed.setAudienceRules}
            options={{
              companies: ed.companies,
              sellers: (ed.owners ?? []).map((p) => ({ id: p.id, name: p.name || p.email || 'Sem nome' })),
            }}
            onClear={ed.clearFilters}
          />
          <div className="mt-3">
          <TalkXContactSelector
            contacts={ed.contacts || []}
            filteredContacts={ed.filteredContacts}
            selectedContacts={ed.selectedContacts}
            contactSearch={ed.contactSearch}
            setContactSearch={ed.setContactSearch}
            companyFilter={ed.companyFilter}
            setCompanyFilter={ed.setCompanyFilter}
            companies={ed.companies}
            toggleContact={ed.toggleContact}
            selectAll={ed.selectAll}
            clearFilters={ed.clearFilters}
            isLoading={ed.audienceQueryLoading}
            hasError={Boolean(ed.audienceQueryError)}
          />
          </div>
        </SectionCard>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Passo 2 — Mensagem                                                 */
/* ------------------------------------------------------------------ */

function StepMessage({ ed }: { ed: WizardState }) {
  const approved = ed.templates.filter((t) => t.status === 'approved');
  // X128 — os chips de variável inserem NA POSIÇÃO DO CURSOR pelo handle do
  // editor único; antes o chip anexava no fim do texto.
  const editorRef = React.useRef<TalkXMessageEditorHandle>(null);
  // X119: o mesmo validador do banco; a mensagem de erro aparece embaixo do editor.
  const interactiveValidation = validateTalkxInteractive(ed.interactive);
  // Só admin/supervisor escreve link (mesmo predicado da RPC `talkx_upsert_link`).
  // `true` estrito: enquanto a RPC não respondeu o botão não aparece, em vez de
  // aparecer e falhar com 42501.
  const canEditLinks = useCRMAdminAccess() === true;
  // Rótulos cadastrados são "conhecidos" no envio (X022, `loadLinkLabels` no
  // motor): alimentar o editor com eles evita acusar {{link:rotulo}} como
  // variável desconhecida logo depois de o usuário inserir o link.
  const { links } = useTalkXLinks(ed.draftCampaignId);
  const knownVariables = React.useMemo(
    () => [...VARIABLE_KEYS, ...links.map((link) => buildTalkxLinkPlaceholder(link.label))],
    [links],
  );
  // X076/IA-161 — variação por IA: reescreve a mensagem preservando as variáveis.
  // A edge `talkx-ai` recusa ANTES da chamada paga quando a IA está desligada ou o
  // teto estourou; a recusa vira aviso na tela, nunca uma mensagem vazia.
  const iaVariacao = useTalkxAi();
  const [avisoIa, setAvisoIa] = React.useState<string | null>(null);

  // X129 — anexar mídia por upload. O wizard passa a usar o MESMO componente
  // que o editor de template (X095/TalkXMediaDropzone): validação da regra do
  // bucket (X061), upload para `talkx-media` e o caminho secundário "Usar link"
  // para templates antigos. O formulário continua gravando `media_url` (agora
  // também no formato `talkx-media/<profile_id>/<uuid>-<arquivo>`, que o envio
  // assina em X062); `media_type` acompanha o que o componente devolve.
  const mediaValue = React.useMemo<TalkxMediaValue | null>(() => {
    if (!ed.hasMedia || !ed.mediaUrl) return null;
    return {
      media_url: ed.mediaUrl,
      media_type: ed.mediaType ? (ed.mediaType as TalkxMediaValue['media_type']) : null,
      media_file_name: null,
      media_size_bytes: null,
      media_width: null,
      media_height: null,
    };
  }, [ed.hasMedia, ed.mediaUrl, ed.mediaType]);

  const handleMediaChange = React.useCallback((next: TalkxMediaValue | null) => {
    ed.setMediaUrl(next?.media_url ?? '');
    ed.setMediaType(next?.media_type ?? '');
  }, [ed]);
  const gerarVariacao = () => {
    setAvisoIa(null);
    const texto = ed.messageTemplate.trim();
    if (texto === '') {
      setAvisoIa('Escreva a mensagem antes de pedir uma variação para a IA.');
      return;
    }
    const variaveisNaMensagem = texto.match(/\{\{[^{}]+\}\}/g) ?? [];
    iaVariacao.mutate(
      {
        kind: 'message_variation',
        input: { texto },
        entity_type: 'talkx_campaign',
        ...(ed.draftCampaignId ? { entity_id: ed.draftCampaignId } : {}),
      },
      {
        onSuccess: (resposta) => {
          const saida = resposta.output;
          if (typeof saida !== 'string') {
            setAvisoIa('A IA devolveu uma resposta inesperada. A mensagem não foi alterada.');
            return;
          }
          const faltando = variaveisNaMensagem.filter((v) => !saida.includes(v));
          if (faltando.length > 0) {
            setAvisoIa(`A IA removeu ${faltando.join(', ')}. A mensagem não foi alterada.`);
            return;
          }
          ed.setMessageTemplate(saida);
          toast.success(resposta.cached ? 'Variação reaproveitada do cache de 24 h.' : 'Variação gerada pela IA.');
        },
        onError: (erro: unknown) => {
          const mensagem = erro instanceof Error ? erro.message : 'A IA recusou o pedido.';
          setAvisoIa(mensagem);
          toast.error(mensagem);
        },
      },
    );
  };
  return (
    <>
      <SectionCard icon={MessageSquare} title="Mensagem" subtitle="Escreva sua mensagem e personalize com variáveis."
        right={(
          <DropdownMenu>
            <DropdownMenuTrigger asChild><button type="button" className="h-8 px-3 rounded-lg text-xs font-medium text-[hsl(var(--primary-text))] border border-primary/30 bg-primary/10 hover:bg-primary/15 flex items-center gap-1.5"><BookOpen className="w-3.5 h-3.5" />Templates</button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72 max-h-80 overflow-auto">
              {approved.length > 0 && <p className="px-2 py-1 text-3xs uppercase tracking-wide text-muted-foreground">Biblioteca</p>}
              {approved.map((t) => (
                <DropdownMenuItem key={t.id} onClick={() => ed.applyTemplate(t.id)} className="flex flex-col items-start gap-0.5">
                  <span className="font-medium text-xs">{t.name}</span><span className="text-3xs text-muted-foreground line-clamp-1">{t.content}</span>
                </DropdownMenuItem>
              ))}
              <p className="px-2 py-1 text-3xs uppercase tracking-wide text-muted-foreground">Rápidos</p>
              {MESSAGE_TEMPLATES.map((t) => (
                <DropdownMenuItem key={t.name} onClick={() => ed.setMessageTemplate(t.template)} className="flex flex-col items-start gap-0.5">
                  <span className="font-medium text-xs">{t.name}</span><span className="text-3xs text-muted-foreground line-clamp-1">{t.template}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      >
        <div className="flex items-center gap-1.5 flex-wrap mb-3">
          {[{ v: '', l: 'Texto', I: MessageSquare }, ...MEDIA_TYPES.map((m) => ({ v: m.value, l: m.label, I: MEDIA_ICONS[m.value as keyof typeof MEDIA_ICONS] }))].map(({ v, l, I }) => {
            const active = v === '' ? !ed.hasMedia : ed.hasMedia && ed.mediaType === v;
            return (
              <button key={l} type="button" onClick={() => { if (v === '') ed.toggleMedia(false); else { ed.toggleMedia(true); ed.setMediaType(v); } }} className={cn('h-8 px-3 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors', active ? 'bg-primary border-primary text-white' : 'border-border/70 bg-input/40 text-foreground-secondary hover:bg-muted/50')}>
                <I className="w-3.5 h-3.5" />{l}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_240px] gap-3">
          <TalkXMessageEditor
            ref={editorRef}
            value={ed.messageTemplate}
            onChange={ed.setMessageTemplate}
            placeholder="{{saudacao}}, {{nome}}! Temos uma novidade especial para a sua empresa…"
            rows={7}
            limit={MESSAGE_LIMIT}
            knownVariables={knownVariables}
            footer={(
              <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-border/50 text-2xs text-muted-foreground">
                <span className="flex items-center gap-2"><Wand2 className="w-3.5 h-3.5" /> Variáveis são substituídas por contato no envio</span>
                {canEditLinks && (
                  <button
                    type="button"
                    onClick={gerarVariacao}
                    disabled={iaVariacao.isPending || ed.messageTemplate.trim() === ''}
                    title="Reescreve a mensagem preservando as variáveis"
                    className="h-7 px-2.5 rounded-md text-2xs font-medium border border-primary/30 bg-primary/10 text-[hsl(var(--primary-text))] hover:bg-primary/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 shrink-0"
                  >
                    {iaVariacao.isPending ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                    {iaVariacao.isPending ? 'Gerando…' : 'Variação por IA'}
                  </button>
                )}
              </div>
            )}
          />
          <div className="rounded-xl border border-border/70 bg-input/30 p-3">
            <p className="text-xs font-semibold text-foreground mb-2">Variáveis</p>
            <div className="flex flex-wrap gap-1.5">
              {VARIABLES.map((v) => (
                <Tooltip key={v.key}>
                  <TooltipTrigger asChild>
                    <button type="button" onClick={() => editorRef.current?.insertAtCursor(v.key)} className="h-7 px-2 rounded-md text-2xs font-mono font-medium border border-primary/30 bg-primary/10 text-[hsl(var(--primary-text))] hover:bg-primary/20">{v.key}</button>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-[200px]"><p className="text-xs">{v.desc}</p></TooltipContent>
                </Tooltip>
              ))}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="h-7 px-2 rounded-md text-2xs font-medium border border-border/70 bg-input/40 text-foreground-secondary hover:bg-muted/50 flex items-center gap-1">
                    Mais variáveis <ChevronDown className="w-3 h-3" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-56">
                  {MORE_VARIABLES.map((v) => (
                    <DropdownMenuItem key={v.key} onClick={() => editorRef.current?.insertAtCursor(v.key)} className="flex flex-col items-start gap-0.5">
                      <span className="text-xs font-mono">{v.key}</span>
                      <span className="text-3xs text-muted-foreground">{v.desc}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
                {ed.hasMedia && (
          <div className="mt-3 rounded-xl border border-border/70 bg-input/30 p-3 flex items-center gap-3">
            <Paperclip className="w-4 h-4 text-muted-foreground shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-foreground">Adicionar mídia ({ed.mediaType || 'imagem'})</p>
              <p className="text-2xs text-muted-foreground">Envie um arquivo (imagem, vídeo MP4, PDF, DOCX, XLSX ou áudio) ou informe uma URL pública. Máx. 16 MB.</p>
            </div>
            <div className="w-full max-w-sm">
              <TalkXMediaDropzone value={mediaValue} onChange={handleMediaChange} />
            </div>
          </div>
        )}
        {/* X119/X130 — botoes ou enquete que o cliente recebe junto da mensagem.
            Com midia o CTA vai como legenda; sem midia o envio e de botoes/enquete. */}
        <div className="mt-3">
          <TalkXInteractiveEditor
            value={ed.interactive}
            onChange={ed.setInteractive}
            messageBody={ed.messageTemplate}
          />
          {!interactiveValidation.ok && (
            <p role="alert" className="mt-2 text-2xs text-dash-amber">{interactiveValidation.errors[0]}</p>
          )}
        </div>
      </SectionCard>

      {avisoIa && (
        <div role="status" className="rounded-xl border border-dash-amber/30 bg-dash-amber/10 px-3 py-2 flex items-start gap-2">
          <Sparkles className="w-4 h-4 text-dash-amber shrink-0 mt-0.5" />
          <p className="text-xs text-foreground-secondary flex-1">{avisoIa}</p>
          <button type="button" onClick={() => setAvisoIa(null)} aria-label="Fechar aviso da IA" className="text-muted-foreground hover:text-foreground"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* X118 — links rastreáveis: cria o link medido e insere {{link:rotulo}} no cursor */}
      <TalkXLinksManager
        campaignId={ed.draftCampaignId}
        campaignName={ed.name}
        canEdit={canEditLinks}
        onInsertPlaceholder={(placeholder) => editorRef.current?.insertAtCursor(placeholder)}
      />

      {/* E64: aviso de boas praticas - heuristica simples, nao bloqueante */}
      {(ed.messageTemplate.split('http').length - 1) > 2 && (
        <div className="rounded-xl border border-dash-amber/30 bg-dash-amber/10 px-3 py-2 flex items-start gap-2">
          <Sparkles className="w-4 h-4 text-dash-amber shrink-0 mt-0.5" />
          <p className="text-xs text-foreground-secondary">Mais de 2 links podem acionar filtros de spam. Use com moderação.</p>
        </div>
      )}

      {ed.templates.length > 0 && (
        <SectionCard icon={Sparkles} title="Sugestões da biblioteca" subtitle="Templates aprovados mais usados.">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {approved.slice(0, 3).map((t) => (
              <button key={t.id} type="button" onClick={() => ed.applyTemplate(t.id)} className={cn('text-left rounded-xl border p-3 transition-all', ed.templateId === t.id ? 'border-primary bg-primary/10' : 'border-border/70 bg-input/30 hover:border-primary/40')}>
                <p className="text-[13px] font-semibold text-foreground truncate">{t.name}</p>
                <p className="text-2xs text-foreground-secondary line-clamp-2 mt-0.5">{t.content}</p>
                <div className="flex items-center gap-2 mt-2"><Badge variant="outline" className="text-3xs h-4">{t.category}</Badge><span className="text-3xs text-muted-foreground">{fmtInt(t.use_count)} usos</span></div>
              </button>
            ))}
          </div>
        </SectionCard>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Rail — Resumo da campanha + prévia                                  */
/* ------------------------------------------------------------------ */

function StatTile({ icon, color, label, value, sub, subTone }: { icon: React.ElementType; color: 'blue' | 'green' | 'red' | 'violet' | 'amber'; label: string; value: string; sub?: string; subTone?: string }) {
  return (
    <div className="rounded-xl border border-border/60 bg-input/20 p-3 flex items-start gap-2.5 min-w-0">
      <IconTile icon={icon as never} color={color} size={36} />
      <div className="min-w-0">
        <p className="text-2xs text-foreground-secondary leading-tight">{label}</p>
        <p className="text-lg font-bold text-foreground leading-tight tabular-nums mt-0.5 truncate">{value}</p>
        {sub && <p className={cn('text-2xs mt-0.5', subTone ?? 'text-muted-foreground')}>{sub}</p>}
      </div>
    </div>
  );
}

function SegmentPreviewCard({ segment, estimatedCount }: { segment: { id: string; name: string; description?: string | null; rules: unknown; estimated_count: number; last_used_at?: string | null }; estimatedCount?: number }) {
  const { data: est, isFetching } = useAudienceEstimate(segment.rules as import('@/hooks/integrations/useTalkXSegments').SegmentRules, true);
  const count = est?.count ?? estimatedCount ?? segment.estimated_count;
  return (
    <RailCard icon={Bookmark} color="violet" title={segment.name} subtitle={segment.description || 'Segmento salvo'}
      right={isFetching ? <RefreshCw className="w-3 h-3 animate-spin text-muted-foreground" /> : undefined}
    >
      <p className="text-2xs text-foreground-secondary">Público estimado</p>
      <p className={cn('text-2xl font-bold tabular-nums', isFetching ? 'text-muted-foreground opacity-50' : 'text-foreground')}>{fmtInt(count)}<span className="text-xs font-normal text-muted-foreground ml-1">contatos</span></p>
      {est?.sample && est.sample.length > 0 && (
        <div className="mt-2 space-y-1.5">
          <p className="text-2xs text-foreground-secondary">Amostra (5)</p>
          {est.sample.map((c) => (
            <div key={c.id} className="flex items-center gap-2">
              <InitialsAvatar name={c.name || '?'} size={24} />
              <div className="min-w-0">
                <p className="text-2xs font-medium text-foreground truncate">{c.name}</p>
                <p className="text-3xs text-foreground-secondary truncate">{c.company || c.phone}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </RailCard>
  );
}

function WizardRail({ ed }: { ed: WizardState }) {
  const sample = ed.contacts?.[0];
  // Review da PR #909: sem os campos customizados reais do contato de
  // exemplo, o preview sempre mostrava "[variavel]" mesmo quando o envio
  // real (personalize()) já resolvia o dado verdadeiro de contact_custom_fields.
  const { fields: sampleCustomFields } = useContactCustomFields(sample?.id);
  const sampleCustomValues = React.useMemo(() => {
    // Object.create(null) (não {}): um campo customizado chamado "__proto__"
    // num objeto comum invoca o setter de protótipo em vez de virar
    // propriedade enumerável — o preview mostraria "[__proto__]" mesmo o
    // envio real (que já usa o mesmo padrão) mandando o valor de verdade
    // (achado do review).
    const values = Object.create(null) as Record<string, string>;
    for (const f of sampleCustomFields) {
      if (f.field_value == null) continue;
      values[f.field_name] = f.field_value;
    }
    return values;
  }, [sampleCustomFields]);
  const start = ed.isScheduled && ed.scheduledAt ? fmtDateTime(new Date(ed.scheduledAt).toISOString()) : 'Imediato';

  // X131 — o público do resumo vem do SERVIDOR (a mesma RPC que decide o disparo), nunca de
  // contagem local. Sem recorte consultável (origem sem filtro, segmento não escolhido, regras
  // incompletas) o resumo é "indisponível" e mostra "—", nunca um "0" que pareça contagem real.
  const completeRules = useMemo(() => completedRules(ed.audienceRules ?? { groups: [] }), [ed.audienceRules]);
  const hasRules = completeRules.groups.some((group) => group.rules.length > 0);
  const summarySegmentIds = ed.audienceSource === 'segment' ? ed.segmentIds : [];
  const hasSegments = summarySegmentIds.length > 0;
  const summaryEnabled = (ed.audienceSource === 'contacts' && hasRules) || hasSegments;
  const summary = useTalkXCampaignSummary({
    rules: ed.audienceSource === 'contacts' ? completeRules : null,
    segmentIds: hasSegments ? summarySegmentIds : null,
    enabled: summaryEnabled,
  });
  const manualCount = ed.audienceSource === 'contacts' ? ed.selectedContacts.length : 0;
  // Seleção manual + regras: o disparo manda `contact_ids` e o servidor conta só as regras, então o
  // número dele não é o público desta campanha. Sem regras, o público é a própria seleção.
  const manualNarrows = manualCount > 0 && hasRules;
  const NO_VALUE = '—';
  let totalValue = NO_VALUE;
  let eligibleValue = NO_VALUE;
  let blockedValue = NO_VALUE;
  let eligibleSub: string | undefined;
  let blockedSub: string | undefined;
  if (manualNarrows) {
    // fica tudo "—": nenhum número do servidor vale aqui
  } else if (summaryEnabled) {
    if (summary.isLoading) {
      totalValue = '…'; eligibleValue = '…'; blockedValue = '…';
    } else if (!summary.isError) {
      totalValue = fmtInt(summary.total);
      eligibleValue = fmtInt(summary.eligible);
      blockedValue = fmtInt(summary.suppressed);
      eligibleSub = summary.total > 0 ? fmtPct(summary.eligible, summary.total) : undefined;
      blockedSub = summary.total > 0 ? fmtPct(summary.suppressed, summary.total) : undefined;
    }
  } else if (manualCount > 0) {
    totalValue = fmtInt(manualCount);
  }
  return (
    <div className="space-y-4 min-w-0">
      <RailCard icon={Zap} title="Resumo da campanha" subtitle="Confira os detalhes da sua campanha antes de continuar.">
        <div className="grid grid-cols-2 gap-2.5">
          <StatTile icon={Users} color="blue" label="Público total (estimado)" value={totalValue} />
          <StatTile icon={Check} color="green" label="Elegíveis para envio" value={eligibleValue} sub={eligibleSub} subTone="text-dash-green" />
          <StatTile icon={Ban} color="red" label="Bloqueados por supressão" value={blockedValue} sub={blockedSub} subTone="text-dash-red" />
          <StatTile icon={CalendarDays} color="violet" label="Início" value={start === 'Imediato' ? 'Imediato' : start.split(',')[0]} sub={start === 'Imediato' ? 'ao lançar' : start.split(',')[1]?.trim()} />
          <StatTile icon={Clock} color="amber" label="Duração estimada" value={ed.estimatedTime ?? '—'} sub={`~${ed.messagesPerMinute} msg/min`} />
          <StatTile icon={MessageSquare} color="green" label="Canal" value="WhatsApp" sub={ed.hasMedia ? `Texto + ${ed.mediaType}` : 'Mensagem única'} />
        </div>
      </RailCard>
      <RailCard icon={Smartphone} color="green" title="Prévia da mensagem" subtitle={sample ? `Exemplo com ${sample.name}` : 'Exemplo com contato fictício'}>
        <WhatsAppBubble text={personalizePreview(ed.messageTemplate, sample, sampleCustomValues)} mediaUrl={ed.hasMedia ? ed.mediaUrl : null} mediaType={ed.hasMedia ? ed.mediaType : null} />
      </RailCard>
      {ed.selectedSegments.length > 0 && (
        <div className="mt-4 space-y-2">
          {ed.selectedSegments.map((s) => (
            <SegmentPreviewCard key={s.id} segment={s} estimatedCount={ed.segmentEstimates?.[s.id]} />
          ))}
        </div>
      )}
    </div>
  );
}
