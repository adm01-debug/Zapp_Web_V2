import { useEffect, useRef, useState, useCallback } from 'react';
import { EditContactDialog } from './contact-details/EditContactDialog';
import { buildEditContactShape } from './contact-details/editContactShape';
import { Conversation } from '@/types/chat';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { PanelRightClose, Brain, Send, Building2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ContactHeaderSection } from './contact-details/ContactHeaderSection';
import { ContactSidebarSections } from './contact-details/sidebar/ContactSidebarSections';
import { SidebarSection } from './contact-details/sidebar/SidebarSection';
import { ContactIntelligencePanel } from './contact-details/ContactIntelligencePanel';
import { ExternalContact360Panel } from './contact-details/ExternalContact360Panel';
import { ContactDeliveryPanel } from './contact-details/ContactDeliveryPanel';
import { ConversationMemorySection } from './contact-details/ConversationMemorySection';
import { AtendimentoSection } from './contact-details/AtendimentoSection';
import { SlaTimelineSection } from './contact-details/SlaTimelineSection';
import { ContactCustomFieldsSection } from './contact-details/ContactCustomFieldsSection';
import { KnowledgeBaseSearchPanel } from './contact-details/KnowledgeBaseSearchPanel';
import { useContactEnrichedData } from '@/hooks/crm/useContactEnrichedData';
import { useConversationActions } from '@/hooks/chat/useConversationActions';
import { useContactQuickActions } from '@/hooks/inbox/useContactQuickActions';
import { Accordion } from '@/components/ui/accordion';
import { getStoredSidebarState, saveSidebarState } from './contact-details/sidebar/sidebarSections';
import { CRMSyncButton } from './CRMAutoSync';

interface ContactDetailsProps {
  conversation: Conversation;
  onClose: () => void;
  /**
   * Ponte para o rascunho do compositor desta conversa. Devolve `false` quando
   * não há compositor montado (aba Notas/arquivadas), para o painel da Base de
   * Conhecimento avisar em vez de fingir que inseriu.
   */
  onInsertIntoDraft?: (text: string) => boolean | void;
}

