import { describe, it, expect, vi, afterAll } from 'vitest';

/**
 * DASH-076 — observado × estimado. Processo em UTC de propósito: as horas e os dias têm de sair
 * do fuso de São Paulo (o mesmo dos buckets da RPC), não do fuso do dispositivo.
 */
const TZ_ORIGINAL = process.env.TZ;
process.env.TZ = 'UTC';
afterAll(() => {
  if (TZ_ORIGINAL === undefined) delete process.env.TZ;
  else process.env.TZ = TZ_ORIGINAL;
});

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import { buildDemandSeries } from '@/hooks/business/useDemandPrediction';
import type { HourlyBucket } from '@/hooks/dashboard/useTodayHourlyVolume';

/** Base de 7 dias anteriores a `hoje` com contagens 1..7 em cada hora pedida (média 4, mín 1, máx 7). */
function base(hoje: string, horas: number[]): HourlyBucket[] {
  const [a, m, d] = hoje.split('-').map(Number);
  const out: HourlyBucket[] = [];
  for (let k = 1; k <= 7; k++) {
    const dia = new Date(Date.UTC(a, m - 1, d - k)).toISOString().slice(0, 10);
    for (const hour of horas) out.push({ day: dia, hour, message_count: k });
  }
  return out;
}

describe('buildDemandSeries', () => {
  // 2026-03-10T17:30Z = 14:30 em São Paulo: horas 10..14 observadas, 15..18 estimadas.
  const agora = new Date('2026-03-10T17:30:00Z');
  const horas = [10, 11, 12, 13, 14, 15, 16, 17, 18];
  const hoje: HourlyBucket[] = [
    { day: '2026-03-10', hour: 10, message_count: 4 },
    { day: '2026-03-10', hour: 11, message_count: 6 },
    { day: '2026-03-10', hour: 13, message_count: 2 },
    { day: '2026-03-10', hour: 14, message_count: 50 }, // hora corrente, parcial
  ];

  it('observado é o volume de hoje (não a média) e o estimado é a média dos 7 dias na mesma hora', () => {
    const { data } = buildDemandSeries([...base('2026-03-10', horas), ...hoje], agora);
    expect(data).toHaveLength(9);
    expect(data.map((p) => p.time)).toEqual(['10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00']);
    expect(data[1]).toMatchObject({ actual: 6, predicted: 4, isPrediction: false });
    expect(data[2].actual).toBe(0);
    expect(data[4].actual).toBe(50);
    expect(data[5]).toMatchObject({ predicted: 4, isPrediction: true });
    expect(data[5].actual).toBeUndefined();
  });

  it('a faixa é o mínimo e o máximo empíricos dos 7 dias, não ±20%', () => {
    const { data } = buildDemandSeries([...base('2026-03-10', horas), ...hoje], agora);
    for (const p of data) {
      expect(p.lower).toBe(1);
      expect(p.upper).toBe(7);
    }
  });

  it('backtest usa só as horas completas: MAE conhecido, hora com observado 0 fora do MAPE', () => {
    const { backtest } = buildDemandSeries([...base('2026-03-10', horas), ...hoje], agora);
    // Erros |4-4|, |4-6|, |4-0|, |4-2| → MAE 2. MAPE só de 10h, 11h e 13h: (0 + 33,3 + 100) / 3 ≈ 44%.
    // A hora corrente (50 parcial) ficaria com erro 46 se entrasse.
    expect(backtest).toEqual({ n: 4, mae: 2, mape: 44 });
  });

  it('sem nenhuma mensagem observada o MAPE é null (não 0% nem divisão por zero)', () => {
    const { backtest } = buildDemandSeries(base('2026-03-10', horas), agora);
    expect(backtest.n).toBe(4);
    expect(backtest.mae).toBe(4);
    expect(backtest.mape).toBeNull();
  });

  it('janela cruzando a meia-noite usa as horas de ontem e a base até D-8', () => {
    // 2026-03-10T04:30Z = 01:30 em SP: a 1ª hora da janela é 21h do dia 09/03; a base dela vai até 02/03.
    const r = buildDemandSeries(
      [
        { day: '2026-03-02', hour: 21, message_count: 7 },
        { day: '2026-03-09', hour: 21, message_count: 3 },
      ],
      new Date('2026-03-10T04:30:00Z'),
    );
    expect(r.data[0]).toMatchObject({ time: '21:00', actual: 3, predicted: 1, lower: 0, upper: 7 });
    expect(r.data[4].time).toBe('01:00');
  });

  it('sem buckets: série com zeros e 4 pontos estimados (insights nunca dão -Infinity)', () => {
    const { data } = buildDemandSeries([], agora);
    expect(data.filter((p) => p.isPrediction)).toHaveLength(4);
    expect(data.every((p) => p.predicted === 0 && p.lower === 0 && p.upper === 0)).toBe(true);
  });
});
