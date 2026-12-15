/**
 * Horas úteis (RB-002 · régua da Parte 5.11 do manual · DEC-02).
 *
 * Espelho em TypeScript de `calendario_somar_horas_uteis` e
 * `calendario_horas_uteis_entre` do DP V3 (migration 20261207120000, RB-005),
 * para a tela contar igual ao banco sem ir à rede a cada cartão.
 *
 * NÃO TEM FERIADO NO CÓDIGO: o DP V3 é a fonte única. Quem hospeda passa a lista
 * que a leitura assinada `calendario-api` (ação `feriados`) devolve — ela já traz
 * os nacionais de data fixa, os cadastrados da empresa e os globais. Sem lista,
 * só o fim de semana é dia sem expediente.
 *
 * Expediente padrão (o mesmo que o DP devolve em toda resposta): 08:00–18:00,
 * segunda a sexta, America/Sao_Paulo. Puro: sem React, sem banco, sem relógio
 * escondido (o "agora" sempre entra por parâmetro).
 */

/** Dia sem expediente: texto `AAAA-MM-DD` ou o objeto da lista do DP (`{ data }`). */
export type FeriadoEntrada = string | { data: string };

export interface Expediente {
  /** `HH:MM` */
  inicio: string;
  /** `HH:MM` */
  fim: string;
  fuso: string;
}

export const EXPEDIENTE_PADRAO: Expediente = { inicio: '08:00', fim: '18:00', fuso: 'America/Sao_Paulo' };

export interface OpcoesHorasUteis {
  feriados?: readonly FeriadoEntrada[];
  expediente?: Expediente;
}

const MS_HORA = 3_600_000;
const MS_DIA = 86_400_000;
/** Mesmos tetos da função SQL. */
export const MAX_HORAS_SOMA = 20_000;
const MAX_DIAS = 3700;

function minutosDe(hhmm: string): number {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new RangeError(`horário inválido: ${hhmm}`);
  return Number(m[1]) * 60 + Number(m[2]);
}

function janelaDoExpediente(e: Expediente): { ini: number; fim: number } {
  const ini = minutosDe(e.inicio) * 60_000;
  const fim = minutosDe(e.fim) * 60_000;
  if (ini >= fim) throw new RangeError(`expediente inválido: ${e.inicio} a ${e.fim}`);
  return { ini, fim };
}

/** Horas de um dia de expediente (ex.: 10 para 08:00–18:00). */
export function horasDoDiaUtil(expediente: Expediente = EXPEDIENTE_PADRAO): number {
  const { ini, fim } = janelaDoExpediente(expediente);
  return (fim - ini) / MS_HORA;
}

function conjuntoDeFeriados(feriados: readonly FeriadoEntrada[] | undefined): Set<string> {
  const s = new Set<string>();
  for (const f of feriados ?? []) {
    const d = typeof f === 'string' ? f : f.data;
    s.add(d.slice(0, 10));
  }
  return s;
}

// ---------------------------------------------------------------------------
// Fuso: trabalha-se em "relógio de parede" (ms desde 1970 como se o fuso fosse UTC)
// ---------------------------------------------------------------------------

const formatadores = new Map<string, Intl.DateTimeFormat>();
function formatador(fuso: string): Intl.DateTimeFormat {
  let f = formatadores.get(fuso);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: fuso, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    formatadores.set(fuso, f);
  }
  return f;
}

/** Relógio de parede do instante, no fuso, como ms "UTC". */
function paraParede(instante: Date, fuso: string): number {
  const p = Object.fromEntries(formatador(fuso).formatToParts(instante).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) + (instante.getTime() % 1000 + 1000) % 1000;
}

/** Inverso de `paraParede` (acerta o deslocamento em duas passadas, vale p/ horário de verão). */
function deParede(parede: number, fuso: string): Date {
  let t = parede - (paraParede(new Date(parede), fuso) - parede);
  t = parede - (paraParede(new Date(t), fuso) - t);
  return new Date(t);
}

function chaveDoDia(parede: number): string {
  return new Date(parede).toISOString().slice(0, 10);
}
function inicioDoDia(parede: number): number {
  return Math.floor(parede / MS_DIA) * MS_DIA;
}

/** Segunda a sexta e fora da lista de feriados. */
export function ehDiaUtil(dia: string, feriados?: readonly FeriadoEntrada[]): boolean {
  const semana = new Date(`${dia}T00:00:00Z`).getUTCDay();
  if (semana === 0 || semana === 6) return false;
  return !conjuntoDeFeriados(feriados).has(dia);
}

