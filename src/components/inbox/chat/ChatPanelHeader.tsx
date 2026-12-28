import { memo, useState } from 'react';
import { cn } from '@/lib/utils';
import type { ActiveTool } from './dialogKeys';
import { Conversation } from '@/types/chat';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TypingIndicatorCompact } from '../TypingIndicator';
import { ContactPresenceIndicator } from './ContactPresenceIndicator';
import type { ContactPresenceFields } from './contactPresence';
import { useIsMobile } from '@/hooks/ui/use-mobile';
import { SLAIndicator } from '../SLAIndicator';
import { BusinessHoursBadge } from '../BusinessHoursBadge';
import { useApplicableSLA } from '@/hooks/sla/useApplicableSLA';
import { CONTACT_TYPE_CONFIG } from '@/components/contacts/contactTypeConfig';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  MoreVertical, Archive, ArchiveRestore, RotateCcw, CheckCircle, Clock, ArrowRight, ArrowLeft, ExternalLink, XCircle,
  Star, Search, Radar, GraduationCap, FileText, Info, Loader2, UserPlus, Undo2, Bot, BotOff,
} from 'lucide-react';
import { ConversationReopenDialog } from '../conversation-list/ConversationReopenDialog';
import { SpeedSelector } from '../SpeedSelector';
import { VisionIcon } from '../ai-tools/VisionIcon';
import { openChatPopup } from '@/lib/popupManager';
import { ChatWhatsAppChatMenu } from './ChatWhatsAppChatMenu';
import { ChatHeaderToolbar } from './ChatHeaderToolbar';
import { PinnedConversationsStack, PinnedChatItem } from './PinnedConversationsStack';
import { CrmBadges } from './CrmBadges';
import { useExternalContact360 } from '@/hooks/crm/useExternalContact360';
import { canArchiveConversation } from '@/hooks/inbox/conversationArchive';
import { useConversationHold } from '@/hooks/inbox/useConversationHold';
import { describeAccessError } from '@/lib/rlsError';

interface ChatMessage { id: string; content: string; sender: string; timestamp: string; }

/** Prazo seguro de 1ª resposta enquanto o prazo aplicável ainda não chegou do hook. */
const DEFAULT_FIRST_RESPONSE_MINUTES = 5;

/** Pausa do robô: o mesmo padrão da RPC `hold_conversation` (1..720 min). */
const MINUTOS_DE_PAUSA_DO_ROBO = 30;

interface ChatPanelHeaderProps {
  conversation: Conversation;
  isContactTyping: boolean;
  showAIAssistant: boolean;
  showDetails?: boolean;
  showSummaryPanel?: boolean;
  activeTool?: ActiveTool;
  onSetActiveTool?: (tool: ActiveTool) => void;
  voiceId: string;
  speed: number;
  onToggleAIAssistant: () => void;
  onToggleDetails?: () => void;
  onOpenSearch: () => void;
  onOpenTransfer: () => void;
  onOpenSchedule: () => void;
  onVoiceChange: (voiceId: string) => void;
  onSpeedChange: (speed: number) => void;
  onBack?: () => void;
  onGenerateSummary?: () => void;
  isSummaryLoading?: boolean;
  canGenerateSummary?: boolean;
  onCloseConversation?: () => void;
  onArchive?: () => void;
  /** Reabre (resolvida) / desarquiva (arquivada) a conversa pela RPC reopen_conversation. */
  onReopenConversation?: (contactId: string) => void | Promise<void>;
  /** Coloca o usuário logado como responsável (RPC assume_conversation). */
  onAssumeConversation?: (contactId: string) => void | Promise<void>;
  /** Devolve a conversa para a fila (RPC return_conversation_to_queue). */
  onReturnToQueue?: (contactId: string) => void | Promise<void>;
  /** profiles.id do usuário logado — decide entre "Assumir" e "Já é minha". */
  currentProfileId?: string | null;
  /** Instancia Evolution da conversa: habilita fixar/silenciar no aparelho (GO-10). */
  evolutionInstanceName?: string | null;
  lastMessages?: string[];
  allMessages?: ChatMessage[];
  onSelectSuggestion?: (text: string) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  /** Conversas fixadas — exibidas no canto direito do header quando os detalhes estão fechados. */
  pinnedConversations?: PinnedChatItem[];
  onSelectPinned?: (contactId: string) => void;
}

