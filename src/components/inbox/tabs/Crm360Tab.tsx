import { useMemo, useState, lazy, Suspense } from 'react';
import {
  Calendar, BarChart3, MessageSquare, Circle, Building2, Target,
  FileText, Zap, TrendingUp, History as HistoryIcon,
} from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { formatRelativeTime } from '@/lib/formatters';
import { navigateToView } from '@/hooks/system/useNavigationHistory';
import { useContactCrm360, useContactLeadScore, useAdvanceDealStage } from '@/hooks/crm/useContactCrm360';
import type { Crm360Deal } from '@/hooks/crm/useContactCrm360';
import { useContactEnrichedQuery } from '@/hooks/crm/useContactEnrichedData';
import { useNextBestAction } from '@/hooks/chat/useNextBestAction';
import { useMyWorkItems } from '@/integrations/promo-tarefas';
import type { Conversation, Message } from '@/types/chat';
import type { ConversationTab } from '../chat/ConversationTabs';
import { KpiStrip } from './KpiStrip';
import { SectionCard } from './SectionCard';
import { OpenDealsList } from './OpenDealsList';
import { DealFormDialog } from './DealFormDialog';
import { CloseDealDialog } from './CloseDealDialog';
import { buildEditContactShape } from '../contact-details/editContactShape';

const EditContactDialog = lazy(() =>
  import('../contact-details/EditContactDialog').then((m) => ({ default: m.EditContactDialog })));

const STATUS_LABEL: Record<string, string> = {
  open: 'Aberta', waiting: 'Aguardando', resolved: 'Resolvida', archived: 'Arquivada',
};

interface Crm360TabProps {
  conversation: Conversation;
  messages: Message[];
  onTabChange: (tab: ConversationTab) => void;
}

/**
 * IA-047 — chave idempotente por ação. Derivada UMA vez por sugestão (fica em
 * memória do módulo, mesmo padrão de `outbound-message.service.ts`), e não a
 * cada render: dois cliques na MESMA sugestão de IA reusam a chave e o índice
 * único parcial de `conversation_tasks` barra a segunda tarefa.
 */
const nextActionTaskKeys = new Map<string, string>();
function nextActionTaskKeyFor(signature: string): string {
  const existing = nextActionTaskKeys.get(signature);
  if (existing) return existing;
  const key = crypto.randomUUID();
  nextActionTaskKeys.set(signature, key);
  return key;
}

