/**
 * Dias úteis e horas úteis (RB-002 · régua da Parte 5.11 do manual · DEC-02).
 *
 * Espelho em TypeScript de `calendario_somar_horas_uteis` e
 * `calendario_horas_uteis_entre` do DP V3 (migration 20261207120000, RB-005),
 * para a tela contar igual ao banco sem ir à rede a cada cartão.
 *
 * CÁLCULO ÚNICO do ecossistema (decisão do dono, 14/12/2026): cadência de
 * orçamento, prazo de entrega e prazo de tarefa contam por aqui. Este arquivo
 * existe em DOIS lugares com o MESMO conteúdo, byte a byte — `src/hooks/tasks/`
 * (tela) e `edge/_shared/promo-tarefas/` (edge/Deno) — e
 * `scripts/horas-uteis-espelho.test.mjs` reprova se um mudar sem o outro. No
 * banco, a mesma régua está em `sql/promo_tarefas_modelo.sql` (seção 0.2). Como
 * consumir: `docs/dias-uteis.md`.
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

/**
 * Dia sem expediente: texto `AAAA-MM-DD` ou o objeto da lista do DP (`{ data }`).
 * `origem`, `uf` e `cidade` são os do evento `calendario.feriado.criado` e só
 * importam para `feriadosDoLocal`; as contas olham só a `data`.
 */
export type FeriadoEntrada =
  | string
  | { data: string; origem?: string | null; uf?: string | null; cidade?: string | null };

/** Local de quem recebe o prazo (cliente, filial): filtra estadual e municipal. */
export interface LocalDoFeriado {
  uf?: string | null;
  cidade?: string | null;
}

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

/**
 * Inverso de `paraParede` (acerta o deslocamento em duas passadas, vale p/ horário de verão).
 * Hora que não existe (o relógio pulou na entrada do horário de verão): a segunda
 * passada não fecha; vale o deslocamento de antes do salto, como o Postgres faz em
 * `timestamp at time zone` — o resultado é sempre um instante real.
 */
function deParede(parede: number, fuso: string): Date {
  const t1 = parede - (paraParede(new Date(parede), fuso) - parede);
  const t2 = parede - (paraParede(new Date(t1), fuso) - t1);
  return new Date(paraParede(new Date(t2), fuso) === parede ? t2 : Math.max(t1, t2));
}

