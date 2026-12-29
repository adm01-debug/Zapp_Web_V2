/**
 * Regra do vigia, sem rede nem banco: dado o que o sistema respondeu e o que já se sabia, diz o que
 * está errado agora e o que precisa ser avisado.
 *
 * Contrato da leitura (combinado com o Finance em 27/12/2026):
 *   GET <url>/health → { agora, rotinas: [{ nome, limite_minutos, pausada, ultima_boa, ultima_tentativa }] }
 * O campo `status` da resposta NÃO é usado: ele cai para "degraded" quando um terceiro falha.
 */
export interface Rotina {
  nome: string;
  limite_minutos: number;
  pausada?: boolean;
  ultima_boa?: string | null;
  ultima_tentativa?: string | null;
}

export type Leitura =
  | { tipo: "fora"; motivo: string }
  | { tipo: "nao_ligado" }
  | { tipo: "ok"; agora: string; rotinas: Rotina[] };

/** Linha de `vigia_estado`. */
export interface Estado {
  problema: string;
  sem_ronda_desde: string | null;
  aberto_em: string | null;
  ultimo_aviso_em: string | null;
  avisos: number;
}

export interface Problema {
  problema: string;
  titulo: string;
  texto: string;
}

export interface Decisao {
  /** Problemas de agora: gravar como abertos. */
  abertos: Problema[];
  /** Subconjunto a avisar nesta ronda. */
  avisar: Problema[];
  /** Estavam abertos, já tinham sido avisados e normalizaram. */
  voltaram: string[];
  /** Estavam abertos sem aviso (madrugada) e normalizaram, ou foram pausados: só fechar. */
  fechar: string[];
  /** Rotinas que ainda não fizeram a primeira ronda: guardar desde quando. */
  semRonda: string[];
}

export const FORA_DO_AR = "fora_do_ar";
/** Marca em `vigia_estado`: o sistema já respondeu por inteiro ao menos uma vez. */
export const JA_LIGADO = "_ja_ligado";
const DIA_MS = 86_400_000;
const HORA_DE_ACORDAR = 7;

export interface Sistema {
  nome: string;
  rotulo: string;
  url: string;
  /** Avisam a qualquer hora e repetem a cada 24 h; os outros esperam as 7h e repetem em 7 dias. */
  graves: readonly string[];
}

export function lerCorpo(corpo: unknown): Leitura {
  const c = corpo as { agora?: unknown; rotinas?: unknown } | null;
  if (!c || typeof c !== "object" || !("agora" in c) || !("rotinas" in c)) return { tipo: "nao_ligado" };
  if (typeof c.agora !== "string" || Number.isNaN(Date.parse(c.agora)) || !Array.isArray(c.rotinas)) {
    return { tipo: "fora", motivo: "resposta fora do combinado" };
  }
  const rotinas = c.rotinas.filter((r): r is Rotina =>
    typeof r?.nome === "string" && Number.isFinite(r?.limite_minutos) && r.limite_minutos > 0);
  if (rotinas.length !== c.rotinas.length || rotinas.length === 0) {
    return { tipo: "fora", motivo: "lista de rotinas fora do combinado" };
  }
  return { tipo: "ok", agora: c.agora, rotinas };
}

const minutosEntre = (de: string, ate: string) => Math.floor((Date.parse(ate) - Date.parse(de)) / 60_000);
const emTempo = (min: number) => min < 120 ? `${min} minutos` : min < 2880 ? `${Math.floor(min / 60)} horas` : `${Math.floor(min / 1440)} dias`;

export function horaEmSaoPaulo(agora: Date): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(agora));
}

export function decidir(sistema: Sistema, leitura: Leitura, estados: Estado[], agora: Date): Decisao {
  const d: Decisao = { abertos: [], avisar: [], voltaram: [], fechar: [], semRonda: [] };
  const antes = new Map(estados.map((e) => [e.problema, e]));
  if (leitura.tipo === "nao_ligado") {
    // Antes da primeira leitura boa é esperado; depois dela, a resposta perdeu o que se vigia.
    if (!antes.has(JA_LIGADO)) return d;
    leitura = { tipo: "fora", motivo: "a resposta deixou de trazer as rotinas" };
  }
  const pausadas = new Set<string>();

  if (leitura.tipo === "fora") {
    // Fora do ar não diz nada sobre as rotinas: o estado delas fica como estava.
    d.abertos.push({
      problema: FORA_DO_AR,
      titulo: `${sistema.rotulo} fora do ar`,
      texto: `O sistema não respondeu em 3 tentativas (${leitura.motivo}).`,
    });
  } else {
    for (const r of leitura.rotinas) {
      if (r.pausada === true) {
        pausadas.add(r.nome);
        continue;
      }
      const problema = { problema: r.nome, titulo: `${sistema.rotulo}: rotina ${r.nome} parada`, texto: "" };
      if (r.ultima_boa) {
        const idade = minutosEntre(r.ultima_boa, leitura.agora);
        if (idade > r.limite_minutos) {
          d.abertos.push({ ...problema, texto: `Última execução boa há ${emTempo(idade)}; o limite é ${emTempo(r.limite_minutos)}.` });
        }
      } else if (r.ultima_tentativa) {
        d.abertos.push({ ...problema, texto: "A rotina tentou e nunca deu certo." });
      } else {
        d.semRonda.push(r.nome);
        const desde = antes.get(r.nome)?.sem_ronda_desde;
        if (desde && agora.getTime() - Date.parse(desde) >= DIA_MS) {
          d.abertos.push({ ...problema, texto: "A rotina ainda não fez a primeira execução, um dia depois de ligada." });
        }
      }
    }
  }

  const acordado = horaEmSaoPaulo(agora) >= HORA_DE_ACORDAR;
  for (const p of d.abertos) {
    const grave = p.problema === FORA_DO_AR || sistema.graves.includes(p.problema);
    const e = antes.get(p.problema);
    const ultimo = e?.aberto_em ? e.ultimo_aviso_em : null;
    const repetir = (grave ? 1 : 7) * DIA_MS;
    if (!grave && !acordado) continue;
    if (!ultimo || agora.getTime() - Date.parse(ultimo) >= repetir) d.avisar.push(p);
  }

  const abertosAgora = new Set(d.abertos.map((p) => p.problema));
  for (const e of estados) {
    if (!e.aberto_em || abertosAgora.has(e.problema)) continue;
    if (leitura.tipo === "fora") continue;
    // Pausada de propósito não "voltou ao normal": fecha sem avisar.
    (e.ultimo_aviso_em && !pausadas.has(e.problema) ? d.voltaram : d.fechar).push(e.problema);
  }
  return d;
}