function ChatPanelHeaderBase({
  conversation, isContactTyping, showAIAssistant, showDetails, showSummaryPanel,
  onToggleAIAssistant, onToggleDetails, onOpenSearch, onOpenTransfer, onOpenSchedule,
  onBack, onGenerateSummary, isSummaryLoading, onCloseConversation, onArchive, onReopenConversation, activeTool, onSetActiveTool,
  onAssumeConversation, onReturnToQueue, currentProfileId, evolutionInstanceName,
  speed, onSpeedChange,
  isFavorite, onToggleFavorite, pinnedConversations, onSelectPinned,
}: ChatPanelHeaderProps) {
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [reopenError, setReopenError] = useState<string | null>(null);
  const isMobile = useIsMobile();
  const { data: applicableSla } = useApplicableSLA({
    contactId: conversation.contact.id,
    company: conversation.contact.company ?? null,
    jobTitle: conversation.contact.job_title ?? null,
    contactType: conversation.contact.contact_type ?? null,
    queueId: conversation.queue?.id ?? conversation.contact.queue_id ?? null,
    agentId: conversation.assignedTo?.id ?? null,
  });
  const firstResponseMinutes = applicableSla?.firstResponseMinutes ?? DEFAULT_FIRST_RESPONSE_MINUTES;
  // Selos de CRM do cabecalho. O hook nao consulta nada quando a integracao de
  // CRM esta desligada (ele passa `enabled: crmEnabled`), e `data` vem null, o
  // que faz o CrmBadges nao renderizar selo algum.
  //
  // Por que o hook aqui, e nao no ChatPanel passando por prop: medi as duas. Com
  // a busca no ChatPanel, 7 arquivos de teste dele passam a exigir AuthProvider
  // e QueryClientProvider (42 testes). Aqui, sao 3 arquivos que montam o
  // cabecalho direto e precisam de uma linha de mock — o mesmo padrao que
  // ContactHeaderSection.test.tsx:8-10 ja usa na main.
  const { data: crm360 } = useExternalContact360(conversation.contact.id);
  // Posse da conversa (IA-108): com a posse do atendente de pé, o chatbot-l1
  // não responde. Hook aqui pelo mesmo motivo do useExternalContact360 acima.
  const {
    isHeld: roboPausado, temConexao: posseDisponivel, pausarRobo, liberarRobo, isSaving: salvandoRobo,
  } = useConversationHold(conversation.contact.id);
  const typeConfig = conversation.contact.contact_type ? CONTACT_TYPE_CONFIG[conversation.contact.contact_type] : null;
  const isHighPriority = conversation.priority === 'high';
  const showPinnedStack = !showDetails && !isMobile
    && !!pinnedConversations && pinnedConversations.length > 0 && !!onSelectPinned;

  // Estado persistido do contato (ADR-005) — os mesmos literais que chipCounts usa
  // para os chips Resolvidas/Arquivadas, então o item de menu aparece exatamente
  // quando a conversa está fora do fluxo ativo.
  const statusConversa = conversation.contact.conversation_status ?? null;
  const conversaArquivada = statusConversa === 'archived';
  const conversaResolvida = statusConversa === 'resolved';
  const podeReabrir = !!onReopenConversation && (conversaArquivada || conversaResolvida);
  const conversaAtiva = !conversaArquivada && !conversaResolvida;
  // "Assumir" só faz sentido quando a conversa não é minha; "Devolver à fila"
  // só quando é. `meuPerfilId` vem de quem renderiza (o header não conhece sessão).
  const donoId = conversation.assignedTo?.id ?? null;
  const souEu = !!currentProfileId && donoId === currentProfileId;
  const podeAssumir = !!onAssumeConversation && conversaAtiva && !souEu;
  const podeDevolver = !!onReturnToQueue && conversaAtiva && !!donoId;
  const rotuloReabrir = conversaArquivada ? 'Desarquivar conversa' : 'Reabrir conversa';

  // Assumir/Devolver são RPCs que podem recusar por permissão (não é da fila)
  // ou por concorrência (outro atendente pegou antes). O erro é preso no menu:
  // sem isso, a rejeição viraria "unhandled promise" e o botão ficaria sem
  // retorno algum para quem clicou.
  const [acaoDono, setAcaoDono] = useState<'assumir' | 'devolver' | null>(null);
  const [erroDono, setErroDono] = useState<string | null>(null);
  const executarAcaoDono = async (tipo: 'assumir' | 'devolver') => {
    const acao = tipo === 'assumir' ? onAssumeConversation : onReturnToQueue;
    if (!acao || acaoDono) return;
    setErroDono(null);
    setAcaoDono(tipo);
    try {
      await acao(conversation.contact.id);
    } catch {
      setErroDono(tipo === 'assumir'
        ? 'Não foi possível assumir. Você pode não pertencer à fila desta conversa.'
        : 'Não foi possível devolver à fila. Tente novamente.');
    } finally {
      setAcaoDono(null);
    }
  };

  // Pausar/Liberar o robô são RPCs que podem recusar por escopo do contato; o
  // erro fica no menu, como em Assumir/Devolver.
  const [erroRobo, setErroRobo] = useState<string | null>(null);
  const alternarRobo = async () => {
    if (salvandoRobo) return;
    setErroRobo(null);
    try {
      if (roboPausado) {
        const liberou = await liberarRobo();
        if (!liberou) setErroRobo('Não havia pausa registrada para esta conversa.');
        return;
      }
      const prazo = await pausarRobo(MINUTOS_DE_PAUSA_DO_ROBO);
      if (!prazo) setErroRobo('Contato sem conexão de WhatsApp: não há conversa para pausar.');
    } catch (erro) {
      setErroRobo(describeAccessError(erro));
    }
  };

  const confirmarReabertura = async () => {
    if (!onReopenConversation) return;
    setReopening(true);
    setReopenError(null);
    try {
      await onReopenConversation(conversation.contact.id);
      setReopenOpen(false);
    } catch {
      setReopenError('Não foi possível reabrir a conversa. Tente novamente.');
    } finally {
      setReopening(false);
    }
  };

  return (
    <div className="[container-type:inline-size] flex items-center justify-between px-3 md:px-5 h-[72px] border-b border-border bg-inbox-panel shrink-0">
      <div className="flex items-center gap-2 md:gap-3 min-w-0">
        {isMobile && onBack && (
          <Button variant="ghost" size="icon" className="w-8 h-8 rounded-xl shrink-0 touch-manipulation" onClick={onBack} aria-label="Voltar">
            <ArrowLeft className="w-5 h-5" />
          </Button>
        )}
        <div className="relative shrink-0">
          <Avatar className="w-12 h-12 ring-2 ring-border">
            <AvatarImage src={conversation.contact.avatar ?? undefined} alt={conversation.contact.name || 'Avatar'} />
            <AvatarFallback className="bg-primary/15 text-primary font-semibold text-sm">
              {conversation.contact.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
            </AvatarFallback>
          </Avatar>
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="text-lg font-bold text-foreground truncate" title={conversation.contact.name}>{conversation.contact.name}</h2>
            {onToggleFavorite && (
              <button
                aria-label={isFavorite ? 'Remover favorito' : 'Favoritar conversa'}
                onClick={onToggleFavorite}
                className="text-muted-foreground/40 hover:text-warning transition-colors shrink-0"
              >
                <Star className={cn('w-4 h-4', isFavorite && 'fill-warning text-warning')} />
              </button>
            )}
            {conversation.assignedTo && (
              <button
                onClick={onOpenTransfer}
                className="flex items-center gap-1 h-5 px-1.5 rounded-md bg-muted text-2xs text-muted-foreground hover:text-foreground shrink-0"
                aria-label={`Atribuído a ${conversation.assignedTo.name} — clique para transferir`}
              >
                <Avatar className="w-3.5 h-3.5">
                  <AvatarImage src={conversation.assignedTo.avatar ?? undefined} alt={conversation.assignedTo.name || 'Agente'} />
                  <AvatarFallback className="text-3xs">{conversation.assignedTo.name[0]}</AvatarFallback>
                </Avatar>
                {conversation.assignedTo.name}
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[13px] text-muted-foreground flex-wrap">
            {/* R2-INB-030: não estar digitando NÃO é sinal de presença online.
                "Digitando…" tem prioridade; sem ele, a presença exibida vem do
                sinal REAL do contato (presence_status/presence_updated_at/
                last_seen_at) — "Online" só com sinal online recente (até 2 min),
                "Visto por último há X" com last_seen_at, e o estado neutro
                (desconhecido) quando não há sinal nenhum. */}
            {isContactTyping ? <TypingIndicatorCompact isVisible={true} /> : (
              <ContactPresenceIndicator contact={conversation.contact as ContactPresenceFields} />
            )}
            {typeConfig && (
              <>
                <span>·</span>
                <span className="text-muted-foreground">{typeConfig.label}</span>
              </>
            )}
            {/* Selo canonico de horario comercial da instancia que atende a conversa:
                mesma fonte de ContactHeaderSection (useBusinessHoursCheck). */}
            <BusinessHoursBadge connectionId={conversation.contact?.whatsapp_connection_id} />
            {isHighPriority && <Badge variant="outline" className="h-5 px-2 rounded-full text-2xs font-semibold bg-destructive/15 text-destructive border-destructive/40">Alta prioridade</Badge>}
            {crm360?.found && (
              <CrmBadges
                crmCompany={crm360.company}
                crmCustomer={crm360.customer}
                crmRfm={crm360.rfm}
              />
            )}
            <SLAIndicator
              firstMessageAt={conversation.createdAt}
              firstResponseAt={conversation.firstResponseAt ?? null}
              firstResponseMinutes={firstResponseMinutes}
            />
          </div>
        </div>
      </div>

      <div className={cn('flex items-center gap-2', showPinnedStack && 'lg:flex-1 lg:justify-center lg:px-4')}>
        <SpeedSelector speed={speed} onSpeedChange={onSpeedChange} className="hidden md:inline-flex" />
        {/* C16 — as mesmas ações do menu "Mais ações", expostas como botões no
            desktop: no celular a barra nao caberia e o menu continua sendo a
            entrada. Fonte unica das duas: ChatHeaderToolbar.
            Decide pela largura do CABECALHO, nao da janela: com a lista e os detalhes
            abertos sobram ~600px, e a barra (que nao encolhe) deixava o nome do
            cliente com 0px. Abaixo de 800px as acoes ficam so no menu. */}
        {!isMobile && (
          <div className="hidden [@container(min-width:800px)]:flex items-center gap-1" data-testid="chat-header-toolbar">
            <ChatHeaderToolbar
              activeTool={activeTool}
              showAIAssistant={showAIAssistant}
              showDetails={showDetails}
              showSummaryPanel={showSummaryPanel}
              isSummaryLoading={isSummaryLoading}
              onOpenSearch={onOpenSearch}
              onSetActiveTool={onSetActiveTool}
              onToggleAIAssistant={onToggleAIAssistant}
              onToggleDetails={onToggleDetails}
              onGenerateSummary={onGenerateSummary}
            />
          </div>
        )}
        <DropdownMenu>
          <Tooltip><TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" data-testid="chat-header-more-actions" className="h-10 w-10 rounded-[10px] border border-border text-muted-foreground hover:text-foreground hover:bg-muted" aria-label="Mais ações">
                <MoreVertical className="w-[18px] h-[18px]" />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger><TooltipContent side="bottom">Mais ações</TooltipContent></Tooltip>
          <DropdownMenuContent align="end" className="w-56 bg-popover border-border">
            <DropdownMenuItem onClick={onOpenSearch}><Search className="w-4 h-4 mr-2" />Buscar na conversa (Ctrl+F)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onSetActiveTool?.('objections')}><Radar className="w-4 h-4 mr-2" />Monitoramento de Objeções</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onSetActiveTool?.('university')}><GraduationCap className="w-4 h-4 mr-2" />Ajuda dos Universitários</DropdownMenuItem>
            <DropdownMenuItem onClick={onToggleAIAssistant}><VisionIcon className="w-4 h-4 mr-2" />Visão</DropdownMenuItem>
            {onGenerateSummary && (
              <DropdownMenuItem onClick={onGenerateSummary} disabled={isSummaryLoading}>
                {isSummaryLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileText className="w-4 h-4 mr-2" />}
                Resumo da conversa
              </DropdownMenuItem>
            )}
            {onToggleDetails && (
              <DropdownMenuItem onClick={onToggleDetails}><Info className="w-4 h-4 mr-2" />Detalhes do contato</DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => openChatPopup(conversation.contact.id, conversation.contact.name)}>
              <ExternalLink className="w-4 h-4 mr-2" />Abrir em popup
            </DropdownMenuItem>
            {/* R2-INB-021 (item 317): "Adicionar tag" saiu daqui — era item sem
                onClick e sem editor de tags no chat (as tags vivem em Contatos).
                Item de menu só volta quando a operação por trás existir. */}
            {podeAssumir && (
              <DropdownMenuItem
                onClick={() => { void executarAcaoDono('assumir'); }}
                disabled={acaoDono !== null}
                data-testid="chat-header-assumir"
              >
                {acaoDono === 'assumir' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <UserPlus className="w-4 h-4 mr-2" />}
                Assumir conversa
              </DropdownMenuItem>
            )}
            {podeDevolver && (
              <DropdownMenuItem
                onClick={() => { void executarAcaoDono('devolver'); }}
                disabled={acaoDono !== null}
                data-testid="chat-header-devolver-fila"
              >
                {acaoDono === 'devolver' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Undo2 className="w-4 h-4 mr-2" />}
                Devolver à fila
              </DropdownMenuItem>
            )}
            {erroDono && (
              <DropdownMenuItem disabled className="text-destructive text-xs whitespace-normal">
                {erroDono}
              </DropdownMenuItem>
            )}
            {/* Pausar o robô = gravar a posse do atendente (RPC hold_conversation).
                Enquanto ela vale, o chatbot-l1 devolve `human_took_over` e não
                responde por cima do atendente. Sem conexão de WhatsApp não há
                posse a registrar, então a ação não aparece. */}
            {conversaAtiva && posseDisponivel && (
              <DropdownMenuItem
                onClick={() => { void alternarRobo(); }}
                disabled={salvandoRobo}
                data-testid="chat-header-pausar-robo"
              >
                {salvandoRobo
                  ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  : roboPausado ? <Bot className="w-4 h-4 mr-2" /> : <BotOff className="w-4 h-4 mr-2" />}
                {roboPausado ? 'Liberar o robô' : `Pausar o robô (${MINUTOS_DE_PAUSA_DO_ROBO} min)`}
              </DropdownMenuItem>
            )}
            {erroRobo && (
              <DropdownMenuItem disabled className="text-destructive text-xs whitespace-normal">
                {erroRobo}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={onOpenTransfer}><ArrowRight className="w-4 h-4 mr-2" />Transferir</DropdownMenuItem>
            <DropdownMenuItem onClick={onOpenSchedule}><Clock className="w-4 h-4 mr-2" />Agendar mensagem</DropdownMenuItem>
            {/* GO-10: fixar/silenciar no aparelho (exclusivo da Evolution GO). */}
            {evolutionInstanceName && conversation.contact.phone && (
              <ChatWhatsAppChatMenu instanceName={evolutionInstanceName} phone={conversation.contact.phone} />
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onCloseConversation}><CheckCircle className="w-4 h-4 mr-2" />Marcar como resolvido</DropdownMenuItem>
            {/* Decisão do dono (2026-11-13): conversa aguardando não é arquivada; já arquivada também não. */}
            {canArchiveConversation(conversation.contact.conversation_status) && (
              <DropdownMenuItem onClick={onArchive}><Archive className="w-4 h-4 mr-2" />Arquivar</DropdownMenuItem>
            )}
            {/* Reabrir/Desarquivar: só para conversa resolvida/arquivada e pela RPC
                reopen_conversation (mesma que o gatilho do contato usa). */}
            {podeReabrir && (
              <DropdownMenuItem
                onClick={() => { setReopenError(null); setReopenOpen(true); }}
                disabled={reopening}
                aria-label={rotuloReabrir}
              >
                {conversaArquivada ? <ArchiveRestore className="w-4 h-4 mr-2" /> : <RotateCcw className="w-4 h-4 mr-2" />}
                {conversaArquivada ? 'Desarquivar conversa' : 'Reabrir conversa'}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onCloseConversation} className="text-destructive focus:text-destructive">
              <XCircle className="w-4 h-4 mr-2" />Encerrar Conversa
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {showPinnedStack && (
        <div className="hidden lg:flex items-center shrink-0">
          <PinnedConversationsStack
            items={pinnedConversations}
            activeId={conversation.contact.id}
            onSelect={onSelectPinned}
          />
        </div>
      )}

      <ConversationReopenDialog
        open={reopenOpen}
        onOpenChange={(open) => { if (!reopening) { setReopenOpen(open); if (!open) setReopenError(null); } }}
        action={conversaArquivada ? 'unarchive' : 'reopen'}
        contactName={conversation.contact.name ?? undefined}
        isPending={reopening}
        error={reopenError}
        onConfirm={confirmarReabertura}
      />
    </div>
  );
}

export const ChatPanelHeader = memo(ChatPanelHeaderBase);
