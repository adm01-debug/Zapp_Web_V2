import { Suspense, lazy } from 'react';
import { Radar, GraduationCap, FileText, Loader2 } from 'lucide-react';
import { ToolPanel } from '../ai-tools/ToolPanel';
import { VisionIcon } from '../ai-tools/VisionIcon';
import { Message } from '@/types/chat';
import { SectionErrorBoundary } from '@/components/ui/section-error-boundary';

const ConversationSummary = lazy(() => import('../ConversationSummary').then(m => ({ default: m.ConversationSummary })));
const ObjectionDetector = lazy(() => import('../ObjectionDetector').then(m => ({ default: m.ObjectionDetector })));
const UniversityHelp = lazy(() => import('../UniversityHelp').then(m => ({ default: m.UniversityHelp })));
const AIConversationAssistant = lazy(() => import('../AIConversationAssistant').then(m => ({ default: m.AIConversationAssistant })));

/** Estado de carregamento do chunk lazy, dentro do painel já aberto (IA-144). */
function ToolPanelLoading() {
  return (
    <div role="status" aria-live="polite" className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      Carregando…
    </div>
  );
}

type ActiveTool = 'chatSearch' | 'objections' | 'university' | 'aiAssistant' | 'summary' | null;

interface ChatToolPanelsProps {
  activeTool: ActiveTool;
  onSetActiveTool: (tool: ActiveTool) => void;
  messages: Message[];
  contactId: string;
  contactName: string;
  onSelectSuggestion: (text: string) => void;
}

export function ChatToolPanels({ activeTool, onSetActiveTool, messages, contactId, contactName, onSelectSuggestion }: ChatToolPanelsProps) {
  const mappedMessages = messages.map(m => ({ id: m.id, content: m.content, sender: m.sender, timestamp: m.timestamp.toISOString() }));

  return (
    <>
      {activeTool === 'aiAssistant' && (
        <ToolPanel isOpen onClose={() => onSetActiveTool('aiAssistant')} icon={<VisionIcon className="w-4 h-4 text-primary" />} title="Visão" subtitle="Análise Profunda">
          <SectionErrorBoundary sectionName="Visão"><Suspense fallback={<ToolPanelLoading />}>
            <AIConversationAssistant
              messages={messages.map(m => ({ id: m.id, sender: m.sender, content: m.content, type: m.type, mediaUrl: m.mediaUrl, created_at: m.timestamp.toISOString(), transcription: m.transcription, caption: m.caption, mediaFilename: m.media_filename }))}
              contactId={contactId} contactName={contactName} isOpen={activeTool === 'aiAssistant'} onClose={() => onSetActiveTool('aiAssistant')}
            />
          </Suspense></SectionErrorBoundary>
        </ToolPanel>
      )}

      {activeTool === 'objections' && (
        <ToolPanel isOpen onClose={() => onSetActiveTool('objections')} icon={<Radar className="w-4 h-4 text-warning" />} title="Monitoramento de Objeções" subtitle="Detecta resistências e sugere contra-argumentos">
          <SectionErrorBoundary sectionName="Detector de Objeções">
            <Suspense fallback={<ToolPanelLoading />}>
              <ObjectionDetector contactId={contactId} contactName={contactName}
                lastMessages={messages.filter(m => m.sender === 'contact').slice(-5).map(m => m.content)}
                allMessages={mappedMessages} onSelectSuggestion={onSelectSuggestion}
              />
            </Suspense>
          </SectionErrorBoundary>
        </ToolPanel>
      )}

      {activeTool === 'university' && (
        <ToolPanel isOpen onClose={() => onSetActiveTool('university')} icon={<GraduationCap className="w-4 h-4 text-primary" />} title="Ajuda dos Universitários" subtitle="Gera respostas inteligentes a partir de mensagens">
          <SectionErrorBoundary sectionName="Ajuda Universitários">
            <Suspense fallback={<ToolPanelLoading />}>
              <UniversityHelp contactId={contactId} contactName={contactName} messages={mappedMessages} onSelectSuggestion={onSelectSuggestion} />
            </Suspense>
          </SectionErrorBoundary>
        </ToolPanel>
      )}

      {activeTool === 'summary' && (
        <ToolPanel isOpen onClose={() => onSetActiveTool('summary')} icon={<FileText className="w-4 h-4 text-primary" />} title="Resumo da Conversa" subtitle="Análise e pontos-chave da conversa">
          <SectionErrorBoundary sectionName="Resumo da Conversa">
            <Suspense fallback={<ToolPanelLoading />}>
              <ConversationSummary
                messages={messages.map(m => ({ id: m.id, sender: m.sender, content: m.content, created_at: m.timestamp.toISOString() }))}
                contactName={contactName} contactId={contactId}
              />
            </Suspense>
          </SectionErrorBoundary>
        </ToolPanel>
      )}
    </>
  );
}
