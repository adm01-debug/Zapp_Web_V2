import { describe, it, expect } from 'vitest';
import {
  ajustarParaJanela, diasUteisEntre, ehDiaUtil, feriadosDoLocal, instanteNoFuso, proximoDiaUtil,
  somarDiasUteis, somarHorasUteis, subtrairDiasUteis, ultimoDiaUtilAte,
} from '../horasUteis';

// Cálculo único de dias e horas úteis (decisão do dono, 14/12/2026). Os mesmos
// casos rodam em Deno (edge/_shared/promo-tarefas/horasUteis.test.ts) e no
// Postgres (edge/testes/diasUteis.test.ts).
//
// Calendário usado: 04/12/2026 é sexta; 25/12/2026 (Natal) é sexta; 31/12/2025 é
// quarta, 01/01/2026 quinta e 02/01/2026 sexta.
const NATAL_E_SEGUNDA = ['2026-12-25', '2026-12-28'];
const utc = (d: Date) => d.toISOString();
const em = (iso: string) => new Date(iso).toISOString();

describe('somarDiasUteis / subtrairDiasUteis', () => {
  it('fim de semana não conta: sexta + 1 = segunda; sábado + 1 = segunda', () => {
    expect(somarDiasUteis('2026-12-04', 1)).toBe('2026-12-07');
    expect(somarDiasUteis('2026-12-05', 1)).toBe('2026-12-07');
    expect(subtrairDiasUteis('2026-12-07', 1)).toBe('2026-12-04');
    expect(subtrairDiasUteis('2026-12-06', 1)).toBe('2026-12-04');
  });
  it('feriado no meio da semana é pulado', () => {
    expect(somarDiasUteis('2026-12-07', 3, ['2026-12-09'])).toBe('2026-12-11');
    expect(subtrairDiasUteis('2026-12-11', 3, [{ data: '2026-12-09' }])).toBe('2026-12-07');
  });
  it('feriado na sexta + na segunda: quinta + 1 = terça', () => {
    expect(somarDiasUteis('2026-12-24', 1, NATAL_E_SEGUNDA)).toBe('2026-12-29');
    expect(subtrairDiasUteis('2026-12-29', 1, NATAL_E_SEGUNDA)).toBe('2026-12-24');
  });
  it('virada de ano: 31/12 + 1 = 02/01 com 01/01 feriado', () => {
    expect(somarDiasUteis('2025-12-31', 1, ['2026-01-01'])).toBe('2026-01-02');
    expect(subtrairDiasUteis('2026-01-02', 1, ['2026-01-01'])).toBe('2025-12-31');
  });
  it('n = 0 devolve o próprio dia, mesmo sábado ou feriado', () => {
    expect(somarDiasUteis('2026-12-05', 0)).toBe('2026-12-05');
    expect(subtrairDiasUteis('2026-12-25', 0, NATAL_E_SEGUNDA)).toBe('2026-12-25');
  });
  it('lista de feriados vazia (ou ausente): só o fim de semana não é útil', () => {
    expect(somarDiasUteis('2026-12-24', 1, [])).toBe('2026-12-25');
    expect(somarDiasUteis('2026-12-24', 2)).toBe('2026-12-28');
  });
  it('"2 dias úteis antes do vencimento" (vence na terça → sexta)', () => {
    expect(subtrairDiasUteis('2026-12-08', 2)).toBe('2026-12-04');
  });
  it('recusa n negativo, quebrado ou gigante e dia mal escrito', () => {
    expect(() => somarDiasUteis('2026-12-04', -1)).toThrow(RangeError);
    expect(() => somarDiasUteis('2026-12-04', 1.5)).toThrow(RangeError);
    expect(() => subtrairDiasUteis('2026-12-04', 3701)).toThrow(RangeError);
    expect(() => somarDiasUteis('04/12/2026', 1)).toThrow(RangeError);
  });
});

describe('diasUteisEntre', () => {
  it('conta depois de `a` até `b`, inclusive; negativo de trás para a frente', () => {
    expect(diasUteisEntre('2026-12-04', '2026-12-11')).toBe(5);
    expect(diasUteisEntre('2026-12-04', '2026-12-11', ['2026-12-09'])).toBe(4);
    expect(diasUteisEntre('2026-12-11', '2026-12-04')).toBe(-5);
    expect(diasUteisEntre('2026-12-04', '2026-12-04')).toBe(0);
    expect(diasUteisEntre('2026-12-04', '2026-12-06')).toBe(0);
    expect(diasUteisEntre('2026-12-06', '2026-12-05')).toBe(0);
    expect(diasUteisEntre('2025-12-31', '2026-01-02', ['2026-01-01'])).toBe(1);
  });
  it('é o inverso da soma', () => {
    for (const n of [0, 1, 2, 5, 23, 260]) {
      expect(diasUteisEntre('2026-12-04', somarDiasUteis('2026-12-04', n, NATAL_E_SEGUNDA), NATAL_E_SEGUNDA)).toBe(n);
      expect(diasUteisEntre('2026-12-04', subtrairDiasUteis('2026-12-04', n, NATAL_E_SEGUNDA), NATAL_E_SEGUNDA)).toBe(0 - n);
    }
  });
});

