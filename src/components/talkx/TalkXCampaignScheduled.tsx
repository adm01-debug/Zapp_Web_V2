import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  CalendarDays, Clock, ArrowLeft, Play, XCircle, Pencil, Save,
  Users, MessageSquare, Zap, Send, ShieldCheck, Timer, CheckCircle2, Gauge, AlertTriangle,
} from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { GhostButton, PrimaryButton } from '@/components/dashboard/overview/DashboardCard';
import { cn } from '@/lib/utils';
import { IconTile, RailCard, MetaRow, fmtInt, WhatsAppBubble, SPEED_PROFILES } from './talkxShared';
import { TalkXEmptyState, TalkXQueryBoundary, TalkXSkeletonRows } from './kit/states';
import { DEFAULT_SCHEDULE_TIMEZONE, localToUTCInTimezone, utcToLocalInTimezone } from './useCampaignEditor';
import { intervalForProfile } from './talkxLimits';
import { campaignBlockingChecks, formatTalkXScheduleLabel } from './talkxScheduleStatus';
import { TalkXLifecycleDialog, useTalkXLifecycle } from './useTalkXLifecycle';
import { TalkXScheduleTimeline } from './TalkXScheduleTimeline';
import { useTalkX, type TalkXCampaign, type TalkXRecurrenceFrequency } from '@/hooks/integrations/useTalkX';
import { useTalkXConnectionStatus } from '@/hooks/integrations/useTalkXConnectionStatus';
import { toast } from 'sonner';

/**
 * X138: o mock 10 escreve mês e dias da semana em português com inicial
 * maiúscula e o sábado acentuado ("Novembro de 2026", "Dom Seg Ter Qua Qui Sex
 * Sáb"); o locale do date-fns devolve "novembro 2026" e "sab" SEM acento, e o
 * `Intl` de "short" devolve "sáb." com ponto. Por isso o rótulo do dia da
 * semana é um mapa fixo por `getDay()` — sai idêntico em qualquer plataforma,
 * com o acento correto, e não depende do fuso do processo.
 */
const comInicialMaiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** Domingo..sábado, a partir de `Date.getDay()` (0 = domingo). */
const DIAS_SEMANA_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

const CALENDAR_FORMATTERS = {
  formatCaption: (mes: Date) => `${comInicialMaiuscula(format(mes, 'LLLL', { locale: ptBR }))} de ${format(mes, 'yyyy')}`,
  formatWeekdayName: (dia: Date) => DIAS_SEMANA_PT[dia.getDay()] ?? '',
};

/**
 * X138: "hoje" é o dia da parede local da CAMPANHA — com o navegador em outro
 * fuso, o limite do calendário continua sendo o dia em que a campanha envia.
 */
function todayInCampaignTimezone(timezone: string): Date {
  const wall = utcToLocalInTimezone(new Date().toISOString(), timezone); // 'AAAA-MM-DDTHH:mm'
  const [year, month, day] = wall.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
}

const TIMEZONES = [
  ['America/Sao_Paulo', 'America/São Paulo'],
  ['America/Manaus', 'America/Manaus'],
  ['America/Belem', 'America/Belém'],
  ['America/Fortaleza', 'America/Fortaleza'],
  ['America/Recife', 'America/Recife'],
  ['America/Cuiaba', 'America/Cuiabá'],
  ['America/Porto_Velho', 'America/Porto Velho'],
  ['America/Rio_Branco', 'America/Rio Branco'],
  ['America/New_York', 'America/New York'],
  ['America/Chicago', 'America/Chicago'],
  ['America/Los_Angeles', 'America/Los Angeles'],
  ['America/Buenos_Aires', 'America/Buenos Aires'],
  ['America/Santiago', 'America/Santiago'],
  ['America/Bogota', 'America/Bogotá'],
  ['America/Lima', 'America/Lima'],
  ['Europe/London', 'Europe/London'],
  ['Europe/Lisbon', 'Europe/Lisboa'],
  ['UTC', 'UTC'],
] as const;

/** 0 = domingo … 6 = sábado, a mesma numeração de `extract(dow)` no banco. */
const WEEKDAYS = [
  { value: 0, short: 'D', label: 'Domingo' },
  { value: 1, short: 'S', label: 'Segunda' },
  { value: 2, short: 'T', label: 'Terça' },
  { value: 3, short: 'Q', label: 'Quarta' },
  { value: 4, short: 'Q', label: 'Quinta' },
  { value: 5, short: 'S', label: 'Sexta' },
  { value: 6, short: 'S', label: 'Sábado' },
] as const;

interface Props {
  campaignId: string; // P1: recebe ID, deriva da query -- evita stale
  onBack: () => void;
  onEdit: (c: TalkXCampaign) => void;
  onStatusChange: (campaign: TalkXCampaign) => void;
}