const igual = (a: string | null | undefined, b: string | null | undefined) =>
  (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();

/**
 * Feriados que valem num local: os nacionais (ou sem `uf`/`cidade`) e os do
 * estado/cidade informados. Sem `local` devolve a lista inteira — é o
 * calendário da empresa, como o DP entrega. O nome da cidade é comparado como
 * o DP escreve (sem diferença de maiúscula; acento conta).
 */
export function feriadosDoLocal(feriados: readonly FeriadoEntrada[] | undefined, local?: LocalDoFeriado | null): FeriadoEntrada[] {
  const lista = [...(feriados ?? [])];
  if (!local || !(local.uf ?? '').trim()) return lista;
  return lista.filter((f) => {
    if (typeof f === 'string' || f.origem === 'nacional') return true;
    const uf = (f.uf ?? '').trim();
    const cidade = (f.cidade ?? '').trim();
    if (!uf && !cidade) return true;
    return (!uf || igual(uf, local.uf)) && (!cidade || igual(cidade, local.cidade));
  });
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

function msDoDia(dia: string): number {
  const t = /^\d{4}-\d{2}-\d{2}$/.test(dia) ? new Date(`${dia}T00:00:00Z`).getTime() : Number.NaN;
  if (Number.isNaN(t)) throw new RangeError(`dia inválido (esperado AAAA-MM-DD): ${dia}`);
  return t;
}

/** Último dia útil menor ou igual a `dia` (ex.: "último dia útil dentro da validade"). */
export function ultimoDiaUtilAte(dia: string, feriados?: readonly FeriadoEntrada[]): string {
  const set = conjuntoDeFeriados(feriados);
  let t = msDoDia(dia);
  for (let i = 0; i < MAX_DIAS; i++, t -= MS_DIA) {
    const chave = chaveDoDia(t);
    if (ehDiaUtil(chave) && !set.has(chave)) return chave;
  }
  throw new RangeError('sem dia útil em 10 anos');
}

function andarDiasUteis(dia: string, n: number, sentido: 1 | -1, feriados?: readonly FeriadoEntrada[]): string {
  if (!Number.isInteger(n) || n < 0 || n > MAX_DIAS) throw new RangeError(`dias úteis fora da faixa 0..${MAX_DIAS}: ${n}`);
  const set = conjuntoDeFeriados(feriados);
  let t = msDoDia(dia);
  let falta = n;
  for (let i = 0; falta > 0; i++) {
    if (i >= MAX_DIAS * 3) throw new RangeError('sem dia útil em 30 anos');
    t += sentido * MS_DIA;
    const chave = chaveDoDia(t);
    if (ehDiaUtil(chave) && !set.has(chave)) falta--;
  }
  return chaveDoDia(t);
}

/**
 * `inicio` + `n` dias úteis (n inteiro ≥ 0): o n-ésimo dia útil DEPOIS de
 * `inicio`. Sexta + 1 = segunda. `n = 0` devolve o próprio `inicio`, sem
 * ajustar (como `somarHorasUteis` com 0 h) — quem precisa de dia útil usa
 * `proximoDiaUtil` ou `ultimoDiaUtilAte`.
 */
export function somarDiasUteis(inicio: string, n: number, feriados?: readonly FeriadoEntrada[]): string {
  return andarDiasUteis(inicio, n, 1, feriados);
}

/** `fim` − `n` dias úteis: o n-ésimo dia útil ANTES de `fim`. Segunda − 1 = sexta. */
export function subtrairDiasUteis(fim: string, n: number, feriados?: readonly FeriadoEntrada[]): string {
  return andarDiasUteis(fim, n, -1, feriados);
}

/**
 * Dias úteis depois de `a` até `b`, inclusive (negativo quando `b` < `a`).
 * É o inverso da soma: `diasUteisEntre(d, somarDiasUteis(d, n)) === n`.
 */
export function diasUteisEntre(a: string, b: string, feriados?: readonly FeriadoEntrada[]): number {
  const ta = msDoDia(a);
  const tb = msDoDia(b);
  if (tb < ta) return 0 - diasUteisEntre(b, a, feriados); // `0 -` para nunca devolver -0
  if ((tb - ta) / MS_DIA > MAX_DIAS) throw new RangeError('intervalo passa de 10 anos');
  const set = conjuntoDeFeriados(feriados);
  let total = 0;
  for (let t = ta + MS_DIA; t <= tb; t += MS_DIA) {
    const chave = chaveDoDia(t);
    if (ehDiaUtil(chave) && !set.has(chave)) total++;
  }
  return total;
}

/**
 * Próximo instante dentro do expediente: o próprio `instante` se já está na
 * janela de um dia útil; a abertura do dia se é dia útil antes da abertura; a
 * abertura do próximo dia útil no resto (noite, fim de semana, feriado). O fim
 * do expediente (18:00 em ponto) já está fora, como em `somarHorasUteis`.
 */
export function ajustarParaJanela(instante: Date | string, opcoes: OpcoesHorasUteis = {}): Date {
  const data = paraData(instante);
  const exp = opcoes.expediente ?? EXPEDIENTE_PADRAO;
  const { ini, fim } = janelaDoExpediente(exp);
  const feriados = conjuntoDeFeriados(opcoes.feriados);

  const local = paraParede(data, exp.fuso);
  let dia = inicioDoDia(local);
  let hora = local - dia;
  for (let i = 0; i < MAX_DIAS; i++) {
    const chave = chaveDoDia(dia);
    if (hora < fim && ehDiaUtil(chave) && !feriados.has(chave)) {
      return i === 0 && hora >= ini ? data : deParede(dia + ini, exp.fuso);
    }
    dia += MS_DIA;
    hora = ini;
  }
  throw new RangeError('sem expediente em 10 anos');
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
