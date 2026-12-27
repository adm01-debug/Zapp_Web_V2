import { useState } from 'react';
import { CircleDollarSign, FileText } from 'lucide-react';
import { OpenDealsList } from './OpenDealsList';
import { SectionCard } from './SectionCard';
import { CommercialSummaryStrip } from './CommercialSummaryStrip';
import { DealFormDialog } from './DealFormDialog';
import { CloseDealDialog } from './CloseDealDialog';
import { useContactCrm360 } from '@/hooks/crm/useContactCrm360';
import type { Crm360Deal } from '@/hooks/crm/useContactCrm360';
import type { ConversationTab } from '../chat/ConversationTabs';

interface SalesViewTabProps {
  contactId: string;
  /** Troca de aba no chat (origem: ConversationTabContent). "Ver no CRM →" usa `onTabChange('crm')`. */
  onTabChange: (tab: ConversationTab) => void;
}

/**
 * Aba SalesView — resumo comercial e propostas do contato.
 * O módulo de compras foi removido em 2026-11-03 (decisão do dono).
 */
export function SalesViewTab({ contactId, onTabChange }: SalesViewTabProps) {
  const { data: crm360, isLoading } = useContactCrm360(contactId);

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

  return (
    <div className="flex flex-col gap-4" data-testid="orders-tab">
      <header>
        <h2 className="text-xl font-bold text-foreground">SalesView</h2>
        <p className="text-sm text-muted-foreground">Resumo comercial e propostas deste contato.</p>
      </header>

      <SectionCard
        icon={CircleDollarSign}
        title="Resumo comercial"
        tone="blue"
        action={{ label: 'Ver no CRM →', onClick: () => onTabChange('crm') }}
      >
        <CommercialSummaryStrip contactId={contactId} />
      </SectionCard>

      <SectionCard
        icon={FileText}
        title="Propostas em aberto"
        tone="blue"
        action={{ label: '+ Negócio', onClick: openNewDeal, variant: 'pill' }}
      >
        {isLoading ? (
          <div className="space-y-2 animate-pulse">{[0, 1].map(i => <div key={i} className="h-11 rounded-lg bg-muted/20" />)}</div>
        ) : (
          <OpenDealsList
            deals={crm360?.openDeals ?? []}
            actions={{
              onWin: (deal) => setCloseTarget({ deal, outcome: 'won' }),
              onLose: (deal) => setCloseTarget({ deal, outcome: 'lost' }),
              onEdit: openEditDeal,
            }}
          />
        )}
      </SectionCard>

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