export function TalkXCampaignScheduled({ campaignId, onBack, onEdit, onStatusChange }: Props) {
  const { campaigns, isLoading, isError, error, isFetching, refetchCampaigns } = useTalkX();
  // P1: deriva sempre da query -- nunca stale
  const campaign = campaigns.find((c) => c.id === campaignId) ?? null;

  // Não confunda uma campanha cancelada com uma campanha em execução: cada
  // estado possui um destino de navegação próprio no contêiner pai.
  useEffect(() => {
    if (campaign && campaign.status !== 'scheduled') onStatusChange(campaign);
  }, [campaign, onStatusChange]);

  // X047: erro e vazio deixam de ser decididos à mão aqui (antes a lista vazia
  // no erro virava `return null`, uma tela em branco). O boundary decide na
  // ordem carregando -> erro -> vazio -> conteúdo, com o erro vencendo o vazio,
  // e o retry refaz a consulta mantendo esta campanha aberta.
  return (
    <TalkXQueryBoundary
      query={{ isLoading, isFetching, isError, error }}
      entity="as campanhas agendadas"
      onRetry={() => { void refetchCampaigns(); }}
      skeleton={<TalkXSkeletonRows rows={3} variant="cards" />}
      isEmpty={!campaign}
      empty={(
        <TalkXEmptyState
          title="Campanha agendada não encontrada"
          description="Ela pode ter sido cancelada ou enviada. Volte para a lista de campanhas e abra novamente."
        />
      )}
    >
      {/* Montar o editor somente depois de localizar a campanha permite derivar
          o estado inicial sem um efeito que sobrescreva alterações ainda não
          salvas pelo operador. */}
      {campaign && (
        <TalkXCampaignScheduledEditor
          key={campaign.id}
          campaign={campaign}
          onBack={onBack}
          onEdit={onEdit}
        />
      )}
    </TalkXQueryBoundary>
  );
}

interface ScheduledEditorProps {
  campaign: TalkXCampaign;
  onBack: () => void;
  onEdit: (campaign: TalkXCampaign) => void;
}

/**
 * X137: o piso da data vinha de `new Date().toISOString()`, ou seja, do relógio
 * em UTC — num fuso a oeste o operador podia escolher um dia que já passou na
 * campanha (e vice-versa). O piso passa a ser "hoje" no fuso da campanha,
 * medido pelo mesmo conversor usado ao salvar.
 */
function todayInTimezone(tz: string): string {
  try {
    return utcToLocalInTimezone(new Date().toISOString(), tz).slice(0, 10);
  } catch {
    return '';
  }
}

/** X137: intervalo real do perfil, em segundos, como o motor o aplica. */
function fmtIntervalRange(intervalMs: [number, number]): string {
  return `${Math.round(intervalMs[0] / 1000)}–${Math.round(intervalMs[1] / 1000)}s`;
}

interface TalkXScheduleSnapshot {
  timezone: string;
  date: string;
  time: string;
  repeat: 'none' | TalkXRecurrenceFrequency;
  repeatWeekdays: number[];
  repeatEndDate: string;
  windowEnabled: boolean;
  windowStart: string;
  windowEnd: string;
  bizHours: boolean;
  speedProfile: 'slow' | 'moderate' | 'fast';
  sendInterval: [number, number];
  confirmConsent: boolean;
}

/**
 * X140 (QA) — a mesma forma usada para inicializar os campos do editor,
 * derivada da campanha REALMENTE salva. Serve de base para `isDirty`: compara
 * o que a tela tem em mãos com o que está salvo, em vez de assumir que estão
 * sincronizados.
 */
function deriveScheduleSnapshot(campaign: TalkXCampaign): TalkXScheduleSnapshot {
  const timezone = campaign.schedule_timezone || DEFAULT_SCHEDULE_TIMEZONE;
  const local = campaign.scheduled_at ? utcToLocalInTimezone(campaign.scheduled_at, timezone) : '';
  const fallback = intervalForProfile(campaign.speed_profile ?? 'moderate');
  const repeat = campaign.recurrence_frequency ?? 'none';
  return {
    timezone,
    date: local ? local.split('T')[0] ?? '' : '',
    time: local ? local.split('T')[1] ?? '09:00' : '09:00',
    repeat,
    repeatWeekdays: repeat === 'weekly' ? [...(campaign.recurrence_weekdays ?? [])].sort((a, b) => a - b) : [],
    repeatEndDate: repeat !== 'none' && campaign.recurrence_end_at
      ? utcToLocalInTimezone(campaign.recurrence_end_at, timezone).split('T')[0] ?? ''
      : '',
    windowEnabled: !!campaign.send_window_start,
    windowStart: campaign.send_window_start ? campaign.send_window_start.slice(0, 5) : '08:00',
    windowEnd: campaign.send_window_end ? campaign.send_window_end.slice(0, 5) : '18:00',
    bizHours: campaign.business_hours_only ?? false,
    speedProfile: campaign.speed_profile ?? 'moderate',
    sendInterval: [campaign.send_interval_min ?? fallback[0], campaign.send_interval_max ?? fallback[1]],
    confirmConsent: campaign.confirm_consent ?? false,
  };
}

