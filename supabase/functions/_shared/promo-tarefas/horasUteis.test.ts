import { assertEquals, assertThrows } from 'jsr:@std/assert@1';
import {
  ajustarParaJanela, diasUteisEntre, ehDiaUtil, feriadosDoLocal, instanteNoFuso, proximoDiaUtil,
  somarDiasUteis, somarHorasUteis, subtrairDiasUteis, ultimoDiaUtilAte,
} from './horasUteis.ts';

// Cálculo único de dias e horas úteis (decisão do dono, 14/12/2026), na cópia das
// edges. Os mesmos casos rodam na tela (src/hooks/tasks/__tests__/diasUteis.test.ts)
// e no Postgres (edge/testes/diasUteis.test.ts).
//
//   deno test --node-modules-dir=none edge/_shared/promo-tarefas/horasUteis.test.ts
//
// Calendário usado: 04/12/2026 é sexta; 25/12/2026 (Natal) é sexta; 31/12/2025 é
// quarta, 01/01/2026 quinta e 02/01/2026 sexta.
const NATAL_E_SEGUNDA = ['2026-12-25', '2026-12-28'];
const utc = (d: Date) => d.toISOString();
const em = (iso: string) => new Date(iso).toISOString();

Deno.test('somarDiasUteis / subtrairDiasUteis: fim de semana não conta: sexta + 1 = segunda; sábado + 1 = segunda', () => {
  assertEquals(somarDiasUteis('2026-12-04', 1), '2026-12-07');
  assertEquals(somarDiasUteis('2026-12-05', 1), '2026-12-07');
  assertEquals(subtrairDiasUteis('2026-12-07', 1), '2026-12-04');
  assertEquals(subtrairDiasUteis('2026-12-06', 1), '2026-12-04');
});
Deno.test('somarDiasUteis / subtrairDiasUteis: feriado no meio da semana é pulado', () => {
  assertEquals(somarDiasUteis('2026-12-07', 3, ['2026-12-09']), '2026-12-11');
  assertEquals(subtrairDiasUteis('2026-12-11', 3, [{ data: '2026-12-09' }]), '2026-12-07');
});
Deno.test('somarDiasUteis / subtrairDiasUteis: feriado na sexta + na segunda: quinta + 1 = terça', () => {
  assertEquals(somarDiasUteis('2026-12-24', 1, NATAL_E_SEGUNDA), '2026-12-29');
  assertEquals(subtrairDiasUteis('2026-12-29', 1, NATAL_E_SEGUNDA), '2026-12-24');
});
Deno.test('somarDiasUteis / subtrairDiasUteis: virada de ano: 31/12 + 1 = 02/01 com 01/01 feriado', () => {
  assertEquals(somarDiasUteis('2025-12-31', 1, ['2026-01-01']), '2026-01-02');
  assertEquals(subtrairDiasUteis('2026-01-02', 1, ['2026-01-01']), '2025-12-31');
});
Deno.test('somarDiasUteis / subtrairDiasUteis: n = 0 devolve o próprio dia, mesmo sábado ou feriado', () => {
  assertEquals(somarDiasUteis('2026-12-05', 0), '2026-12-05');
  assertEquals(subtrairDiasUteis('2026-12-25', 0, NATAL_E_SEGUNDA), '2026-12-25');
});
Deno.test('somarDiasUteis / subtrairDiasUteis: lista de feriados vazia (ou ausente): só o fim de semana não é útil', () => {
  assertEquals(somarDiasUteis('2026-12-24', 1, []), '2026-12-25');
  assertEquals(somarDiasUteis('2026-12-24', 2), '2026-12-28');
});
Deno.test('somarDiasUteis / subtrairDiasUteis: "2 dias úteis antes do vencimento" (vence na terça → sexta)', () => {
  assertEquals(subtrairDiasUteis('2026-12-08', 2), '2026-12-04');
});
Deno.test('somarDiasUteis / subtrairDiasUteis: recusa n negativo, quebrado ou gigante e dia mal escrito', () => {
  assertThrows(() => somarDiasUteis('2026-12-04', -1), RangeError);
  assertThrows(() => somarDiasUteis('2026-12-04', 1.5), RangeError);
  assertThrows(() => subtrairDiasUteis('2026-12-04', 3701), RangeError);
  assertThrows(() => somarDiasUteis('04/12/2026', 1), RangeError);
});