describe('ultimoDiaUtilAte / proximoDiaUtil', () => {
  it('dia útil devolve ele mesmo', () => {
    expect(ultimoDiaUtilAte('2026-12-04')).toBe('2026-12-04');
    expect(proximoDiaUtil('2026-12-04')).toBe('2026-12-04');
  });
  it('domingo volta para sexta e avança para segunda', () => {
    expect(ultimoDiaUtilAte('2026-12-06')).toBe('2026-12-04');
    expect(proximoDiaUtil('2026-12-06')).toBe('2026-12-07');
  });
  it('feriado na sexta + na segunda', () => {
    expect(ultimoDiaUtilAte('2026-12-28', NATAL_E_SEGUNDA)).toBe('2026-12-24');
    expect(proximoDiaUtil('2026-12-25', NATAL_E_SEGUNDA)).toBe('2026-12-29');
  });
  it('virada de ano', () => {
    expect(ultimoDiaUtilAte('2026-01-01', ['2026-01-01'])).toBe('2025-12-31');
    expect(proximoDiaUtil('2026-01-01', ['2026-01-01'])).toBe('2026-01-02');
  });
});

describe('somarHorasUteis (regra do dono)', () => {
  it('4 h úteis a partir de sexta 16:30 = segunda 10:30', () => {
    expect(utc(somarHorasUteis('2026-12-04T16:30:00-03:00', 4))).toBe(em('2026-12-07T10:30:00-03:00'));
  });
  it('a partir de 20:00 conta do início do próximo dia útil', () => {
    expect(utc(somarHorasUteis('2026-12-07T20:00:00-03:00', 4))).toBe(em('2026-12-08T12:00:00-03:00'));
    expect(utc(somarHorasUteis('2026-12-04T20:00:00-03:00', 4))).toBe(em('2026-12-07T12:00:00-03:00'));
  });
  it('atravessa noite, feriado, fim de semana e feriado de novo', () => {
    const r = somarHorasUteis('2026-12-24T17:00:00-03:00', 3, { feriados: NATAL_E_SEGUNDA });
    expect(utc(r)).toBe(em('2026-12-29T10:00:00-03:00'));
  });
  it('lista de feriados vazia: o Natal conta como dia comum', () => {
    const r = somarHorasUteis('2026-12-24T17:00:00-03:00', 3, { feriados: [] });
    expect(utc(r)).toBe(em('2026-12-25T10:00:00-03:00'));
  });
  it('a janela vale no fuso passado (Manaus −1 h, Rio Branco −2 h)', () => {
    const manaus = { inicio: '08:00', fim: '18:00', fuso: 'America/Manaus' };
    const acre = { inicio: '08:00', fim: '18:00', fuso: 'America/Rio_Branco' };
    expect(utc(somarHorasUteis('2026-12-04T16:30:00-04:00', 4, { expediente: manaus }))).toBe(em('2026-12-07T10:30:00-04:00'));
    expect(utc(somarHorasUteis('2026-12-04T16:30:00-05:00', 4, { expediente: acre }))).toBe(em('2026-12-07T10:30:00-05:00'));
    // O mesmo instante, lido em São Paulo, já são 17:30: sobra meia hora na sexta.
    expect(utc(somarHorasUteis('2026-12-04T16:30:00-04:00', 4))).toBe(em('2026-12-07T11:30:00-03:00'));
  });
  it('horário de verão no meio do caminho não muda a hora local (São Paulo, nov/2018)', () => {
    // Sexta 02/11/2018 17:00 (−03:00) + 2 h → segunda 05/11 09:00, já em −02:00.
    expect(utc(somarHorasUteis('2018-11-02T17:00:00-03:00', 2))).toBe('2018-11-05T11:00:00.000Z');
  });
});