function TalkXCampaignScheduledEditor({ campaign, onBack, onEdit }: ScheduledEditorProps) {
  const { updateCampaign } = useTalkX();
  // X120/TL-151: o selo de "pronta" depende do estado real da linha WhatsApp.
  // `useMemo` estabiliza a lista para o render e evita recalcular bloqueios sem
  // alteração da campanha ou do status da conexão.
  const { status: connectionStatus, loading: connectionLoading } = useTalkXConnectionStatus(
    campaign.whatsapp_connection_id,
  );
  const blockers = useMemo(
    () => campaignBlockingChecks(campaign, connectionStatus, connectionLoading),
    [campaign, connectionStatus, connectionLoading],
  );
  // X051: o disparo ("Iniciar agora") sai dos handlers próprios e passa pelo
  // controlador único do ciclo de vida. O "Cancelar agendamento" (devolve a
  // campanha para Rascunhos) NÃO passa por aqui: o hook não expõe essa ação —
  // seguirá no fluxo local até o hook ganhar a ação (ver relato).
  const lifecycle = useTalkXLifecycle();
  const initialTimezone = campaign.schedule_timezone || DEFAULT_SCHEDULE_TIMEZONE;
  // X137: data e horário deixam de ser um único `datetime-local`. O instante
  // gravado é convertido para a parede local do fuso da campanha e separado em
  // dois campos — o que o operador vê é o que ele edita.
  const [localTz, setLocalTz] = useState<string>(initialTimezone);
  const [localDate, setLocalDate] = useState<string>(() => (
    campaign.scheduled_at ? utcToLocalInTimezone(campaign.scheduled_at, initialTimezone).split('T')[0] ?? '' : ''
  ));
  const [localTime, setLocalTime] = useState<string>(() => (
    campaign.scheduled_at ? utcToLocalInTimezone(campaign.scheduled_at, initialTimezone).split('T')[1] ?? '09:00' : '09:00'
  ));
  // Repetição: 'none' = não repete. "Personalizado" aparece desabilitado no seletor.
  const [repeat, setRepeat] = useState<'none' | TalkXRecurrenceFrequency>(campaign.recurrence_frequency ?? 'none');
  const [repeatWeekdays, setRepeatWeekdays] = useState<number[]>(campaign.recurrence_weekdays ?? []);
  const [repeatEndDate, setRepeatEndDate] = useState<string>(() => (
    campaign.recurrence_end_at ? utcToLocalInTimezone(campaign.recurrence_end_at, initialTimezone).split('T')[0] ?? '' : ''
  ));
  const [windowEnabled, setWindowEnabled] = useState<boolean>(!!campaign.send_window_start);
  const [windowStart, setWindowStart] = useState<string>(campaign.send_window_start?.slice(0, 5) ?? '08:00');
  const [windowEnd, setWindowEnd] = useState<string>(campaign.send_window_end?.slice(0, 5) ?? '18:00');
  const [bizHours, setBizHours] = useState<boolean>(campaign.business_hours_only ?? false);
  const [speedProfile, setSpeedProfile] = useState<'slow' | 'moderate' | 'fast'>(campaign.speed_profile ?? 'moderate');
  const [sendInterval, setSendInterval] = useState<[number, number]>(() => {
    const fallback = intervalForProfile(campaign.speed_profile ?? 'moderate');
    return [campaign.send_interval_min ?? fallback[0], campaign.send_interval_max ?? fallback[1]];
  });
  // A supressão é sempre aplicada neste envio (o banco é quem libera); a tela
  // apenas a exibe travada e a reenvia no payload.
  const respectSuppression = campaign.respect_suppression ?? true;
  const [confirmConsent, setConfirmConsent] = useState<boolean>(campaign.confirm_consent ?? false);
  const [saving, setSaving] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const minimumDate = todayInTimezone(localTz);

  // X140 (QA) — `updated_at` salvo quando o editor foi aberto; serve de base
  // para a concorrência otimista do `handleSave` (bug 2: duas sessões editando
  // o mesmo agendamento podiam se sobrescrever em silêncio, last-write-wins).
  const baseUpdatedAtRef = useRef(campaign.updated_at);

  // X140 (QA) — edição pendente: a tela diverge do que está de fato salvo.
  // "Iniciar agora" descartava essa edição em silêncio (bug 1) porque disparava
  // direto, sem passar pelo que o operador ainda não salvou.
  const isDirty = useMemo(() => {
    const saved = deriveScheduleSnapshot(campaign);
    const current: TalkXScheduleSnapshot = {
      timezone: localTz,
      date: localDate,
      time: localTime,
      repeat,
      repeatWeekdays: repeat === 'weekly' ? [...repeatWeekdays].sort((a, b) => a - b) : [],
      repeatEndDate: repeat !== 'none' ? repeatEndDate : '',
      windowEnabled,
      windowStart: windowEnabled ? windowStart : '08:00',
      windowEnd: windowEnabled ? windowEnd : '18:00',
      bizHours,
      speedProfile,
      sendInterval,
      confirmConsent,
    };
    return JSON.stringify(saved) !== JSON.stringify(current);
  }, [
    campaign, localTz, localDate, localTime, repeat, repeatWeekdays, repeatEndDate,
    windowEnabled, windowStart, windowEnd, bizHours, speedProfile, sendInterval, confirmConsent,
  ]);

  const messagesPerMinute = useMemo(() => {
    const avg = ((campaign.typing_delay_min + campaign.typing_delay_max) / 2 + (sendInterval[0] + sendInterval[1]) / 2) / 1000;
    return avg > 0 ? Math.round((60 / avg) * 10) / 10 : 0;
  }, [campaign.typing_delay_min, campaign.typing_delay_max, sendInterval]);

  const handleTimezoneChange = useCallback((nextTimezone: string) => {
    setLocalTz(nextTimezone);
    if (!localDate || !localTime) return;
    try {
      // Preserva o INSTANTE: mudar o fuso não pode "andar" o horário agendado.
      const nextLocal = utcToLocalInTimezone(localToUTCInTimezone(`${localDate}T${localTime}`, localTz), nextTimezone);
      const [nextDay, nextClock] = nextLocal.split('T');
      if (nextDay && nextClock) {
        setLocalDate(nextDay);
        setLocalTime(nextClock);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível alterar o fuso horário.');
    }
  }, [localDate, localTime, localTz]);

  const handleRepeatChange = useCallback((next: string) => {
    const value = next as 'none' | TalkXRecurrenceFrequency;
    setRepeat(value);
    // Semanal sem dia escolhido parte do dia da semana da data de início.
    if (value === 'weekly' && repeatWeekdays.length === 0 && localDate) {
      setRepeatWeekdays([new Date(`${localDate}T12:00:00`).getDay()]);
    }
  }, [localDate, repeatWeekdays.length]);

  const toggleWeekday = useCallback((day: number) => {
    setRepeatWeekdays((current) => (
      current.includes(day) ? current.filter((d) => d !== day) : [...current, day]
    ));
  }, []);

  const handleSpeedProfileChange = useCallback((next: string) => {
    const profile = next as 'slow' | 'moderate' | 'fast';
    setSpeedProfile(profile);
    // O intervalo acompanha o perfil (é o valor que o motor usa); o cartão
    // abaixo mostra exatamente esse par, não um número fixo.
    setSendInterval(intervalForProfile(profile));
  }, []);

  // T00:00:00 explícito: `new Date('2026-01-15')` é meia-noite UTC e pode
  // voltar um dia em fusos negativos (Brasil, UTC-3); com o horário embutido
  // o parse é LOCAL.
  const calDate = localDate ? new Date(`${localDate}T00:00:00`) : undefined;
  // X138: o calendário não aceita dia anterior a hoje NO FUSO DA CAMPANHA.
  const calendarFloor = todayInCampaignTimezone(localTz);

  const handleSave = useCallback(async () => {
    if (saving) return;
    if (!localDate || !localTime) { toast.error('Defina a data e o horário do agendamento.'); return; }
    if (windowEnabled && windowStart >= windowEnd) {
      toast.error('O fim da janela de envio deve ser posterior ao início.');
      return;
    }
    if (repeat === 'weekly' && repeatWeekdays.length === 0) {
      toast.error('Escolha ao menos um dia da semana para repetir.');
      return;
    }
    if (repeat !== 'none' && repeatEndDate && repeatEndDate < localDate) {
      toast.error('A data de término da repetição deve ser igual ou posterior à data de início.');
      return;
    }
    // X140 (QA, bug 2) — concorrência otimista simples: se `updated_at` mudou
    // desde que este editor abriu, outra aba/sessão já salvou por cima; avisa
    // em vez de sobrescrever (last-write-wins silencioso).
    if (campaign.updated_at !== baseUpdatedAtRef.current) {
      toast.error('Esta campanha foi alterada em outra aba ou por outra pessoa nesse meio tempo. Saia e abra de novo para salvar com os dados mais recentes.');
      return;
    }
    setSaving(true);
    try {
      const scheduledAt = localToUTCInTimezone(`${localDate}T${localTime}`, localTz);
      if (new Date(scheduledAt).getTime() <= Date.now()) {
        throw new Error('O agendamento deve estar no futuro no fuso selecionado.');
      }
      // Só envia as colunas de recorrência quando há o que gravar: salvar um
      // agendamento simples não depende da migration de recorrência estar aplicada.
      const recurrence = repeat === 'none' && !campaign.recurrence_frequency
        ? {}
        : {
          recurrence_frequency: repeat === 'none' ? null : repeat,
          recurrence_weekdays: repeat === 'weekly' ? [...repeatWeekdays].sort((a, b) => a - b) : null,
          recurrence_end_at: repeat !== 'none' && repeatEndDate
            ? localToUTCInTimezone(`${repeatEndDate}T23:59`, localTz)
            : null,
        };
      const saved = await updateCampaign.mutateAsync({
        id: campaign.id,
        ...recurrence,
        scheduled_at: scheduledAt,
        schedule_timezone: localTz,
        send_window_start: windowEnabled ? `${windowStart}:00` : null,
        send_window_end: windowEnabled ? `${windowEnd}:00` : null,
        business_hours_only: bizHours,
        speed_profile: speedProfile,
        send_interval_min: sendInterval[0],
        send_interval_max: sendInterval[1],
        respect_suppression: respectSuppression,
        confirm_consent: confirmConsent,
      });
      // Atualiza a base da concorrência otimista para o `updated_at` recém-gravado.
      baseUpdatedAtRef.current = saved?.updated_at ?? baseUpdatedAtRef.current;
      toast.success('Agendamento atualizado.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao salvar agendamento.');
    } finally {
      setSaving(false);
    }
  }, [campaign, repeat, repeatWeekdays, repeatEndDate, localDate, localTime, localTz, windowEnabled, windowStart, windowEnd, bizHours, speedProfile, sendInterval, respectSuppression, confirmConsent, updateCampaign, saving]);

  // X140 (QA, bugs 1 e 3) — guarda ÚNICA antes de abrir a confirmação do
  // disparo: edição pendente descartava silenciosamente o que o operador
  // mexeu na tela sem salvar (bug 1), e uma pendência real (linha, público ou
  // mensagem) não travava o clique (bug 3). As duas precisam ser resolvidas
  // ANTES — nenhuma abre o diálogo de "Confirmar disparo?".
  const handleStartNow = useCallback(() => {
    if (isDirty) {
      toast.error('Salve o agendamento antes de iniciar: há alterações nesta tela que ainda não foram salvas.');
      return;
    }
    if (blockers.length > 0) {
      toast.error(blockers.length === 1 ? blockers[0] : `Resolva as pendências antes de iniciar: ${blockers.join(' ')}`);
      return;
    }
    lifecycle.request({ kind: 'start', target: campaign });
  }, [isDirty, blockers, lifecycle, campaign]);

  const handleCancelSchedule = useCallback(async () => {
    setCancelOpen(false);
    try {
      await updateCampaign.mutateAsync({ id: campaign.id, scheduled_at: null, status: 'draft' });
      toast.info('Agendamento cancelado. Campanha voltou para Rascunhos.');
      onBack();
    } catch {
      toast.error('Erro ao cancelar agendamento.');
    }
  }, [campaign, updateCampaign, onBack]);

  const scheduledLabel = campaign?.scheduled_at
    ? formatTalkXScheduleLabel(utcToLocalInTimezone(campaign.scheduled_at, campaign.schedule_timezone || localTz))
    : localDate && localTime ? formatTalkXScheduleLabel(`${localDate}T${localTime}`) : '—';

  return (
    <div className="min-h-full bg-background p-3 md:p-4 lg:p-6 space-y-4">
      {/* Breadcrumb */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="h-9 px-3 rounded-lg border border-border/70 bg-input/40 flex items-center gap-1.5 text-xs font-medium text-foreground-secondary hover:bg-muted/50"
        >
          <ArrowLeft className="w-4 h-4" />Voltar às campanhas
        </button>
        <span className="text-2xs text-muted-foreground hidden sm:inline">
          <span className="text-primary">Campanhas</span>
          {' › '}
          <span className="text-primary">Talk X</span>
          {' › '}
          <span className="text-foreground">Campanha Agendada</span>
        </span>
      </div>

      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <IconTile icon={CalendarDays as never} size={40} className="bg-success/15 border-success/30 text-success" />
          <div>
            <p className="text-[13px] font-semibold text-foreground">Campanha Agendada • {campaign.name}</p>
            {campaign.description ? (
              <p className="text-2xs text-muted-foreground">{campaign.description}</p>
            ) : null}
          </div>
          <span className="text-2xs px-2 py-0.5 rounded-full bg-info/15 text-info border border-info/30 font-medium hidden sm:inline">
            Talk X · Agendamento de campanha
          </span>
        </div>
        <div className="flex items-center gap-2">
          <GhostButton icon={Pencil} onClick={() => onEdit(campaign)}>Editar no wizard</GhostButton>
          <PrimaryButton icon={Save} onClick={handleSave} disabled={saving}>{saving ? 'Salvando…' : 'Salvar agendamento'}</PrimaryButton>
        </div>
      </div>

      {/* Status pill — X120: "pronta" só aparece sem bloqueio real. */}
      {blockers.length === 0 ? (
        <div className="rounded-xl border border-success/30 bg-success/8 px-4 py-3 flex items-center gap-3">
          <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
          <p className="text-[13px] text-foreground">
            <span className="font-semibold text-success">Agendada para {scheduledLabel}</span>
            {' '}— Campanha pronta para ser enviada.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-warning/30 bg-warning/8 px-4 py-3 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <div>
            <p className="text-[13px] text-foreground">
              <span className="font-semibold text-warning">Agendada para {scheduledLabel}</span>
              {' '}— {blockers.length === 1 ? '1 pendência antes do envio' : `${blockers.length} pendências antes do envio`}:
            </p>
            <ul className="mt-1 space-y-0.5">
              {blockers.map((blocker) => (
                <li key={blocker} className="text-xs text-foreground-secondary">• {blocker}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* 3 colunas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Col 1 — Configurações de Agendamento */}
        <RailCard title="Configurações de Agendamento" icon={Clock}>
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label htmlFor="talkx-schedule-date" className="text-2xs text-muted-foreground mb-1.5 block">Data de início</Label>
                <Input
                  id="talkx-schedule-date"
                  type="date"
                  value={localDate}
                  min={minimumDate}
                  onChange={(e) => setLocalDate(e.target.value)}
                  className="h-10 bg-input/40 border-border/70 text-[13px]"
                />
              </div>
              <div>
                <Label htmlFor="talkx-schedule-time" className="text-2xs text-muted-foreground mb-1.5 block">Horário de início</Label>
                <Input
                  id="talkx-schedule-time"
                  type="time"
                  value={localTime}
                  onChange={(e) => setLocalTime(e.target.value)}
                  className="h-10 bg-input/40 border-border/70 text-[13px]"
                />
              </div>
            </div>
            <p className="text-2xs text-muted-foreground">Data e horário no fuso {localTz}.</p>

            <div>
              <Label htmlFor="talkx-timezone" className="text-2xs text-muted-foreground mb-1.5 block">Fuso horário</Label>
              <Select value={localTz} onValueChange={handleTimezoneChange}>
                <SelectTrigger id="talkx-timezone" className="h-10 bg-input/40 border-border/70 text-[13px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIMEZONES.map(([tz, label]) => (
                    <SelectItem key={tz} value={tz}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="rounded-xl border border-border/60 bg-input/20 p-3 space-y-3">
              <div>
                <Label htmlFor="talkx-repeat" className="text-2xs text-muted-foreground mb-1.5 block">Repetição</Label>
                <Select value={repeat} onValueChange={handleRepeatChange}>
                  <SelectTrigger id="talkx-repeat" className="h-9 bg-input/40 border-border/70 text-[13px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Não repetir</SelectItem>
                    <SelectItem value="daily">Diariamente</SelectItem>
                    <SelectItem value="weekly">Semanalmente</SelectItem>
                    <SelectItem value="custom" disabled>Personalizado (em breve)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {repeat === 'weekly' && (
                <div role="group" aria-label="Dias da semana" className="flex gap-1.5">
                  {WEEKDAYS.map((day) => {
                    const active = repeatWeekdays.includes(day.value);
                    return (
                      <button
                        key={day.value}
                        type="button"
                        aria-label={day.label}
                        aria-pressed={active}
                        onClick={() => toggleWeekday(day.value)}
                        className={cn(
                          'h-8 w-8 rounded-full border text-xs font-semibold',
                          active
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border/70 bg-input/40 text-muted-foreground hover:bg-muted/50',
                        )}
                      >
                        {day.short}
                      </button>
                    );
                  })}
                </div>
              )}
              {repeat !== 'none' && (
                <>
                  <div>
                    <Label htmlFor="talkx-repeat-end" className="text-2xs text-muted-foreground mb-1.5 block">Repetir até (opcional)</Label>
                    <Input
                      id="talkx-repeat-end"
                      type="date"
                      value={repeatEndDate}
                      min={localDate || minimumDate}
                      onChange={(e) => setRepeatEndDate(e.target.value)}
                      className="h-9 bg-input/40 border-border/70 text-[13px]"
                    />
                  </div>
                  <p className="text-2xs text-muted-foreground">
                    Cada ocorrência usa os mesmos segmentos e não envia de novo para quem já recebeu em uma ocorrência anterior.
                    Pausar ou cancelar a campanha interrompe a repetição.
                  </p>
                </>
              )}
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-foreground">Janela de envio</p>
                <p className="text-2xs text-muted-foreground">Envia somente neste intervalo</p>
              </div>
              <Switch aria-label="Janela de envio" checked={windowEnabled} onCheckedChange={setWindowEnabled} />
            </div>

            {windowEnabled && (
              <div className="space-y-3 pl-2 border-l-2 border-border/50">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label htmlFor="talkx-window-start" className="text-2xs text-muted-foreground mb-1 block">Início</Label>
                    <Input id="talkx-window-start" type="time" value={windowStart} onChange={(e) => setWindowStart(e.target.value)} className="h-9 bg-input/40 border-border/70 text-[13px]" />
                  </div>
                  <div>
                    <Label htmlFor="talkx-window-end" className="text-2xs text-muted-foreground mb-1 block">Fim</Label>
                    <Input id="talkx-window-end" type="time" value={windowEnd} onChange={(e) => setWindowEnd(e.target.value)} className="h-9 bg-input/40 border-border/70 text-[13px]" />
                  </div>
                </div>
                <div className="rounded-xl border border-primary/30 bg-primary/8 p-3 flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-primary">Envios apenas neste período</p>
                    <p className="text-2xs text-muted-foreground">
                      Fora da janela, o envio pausa e retoma automaticamente no próximo início ({windowStart}), no fuso {localTz}.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-input/20 p-3">
              <div className="flex items-center gap-3">
                <IconTile icon={CalendarDays as never} size={36} />
                <div>
                  <p className="text-[13px] font-semibold text-foreground">Limitar por horário comercial</p>
                  <p className="text-2xs text-muted-foreground">Seg–Sex, 08:00–18:00 no fuso {localTz}.</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={cn('text-xs font-semibold', bizHours ? 'text-success' : 'text-muted-foreground')}>
                  {bizHours ? 'Ativado' : 'Desativado'}
                </span>
                <Switch aria-label="Limitar por horário comercial" checked={bizHours} onCheckedChange={setBizHours} />
              </div>
            </div>

            {/* Throttle / Simulação humana — o intervalo do cartão é o valor real
                do perfil escolhido (ms no banco), não um texto fixo. */}
            <div className="rounded-xl border border-border/60 bg-input/20 p-3 space-y-3">
              <div className="flex items-center gap-3">
                <IconTile icon={Gauge as never} color="green" size={36} />
                <div>
                  <p className="text-[13px] font-semibold text-foreground">Throttle / Simulação humana</p>
                  <p className="text-2xs text-muted-foreground">Velocidade de envio e intervalo entre mensagens.</p>
                </div>
              </div>
              <div>
                <Label htmlFor="talkx-speed-profile" className="text-2xs text-muted-foreground mb-1.5 block">Velocidade de envio</Label>
                <Select value={speedProfile} onValueChange={handleSpeedProfileChange}>
                  <SelectTrigger id="talkx-speed-profile" className="h-9 bg-input/40 border-border/70 text-[13px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SPEED_PROFILES.map((p) => (
                      <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="rounded-lg border border-border/50 bg-card/50 p-2.5">
                <p className="text-2xs text-muted-foreground">Intervalo do perfil selecionado</p>
                <p className="text-[13px] font-semibold text-foreground">
                  {fmtIntervalRange(sendInterval)} entre mensagens · ~{messagesPerMinute} msgs/min
                </p>
              </div>
            </div>

            {/* Confirmação e supressão */}
            <div className="rounded-xl border border-border/60 bg-input/20 p-3 space-y-2.5">
              <div className="flex items-center gap-3">
                <IconTile icon={ShieldCheck as never} color="violet" size={36} />
                <div>
                  <p className="text-[13px] font-semibold text-foreground">Confirmação e supressão</p>
                  <p className="text-2xs text-muted-foreground">Proteções aplicadas no lançamento.</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Checkbox id="talkx-respect-suppression" checked={respectSuppression} disabled className="mt-0.5" />
                <Label htmlFor="talkx-respect-suppression" className="text-xs font-normal text-foreground leading-snug">
                  Respeitar a lista de supressão
                  <span className="block text-2xs text-muted-foreground">
                    Aplicada automaticamente neste envio; desmarcar exige liberação no banco.
                  </span>
                </Label>
              </div>
              <div className="flex items-start gap-2.5">
                <Checkbox
                  id="talkx-confirm-consent"
                  checked={confirmConsent}
                  onCheckedChange={(v) => setConfirmConsent(!!v)}
                  className="mt-0.5"
                />
                <Label htmlFor="talkx-confirm-consent" className="text-xs font-normal text-foreground leading-snug">
                  Confirmo que possuo o consentimento dos contatos
                  <span className="block text-2xs text-muted-foreground">
                    Sem esta confirmação a campanha não é lançada.
                  </span>
                </Label>
              </div>
            </div>
          </div>
        </RailCard>

        {/* Col 2 — Calendário + Resumo */}
        <RailCard title="Selecionar Data" icon={CalendarDays}>
          <div className="flex flex-col gap-3">
            <Calendar
              mode="single"
              locale={ptBR}
              formatters={CALENDAR_FORMATTERS}
              selected={calDate}
              disabled={{ before: calendarFloor }}
              onSelect={(d) => {
                if (!d) return;
                const y = d.getFullYear();
                const m = String(d.getMonth() + 1).padStart(2, '0');
                const day = String(d.getDate()).padStart(2, '0');
                setLocalDate(`${y}-${m}-${day}`);
              }}
              // O Calendar base pinta `day_today` com "bg-accent text-accent-foreground" e o
              // tailwind-merge deixa essa classe por último: quando o dia de fora é o de hoje,
              // ele herdava a cor de destaque e o par de contraste do dia de fora se perdia.
              // Aqui o dia de fora mantém a cor secundária nos dois casos — é texto de apoio.
              classNames={{
                day_outside:
                  'day-outside text-muted-foreground aria-selected:bg-accent/50 aria-selected:text-muted-foreground',
                // Só o fundo: a cor do TEXTO é decidida por dia de fora / selecionado. Declarar
                // `text-accent-foreground` aqui vencia o dia de fora (a categoria `today` do
                // react-day-picker vem antes da `outside`) e quebrava o par de contraste.
                day_today: 'bg-accent',
              }}
              className="rounded-lg border border-border/60 bg-card/50 mx-auto"
            />
            {/* A11: a linha do tempo lê o ESTADO EM EDIÇÃO (data, hora, fuso e
                janela que o operador acabou de mexer), não a campanha salva. */}
            <TalkXScheduleTimeline
              campaign={campaign}
              editing={{
                date: localDate,
                time: localTime,
                timezone: localTz,
                windowEnabled,
                windowStart,
                windowEnd,
              }}
            />
          </div>
        </RailCard>

        {/* Col 3 — Resumo da Campanha */}
        <RailCard title="Resumo da Campanha" icon={Zap}>
          <div className="space-y-3">
            {campaign.media_url ? (
              <div className="h-20 rounded-lg overflow-hidden border border-border/60">
                {(campaign.media_type ?? '').startsWith('image') ? (
                  <img src={campaign.media_url} alt="banner" className="w-full h-full object-cover" />
                ) : (
                  <div className="h-full bg-gradient-to-br from-primary/20 to-success/20 flex items-center justify-center">
                    <Send className="w-6 h-6 text-primary/60" />
                  </div>
                )}
              </div>
            ) : (
              <div className="h-16 rounded-lg bg-gradient-to-br from-primary/10 to-success/10 border border-border/40 flex items-center justify-center">
                <Zap className="w-5 h-5 text-primary/40" />
              </div>
            )}
            <div className="space-y-1.5">
              <MetaRow icon={Zap} label="Campanha" value={campaign.name} />
              <MetaRow icon={Users} label="Público" value={campaign.audience_source === 'segment' && (campaign.segment_ids ?? (campaign.segment_id ? [campaign.segment_id] : [])).length > 0 ? `${fmtInt(campaign.total_recipients)} contatos · ${(campaign.segment_ids ?? (campaign.segment_id ? [campaign.segment_id] : [])).length} segmento(s)` : `${fmtInt(campaign.total_recipients)} contatos`} />
              <MetaRow icon={Send} label="Canal" value={campaign.whatsapp_connection_id ? 'Linha WhatsApp conectada' : 'Sem linha'} />
              <MetaRow icon={Timer} label="Velocidade" value={{ slow: 'Lenta', moderate: 'Moderada', fast: 'Rápida' }[speedProfile]} />
            </div>
            {campaign.message_template && (
              <div>
                <p className="text-2xs text-muted-foreground mb-1.5 font-medium">Mensagem</p>
                <WhatsAppBubble text={campaign.message_template.slice(0, 120) + (campaign.message_template.length > 120 ? '…' : '')} />
              </div>
            )}
            <div className="rounded-xl border border-primary/30 bg-primary/8 px-3 py-2.5 flex items-start gap-2.5">
              <MessageSquare className="w-4 h-4 text-primary mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-[hsl(var(--primary-text))]">Tudo pronto para o envio!</p>
                <p className="text-2xs text-muted-foreground">Aguardando {scheduledLabel}.</p>
              </div>
            </div>
          </div>
        </RailCard>

      </div>

      {/* Ações inferiores */}
      <div className="flex items-center justify-between pt-2 border-t border-border/50">
        <GhostButton icon={XCircle} onClick={() => setCancelOpen(true)} className="text-destructive hover:bg-destructive/10 border-destructive/30">
          Cancelar agendamento
        </GhostButton>
        <PrimaryButton icon={Play} onClick={handleStartNow} className="shadow-[var(--shadow-glow-primary)]">
          {lifecycle.isPending ? 'Iniciando…' : 'Iniciar agora'}
        </PrimaryButton>
      </div>

      {/* X051 (parcial): o "Cancelar agendamento" segue local porque o hook
          único não expõe a ação de devolver a campanha para Rascunhos
          (`scheduled_at = null`, `status = 'draft'`). */}
      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar agendamento?</AlertDialogTitle>
            <AlertDialogDescription>
              A campanha voltará para Rascunhos. Você pode reagendar ou editar a qualquer momento.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Manter agendamento</AlertDialogCancel>
            <AlertDialogAction onClick={handleCancelSchedule} className="bg-destructive hover:bg-destructive/90">
              Cancelar agendamento
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* X051: diálogo único do ciclo de vida — o disparo não tem mais modal próprio. */}
      <TalkXLifecycleDialog controller={lifecycle} />
    </div>
  );
}