Deno.test('diasUteisEntre: conta depois de `a` até `b`, inclusive; negativo de trás para a frente', () => {
  assertEquals(diasUteisEntre('2026-12-04', '2026-12-11'), 5);
  assertEquals(diasUteisEntre('2026-12-04', '2026-12-11', ['2026-12-09']), 4);
  assertEquals(diasUteisEntre('2026-12-11', '2026-12-04'), -5);
  assertEquals(diasUteisEntre('2026-12-04', '2026-12-04'), 0);
  assertEquals(diasUteisEntre('2026-12-04', '2026-12-06'), 0);
  assertEquals(diasUteisEntre('2026-12-06', '2026-12-05'), 0);
  assertEquals(diasUteisEntre('2025-12-31', '2026-01-02', ['2026-01-01']), 1);
});
Deno.test('diasUteisEntre: é o inverso da soma', () => {
  for (const n of [0, 1, 2, 5, 23, 260]) {
    assertEquals(diasUteisEntre('2026-12-04', somarDiasUteis('2026-12-04', n, NATAL_E_SEGUNDA), NATAL_E_SEGUNDA), n);
    assertEquals(diasUteisEntre('2026-12-04', subtrairDiasUteis('2026-12-04', n, NATAL_E_SEGUNDA), NATAL_E_SEGUNDA), 0 - n);
  }
});

Deno.test('ultimoDiaUtilAte / proximoDiaUtil: dia útil devolve ele mesmo', () => {
  assertEquals(ultimoDiaUtilAte('2026-12-04'), '2026-12-04');
  assertEquals(proximoDiaUtil('2026-12-04'), '2026-12-04');
});
Deno.test('ultimoDiaUtilAte / proximoDiaUtil: domingo volta para sexta e avança para segunda', () => {
  assertEquals(ultimoDiaUtilAte('2026-12-06'), '2026-12-04');
  assertEquals(proximoDiaUtil('2026-12-06'), '2026-12-07');
});
Deno.test('ultimoDiaUtilAte / proximoDiaUtil: feriado na sexta + na segunda', () => {
  assertEquals(ultimoDiaUtilAte('2026-12-28', NATAL_E_SEGUNDA), '2026-12-24');
  assertEquals(proximoDiaUtil('2026-12-25', NATAL_E_SEGUNDA), '2026-12-29');
});
Deno.test('ultimoDiaUtilAte / proximoDiaUtil: virada de ano', () => {
  assertEquals(ultimoDiaUtilAte('2026-01-01', ['2026-01-01']), '2025-12-31');
  assertEquals(proximoDiaUtil('2026-01-01', ['2026-01-01']), '2026-01-02');
});

Deno.test('somarHorasUteis (regra do dono): 4 h úteis a partir de sexta 16:30 = segunda 10:30', () => {
  assertEquals(utc(somarHorasUteis('2026-12-04T16:30:00-03:00', 4)), em('2026-12-07T10:30:00-03:00'));
});
Deno.test('somarHorasUteis (regra do dono): a partir de 20:00 conta do início do próximo dia útil', () => {
  assertEquals(utc(somarHorasUteis('2026-12-07T20:00:00-03:00', 4)), em('2026-12-08T12:00:00-03:00'));
  assertEquals(utc(somarHorasUteis('2026-12-04T20:00:00-03:00', 4)), em('2026-12-07T12:00:00-03:00'));
});
Deno.test('somarHorasUteis (regra do dono): atravessa noite, feriado, fim de semana e feriado de novo', () => {
  const r = somarHorasUteis('2026-12-24T17:00:00-03:00', 3, { feriados: NATAL_E_SEGUNDA });
  assertEquals(utc(r), em('2026-12-29T10:00:00-03:00'));
});
Deno.test('somarHorasUteis (regra do dono): lista de feriados vazia: o Natal conta como dia comum', () => {
  const r = somarHorasUteis('2026-12-24T17:00:00-03:00', 3, { feriados: [] });
  assertEquals(utc(r), em('2026-12-25T10:00:00-03:00'));
});
Deno.test('somarHorasUteis (regra do dono): a janela vale no fuso passado (Manaus −1 h, Rio Branco −2 h)', () => {
  const manaus = { inicio: '08:00', fim: '18:00', fuso: 'America/Manaus' };
  const acre = { inicio: '08:00', fim: '18:00', fuso: 'America/Rio_Branco' };
  assertEquals(utc(somarHorasUteis('2026-12-04T16:30:00-04:00', 4, { expediente: manaus })), em('2026-12-07T10:30:00-04:00'));
  assertEquals(utc(somarHorasUteis('2026-12-04T16:30:00-05:00', 4, { expediente: acre })), em('2026-12-07T10:30:00-05:00'));
  // O mesmo instante, lido em São Paulo, já são 17:30: sobra meia hora na sexta.
  assertEquals(utc(somarHorasUteis('2026-12-04T16:30:00-04:00', 4)), em('2026-12-07T11:30:00-03:00'));
});
Deno.test('somarHorasUteis (regra do dono): horário de verão no meio do caminho não muda a hora local (São Paulo, nov/2018)', () => {
  // Sexta 02/11/2018 17:00 (−03:00) + 2 h → segunda 05/11 09:00, já em −02:00.
  assertEquals(utc(somarHorasUteis('2018-11-02T17:00:00-03:00', 2)), '2018-11-05T11:00:00.000Z');
});

