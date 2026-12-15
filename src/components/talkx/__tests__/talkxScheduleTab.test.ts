import { describe, expect, it } from 'vitest';
import {
  autoResumeLabel,
  buildScheduleRows,
  scheduleKindLabel,
  windowNowLabel,
  windowOpensAt,
  TALKX_SCHEDULE_DEFAULT_TZ,
  type TalkXScheduleCampaign,
} from '@/components/talkx/tracking/talkxScheduleTab';
import type { TalkXServerResumePrecheck } from '@/hooks/integrations/useTalkXServerResumePrecheck';

const BASE: TalkXScheduleCampaign = {
  scheduled_at: null,
  send_window_start: null,
  send_window_end: null,
  send_weekdays: null,
  schedule_timezone: null,
  business_hours_only: false,
  recurrence_frequency: null,
  recurrence_weekdays: null,
  recurrence_end_at: null,
};

function precheck(patch: Partial<TalkXServerResumePrecheck> = {}): TalkXServerResumePrecheck {
  return {
    canResume: true,
    blockers: [],
    connectionStatus: 'connected',
    windowOpen: null,
    suppressedPendingRecipients: 0,
    ...patch,
  };
}

describe('aba Agendamentos da Tela 13 (X157)', () => {
  it('sem recorrência a campanha é envio único', () => {
    expect(scheduleKindLabel(BASE)).toBe('Envio único');
  });

  it('recorrência semanal mostra a frequência e os dias', () => {
    expect(scheduleKindLabel({
      ...BASE,
      recurrence_frequency: 'weekly',
      recurrence_weekdays: [1, 3],
    })).toBe('Recorrente · Semanal (Seg, Qua)');
  });

  it('recorrência diária não repete a lista de dias da semana', () => {
    expect(scheduleKindLabel({ ...BASE, recurrence_frequency: 'daily', recurrence_weekdays: [1, 2] }))
      .toBe('Recorrente · Diária');
  });

  it('janela aberta agora', () => {
    expect(windowNowLabel(BASE, precheck({ windowOpen: true }))).toBe('Aberta agora');
  });

  it('janela fechada informa o horário em que abre', () => {
    const campaign = { ...BASE, send_window_start: '08:00:00', send_window_end: '18:00:00' };
    expect(windowNowLabel(campaign, precheck({ windowOpen: false }))).toBe('Fechada agora · abre às 08:00');
    expect(windowOpensAt(campaign)).toBe('08:00');
  });

  it('sem pré-checagem do servidor não há linha de janela nem de retomada (A9)', () => {
    expect(windowNowLabel(BASE, null)).toBeNull();
    expect(autoResumeLabel(BASE, null)).toBeNull();
    expect(windowNowLabel(BASE, precheck({ windowOpen: null }))).toBeNull();
  });

  it('fora da janela a retomada automática é prevista para a abertura', () => {
    const campaign = { ...BASE, send_window_start: '08:00:00', send_window_end: '18:00:00' };
    expect(autoResumeLabel(campaign, precheck({ windowOpen: false }))).toBe('Sim — quando a janela abrir (08:00)');
  });

  it('dentro da janela a campanha pausada aguarda o operador', () => {
    expect(autoResumeLabel(BASE, precheck({ windowOpen: true }))).toBe('Não — a campanha aguarda retomada manual');
  });

  it('linhas na ordem de leitura, com fuso padrão e datas já formatadas', () => {
    const rows = buildScheduleRows(
      { ...BASE, send_window_start: '08:00:00', send_window_end: '18:00:00', send_weekdays: [1, 2, 3, 4, 5] },
      precheck({ windowOpen: false }),
      { scheduledAt: '09/12/2026 10:00', recurrenceEndAt: null },
    );
    expect(rows.map((row) => row.label)).toEqual([
      'Tipo de agendamento',
      'Agendada para',
      'Janela de envio',
      'Dias de envio',
      'Fuso horário',
      'Janela agora',
      'Retomada automática',
    ]);
    expect(rows.find((row) => row.label === 'Tipo de agendamento')?.value).toBe('Envio único');
    expect(rows.find((row) => row.label === 'Janela de envio')?.value).toBe('08:00 - 18:00');
    expect(rows.find((row) => row.label === 'Dias de envio')?.value).toBe('Dias úteis (seg a sex)');
    expect(rows.find((row) => row.label === 'Fuso horário')?.value).toBe(`${TALKX_SCHEDULE_DEFAULT_TZ} (padrão)`);
  });

  it('campanha sem janela diz que não restringe horário', () => {
    const rows = buildScheduleRows(BASE, null);
    expect(rows.find((row) => row.label === 'Janela de envio')?.value).toBe('Sem restrição de horário');
    expect(rows.find((row) => row.label === 'Dias de envio')?.value).toBe('Todos os dias');
  });

  it('fim da recorrência só aparece quando há data e recorrência', () => {
    const comFim = buildScheduleRows(
      { ...BASE, recurrence_frequency: 'daily', recurrence_end_at: '2027-01-01T00:00:00Z' },
      null,
      { recurrenceEndAt: '01/01/2027 00:00' },
    );
    expect(comFim.some((row) => row.label === 'Fim da recorrência')).toBe(true);
    const semFim = buildScheduleRows(BASE, null, { recurrenceEndAt: '01/01/2027 00:00' });
    expect(semFim.some((row) => row.label === 'Fim da recorrência')).toBe(false);
  });
});