export function ContactDetails({ conversation, onClose, onInsertIntoDraft }: ContactDetailsProps) {
  const { contact } = conversation;
  const { enrichedData } = useContactEnrichedData(contact.id);
  const { archiveContact } = useConversationActions();
  const panelRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showCompactHeader, setShowCompactHeader] = useState(false);
  const [accordionValue, setAccordionValue] = useState<string[]>(getStoredSidebarState);
  const [editDialogOpen, setEditDialogOpen] = useState(false);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [contact.id]);

  const handleScroll = useCallback(() => {
    if (scrollRef.current) setShowCompactHeader(scrollRef.current.scrollTop > 180);
  }, []);

  const handleAccordionChange = useCallback((value: string[]) => {
    setAccordionValue(value);
    saveSidebarState(value);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // e.defaultPrevented: o DismissableLayer do Radix (dropdown/tooltip)
      // escuta Escape em fase de capture e chama preventDefault() ao fechar —
      // sem este check, Escape fechava o dropdown de ações E o painel junto
      // (achado na auditoria de 5 agentes, 2026-09-26, rodada 4).
      // SELECT: fechar o dropdown nativo não chama preventDefault(), então sem
      // a exclusão abaixo o Escape colapsa o painel junto com o <select>.
      // isContentEditable: mesma situação em divs/spans editáveis — Esc deve
      // cancelar a edição, não fechar o painel (auditoria 2026-09-27).
      if (e.key === 'Escape' && !e.defaultPrevented && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName) && !(e.target as HTMLElement)?.isContentEditable) {
        e.preventDefault(); onClose();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const quickActions = useContactQuickActions(contact);

  // Bloquear/Desbloquear grava via useContactQuickActions: bloqueio real na
  // Evolution + estado no banco (RPC set_contact_blocked, com autor e instante
  // na trilha contact_block_audit). O item do menu alterna pelo estado do banco.
  // Arquivar delega ao archiveContact, que grava `conversation_status: 'archived'`
  // pelo helper canônico (semântica única: NÃO mexe em assigned_to) e cujo
  // Desfazer devolve o status anterior. VIP não existe mais: a função de tags de
  // contato foi removida (ordem de 12/10) e a coluna dedicada ainda não está na base.
  const handleQuickAction = (action: string) => {
    switch (action) {
      case 'edit': setEditDialogOpen(true); break;
      case 'archive': void archiveContact(contact.id); break;
      case 'block': void quickActions.alternarBloqueio(); break;
    }
  };

  return (
    <motion.div
      initial={{ x: 100, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 100, opacity: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }} ref={panelRef} role="complementary" aria-label="Detalhes do contato"
      data-testid="contact-panel"
      className="w-full md:w-[323px] h-full min-h-0 shrink-0 bg-inbox-panel border-l border-border flex flex-col overflow-hidden"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-inbox-panel shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-1 h-5 rounded-full bg-primary" />
          <h3 className="font-semibold text-foreground text-sm">Detalhes do Contato</h3>
          {/* O botão manual de sincronização com o CRM existia com dois testes
              próprios (`crm-desligado`, `dica-focavel`) e nunca tinha tela: o
              `CRMAutoSync` renderizado no ChatPanel é nulo (o gatilho de banco já
              enfileira toda closure). Aqui fica o caminho manual. */}
          <TooltipProvider>
            <CRMSyncButton conversation={conversation} />
          </TooltipProvider>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={onClose} aria-label="Recolher painel de detalhes" className="w-7 h-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
                  <PanelRightClose className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Recolher painel</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col">
        <AnimatePresence>
          {showCompactHeader && (
            <ContactHeaderSection contact={{ ...contact, avatar: contact.avatar ?? undefined, email: contact.email ?? undefined }} enrichedData={enrichedData} conversation={conversation} onQuickAction={handleQuickAction} isContactBlocked={quickActions.isBlocked} isCompact />
          )}
        </AnimatePresence>

        <ContactHeaderSection
          contact={{ ...contact, avatar: contact.avatar ?? undefined, email: contact.email ?? undefined }} enrichedData={enrichedData} conversation={conversation}
          onQuickAction={handleQuickAction} hasExpandedSections={accordionValue.length > 0}
          isContactBlocked={quickActions.isBlocked}
          onCollapseAll={() => { setAccordionValue([]); saveSidebarState([]); }}
        />

        <div ref={scrollRef} onScroll={handleScroll} className="flex-1 min-h-0 overflow-y-auto scrollbar-thin">
          <Accordion type="multiple" value={accordionValue} onValueChange={handleAccordionChange} className="w-full">
            <ContactSidebarSections
              contact={contact} enrichedData={enrichedData ?? null}
              onQuickAction={handleQuickAction}
            />
            <SidebarSection
              index={3} value="intelligence" tone="blue"
              icon={<Brain />} title="Inteligência comercial"
              subtitle="Briefing, risco de churn e melhores horários de contato"
            >
              <ContactIntelligencePanel contactId={contact.id} />
            </SidebarSection>
            <SidebarSection
              index={4} value="delivery" tone="green"
              icon={<Send />} title="Entrega de mensagens"
              subtitle="Enviadas, entregues e lidas por hora"
            >
              <ContactDeliveryPanel contactId={contact.id} />
            </SidebarSection>
            {/* Resgate: a visao 360 do CRM externo (empresa, decisores, historico
                de interacoes, canais) tinha hook e tipos na main desde sempre, mas
                nenhuma tela. Recolhida por padrao, igual as vizinhas: o
                useExternalContact360 so consulta quando a secao abre. */}
            <SidebarSection
              index={5} value="crm360" tone="purple"
              icon={<Building2 />} title="Visão 360 do CRM"
              subtitle="Empresa, decisores, histórico de interações e canais"
            >
              <ExternalContact360Panel contactId={contact.id} />
            </SidebarSection>
            {/* Restaurados (2026-11-12): começam recolhidos e só buscam dado ao abrir. */}
            <ConversationMemorySection contactId={contact.id} index={6} />
            <AtendimentoSection contactId={contact.id} phone={contact.phone} name={contact.name} index={7} />
            {/* Resgate: a linha do tempo de SLA (marcos reais de `conversation_sla`
                + transferências de `conversation_events`) tinha lib, hook e testes na
                main desde 12/10, mas nenhuma tela. Recolhida por padrão, como as
                vizinhas: a leitura só acontece quando o atendente abre a seção. */}
            <SlaTimelineSection contactId={contact.id} index={8} />
            {/* Campos personalizados: tabela e hook já existiam, faltava a tela de edição.
                Recolhida por padrão: a leitura só acontece quando a seção abre. */}
            <ContactCustomFieldsSection contactId={contact.id} index={9} />
            {/* Resgate: a busca na Base de Conhecimento (`useKnowledgeBaseSearch`) já
                existia na main e o painel do detalhe faltava — o componente solto em
                `inbox/KnowledgeBaseSearchPanel.tsx` era órfão. Recolhida por padrão:
                a busca só roda quando o atendente abre a seção. */}
            <KnowledgeBaseSearchPanel onInsertText={onInsertIntoDraft} />
          </Accordion>
        </div>
      </div>

      <EditContactDialog
        open={editDialogOpen} onOpenChange={setEditDialogOpen}
        contact={buildEditContactShape({ contact, enrichedData })}
      />
    </motion.div>
  );
}