Deno.test('ajustarParaJanela: dentro do expediente de dia útil fica como está', () => {
  assertEquals(utc(ajustarParaJanela('2026-12-04T08:00:00-03:00')), em('2026-12-04T08:00:00-03:00'));
  assertEquals(utc(ajustarParaJanela('2026-12-04T17:59:00-03:00')), em('2026-12-04T17:59:00-03:00'));
});
Deno.test('ajustarParaJanela: antes da abertura vai para a abertura do mesmo dia', () => {
  assertEquals(utc(ajustarParaJanela('2026-12-04T06:10:00-03:00')), em('2026-12-04T08:00:00-03:00'));
});
Deno.test('ajustarParaJanela: no fechamento, à noite e no fim de semana vai para a próxima abertura', () => {
  assertEquals(utc(ajustarParaJanela('2026-12-04T18:00:00-03:00')), em('2026-12-07T08:00:00-03:00'));
  assertEquals(utc(ajustarParaJanela('2026-12-07T20:00:00-03:00')), em('2026-12-08T08:00:00-03:00'));
  assertEquals(utc(ajustarParaJanela('2026-12-05T11:00:00-03:00')), em('2026-12-07T08:00:00-03:00'));
});
Deno.test('ajustarParaJanela: feriado (mesmo em horário de expediente) vai para o próximo dia útil', () => {
  const r = ajustarParaJanela('2026-12-25T10:00:00-03:00', { feriados: NATAL_E_SEGUNDA });
  assertEquals(utc(r), em('2026-12-29T08:00:00-03:00'));
});
Deno.test('ajustarParaJanela: janela e fuso próprios', () => {
  const exp = { inicio: '09:00', fim: '12:00', fuso: 'America/Manaus' };
  assertEquals(utc(ajustarParaJanela('2026-12-04T12:30:00-04:00', { expediente: exp })), em('2026-12-07T09:00:00-04:00'));
  assertThrows(() => ajustarParaJanela('2026-12-04T12:30:00-04:00', { expediente: { ...exp, fim: '09:00' } }), RangeError);
});
Deno.test('ajustarParaJanela: abertura numa hora que não existe (entrada do horário de verão) vira um instante real', () => {
  // Teerã, terça 22/03/2022: 00:00 pulou para 01:00. Janela 00:00–06:00.
  const exp = { inicio: '00:00', fim: '06:00', fuso: 'Asia/Tehran' };
  const r = ajustarParaJanela('2022-03-21T12:00:00Z', { expediente: exp });
  assertEquals(utc(r), '2022-03-21T20:30:00.000Z');
});

Deno.test('hora inexistente no Brasil (o código não depende de o país não ter horário de verão): 00:30 de 04/11/2018 não existiu em São Paulo: vale o deslocamento de antes do salto', () => {
  assertEquals(utc(instanteNoFuso('2018-11-04', 30 * 60_000)), '2018-11-04T03:30:00.000Z');
  assertEquals(utc(instanteNoFuso('2018-11-04', 90 * 60_000)), '2018-11-04T03:30:00.000Z');
  assertEquals(utc(instanteNoFuso('2018-11-03', 23 * 3_600_000)), '2018-11-04T02:00:00.000Z');
});

const lista = [
  '2026-12-25',
  { data: '2026-09-07', origem: 'nacional' },
  { data: '2026-10-24', origem: 'municipal', uf: 'GO', cidade: 'Goiânia' },
  { data: '2026-07-09', origem: 'estadual', uf: 'SP' },
  { data: '2026-01-25', origem: 'municipal', uf: 'SP', cidade: 'São Paulo' },
];
const dias = (l: ReturnType<typeof feriadosDoLocal>) => l.map((f) => (typeof f === 'string' ? f : f.data));

Deno.test('feriadosDoLocal: sem local devolve a lista inteira (calendário da empresa)', () => {
  assertEquals(feriadosDoLocal(lista).length, 5);
  assertEquals(feriadosDoLocal(undefined), []);
});
Deno.test('feriadosDoLocal: com local ficam os nacionais e os do estado/cidade', () => {
  assertEquals(dias(feriadosDoLocal(lista, { uf: 'go', cidade: 'goiânia' })), ['2026-12-25', '2026-09-07', '2026-10-24']);
  assertEquals(dias(feriadosDoLocal(lista, { uf: 'SP', cidade: 'Campinas' })), ['2026-12-25', '2026-09-07', '2026-07-09']);
  assertEquals(dias(feriadosDoLocal(lista, { uf: 'SP', cidade: 'São Paulo' })), ['2026-12-25', '2026-09-07', '2026-07-09', '2026-01-25']);
});
Deno.test('feriadosDoLocal: o resultado entra direto nas contas', () => {
  // 09/07/2026 é quinta: feriado só em SP.
  assertEquals(ehDiaUtil('2026-07-09', feriadosDoLocal(lista, { uf: 'SP' })), false);
  assertEquals(ehDiaUtil('2026-07-09', feriadosDoLocal(lista, { uf: 'GO', cidade: 'Goiânia' })), true);
});