/** Chave `AAAA-MM-DD` do dia do instante no fuso do expediente. */
export function diaNoFuso(instante: Date | string, fuso: string = EXPEDIENTE_PADRAO.fuso): string {
  const d = typeof instante === 'string' ? new Date(instante) : instante;
  return chaveDoDia(paraParede(d, fuso));
}

function paraData(v: Date | string): Date {
  const d = typeof v === 'string' ? new Date(v) : v;
  if (Number.isNaN(d.getTime())) throw new RangeError('instante inválido');
  return d;
}

/**
 * Prazo = `inicio` + `horas` úteis. Prazo que cai no fim do expediente fica no
 * fim do expediente (igual ao SQL). Início fora do expediente começa a contar na
 * próxima abertura.
 */
export function somarHorasUteis(inicio: Date | string, horas: number, opcoes: OpcoesHorasUteis = {}): Date {
  const inicioData = paraData(inicio);
  if (!Number.isFinite(horas) || horas < 0 || horas > MAX_HORAS_SOMA) {
    throw new RangeError(`horas fora da faixa 0..${MAX_HORAS_SOMA}: ${horas}`);
  }
  const exp = opcoes.expediente ?? EXPEDIENTE_PADRAO;
  const { ini, fim } = janelaDoExpediente(exp);
  if (horas === 0) return inicioData;
  const feriados = conjuntoDeFeriados(opcoes.feriados);

  const local = paraParede(inicioData, exp.fuso);
  let dia = inicioDoDia(local);
  let hora = local - dia;
  let resta = horas * MS_HORA;

  for (let i = 0; i < MAX_DIAS; i++) {
    const chave = chaveDoDia(dia);
    const util = ehDiaUtil(chave) && !feriados.has(chave);
    if (hora < fim && util) {
      if (hora < ini) hora = ini;
      const livre = fim - hora;
      if (resta <= livre) return deParede(dia + hora + resta, exp.fuso);
      resta -= livre;
    }
    dia += MS_DIA;
    hora = ini;
  }
  throw new RangeError('prazo passa de 10 anos');
}

/**
 * Horas úteis entre dois instantes (negativo quando `fim` < `inicio`).
 * Arredonda em 4 casas, como o banco.
 */
export function horasUteisEntre(inicio: Date | string, fim: Date | string, opcoes: OpcoesHorasUteis = {}): number {
  const a = paraData(inicio);
  const b = paraData(fim);
  if (b.getTime() < a.getTime()) return -horasUteisEntre(b, a, opcoes);
  const exp = opcoes.expediente ?? EXPEDIENTE_PADRAO;
  const { ini, fim: fimExp } = janelaDoExpediente(exp);
  const feriados = conjuntoDeFeriados(opcoes.feriados);

  const la = paraParede(a, exp.fuso);
  const lb = paraParede(b, exp.fuso);
  if ((inicioDoDia(lb) - inicioDoDia(la)) / MS_DIA > MAX_DIAS) throw new RangeError('intervalo passa de 10 anos');

  let total = 0;
  for (let dia = inicioDoDia(la); dia <= inicioDoDia(lb); dia += MS_DIA) {
    const chave = chaveDoDia(dia);
    if (!ehDiaUtil(chave) || feriados.has(chave)) continue;
    const de = Math.max(la, dia + ini);
    const ate = Math.min(lb, dia + fimExp);
    if (ate > de) total += ate - de;
  }
  return Math.round((total / MS_HORA) * 10_000) / 10_000;
}

/** Próximo dia útil a partir de `dia` (inclusive). */
export function proximoDiaUtil(dia: string, feriados?: readonly FeriadoEntrada[]): string {
  const set = conjuntoDeFeriados(feriados);
  let t = new Date(`${dia}T00:00:00Z`).getTime();
  for (let i = 0; i < MAX_DIAS; i++, t += MS_DIA) {
    const chave = chaveDoDia(t);
    if (ehDiaUtil(chave) && !set.has(chave)) return chave;
  }
  throw new RangeError('sem dia útil em 10 anos');
}

/** Instante do relógio de parede (`AAAA-MM-DD` + ms do dia) no fuso. */
export function instanteNoFuso(dia: string, msDoDia: number, fuso: string = EXPEDIENTE_PADRAO.fuso): Date {
  return deParede(new Date(`${dia}T00:00:00Z`).getTime() + msDoDia, fuso);
}

/** ms desde a meia-noite do relógio de parede do instante, no fuso. */
export function msDoDiaNoFuso(instante: Date | string, fuso: string = EXPEDIENTE_PADRAO.fuso): number {
  const l = paraParede(paraData(instante), fuso);
  return l - inicioDoDia(l);
}