export function Crm360Tab({ conversation, messages, onTabChange }: Crm360TabProps) {
  const contactId = conversation.contact.id;
  const contactName = conversation.contact.name;
  // t_bbe423a7 — a origem do lead vive em contacts.lead_origin; o inbox lê a linha do banco com
  // `select('*')`, então o valor chega aqui, mas o tipo `ConversationContact` de `types/chat` ainda
  // não declara a coluna. Ausente/nulo aparece como "Sem origem" — nunca um valor inventado.
  const leadOrigin = (conversation.contact as { lead_origin?: string | null }).lead_origin ?? null;
  const [editOpen, setEditOpen] = useState(false);

  // CRM interno: criacao/edicao/fechamento de negocio. Sem isso o funil nunca
  // recebia registros e o Zapp nao conseguia registrar venda (substituto do Bitrix).
  const [dealFormOpen, setDealFormOpen] = useState(false);
  const [dealBeingEdited, setDealBeingEdited] = useState<Crm360Deal | null>(null);
  const [closeTarget, setCloseTarget] = useState<{ deal: Crm360Deal; outcome: 'won' | 'lost' } | null>(null);

  const openNewDeal = () => {
    setDealBeingEdited(null);
    setDealFormOpen(true);
  };
  const openEditDeal = (deal: Crm360Deal) => {
    setDealBeingEdited(deal);
    setDealFormOpen(true);
  };

  const { data: crm360 } = useContactCrm360(contactId);
  const { actions: nextActions } = useNextBestAction(contactId, contactName);
  const { create: createTask } = useMyWorkItems({ contactId });
  const { data: extra } = useContactLeadScore(contactId);
  const advanceStage = useAdvanceDealStage(contactId);
  // Endereço/coordenada não vêm em `conversation.contact`: sem o dado enriquecido o editor abria
  // com endereço vazio e mapa sem pino (A4-D, mesmo conserto do ContactDetails).
  const { data: enrichedData, isLoading: enrichedLoading } = useContactEnrichedQuery(contactId);

  const lastInteractionAt = useMemo(() => {
    if (messages.length === 0) return null;
    return messages.reduce((max, m) => (m.timestamp.getTime() > max.getTime() ? m.timestamp : max), messages[0].timestamp);
  }, [messages]);

  const leadScore = extra?.lead_score ?? null;
  const leadScoreLabel = leadScore == null ? 'Sem score' : leadScore >= 80 ? 'Alto potencial' : leadScore >= 50 ? 'Médio' : 'Baixo';

  const nextStage = useMemo(() => {
    if (!crm360?.currentDeal || !crm360.currentStage) return null;
    const sorted = crm360.stages;
    const idx = sorted.findIndex((s) => s.id === crm360.currentStage!.id);
    return idx >= 0 && idx < sorted.length - 1 ? sorted[idx + 1] : null;
  }, [crm360]);

  const pipelineTotal = crm360
    ? crm360.pipeline.propostas.total + crm360.pipeline.negociacao.total + crm360.pipeline.ganhos.total
    : 0;

  // IA-047: a sugestão atual e a chave idempotente dela. A chave é derivada uma
  // vez por ação (assinatura estável), então um duplo clique não cria 2 tarefas.
  const nextAction = nextActions[0] ?? null;
  const nextActionTaskKey = nextAction
    ? nextActionTaskKeyFor(`${contactId}\u0000${nextAction.label}\u0000${nextAction.description}`)
    : undefined;

  return (
    <div className="flex flex-col gap-4" data-testid="crm360-tab">
      <KpiStrip
        cells={[
          { icon: Calendar, label: 'Cliente desde', value: conversation.contact.created_at ? format(new Date(conversation.contact.created_at), 'dd MMM yyyy', { locale: ptBR }) : '—', tone: 'blue' },
          { icon: BarChart3, label: 'Lead score', value: leadScore ?? '—', tone: 'green', sublabel: leadScore != null ? leadScoreLabel : undefined },
          { icon: MessageSquare, label: 'Última interação', value: lastInteractionAt ? formatRelativeTime(lastInteractionAt) : '—', tone: 'blue' },
          { icon: Circle, label: 'Status', value: STATUS_LABEL[conversation.contact.conversation_status ?? ''] ?? '—', tone: 'green' },
        ]}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <SectionCard
          icon={Building2}
          title="Empresa"
          action={{ label: conversation.contact.company ? 'Editar' : 'Adicionar empresa', onClick: () => setEditOpen(true) }}
        >
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-lg bg-muted/40 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5 text-muted-foreground" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{conversation.contact.company || 'Sem empresa'}</p>
              {conversation.contact.job_title && (
                <p className="text-xs text-muted-foreground truncate">{conversation.contact.job_title}</p>
              )}
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-border/60 pt-3 text-xs">
            <span className="text-muted-foreground">Origem do lead</span>
            <span className="font-medium truncate">{leadOrigin ?? 'Sem origem'}</span>
          </div>
          {/* O editor congela os valores ao montar: com cache frio, espera o dado enriquecido
              (em erro, `isLoading` cai e abre com o básico — seguro, só grava campo alterado). */}
          {editOpen && !enrichedLoading && (
            <Suspense fallback={null}>
              <EditContactDialog
                open={editOpen}
                onOpenChange={setEditOpen}
                contact={buildEditContactShape({ contact: conversation.contact, enrichedData })}
              />
            </Suspense>
          )}
        </SectionCard>

        <SectionCard
          icon={Target}
          title="Etapa no funil"
          action={{ label: 'Ver tarefas →', onClick: () => navigateToView('tasks') }}
          headerRight={
            crm360?.currentDeal ? (
              <button
                type="button"
                onClick={openNewDeal}
                disabled={!crm360 || crm360.stages.length === 0}
                className="h-7 px-3 rounded-lg bg-primary/15 text-primary text-xs font-semibold hover:bg-primary/25 transition-colors disabled:opacity-50"
              >
                + Negócio
              </button>
            ) : null
          }
        >
          {crm360?.currentDeal ? (
            <>
              <ol className="flex items-center gap-1 overflow-x-auto">
                {crm360.stages.map((stage, i) => {
                  const active = stage.id === crm360.currentStage?.id;
                  const passed = crm360.currentStage ? stage.position <= crm360.currentStage.position : false;
                  return (
                    <li key={stage.id} className="flex items-center gap-1 shrink-0">
                      {i > 0 && <span className="w-4 h-px bg-border" />}
                      <span
                        className={cn(
                          'h-7 px-2.5 rounded-full text-2xs font-medium border whitespace-nowrap',
                          active ? 'bg-primary text-primary-foreground border-primary' : passed ? 'bg-primary/15 text-primary border-primary/30' : 'bg-muted/40 text-muted-foreground border-border'
                        )}
                      >
                        {stage.name}
                      </span>
                    </li>
                  );
                })}
              </ol>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Última atualização: {crm360.currentDeal.updated_at ? formatRelativeTime(crm360.currentDeal.updated_at) : '—'}</span>
                {nextStage && (
                  <button
                    type="button"
                    className="text-primary font-medium hover:underline disabled:opacity-50"
                    disabled={advanceStage.isPending}
                    onClick={() => advanceStage.mutate({ dealId: crm360.currentDeal!.id, nextStageId: nextStage.id, nextStageName: nextStage.name })}
                  >
                    Avançar etapa →
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 py-2">
              <ol className="flex items-center gap-1 opacity-50">
                {(crm360?.stages ?? []).map((stage, i) => (
                  <li key={stage.id} className="flex items-center gap-1 shrink-0">
                    {i > 0 && <span className="w-4 h-px bg-border" />}
                    <span className="h-7 px-2.5 rounded-full text-2xs font-medium border bg-muted/40 text-muted-foreground border-border whitespace-nowrap">{stage.name}</span>
                  </li>
                ))}
              </ol>
              <p className="text-sm text-muted-foreground">Nenhuma negociação aberta</p>
              <button
                type="button"
                onClick={openNewDeal}
                disabled={!crm360 || crm360.stages.length === 0}
                className="h-8 px-3 rounded-lg bg-primary/15 text-primary text-xs font-semibold hover:bg-primary/25 disabled:opacity-50"
              >
                Novo negócio
              </button>
              <button type="button" onClick={() => navigateToView('tasks')} className="text-xs text-muted-foreground hover:underline">
                Abrir Tarefas
              </button>
            </div>
          )}
        </SectionCard>

        <SectionCard
          icon={FileText}
          title="Propostas em aberto"
          tone="blue"
          action={{ label: '+ Negócio', onClick: openNewDeal, variant: 'pill' }}
        >
          <OpenDealsList
            deals={crm360?.openDeals ?? []}
            limit={3}
            actions={{
              onWin: (deal) => setCloseTarget({ deal, outcome: 'won' }),
              onLose: (deal) => setCloseTarget({ deal, outcome: 'lost' }),
              onEdit: openEditDeal,
            }}
          />
        </SectionCard>

        <SectionCard icon={Target} title="Produtos de interesse">
          {!crm360 || crm360.interesses.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum interesse marcado</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {crm360.interesses.map((tag) => (
                <span key={tag} className="h-6 px-2.5 rounded-full bg-primary/15 text-primary border border-primary/30 text-2xs font-semibold inline-flex items-center">{tag}</span>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard icon={Zap} title="Próxima melhor ação" tone="purple">
          {nextActions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sem ações sugeridas</p>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-primary/10 border border-primary/30 p-3">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{nextActions[0].label}</p>
                <p className="text-xs text-muted-foreground truncate">{nextActions[0].description}</p>
              </div>
              <button
                type="button"
                className="h-7 px-3 rounded-lg bg-primary/15 text-[hsl(var(--primary-text))] text-xs font-semibold hover:bg-primary/25 transition-colors shrink-0"
                onClick={() => void createTask({ title: nextActions[0].label, contactId, clientTaskId: nextActionTaskKey })}
              >
                Criar tarefa →
              </button>
            </div>
          )}
        </SectionCard>

        <SectionCard icon={TrendingUp} title="Pipeline comercial" tone="blue" action={{ label: 'Ver tarefas →', onClick: () => navigateToView('tasks') }}>
          {!crm360 || pipelineTotal === 0 ? (
            <p className="text-sm text-muted-foreground">Sem negociações</p>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="h-2.5 rounded-full overflow-hidden flex bg-muted/40">
                <div className="bg-primary h-full" style={{ width: `${(crm360.pipeline.propostas.total / pipelineTotal) * 100}%` }} />
                <div className="bg-warning h-full" style={{ width: `${(crm360.pipeline.negociacao.total / pipelineTotal) * 100}%` }} />
                <div className="bg-success h-full" style={{ width: `${(crm360.pipeline.ganhos.total / pipelineTotal) * 100}%` }} />
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-primary" />Propostas {crm360.pipeline.propostas.count} · {((crm360.pipeline.propostas.total / pipelineTotal) * 100).toFixed(0)}%</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-warning" />Negociação {crm360.pipeline.negociacao.count} · {((crm360.pipeline.negociacao.total / pipelineTotal) * 100).toFixed(0)}%</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-success" />Ganhos {crm360.pipeline.ganhos.count} · {((crm360.pipeline.ganhos.total / pipelineTotal) * 100).toFixed(0)}%</span>
              </div>
            </div>
          )}
        </SectionCard>

        <SectionCard icon={HistoryIcon} title="Últimas interações comerciais" headerRight={<button type="button" onClick={() => onTabChange('history')} className="h-7 px-3 rounded-lg bg-primary/15 text-[hsl(var(--primary-text))] text-xs font-semibold hover:bg-primary/25 transition-colors">Ver na Journey →</button>} className="xl:col-span-2">
          {!crm360 || crm360.interacoes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma interação comercial</p>
          ) : (
            <ul className="space-y-2">
              {crm360.interacoes.map((it) => (
                <li key={it.id} className="flex items-center gap-3">
                  <span className={cn('w-2 h-2 rounded-full shrink-0', {
                    primary: 'bg-primary', success: 'bg-success', warning: 'bg-warning', muted: 'bg-muted-foreground',
                  }[it.color])} />
                  <span className="text-xs text-muted-foreground shrink-0 w-24">{format(new Date(it.at), 'dd MMM, HH:mm', { locale: ptBR })}</span>
                  <span className="text-sm truncate">{it.text}</span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <DealFormDialog
        key={dealFormOpen ? "deal-form-${dealBeingEdited?.id ?? 'new'}" : 'deal-form-closed'}
        open={dealFormOpen}
        onOpenChange={setDealFormOpen}
        contactId={contactId}
        stages={crm360?.stages ?? []}
        deal={dealBeingEdited}
      />

      <CloseDealDialog
        key={closeTarget ? "close-${closeTarget.deal.id}-${closeTarget.outcome}" : 'close-closed'}
        open={!!closeTarget}
        onOpenChange={(open) => { if (!open) setCloseTarget(null); }}
        contactId={contactId}
        deal={closeTarget?.deal ?? null}
        outcome={closeTarget?.outcome ?? 'won'}
      />
    </div>
  );
}
