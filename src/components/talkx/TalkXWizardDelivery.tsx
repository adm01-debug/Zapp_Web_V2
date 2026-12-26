import React from 'react';
import {
  CalendarDays, Clock, Gauge, ShieldCheck, Users, MessageSquare, Target, Bookmark, Ban, FileText,
  Sliders, Smartphone, ShieldAlert, Check, Rocket, Pencil, AlertTriangle, FlaskConical,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { PrimaryButton, Pill } from '@/components/dashboard/overview/DashboardCard';
import { cn } from '@/lib/utils';
import type { TalkXCampaign } from '@/hooks/integrations/useTalkX';
import type { WizardState } from './TalkXCampaignWizard';
import { IconTile, WhatsAppBubble, RailCard, MetaRow, InsightCard, OBJECTIVES, SPEED_PROFILES, fmtInt, fmtDateTime, fmtDurationShort, personalizePreview, extractVariables, TalkXWhatsAppDisconnectedState } from './talkxShared';
import { useTalkXLifecycle, TalkXLifecycleDialog } from './useTalkXLifecycle';
import { wizardAudienceNumbers, type WizardAudienceSummary } from './useWizardAudienceSummary';
import type { TalkXPreviewInteractive } from './TalkXMessagePreview';
import { TalkXNoData } from './kit/states';
import { TalkXTestSendCard } from './tracking/TalkXTestSendCard';
import { useTalkXInsights } from '@/hooks/integrations/useTalkXInsights';
import { useTalkXLaunchChecks, type TalkXLaunchCheck } from '@/hooks/integrations/useTalkXLaunchChecks';
import { formatScheduleRelative, type WizardStep } from './useCampaignEditor';
import { validateTalkxInteractive } from './talkxInteractive';
import { useContactCustomFields } from '@/hooks/crm/useContactCustomFields';
import { navigateToView } from '@/hooks/system/useNavigationHistory';
import { useTalkXSettings, type SettingRow } from '@/hooks/integrations/useTalkXSettings';
import { ALL_WEEKDAYS, TALKX_WEEKDAYS, formatSendDays } from './tracking/talkxCampaignRules';

function formatLocalSchedule(localDateTime: string, timezone: string): string {
  const [date = '', time = ''] = localDateTime.split('T');
  const [year = '', month = '', day = ''] = date.split('-');
  return `${day}/${month}/${year} ${time} (${timezone})`;
}

function Section({ icon, color = 'blue', title, subtitle, right, children }: { icon: React.ElementType; color?: 'blue' | 'green' | 'red' | 'violet' | 'amber'; title: string; subtitle?: string; right?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-card border border-border/70 p-4 md:p-5">
      <div className="flex items-center gap-3 mb-4">
        <IconTile icon={icon as never} color={color} size={40} />
        <div className="min-w-0 flex-1"><p className="text-[15px] font-bold text-foreground">{title}</p>{subtitle && <p className="text-xs text-foreground-secondary">{subtitle}</p>}</div>
        {right}
      </div>
      {children}
    </section>
  );
}

function OptionPill({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn('h-10 px-3.5 rounded-xl border text-xs font-medium flex items-center gap-2 transition-colors', active ? 'border-primary bg-primary/10 text-foreground' : 'border-border/70 bg-input/30 text-foreground-secondary hover:border-primary/40')}>
      <span className={cn('w-3.5 h-3.5 rounded-full border-2', active ? 'border-primary bg-primary shadow-[inset_0_0_0_2.5px_hsl(var(--card))]' : 'border-border')} />{label}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Passo 3 — Entrega / Agendamento                                    */
/* ------------------------------------------------------------------ */

/** X133: `talkx_settings.value` é JSONB (string JSON só por compatibilidade). */
function settingValue(rows: SettingRow[] | undefined, name: string): unknown {
  const raw = new Map((rows ?? []).map((row) => [row.key, row.value])).get(name);
  if (typeof raw !== 'string') return raw;
  try { return JSON.parse(raw); } catch { return raw; }
}

/** Horário "não perturbe" global (`dnd_hours`: `{ start, end }` em HH:MM); fora do contrato → null. */
function readDndHours(rows: SettingRow[] | undefined): string | null {
  const value = settingValue(rows, 'dnd_hours') as { start?: unknown; end?: unknown } | null | undefined;
  if (!value || typeof value !== 'object') return null;
  const ok = (v: unknown): v is string => typeof v === 'string' && /^\d{2}:\d{2}$/.test(v.trim());
  return ok(value.start) && ok(value.end) ? `${value.start.trim()}–${value.end.trim()}` : null;
}

/** Teto diário de envios por conexão (`daily_limit_per_connection`), o mesmo que o motor lê. */
function readDailyLimit(rows: SettingRow[] | undefined): number | null {
  const n = Number(settingValue(rows, 'daily_limit_per_connection'));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function TalkXWizardDelivery({ ed, audience }: { ed: WizardState; audience?: WizardAudienceSummary }) {
  // X131 — duração e supressão do mesmo resumo do servidor que o rail.
  const numbers = wizardAudienceNumbers(audience, ed);
  const scheduleLabel = ed.isScheduled && ed.scheduledAt
    ? formatLocalSchedule(ed.scheduledAt, ed.scheduleTimezone)
    : 'Envio imediato ao lançar';
  // X133: horário de não perturbe e limite diário vêm das Configurações do Talk X
  // (globais); a campanha só escolhe se respeita o DND.
  const settings = useTalkXSettings();
  const dndHours = readDndHours(settings.data);
  const dailyLimit = readDailyLimit(settings.data);
  const allDays = ed.sendWeekdays.length === ALL_WEEKDAYS.length;
  const toggleWeekday = (day: number) => {
    ed.setSendWeekdays(ed.sendWeekdays.includes(day)
      ? ed.sendWeekdays.filter((d) => d !== day)
      : [...ed.sendWeekdays, day].sort((a, b) => a - b));
  };
  return (
    <>
      {/* E65 — sem conexão WhatsApp 'connected' o envio é impossível: o passo 3
          mostra o estado dedicado com caminho para a tela de Conexões. */}
      {(ed.connections ?? []).length === 0 && (
        <TalkXWhatsAppDisconnectedState onConnect={() => navigateToView('connections')} />
      )}
      <Section icon={CalendarDays} title="Configurações de agendamento" subtitle="Defina quando, como e em que condições a campanha será enviada."
        right={<Pill label={ed.isScheduled ? `Agendada para ${scheduleLabel}` : scheduleLabel} tone={ed.isScheduled ? 'success' : 'info'} dot />}
      >
        <div className="flex flex-wrap gap-2 mb-4">
          <OptionPill active={!ed.isScheduled} label="Enviar ao lançar" onClick={() => ed.toggleSchedule(false)} />
          <OptionPill active={ed.isScheduled} label="Agendar data e hora" onClick={() => ed.toggleSchedule(true)} />
        </div>
        {ed.isScheduled && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <Label className="text-xs text-foreground-secondary">Data e horário de início</Label>
              <Input aria-label="Data e horário de início" type="datetime-local" value={ed.scheduledAt} min={ed.minimumScheduledAt} onChange={(e) => ed.setScheduledAt(e.target.value)} aria-invalid={!!ed.scheduleConfigError} className="mt-1.5 h-10 bg-input/40 border-border/70" />
              {ed.scheduleConfigError && <p role="alert" className="mt-1.5 text-2xs text-dash-red">{ed.scheduleConfigError}</p>}
            </div>
            <div>
              <Label className="text-xs text-foreground-secondary">Fuso horário</Label>
              <Select value={ed.scheduleTimezone} onValueChange={ed.setScheduleTimezone}><SelectTrigger aria-label="Fuso horário" className="mt-1.5 h-10 bg-input/40 border-border/70"><SelectValue /></SelectTrigger><SelectContent><SelectItem key="America/Sao_Paulo" value="America/Sao_Paulo">America/Sao Paulo</SelectItem><SelectItem key="America/Manaus" value="America/Manaus">America/Manaus</SelectItem><SelectItem key="America/Belem" value="America/Belem">America/Belem</SelectItem><SelectItem key="America/Fortaleza" value="America/Fortaleza">America/Fortaleza</SelectItem><SelectItem key="America/Recife" value="America/Recife">America/Recife</SelectItem><SelectItem key="America/Cuiaba" value="America/Cuiaba">America/Cuiaba</SelectItem><SelectItem key="America/Porto_Velho" value="America/Porto_Velho">America/Porto Velho</SelectItem><SelectItem key="America/Rio_Branco" value="America/Rio_Branco">America/Rio Branco</SelectItem><SelectItem key="America/New_York" value="America/New_York">America/New York</SelectItem><SelectItem key="America/Chicago" value="America/Chicago">America/Chicago</SelectItem><SelectItem key="America/Los_Angeles" value="America/Los_Angeles">America/Los Angeles</SelectItem><SelectItem key="America/Buenos_Aires" value="America/Buenos_Aires">America/Buenos Aires</SelectItem><SelectItem key="America/Santiago" value="America/Santiago">America/Santiago</SelectItem><SelectItem key="America/Bogota" value="America/Bogota">America/Bogota</SelectItem><SelectItem key="America/Lima" value="America/Lima">America/Lima</SelectItem><SelectItem key="Europe/London" value="Europe/London">Europe/London</SelectItem><SelectItem key="Europe/Lisbon" value="Europe/Lisbon">Europe/Lisbon</SelectItem><SelectItem key="UTC" value="UTC">UTC</SelectItem></SelectContent></Select>
            </div>
          </div>
        )}
      </Section>

      <Section icon={Clock} color="violet" title="Janela de envio" subtitle="Período do dia em que os envios podem ser realizados."
        right={<Switch checked={ed.sendWindowEnabled} onCheckedChange={ed.setSendWindowEnabled} />}
      >
        <div className={cn('grid grid-cols-1 md:grid-cols-[1fr_1fr_1.4fr] gap-3', !ed.sendWindowEnabled && 'opacity-50 pointer-events-none')}>
          <div><Label className="text-xs text-foreground-secondary">Início da janela</Label><Input aria-label="Início da janela" type="time" value={ed.sendWindowStart} onChange={(e) => ed.setSendWindowStart(e.target.value)} className="mt-1.5 h-10 bg-input/40 border-border/70" /></div>
          <div><Label className="text-xs text-foreground-secondary">Fim da janela</Label><Input aria-label="Fim da janela" type="time" value={ed.sendWindowEnd} onChange={(e) => ed.setSendWindowEnd(e.target.value)} className="mt-1.5 h-10 bg-input/40 border-border/70" /></div>
          <div className="rounded-xl border border-primary/30 bg-primary/10 p-3 flex items-start gap-2.5">
            <Clock className="w-4 h-4 text-[hsl(var(--primary-text))] shrink-0 mt-0.5" />
            <div><p className="text-xs font-semibold text-foreground">Envios apenas neste período</p><p className="text-2xs text-foreground-secondary">Fora da janela, o envio pausa e retoma automaticamente no próximo início ({ed.sendWindowStart}), no fuso {ed.scheduleTimezone}.</p></div>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-input/20 p-3">
          <div className="flex items-center gap-3">
            <IconTile icon={CalendarDays as never} size={36} />
            <div><p className="text-[13px] font-semibold text-foreground">Limitar por horário comercial</p><p className="text-2xs text-foreground-secondary">Envia somente de segunda a sexta, das 08:00 às 18:00 no fuso {ed.scheduleTimezone}.</p></div>
          </div>
          <div className="flex items-center gap-2"><span className={cn('text-xs font-semibold', ed.businessHoursOnly ? 'text-dash-green' : 'text-muted-foreground')}>{ed.businessHoursOnly ? 'Ativado' : 'Desativado'}</span><Switch checked={ed.businessHoursOnly} onCheckedChange={ed.setBusinessHoursOnly} /></div>
        </div>
        {/* X133 — dias da semana (send_weekdays) e "não perturbe" (respect_dnd) por campanha. */}
        <div className="mt-3 rounded-xl border border-border/60 bg-input/20 p-3">
          <p id="delivery-weekdays-label" className="text-[13px] font-semibold text-foreground">Dias de envio</p>
          <p className="text-2xs text-foreground-secondary mb-2">Nos dias desmarcados a campanha não envia.</p>
          <div role="group" aria-labelledby="delivery-weekdays-label" className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={allDays} onClick={() => ed.setSendWeekdays([...ALL_WEEKDAYS])} className={cn('h-8 px-3 rounded-lg border text-xs font-medium', allDays ? 'border-primary bg-primary/10 text-foreground' : 'border-border/70 bg-input/30 text-foreground-secondary hover:border-primary/40')}>Todos os dias</button>
            {TALKX_WEEKDAYS.map((day) => {
              const active = ed.sendWeekdays.includes(day.value);
              return <button key={day.value} type="button" aria-pressed={active} onClick={() => toggleWeekday(day.value)} className={cn('h-8 min-w-[44px] px-2 rounded-lg border text-xs font-medium', active ? 'border-primary bg-primary/10 text-foreground' : 'border-border/70 bg-input/30 text-foreground-secondary hover:border-primary/40')}>{day.label}</button>;
            })}
          </div>
          {ed.sendWeekdays.length === 0 && <p role="alert" className="mt-1.5 text-2xs text-dash-red">Escolha ao menos um dia de envio.</p>}
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-input/20 p-3">
          <div className="min-w-0">
            <p id="delivery-dnd-label" className="text-[13px] font-semibold text-foreground">Respeitar não perturbe</p>
            <p className="text-2xs text-foreground-secondary">
              {settings.isLoading
                ? 'Carregando o horário definido nas Configurações do Talk X…'
                : settings.isError
                  ? 'Não foi possível ler o horário de não perturbe das Configurações do Talk X.'
                  : dndHours
                    ? `Pausa os envios das ${dndHours} (horário global das Configurações do Talk X).`
                    : 'Nenhum horário de não perturbe definido nas Configurações do Talk X.'}
            </p>
          </div>
          <Switch aria-labelledby="delivery-dnd-label" checked={ed.respectDnd} onCheckedChange={ed.setRespectDnd} />
        </div>
      </Section>

      <Section icon={Gauge} color="green" title="Throttle / Simulação humana" subtitle="Controla a velocidade de envio para um comportamento mais natural.">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_1.2fr] gap-4">
          <div className="space-y-4">
            <div>
              <Label className="text-xs text-foreground-secondary">Velocidade de envio</Label>
              <div className="flex flex-col gap-2 mt-1.5">
                {SPEED_PROFILES.map((p) => <OptionPill key={p.value} active={ed.speedProfile === p.value} label={`${p.label} · ${p.interval[0]}–${p.interval[1]}s entre mensagens`} onClick={() => ed.setSpeedProfile(p.value)} />)}
              </div>
            </div>
          </div>
          <div className="space-y-5 rounded-xl border border-border/60 bg-input/20 p-4">
            <div>
              <div className="flex justify-between mb-2"><Label className="text-xs text-foreground-secondary">Tempo "digitando…"</Label><span className="text-2xs font-mono text-foreground">{ed.typingDelay[0]}s – {ed.typingDelay[1]}s</span></div>
              <Slider value={ed.typingDelay} onValueChange={ed.setTypingDelay} min={0.5} max={10} step={0.5} />
            </div>
            <div>
              <div className="flex justify-between mb-2"><Label className="text-xs text-foreground-secondary">Intervalo entre envios</Label><span className="text-2xs font-mono text-foreground">{ed.sendInterval[0]}s – {ed.sendInterval[1]}s</span></div>
              <Slider value={ed.sendInterval} onValueChange={ed.setSendInterval} min={3} max={60} step={1} />
            </div>
            <div className="rounded-lg border border-primary/30 bg-primary/10 p-3 flex items-start gap-2.5">
              <Sliders className="w-4 h-4 text-[hsl(var(--primary-text))] shrink-0 mt-0.5" />
              <div><p className="text-xs font-semibold text-foreground">Simulação humana ativa</p><p className="text-2xs text-foreground-secondary">~{ed.messagesPerMinute} mensagens/min · {numbers.duration ? `duração estimada ${numbers.duration}` : 'selecione o público para estimar a duração'}.</p>{dailyLimit !== null && <p className="text-2xs text-foreground-secondary">Limite diário por conexão: {fmtInt(dailyLimit)} mensagens (Configurações do Talk X).</p>}</div>
            </div>
          </div>
        </div>
      </Section>

      {/* X065 — entrada do teste A/B. As colunas e o painel de resultado já
          existiam; sem este controle `ab_enabled` nascia falso e o teste era
          inalcançável pelo app. Só aparece com template escolhido: a variante
          vem do template, não da mensagem livre. */}
      {ed.templateId && (
        <Section icon={FlaskConical} color="violet" title="Teste A/B" subtitle="Divide o público entre as variantes do template e compara o resultado.">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <label className="flex items-start gap-3 rounded-xl border border-border/60 bg-input/20 p-3 cursor-pointer">
              <Checkbox
                checked={ed.abEnabled}
                onCheckedChange={(v) => ed.setAbEnabled(!!v)}
                className="mt-0.5"
                aria-label="Ativar teste A/B nesta campanha"
              />
              <div>
                <p className="text-[13px] font-medium text-foreground">Ativar teste A/B</p>
                <p className="text-2xs text-foreground-secondary">Cada contato recebe sempre a mesma variante; o resultado por variante aparece na aba Resultados durante o envio.</p>
              </div>
            </label>
            {ed.abEnabled && (
              <div className="rounded-xl border border-border/60 bg-input/20 p-3 space-y-2.5">
                <div className="space-y-1">
                  <label htmlFor="ab-metric" className="text-2xs font-semibold text-foreground-secondary">Métrica que decide a vencedora</label>
                  <select
                    id="ab-metric"
                    value={ed.abMetric}
                    onChange={(e) => ed.setAbMetric(e.target.value as typeof ed.abMetric)}
                    className="w-full rounded-lg border border-border/60 bg-background px-2 py-1.5 text-[13px] text-foreground"
                  >
                    <option value="reply_rate">Taxa de resposta</option>
                    <option value="click_rate">Taxa de clique</option>
                    <option value="delivery_rate">Taxa de entrega</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="ab-min-sample" className="text-2xs font-semibold text-foreground-secondary">Amostra mínima por variante</label>
                  <Input
                    id="ab-min-sample"
                    type="number"
                    min={1}
                    max={1000000}
                    value={ed.abMinSample}
                    onChange={(e) => ed.setAbMinSample(Number(e.target.value))}
                    className="h-8 text-[13px]"
                  />
                  <p className="text-2xs text-foreground-secondary">A comparação só aparece quando CADA variante atingir este número.</p>
                </div>
              </div>
            )}
          </div>
        </Section>
      )}

      <Section icon={ShieldCheck} color="amber" title="Confirmação e supressão" subtitle="Evita o envio para contatos que não devem receber.">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <label className="flex items-start gap-3 rounded-xl border border-border/60 bg-input/20 p-3 cursor-pointer">
            <Checkbox checked={ed.respectSuppression} onCheckedChange={(v) => ed.setRespectSuppression(!!v)} className="mt-0.5" />
            <div><p className="text-[13px] font-medium text-foreground">Não enviar para contatos em lista de supressão</p><p className="text-2xs text-foreground-secondary">Opt-outs, bloqueios manuais e LGPD são removidos do público{numbers.suppressed > 0 && !numbers.pending ? ` (${numbers.suppressedText} no público atual)` : ''}.</p></div>
          </label>
          <div className="flex items-start gap-3 rounded-xl border border-border/60 bg-input/20 p-3">
            <Checkbox checked disabled className="mt-0.5" />
            <div><p className="text-[13px] font-medium text-foreground">Respeitar opt-outs e bloqueados no envio</p><p className="text-2xs text-foreground-secondary">O motor de envio sempre pula contatos suprimidos, mesmo os adicionados após o agendamento.</p></div>
          </div>
        </div>
      </Section>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Passo 4 — Revisão final                                            */
/* ------------------------------------------------------------------ */

/**
 * T09 — CTA do template na prévia da revisão.
 *
 * Extrai o `interactive` que o template carrega para o formato simples que a
 * prévia entende (`TalkXPreviewInteractive`): botões viram rótulos (a forma
 * rica do X096 — `{ type, label, url? }` — ou `string[]`), enquete vira
 * pergunta + opções. Só passa adiante texto não vazio; sem `interactive` no
 * template devolve `null` e a prévia não inventa botão nenhum.
 */
function templatePreviewInteractive(template: unknown): TalkXPreviewInteractive | null {
  if (!template || typeof template !== 'object') return null;
  const raw = (template as { interactive?: unknown }).interactive;
  if (!raw || typeof raw !== 'object') return null;
  const { buttons, poll } = raw as { buttons?: unknown; poll?: unknown };
  const labels = Array.isArray(buttons)
    ? buttons
      .map((button) => typeof button === 'string' ? button : (button as { label?: unknown } | null)?.label)
      .filter((label): label is string => typeof label === 'string' && label.trim().length > 0)
      .map((label) => label.trim())
    : [];
  let pollPreview: TalkXPreviewInteractive['poll'];
  if (poll && typeof poll === 'object') {
    const { question, options } = poll as { question?: unknown; options?: unknown };
    const cleanQuestion = typeof question === 'string' ? question.trim() : '';
    const cleanOptions = Array.isArray(options)
      ? options
        .filter((option): option is string => typeof option === 'string' && option.trim().length > 0)
        .map((option) => option.trim())
      : [];
    if (cleanQuestion) pollPreview = { question: cleanQuestion, ...(cleanOptions.length > 0 ? { options: cleanOptions } : {}) };
  }
  if (labels.length === 0 && !pollPreview) return null;
  return { ...(labels.length > 0 ? { buttons: labels } : {}), ...(pollPreview ? { poll: pollPreview } : {}) };
}

const Row = ({ icon, label, value, sub, ok, step, onEditStep }: { icon: React.ElementType; label: string; value: React.ReactNode; sub?: React.ReactNode; ok?: boolean; step: 1 | 2 | 3; onEditStep?: (step: 1 | 2 | 3, returnTo: 4) => void }) => (
    <div className="flex items-center gap-3 py-3 border-b border-border/50 last:border-0">
      <IconTile icon={icon as never} size={36} color={ok === false ? 'red' : 'blue'} />
      <div className="min-w-0 flex-1">
        <p className="text-2xs text-foreground-secondary">{label}</p>
        <p className="text-[13px] font-semibold text-foreground truncate">{value}</p>
        {sub && <p className={cn('text-2xs', ok === false ? 'text-dash-red' : ok ? 'text-dash-green' : 'text-muted-foreground')}>{sub}</p>}
      </div>
      <button type="button" onClick={() => onEditStep?.(step, 4)} className="h-8 px-3 rounded-lg border border-border/70 bg-input/40 text-xs font-medium text-foreground-secondary hover:bg-muted/50 flex items-center gap-1.5 shrink-0"><Pencil className="w-3 h-3" />Editar</button>
    </div>
  );

/* ------------------------------------------------------------------ */
/* X135 — previsões do "Resumo operacional" (CAP-087)                  */
/* ------------------------------------------------------------------ */

/**
 * Base mínima para a revisão mostrar uma previsão: 5 campanhas concluídas com
 * 100 ou mais enviados nos últimos 90 dias. Quem calcula a previsão é o SERVIDOR
 * (CAP-087: taxa projetada e risco de opt-out); sem essa base ele não devolve
 * valor, e a revisão mostra "sem dados ainda" (A9) em vez de um número sem lastro.
 */
const FORECAST_MIN_CAMPAIGNS = 5;
const FORECAST_MIN_SENT = 100;
const FORECAST_WINDOW_DAYS = 90;

const FORECAST_EMPTY_HINT =
  `Sem base ainda: a projeção aparece depois de ${FORECAST_MIN_CAMPAIGNS} campanhas concluídas ` +
  `com ${FORECAST_MIN_SENT} ou mais enviados nos últimos ${FORECAST_WINDOW_DAYS} dias.`;

/**
 * X135 — linha de previsão do "Resumo operacional". As duas previsões (taxa de
 * resposta projetada e risco de opt-out) ficam no estado vazio do kit enquanto o
 * servidor não indicar base suficiente — a revisão não promete resultado que não
 * tem histórico para sustentar.
 */
function ForecastRow({ icon: Icon, label }: { icon: React.ElementType; label: string }) {
  return (
    <div className="pt-3">
      <p className="flex items-center gap-2 text-xs text-foreground-secondary mb-1.5">
        <Icon className="w-3.5 h-3.5 text-muted-foreground" />
        {label}
      </p>
      <TalkXNoData hint={FORECAST_EMPTY_HINT} />
    </div>
  );
}

export function TalkXWizardReview({ ed, audience, campaign, onLaunched, onEditStep }: { ed: WizardState; audience?: WizardAudienceSummary; campaign: TalkXCampaign | null; onLaunched: (id: string, status: 'scheduled' | 'sending') => void; onEditStep?: (step: 1 | 2 | 3, returnTo: 4) => void }) {
  // X131 — números do servidor quando o wizard tem o resumo; o portão `audienceOk` segue local
  // (o lançamento não pode depender de uma RPC carregando ou com erro).
  const numbers = wizardAudienceNumbers(audience, ed);
  // X051 — o disparo passa pelo controlador ÚNICO de ciclo de vida: UM diálogo de confirmação
  // (alertdialog do kit) e o executor do wizard (`ed.handleSave`), que salva o rascunho e gera o
  // snapshot antes de iniciar. As três confirmações obrigatórias (X136) seguem no cartão da revisão
  // e alimentam `ed.canProceed[4]`, que é o portão do botão de lançar.
  const lifecycle = useTalkXLifecycle();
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
  const variables = extractVariables(ed.messageTemplate);
  const objectiveEntry = OBJECTIVES.find((o) => o.value === ed.objective);
  const objective = objectiveEntry?.label ?? ed.objective;
  // X124/T09-012 — a linha "Objetivo" mostra o que o objetivo significa
  // ("Gerar mais vendas e conversões"); a descrição livre da campanha continua
  // visível na mesma linha, para não sumir do resumo.
  const objectiveSub = [objectiveEntry?.description, ed.description].filter(Boolean).join(' · ') || undefined;
  const connection = (ed.connections ?? []).find((c) => c.id === ed.connectionId);
  // X134/T09-018: relativo calculado no fuso da campanha, uma vez por render.
  const schedule = ed.isScheduled && ed.scheduledAt
    ? formatScheduleRelative(ed.scheduledAt, ed.scheduleTimezone)
    : null;
  const scheduleWindow = ed.sendWindowEnabled
    ? `Janela ${ed.sendWindowStart}–${ed.sendWindowEnd}${ed.businessHoursOnly ? ` · horário comercial (${ed.scheduleTimezone})` : ''}`
    : ed.businessHoursOnly
      ? `Somente horário comercial (${ed.scheduleTimezone})`
      : 'Sem janela de envio';
  // X133: dias de envio e "não perturbe" entram no resumo do agendamento.
  const scheduleDays = ed.sendWeekdays && ed.sendWeekdays.length < ALL_WEEKDAYS.length
    ? formatSendDays(ed.sendWeekdays)
    : null;
  const scheduleDnd = ed.respectDnd === false ? 'Sem não perturbe' : null;
  // X134/T09-020: a linha lista o resultado das duas checagens reais do
  // operador (supressão e consentimento), em vez de um texto fixo.
  const suppressionOk = ed.respectSuppression;
  const consentOk = ed.confirmConsent;
  const complianceOk = suppressionOk && consentOk;
  const complianceSub = complianceOk
    ? 'Supressão aplicada · Consentimento confirmado'
    : [
        !suppressionOk && 'Pendente: lista de supressão desativada',
        !consentOk && 'Pendente: consentimento dos contatos',
      ].filter(Boolean).join(' · ');
  const waOk = !!connection;
  const audienceOk = ed.eligibleCount > 0 || !!campaign;
  const allGood = waOk && audienceOk && (ed.messageTemplate.trim().length > 0 || (ed.hasMedia && ed.mediaUrl.trim().length > 0))
    && validateTalkxInteractive(ed.interactive).ok;
  // X120 — a mesma conferência feita no navegador acima também roda no SERVIDOR
  // (`talkx_campaign_launch_checks`, sobre o rascunho gravado). O que o servidor
  // marca como `block` desabilita o botão, mesmo que a tela diga que está tudo ok;
  // `warn` só aparece listado.
  const { checks: serverChecks, blockers: serverBlockers } = useTalkXLaunchChecks(campaign?.id ?? null);
  const serverWarnings = React.useMemo(
    () => (serverChecks ?? []).filter((c) => c.severity === 'warn'),
    [serverChecks],
  );
  const launchAllowed = allGood && ed.canProceed[4] && !ed.saving && serverBlockers.length === 0;
  // T09 — CTA do template na prévia: só o que o template carrega (nunca inventado).
  // X119 — quando a campanha tem CTA próprio (campanha personalizada) ele é o
  // que vai ser enviado, então tem precedência sobre o do template na prévia.
  const templateInteractive = (ed.interactive as ReturnType<typeof templatePreviewInteractive>)
    ?? templatePreviewInteractive(ed.selectedTemplate);
  // T09 — 2 recomendações REAIS do motor (horário ideal + template campeão).
  // O motor se abstém sem dados (buildInsights devolve []); sem dado não há card.
  const { data: insights } = useTalkXInsights();
  const timingInsight = insights?.find((insight) => insight.id === 'best-hour') ?? null;
  const templateInsight = insights?.find((insight) => insight.id === 'best-template') ?? null;

  const scheduledLaunch = !!(ed.isScheduled && ed.scheduledAt);
  const requestLaunch = () => {
    if (!launchAllowed) return;
    lifecycle.request({
      kind: 'start',
      target: { id: campaign?.id ?? 'novo', name: ed.name || null, total_recipients: numbers.eligible },
      details: [
        { label: 'Segmento', value: ed.audienceSource === 'segment' ? (ed.selectedSegments.length > 0 ? ed.selectedSegments.map((sg) => sg.name).join(', ') : '—') : 'Contatos ZAPP' },
        { label: 'Destinatários', value: `${numbers.eligibleText} contatos` },
        { label: 'Envio', value: scheduledLaunch ? formatLocalSchedule(ed.scheduledAt, ed.scheduleTimezone) : 'Imediato' },
      ],
      // Executor próprio do wizard: `false` mantém o diálogo aberto com o erro do controlador.
      run: async () => {
        const id = await ed.handleSave(scheduledLaunch ? 'schedule' : 'launch');
        if (!id) return false;
        onLaunched(id, scheduledLaunch ? 'scheduled' : 'sending');
        return true;
      },
    });
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1.1fr_0.9fr_0.9fr] gap-4 min-w-0">
      <Section icon={FileText} title="Resumo da campanha" subtitle="Verifique se todas as informações estão corretas.">
        <Row icon={FileText} label="Nome da campanha" value={ed.name || '—'} step={1} onEditStep={onEditStep} />
        <Row icon={Target} label="Objetivo" value={objective} sub={objectiveSub} step={1} onEditStep={onEditStep} />
        <Row icon={ed.audienceSource === 'segment' ? Bookmark : Users} label={ed.audienceSource === 'segment' ? 'Segmentos selecionados' : 'Público selecionado'} value={ed.audienceSource === 'segment' ? (ed.selectedSegments.length > 0 ? ed.selectedSegments.map((s) => s.name).join(', ') : '—') : `${fmtInt(ed.selectedContacts.length)} contatos`} sub={ed.audienceSource === 'segment' ? (ed.selectedSegments.length > 0 ? `${fmtInt(ed.audienceTotal)} contatos na união · ${ed.selectedSegments.map((s) => `${s.name} (${fmtInt(ed.segmentEstimates?.[s.id] ?? s.estimated_count ?? 0)})`).join(' · ')}` : `${fmtInt(ed.audienceTotal)} contatos na união`) : `${numbers.eligibleText} contatos elegíveis`} ok={audienceOk} step={1} onEditStep={onEditStep} />
        <Row icon={Ban} label="Exclusões / Supressão" value={ed.respectSuppression ? 'Lista de supressão ativa' : 'Supressão desativada'} sub={ed.respectSuppression ? `${numbers.suppressedText} contatos excluídos` : 'Atenção: opt-outs ainda são pulados no envio'} ok={ed.respectSuppression} step={3} onEditStep={onEditStep} />
        <Row icon={MessageSquare} label="Template de mensagem" value={ed.selectedTemplate?.name ?? 'Mensagem personalizada'} sub={ed.selectedTemplate ? (ed.selectedTemplate.status === 'approved' ? 'Template aprovado' : 'Template em revisão') : `${ed.messageTemplate.length} caracteres`} ok={ed.selectedTemplate ? ed.selectedTemplate.status === 'approved' : undefined} step={2} onEditStep={onEditStep} />
        <Row icon={Sliders} label="Variáveis de personalização" value={variables.length > 0 ? variables.join(', ') : 'Nenhuma'} sub={`${variables.length} variáveis configuradas`} step={2} onEditStep={onEditStep} />
        <Row icon={Gauge} label="Velocidade de entrega" value={SPEED_PROFILES.find((p) => p.value === ed.speedProfile)?.label ?? ed.speedProfile} sub={`~${ed.messagesPerMinute} mensagens/min`} step={3} onEditStep={onEditStep} />
        <Row icon={CalendarDays} label="Agendamento" value={schedule ? `${schedule.when} (${ed.scheduleTimezone})` : 'Imediato ao lançar'} sub={[schedule?.relative, scheduleWindow, scheduleDays, scheduleDnd].filter(Boolean).join(' · ')} step={3} onEditStep={onEditStep} />
        <Row icon={Smartphone} label="Conexão WhatsApp" value={connection ? `${connection.name} (${connection.phone_number || 'sem número'})` : 'Nenhuma conexão'} sub={connection ? 'Conectada e pronta' : 'Selecione uma conexão ativa'} ok={waOk} step={1} onEditStep={onEditStep} />
        <Row icon={ShieldCheck} label="Conformidade" value="LGPD e políticas do WhatsApp" sub={complianceSub} ok={complianceOk} step={3} onEditStep={onEditStep} />
      </Section>

      <Section icon={Smartphone} color="green" title="Prévia no WhatsApp" subtitle="Veja como sua mensagem será exibida para o contato.">
        <WhatsAppBubble text={personalizePreview(ed.messageTemplate, sample, sampleCustomValues)} mediaUrl={ed.hasMedia ? ed.mediaUrl : null} mediaType={ed.hasMedia ? ed.mediaType : null} senderName={connection?.name ?? 'ZAPP'} interactive={templateInteractive} />
        {/* E47 — o envio de teste da campanha só existia na edge (`talkx-send`,
            action `test`): o operador lançava sem ver a mensagem real chegar no
            WhatsApp. O card usa a conexão e a mídia escolhidas nesta campanha. */}
        <div className="mt-4">
          <TalkXTestSendCard
            connectionId={ed.connectionId ?? null}
            message={ed.messageTemplate}
            mediaUrl={ed.hasMedia ? ed.mediaUrl : null}
            mediaType={ed.hasMedia ? ed.mediaType : null}
            sendTest={ed.sendTest}
          />
        </div>
      </Section>

      <div className="space-y-4 min-w-0">
        <RailCard icon={Users} title="Resumo operacional">
          <MetaRow icon={Users} label="Público total" value={<span><b className="text-[15px]">{numbers.eligibleText}</b> <span className="text-foreground-secondary font-normal">contatos elegíveis</span></span>} />
          <MetaRow icon={Clock} label="Tempo estimado de entrega" value={<span><b className="text-[15px]">{numbers.duration ?? '—'}</b> <span className="text-foreground-secondary font-normal">a ~{ed.messagesPerMinute} msg/min</span></span>} />
          <MetaRow icon={Ban} label="Suprimidos" value={<span><b className="text-[15px]">{numbers.suppressedText}</b> <span className="text-foreground-secondary font-normal">{numbers.suppressedPct}</span></span>} />
          <ForecastRow icon={MessageSquare} label="Taxa de resposta projetada" />
          <ForecastRow icon={ShieldAlert} label="Risco de opt-out" />
        </RailCard>

        {/* T09 — 2 recomendações REAIS do motor (`useTalkXInsights`, o mesmo das
            telas Resumo/Análise): horário ideal + template campeão, com o selo
            honesto "Heurístico" do `InsightCard`. Sem dado no motor não há card
            (o 3º — reativação/opt-out — fica de fora, como manda o cartão). */}
        {(timingInsight || templateInsight) && (
          <RailCard icon={MessageSquare} title="Recomendações" subtitle="Sinais do histórico da conta.">
            <div className="space-y-2">
              {timingInsight && <InsightCard key={timingInsight.id} {...timingInsight} />}
              {templateInsight && <InsightCard key={templateInsight.id} {...templateInsight} />}
            </div>
          </RailCard>
        )}

        <RailCard icon={ShieldAlert} color="amber" title="Confirmações obrigatórias" subtitle="Marque para habilitar o lançamento.">
          {[
            { k: 'consent', v: ed.confirmConsent, set: ed.setConfirmConsent, l: 'Confirmo que possuo o consentimento dos contatos.' },
            { k: 'content', v: ed.confirmContent, set: ed.setConfirmContent, l: 'Revisei e estou de acordo com o conteúdo da mensagem.' },
            { k: 'supp', v: ed.confirmSuppression, set: ed.setConfirmSuppression, l: 'A lista de supressão foi aplicada corretamente.' },
          ].map((c) => (
            <label key={c.k} className="flex items-start gap-2.5 cursor-pointer">
              <Checkbox checked={c.v} onCheckedChange={(x) => c.set(!!x)} className="mt-0.5" />
              <span className="text-xs text-foreground leading-snug">{c.l}</span>
            </label>
          ))}
        </RailCard>

        {(serverBlockers.length > 0 || serverWarnings.length > 0) && (
          <RailCard icon={ShieldAlert} color={serverBlockers.length > 0 ? 'red' : 'amber'} title="Conferência do servidor" subtitle="Checagens feitas sobre o rascunho gravado.">
            <div className="space-y-2">
              {[...serverBlockers, ...serverWarnings].map((check: TalkXLaunchCheck) => (
                <div key={check.code} className="flex items-start gap-2.5">
                  <span className={cn('mt-1 w-2 h-2 rounded-full shrink-0', check.severity === 'block' ? 'bg-dash-red' : 'bg-dash-amber')} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground">{check.severity === 'block' ? 'Bloqueio' : 'Aviso'}</p>
                    <p className="text-xs text-foreground-secondary leading-snug">{check.message || check.code}</p>
                  </div>
                </div>
              ))}
            </div>
          </RailCard>
        )}

        <div className={cn('rounded-2xl border p-4 flex items-start gap-3', allGood && serverBlockers.length === 0 ? 'border-dash-green/40 bg-dash-green/10' : 'border-dash-amber/40 bg-dash-amber/10')}>
          <div className={cn('w-9 h-9 rounded-full flex items-center justify-center shrink-0', allGood && serverBlockers.length === 0 ? 'bg-dash-green text-white' : 'bg-dash-amber text-black')}>{allGood && serverBlockers.length === 0 ? <Check className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}</div>
          <div>
            <p className="text-sm font-bold text-foreground">{allGood && serverBlockers.length === 0 ? 'Tudo pronto para lançar!' : 'Pendências antes de lançar'}</p>
            <p className="text-xs text-foreground-secondary">{serverBlockers.length > 0 ? serverBlockers[0].message || 'O servidor encontrou um bloqueio para o lançamento.' : allGood ? 'Sua campanha está configurada e em conformidade com as políticas do WhatsApp.' : !waOk ? 'Selecione uma conexão WhatsApp ativa.' : !audienceOk ? 'Nenhum contato elegível no público.' : 'Escreva a mensagem da campanha.'}</p>
          </div>
        </div>

        <PrimaryButton size="lg" icon={Rocket} className="w-full justify-center h-12 text-base" disabled={!launchAllowed} onClick={requestLaunch}>
          {ed.isScheduled && ed.scheduledAt ? 'Agendar campanha' : 'Lançar campanha'}
        </PrimaryButton>
      </div>

      {/* X051 — confirmação única do ciclo de vida (alertdialog do kit). */}
      <TalkXLifecycleDialog controller={lifecycle} />
    </div>
  );
}
