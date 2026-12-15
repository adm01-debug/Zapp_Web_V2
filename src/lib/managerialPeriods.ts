import { APP_TIMEZONE, appDayStart } from '@/lib/localDay';

/**
 * IA-118 — contrato único dos recortes gerenciais usados pelo copiloto do supervisor.
 *
 * - `today`: dia de calendário corrente no fuso do app (America/Sao_Paulo), de 00:00 até agora.
 *   É o mesmo "hoje" do War Room (`warroom_agent_today`) e dos filtros por dia do painel.
 * - `last24h`: janela móvel das últimas 24 horas até agora (não depende de fuso).
 *
 * - `expediente`: a janela de atendimento VIGENTE, montada pela RPC
 *   `managerial_shift_window()` — ver `resolveShiftPeriod`.
 *
 * Decisão de negócio do "expediente" (IA-118): o horário é configurado por conexão
 * (`business_hours`), então a régua gerencial é a UNIÃO das janelas das conexões
 * conectadas do dia — abre na mais cedo, fecha na mais tarde. Sem nenhuma conexão com
 * horário aberto para o dia, não existe expediente: o recorte não é medido em vez de
 * inventar 09:00–18:00.
 */
export type ManagerialPeriod = 'today' | 'last24h' | 'expediente';

export interface ManagerialPeriodRange {
  since: Date;
  until: Date;
  label: string;
}

const DAY_MS = 86_400_000;

const formatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: APP_TIMEZONE,
  dateStyle: 'short',
  timeStyle: 'short',
});

const fmt = (d: Date) => formatter.format(d);

export function resolveManagerialPeriod(period: ManagerialPeriod, now: Date = new Date()): ManagerialPeriodRange {
  if (period === 'today') {
    const since = appDayStart(0, now);
    return { since, until: now, label: `Hoje (desde 00:00 de São Paulo, ${fmt(since)} a ${fmt(now)})` };
  }
  if (period === 'expediente') {
    // Sem a janela vinda do banco não há recorte de expediente — quem chama precisa
    // usar `resolveShiftPeriod(shift, now)`, que devolve `null` nesse caso.
    throw new Error('expediente requer a janela de managerial_shift_window(); use resolveShiftPeriod');
  }
  const since = new Date(now.getTime() - DAY_MS);
  return { since, until: now, label: `últimas 24h (${fmt(since)} a ${fmt(now)}, horário de São Paulo)` };
}

/**
 * IA-118 — janela de expediente vigente, como `managerial_shift_window()` devolve do
 * banco: abertura e fechamento já calculados em timestamptz (o banco resolve fuso,
 * dia da semana e janela que vira a noite).
 */
export interface ShiftWindow {
  opensAt: Date;
  closesAt: Date;
  isOpenNow: boolean;
}

/**
 * `null` quando não existe expediente configurado para hoje — o chamador declara
 * "não medido" e nunca inventa um horário comercial.
 *
 * `until` é o menor entre `now` e o fechamento: perguntar às 16h dentro de um
 * expediente que fecha às 18h mede das 08h às 16h; perguntar às 21h mede o
 * expediente inteiro (das 08h às 18h), não uma janela vazia.
 */
/**
 * IA-118 — lê a resposta de `managerial_shift_window()` (lista com 0 ou 1 linha).
 *
 * Lista vazia = não há expediente hoje (dia fechado): devolve `null`, que é o
 * "não medido" do recorte — nunca 09:00–18:00 inventado. Resposta fora do formato
 * ou com data inválida também vira `null`.
 */
export function parseShiftWindow(data: unknown): ShiftWindow | null {
  if (!Array.isArray(data) || data.length !== 1) return null;
  const row = data[0];
  if (!row || typeof row !== 'object') return null;
  const { opens_at: abre, closes_at: fecha, is_open_now: abertoAgora } = row as Record<string, unknown>;
  if (typeof abre !== 'string' || typeof fecha !== 'string') return null;
  const opensAt = new Date(abre);
  const closesAt = new Date(fecha);
  if (!Number.isFinite(opensAt.getTime()) || !Number.isFinite(closesAt.getTime())) return null;
  return { opensAt, closesAt, isOpenNow: abertoAgora === true };
}

export function resolveShiftPeriod(shift: ShiftWindow | null, now: Date = new Date()): ManagerialPeriodRange | null {
  if (!shift) return null;
  const { opensAt, closesAt } = shift;
  if (!Number.isFinite(opensAt.getTime()) || !Number.isFinite(closesAt.getTime())) return null;
  if (closesAt.getTime() <= opensAt.getTime()) return null;
  const until = now.getTime() < closesAt.getTime() ? now : closesAt;
  const label = shift.isOpenNow
    ? `expediente de hoje (${fmt(opensAt)} a ${fmt(closesAt)}, em andamento)`
    : `expediente de hoje (${fmt(opensAt)} a ${fmt(closesAt)}, já encerrado)`;
  return { since: opensAt, until, label };
}
