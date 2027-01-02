import type { ComponentType } from 'react';
import { AlertTriangle, BookOpen, CheckCircle2, Circle, ClipboardCheck, Headset, LifeBuoy, XCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/auth/useAuth';
import type { TalkXCampaign } from '@/hooks/integrations/useTalkX';
import { useTalkXLaunchChecks, type TalkXLaunchCheckSeverity } from '@/hooks/integrations/useTalkXLaunchChecks';
import { useTalkXSettings } from '@/hooks/integrations/useTalkXSettings';
import { navigateToView } from '@/hooks/system/useNavigationHistory';
import { useUserRole } from '@/hooks/system/useUserRole';
import { cn } from '@/lib/utils';

import { RailAction, RailCard } from '../kit/rail';
import type { WizardStep } from '../useCampaignEditor';
import { HELP_QUICK_GUIDE_ID, latestOwnDraft } from './talkxHelpChecklist';
import {
  HELP_CONTACT_CHANNEL_LABEL,
  helpContactHref,
  readHelpContact,
  type HelpContact,
} from './talkxHelpContacts';

/** Os mesmos 5 itens que o servidor confere no lançamento, com o artigo que explica cada um. */
const CHECKLIST = [
  { code: 'audience_not_empty', label: 'Público com contatos', article: 'segmentacao-crm-360/segmentos' },
  { code: 'message_present', label: 'Mensagem preenchida', article: 'templates-com-variaveis/templates-de-mensagem' },
  { code: 'template_approved', label: 'Template aprovado', article: 'templates-com-variaveis/templates-de-mensagem' },
  { code: 'connection_ready', label: 'Conexão do WhatsApp pronta', article: 'guias/como-criar-sua-primeira-campanha' },
  { code: 'schedule_reachable', label: 'Data e horário de envio', article: 'primeira-campanha/ciclo-de-vida' },
] as const;

const SEVERITY: Record<TalkXLaunchCheckSeverity, { icon: ComponentType<{ className?: string }>; tone: string; label: string }> = {
  ok: { icon: CheckCircle2, tone: 'text-success', label: 'Pronto' },
  warn: { icon: AlertTriangle, tone: 'text-warning', label: 'Atenção' },
  block: { icon: XCircle, tone: 'text-destructive', label: 'Falta corrigir' },
};

export interface TalkXHelpActionsProps {
  campaigns: TalkXCampaign[];
  onOpenArticle: (articleId: string) => void;
  onOpenCampaign: (campaign: TalkXCampaign, step: WizardStep) => void;
  onOpenSettings: () => void;
}

function toWizardStep(step: number): WizardStep {
  return step === 2 || step === 3 || step === 4 ? step : 1;
}

function ChecklistCard({ campaigns, onOpenArticle, onOpenCampaign }: Omit<TalkXHelpActionsProps, 'onOpenSettings'>) {
  const { profile } = useAuth();
  const draft = latestOwnDraft(campaigns, profile?.id);
  const { checks, isLoading } = useTalkXLaunchChecks(draft?.id);

  return (
    <RailCard
      icon={ClipboardCheck}
      color="green"
      title="Checklist antes de enviar"
      subtitle={draft ? `Rascunho: ${draft.name}` : 'O que conferir antes de lançar uma campanha.'}
    >
      {isLoading && (
        <p role="status" className="text-xs text-muted-foreground">Conferindo o rascunho…</p>
      )}
      {draft && !isLoading && !checks && (
        <p role="status" className="text-xs text-muted-foreground">
          Não foi possível conferir o rascunho agora. Use a lista como orientação.
        </p>
      )}
      <ul className="space-y-1.5">
        {CHECKLIST.map((item) => {
          const check = checks?.find((candidate) => candidate.code === item.code);
          const state = check ? SEVERITY[check.severity] : null;
          const Icon = state?.icon ?? Circle;
          const fixes = draft && check && check.severity !== 'ok';
          return (
            <li key={item.code} className="list-none">
              <button
                type="button"
                onClick={() => (fixes ? onOpenCampaign(draft, toWizardStep(check.step)) : onOpenArticle(item.article))}
                className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted/40"
              >
                <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', state?.tone ?? 'text-muted-foreground')} />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium text-foreground">
                    {item.label}
                    {state && <span className="sr-only">: {state.label}</span>}
                  </span>
                  {check?.message && <span className="block text-2xs text-muted-foreground">{check.message}</span>}
                </span>
                <span className="shrink-0 text-2xs font-medium text-primary">{fixes ? 'Corrigir' : 'Saiba mais'}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </RailCard>
  );
}

function ContactRow({ label, contact, unavailable }: { label: string; contact: HelpContact | null; unavailable: string }) {
  if (!contact) {
    return (
      <div>
        <Button variant="outline" size="sm" className="w-full" disabled>{label}</Button>
        <p className="mt-1 text-2xs text-muted-foreground">{unavailable}</p>
      </div>
    );
  }
  const href = helpContactHref(contact);
  const detail = contact.canal === 'chat_interno'
    ? `Chat interno: procure por ${contact.destino}`
    : HELP_CONTACT_CHANNEL_LABEL[contact.canal];
  return (
    <div>
      {href ? (
        <Button asChild variant="outline" size="sm" className="w-full">
          <a href={href} target="_blank" rel="noopener noreferrer">{label}</a>
        </Button>
      ) : (
        <Button variant="outline" size="sm" className="w-full" onClick={() => navigateToView('team-chat')}>{label}</Button>
      )}
      <p className="mt-1 text-2xs text-muted-foreground">
        {detail}
        {contact.horario && ` · ${contact.horario}`}
      </p>
    </div>
  );
}

function ContactsCard({ onOpenSettings }: Pick<TalkXHelpActionsProps, 'onOpenSettings'>) {
  const { data, isLoading, error } = useTalkXSettings();
  const { isAdmin, isSupervisor } = useUserRole();
  const support = readHelpContact(data, 'support_contact');
  const specialist = readHelpContact(data, 'specialist_contact');
  const unavailable = isLoading
    ? 'Carregando o contato…'
    : error
      ? 'Não foi possível carregar o contato agora.'
      : 'Contato ainda não cadastrado.';

  return (
    <RailCard icon={Headset} color="blue" title="Precisa falar com alguém?">
      <ContactRow label="Falar com suporte" contact={support} unavailable={unavailable} />
      <ContactRow label="Falar com especialista" contact={specialist} unavailable={unavailable} />
      {data && (!support || !specialist) && (isAdmin || isSupervisor) && (
        <button type="button" onClick={onOpenSettings} className="self-start text-xs font-medium text-primary hover:underline">
          Cadastrar contatos em Configurações →
        </button>
      )}
    </RailCard>
  );
}

/** X191 — coluna de ações da Ajuda: checklist do rascunho, guia rápido e contatos. */
export function TalkXHelpActions({ campaigns, onOpenArticle, onOpenCampaign, onOpenSettings }: TalkXHelpActionsProps) {
  return (
    <aside aria-label="Ações da Ajuda" className="space-y-4">
      <ChecklistCard campaigns={campaigns} onOpenArticle={onOpenArticle} onOpenCampaign={onOpenCampaign} />
      <RailCard icon={LifeBuoy} color="blue" title="Com pressa?" subtitle="O essencial em uma página.">
        <RailAction
          icon={BookOpen}
          title="Abrir guia rápido"
          subtitle="Da criação ao acompanhamento"
          onClick={() => onOpenArticle(HELP_QUICK_GUIDE_ID)}
        />
      </RailCard>
      <ContactsCard onOpenSettings={onOpenSettings} />
    </aside>
  );
}