describe('ajustarParaJanela', () => {
  it('dentro do expediente de dia útil fica como está', () => {
    expect(utc(ajustarParaJanela('2026-12-04T08:00:00-03:00'))).toBe(em('2026-12-04T08:00:00-03:00'));
    expect(utc(ajustarParaJanela('2026-12-04T17:59:00-03:00'))).toBe(em('2026-12-04T17:59:00-03:00'));
  });
  it('antes da abertura vai para a abertura do mesmo dia', () => {
    expect(utc(ajustarParaJanela('2026-12-04T06:10:00-03:00'))).toBe(em('2026-12-04T08:00:00-03:00'));
  });
  it('no fechamento, à noite e no fim de semana vai para a próxima abertura', () => {
    expect(utc(ajustarParaJanela('2026-12-04T18:00:00-03:00'))).toBe(em('2026-12-07T08:00:00-03:00'));
    expect(utc(ajustarParaJanela('2026-12-07T20:00:00-03:00'))).toBe(em('2026-12-08T08:00:00-03:00'));
    expect(utc(ajustarParaJanela('2026-12-05T11:00:00-03:00'))).toBe(em('2026-12-07T08:00:00-03:00'));
  });
  it('feriado (mesmo em horário de expediente) vai para o próximo dia útil', () => {
    const r = ajustarParaJanela('2026-12-25T10:00:00-03:00', { feriados: NATAL_E_SEGUNDA });
    expect(utc(r)).toBe(em('2026-12-29T08:00:00-03:00'));
  });
  it('janela e fuso próprios', () => {
    const exp = { inicio: '09:00', fim: '12:00', fuso: 'America/Manaus' };
    expect(utc(ajustarParaJanela('2026-12-04T12:30:00-04:00', { expediente: exp }))).toBe(em('2026-12-07T09:00:00-04:00'));
    expect(() => ajustarParaJanela('2026-12-04T12:30:00-04:00', { expediente: { ...exp, fim: '09:00' } })).toThrow(RangeError);
  });
  it('abertura numa hora que não existe (entrada do horário de verão) vira um instante real', () => {
    // Teerã, terça 22/03/2022: 00:00 pulou para 01:00. Janela 00:00–06:00.
    const exp = { inicio: '00:00', fim: '06:00', fuso: 'Asia/Tehran' };
    const r = ajustarParaJanela('2022-03-21T12:00:00Z', { expediente: exp });
    expect(utc(r)).toBe('2022-03-21T20:30:00.000Z');
  });
});

describe('hora inexistente no Brasil (o código não depende de o país não ter horário de verão)', () => {
  it('00:30 de 04/11/2018 não existiu em São Paulo: vale o deslocamento de antes do salto', () => {
    expect(utc(instanteNoFuso('2018-11-04', 30 * 60_000))).toBe('2018-11-04T03:30:00.000Z');
    expect(utc(instanteNoFuso('2018-11-04', 90 * 60_000))).toBe('2018-11-04T03:30:00.000Z');
    expect(utc(instanteNoFuso('2018-11-03', 23 * 3_600_000))).toBe('2018-11-04T02:00:00.000Z');
  });
});

describe('feriadosDoLocal', () => {
  const lista = [
    '2026-12-25',
    { data: '2026-09-07', origem: 'nacional' },
    { data: '2026-10-24', origem: 'municipal', uf: 'GO', cidade: 'Goiânia' },
    { data: '2026-07-09', origem: 'estadual', uf: 'SP' },
    { data: '2026-01-25', origem: 'municipal', uf: 'SP', cidade: 'São Paulo' },
  ];
  const dias = (l: ReturnType<typeof feriadosDoLocal>) => l.map((f) => (typeof f === 'string' ? f : f.data));

  it('sem local devolve a lista inteira (calendário da empresa)', () => {
    expect(feriadosDoLocal(lista)).toHaveLength(5);
    expect(feriadosDoLocal(undefined)).toEqual([]);
  });
  it('com local ficam os nacionais e os do estado/cidade', () => {
    expect(dias(feriadosDoLocal(lista, { uf: 'go', cidade: 'goiânia' }))).toEqual(['2026-12-25', '2026-09-07', '2026-10-24']);
    expect(dias(feriadosDoLocal(lista, { uf: 'SP', cidade: 'Campinas' }))).toEqual(['2026-12-25', '2026-09-07', '2026-07-09']);
    expect(dias(feriadosDoLocal(lista, { uf: 'SP', cidade: 'São Paulo' }))).toEqual(['2026-12-25', '2026-09-07', '2026-07-09', '2026-01-25']);
  });
  it('o resultado entra direto nas contas', () => {
    // 09/07/2026 é quinta: feriado só em SP.
    expect(ehDiaUtil('2026-07-09', feriadosDoLocal(lista, { uf: 'SP' }))).toBe(false);
    expect(ehDiaUtil('2026-07-09', feriadosDoLocal(lista, { uf: 'GO', cidade: 'Goiânia' }))).toBe(true);
  });
});
