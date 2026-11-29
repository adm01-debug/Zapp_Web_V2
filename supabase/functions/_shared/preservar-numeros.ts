/**
 * IA-073 — números e condições preservados na reescrita.
 *
 * O modelo reescreve a mensagem do atendente antes do envio no WhatsApp. Nada
 * garantia que preço, quantidade, prazo ou data sobrevivessem: "R$ 45,90" podia
 * sair como "R$ 54,90" e a mensagem ia direto para o cliente. Aqui os números
 * da mensagem original são extraídos e conferidos contra a reescrita.
 */

export type TipoDeNumero = 'moeda' | 'percentual' | 'data' | 'numero';

export interface NumeroEncontrado {
  tipo: TipoDeNumero;
  /** O que estava no texto, para leitura humana no aviso. */
  bruto: string;
  /** Valor normalizado para comparação (ex.: "45.90", "2026-12-01"). */
  chave: string;
}

const MESES: Record<string, number> = {
  jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6,
  jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12,
};

/** Vira "45.90" a partir de "R$ 1.045,90", "1045.90" ou "45,9". */
export function normalizarMoeda(bruto: string): string | null {
  const limpo = bruto.replace(/r\$/gi, '').trim();
  // Havendo vírgula, ela é o decimal (padrão brasileiro): "1.045,90" e "1045,90"
  // são o mesmo valor. Sem vírgula, o ponto é decimal ("1045.90").
  const n = limpo.includes(',')
    ? Number(limpo.replace(/\./g, '').replace(',', '.'))
    : Number(limpo);
  if (!Number.isFinite(n)) return null;
  return n.toFixed(2);
}

/** dd/mm ou dd/mm/aaaa → "12-03" ou "2026-03-12"; "12 de março" → "12-3". */
function normalizarData(texto: string): string | null {
  const barra = texto.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (barra) {
    const [, d, m, a] = barra;
    const dia = String(Number(d)).padStart(2, '0');
    const mes = String(Number(m)).padStart(2, '0');
    if (!a) return `${dia}-${mes}`;
    const ano = a.length === 2 ? `20${a}` : a;
    return `${ano}-${mes}-${dia}`;
  }
  const escrito = texto.match(/^(\d{1,2})\s+de\s+([a-zç]{3,})/i);
  if (escrito) {
    const mes = MESES[escrito[2].slice(0, 3).toLowerCase()];
    if (!mes) return null;
    return `${String(Number(escrito[1])).padStart(2, '0')}-${mes}`;
  }
  return null;
}

const RE_MOEDA = /R\$\s*-?(?:\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?|\d+(?:\.\d{1,2})?|\d{1,3}(?:\.\d{3})+)/gi;
const RE_PERCENTUAL = /-?\d+(?:[.,]\d+)?\s*%/g;
const RE_DATA = /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b|\b\d{1,2}\s+de\s+[a-zç]{3,}/gi;
// Números soltos: quantidade, prazo ("3 dias"), hora ("18h"), telefone, código de
// pedido. A unidade pode colar no número ("3d", "18h"): é exatamente o tipo de
// condição que a reescrita não pode perder.
const RE_NUMERO = /(?<![\w.,/-])-?\d+(?:[.,]\d+)*(?![.,]\d)/g;

/**
 * Extrai preço, percentual, data e os demais números do texto.
 * O mesmo valor pode aparecer em mais de um tipo; a comparação usa `chave`.
 */
export function extrairNumeros(texto: string): NumeroEncontrado[] {
  const achados: NumeroEncontrado[] = [];
  const ocupado: Array<[number, number]> = [];

  const colher = (re: RegExp, tipo: TipoDeNumero, normalizar: (b: string) => string | null) => {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(texto)) !== null) {
      const inicio = m.index;
      const fim = inicio + m[0].length;
      // Um trecho já classificado (ex.: "R$ 45,90" contém "45,90") não vira número solto.
      if (ocupado.some(([a, b]) => inicio < b && fim > a)) continue;
      const chave = normalizar(m[0]);
      if (chave === null) continue;
      ocupado.push([inicio, fim]);
      achados.push({ tipo, bruto: m[0].trim(), chave });
    }
  };

  colher(RE_MOEDA, 'moeda', normalizarMoeda);
  colher(RE_DATA, 'data', (b) => normalizarData(b.trim()));
  colher(RE_PERCENTUAL, 'percentual', (b) => {
    const n = Number(b.replace('%', '').trim().replace(',', '.'));
    return Number.isFinite(n) ? n.toFixed(2) : null;
  });
  colher(RE_NUMERO, 'numero', (b) => {
    const n = Number(b.replace(',', '.'));
    return Number.isFinite(n) ? String(n).replace(/\.0+$/, '') : null;
  });

  return achados;
}

export interface ResultadoPreservacao {
  ok: boolean;
  /** Números do original que sumiram ou mudaram de valor na reescrita. */
  perdidos: NumeroEncontrado[];
  /** Números que a reescrita inventou (não estavam no original). */
  inventados: NumeroEncontrado[];
}

/**
 * Confere se a reescrita manteve os números do original.
 * `inventados` não reprova sozinho (a IA pode acrescentar "em até 3 dias"), mas
 * é reportado para auditoria; `perdidos` é o que quebra a confiança no texto.
 */
export function conferirNumeros(original: string, reescrita: string): ResultadoPreservacao {
  const antes = extrairNumeros(original);
  const depois = extrairNumeros(reescrita);

  const conta = (lista: NumeroEncontrado[]) => {
    const mapa = new Map<string, number>();
    for (const n of lista) mapa.set(n.chave, (mapa.get(n.chave) ?? 0) + 1);
    return mapa;
  };

  const contagemAntes = conta(antes);
  const contagemDepois = conta(depois);

  const perdidos: NumeroEncontrado[] = [];
  for (const n of antes) {
    const restante = contagemDepois.get(n.chave) ?? 0;
    if (restante > 0) {
      contagemDepois.set(n.chave, restante - 1);
      continue;
    }
    if (!perdidos.some((p) => p.chave === n.chave)) perdidos.push(n);
  }

  const inventados: NumeroEncontrado[] = [];
  for (const n of depois) {
    const restante = contagemAntes.get(n.chave) ?? 0;
    if (restante > 0) {
      contagemAntes.set(n.chave, restante - 1);
      continue;
    }
    if (!inventados.some((p) => p.chave === n.chave)) inventados.push(n);
  }

  return { ok: perdidos.length === 0, perdidos, inventados };
}

/** Aviso curto para o atendente revisar antes de enviar. */
export function avisoDeNumeros(resultado: ResultadoPreservacao): string | null {
  if (resultado.ok) return null;
  const lista = resultado.perdidos.map((p) => p.bruto).join(', ');
  return `A reescrita não manteve este(s) número(s) do original: ${lista}. Confira antes de enviar.`;
}
