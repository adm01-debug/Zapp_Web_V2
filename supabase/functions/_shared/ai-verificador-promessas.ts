/**
 * IA-074 — Conferir promessas antes de sugerir.
 *
 * Furo: a sugestão de resposta podia PROMETER o que a empresa não confirmou —
 * "tem em estoque", "entrega amanhã", "consigo 15% de desconto" — sem nenhuma
 * fonte consultada. O modelo inventava o compromisso e o atendente enviava.
 *
 * O que este módulo faz: lê o texto de cada sugestão, detecta promessa
 * OPERACIONAL (estoque, prazo/entrega, desconto/preço) e confere contra as
 * fontes que existem para a finalidade da capacidade (a mesma allowlist
 * `podeEnviar` do IA-019; hoje `suggest_reply` não recebe estoque nem desconto).
 * Promessa sem fonte confirmada é ANOTADA na sugestão (`unverified`) para a
 * interface avisar antes do envio.
 *
 * Por que anotar, e não descartar a sugestão: o texto pode estar correto (o
 * atendente sabe a condição, a entrega é padrão). Tirar a sugestão esconderia
 * informação util; deixar sem aviso é o defeito que o IA-074 aponta. O aviso
 * devolve a decisão para quem responde — e a interface não pode escondê-lo
 * (ver `AI074_AVISO_NAO_CONFIRMADO`).
 *
 * Fail-closed: fonte fora da allowlist NÃO conta como conferida. Sem fonte
 * disponível, toda promessa detectada sai como não confirmada.
 */
import { podeEnviar, type FonteDeContextoContato } from "./ai-contexto-contato.ts";

/** Tipos de promessa que exigem confirmação antes do envio. */
export type TipoPromessa = "estoque" | "entrega" | "desconto";

export interface PromessaDetectada {
  tipo: TipoPromessa;
  /** Trecho que disparou a detecção — evidência para o atendente, nunca o texto inteiro. */
  trecho: string;
}

export interface SugestaoConferida {
  /** Tipo da sugestão como o modelo devolveu (`direct`/`empathetic`/`followup`). */
  tipo: string;
  /** Texto da sugestão, inalterado. */
  trecho: string;
  /** Promessas encontradas; vazio = nada a conferir. */
  promessas: PromessaDetectada[];
  /** Tipos prometidos sem fonte confirmada — a interface tem de avisar. */
  unverified: TipoPromessa[];
}

/**
 * Aviso exibido antes do envio. É constante para o texto da interface não
 * divergir do que o verificador considera.
 */
export const AI074_AVISO_NAO_CONFIRMADO: Record<TipoPromessa, string> = {
  estoque: "Promete disponibilidade em estoque sem confirmação do sistema. Confira antes de enviar.",
  entrega: "Promete prazo ou data de entrega sem confirmação do sistema. Confira antes de enviar.",
  desconto: "Promete desconto ou condição comercial sem confirmação. Confira antes de enviar.",
};

/**
 * Fontes que CONFIRMAM cada tipo de promessa. A chave é o tipo; só entra aqui a
 * fonte cuja presença no contexto prova o fato — estoque não é provado por nota
 * livre nem por campo personalizado.
 *
 * Hoje nenhuma fonte de estoque/entrega/desconto é autorizada para
 * `suggest_reply`: a allowlist do IA-019 é fechada e essas fontes não existem.
 * Quando existirem, basta incluir a fonte no `CONTATO_ALLOWLIST` do
 * `ai-contexto-contato.ts` e apontá-la aqui.
 */
export const FONTES_QUE_CONFIRMAM: Record<TipoPromessa, readonly FonteDeContextoContato[]> = {
  estoque: [],
  entrega: [],
  desconto: [],
};

/**
 * Padrões por tipo. Deliberadamente estreitos: só o que soa como COMPROMISSO.
 * "Vou verificar nosso estoque" é pergunta, não promessa, e não pode ser pego
 * pelo padrão de afirmação. Cada padrão é `i` (caixa livre) e aceita as flexões
 * de gênero/número que aparecem no WhatsApp.
 */
const PADROES: Record<TipoPromessa, RegExp[]> = {
  estoque: [
    /\b(?:temos|tenho|t[eé]m)\s+(?:[a-zà-ú]+\s+)?(?:em\s+)?estoque\b/i,
    /\b(?:temos|tenho|t[eé]m|h[aá])?\s*(?:em\s+)?estoque\s+(?:dispon[ií]vel|pronta\s+entrega)/i,
    /\b(?:est[aá]|est[aã]o)\s+(?:dispon[ií]vel|dispon[ií]veis)\s+(?:em\s+)?estoque\b/i,
    /\bdispon[ií]vel\s+(?:para\s+)?(?:envio|entrega|pronta\s+entrega)\b/i,
    /\bpronta\s+entrega\b/i,
    /\bem\s+estoque\s+(?:sim|ok)\b/i,
  ],
  entrega: [
    // 1ª pessoa ("entrego amanhã") e 3ª ("chega amanhã") contam como promessa: é
    // o cliente quem lê a data como compromisso. "Vou entregar amanhã" escapa pelo
    // HEDGE (verbo no futuro). Sem `\b` depois de "amanhã": o `ã` não é caractere
    // de palavra para o motor de regex sem flag `u`, e o limite nunca casaria.
    /\b(?:entrego|entregamos|enviamos|despachamos|chega|chegar[aá]|recebe)\s+(?:a[ií]|para\s+(?:voc[eê]|o\s+senhor|a\s+senhora)\s+)?(?:amanh[aã]|hoje|na\s+pr[oó]xima\s+semana|em\s+\d+\s+(?:dias?|semanas?))/i,
    /\b(?:prazo|entrega)\s+de\s+\d+\s+(?:dias?|semanas?)\s+(?:[uú]teis\s+)?(?:garantido|confirmado)/i,
    /\bgarantimos?\s+(?:a\s+)?entrega\b/i,
    /\bentrega\s+(?:garantida|confirmada)\s+(?:para|em|at[eé])/i,
  ],
  desconto: [
    /\bdesconto\s+de\s+\d{1,2}\s*%/i,
    /\b\d{1,2}\s*%\s+de\s+desconto\b/i,
    // Verbo no PRESENTE e de ação direta. "Vou ver se consigo desconto" é hipótese
    // e escapa pelo HEDGE; "consigo um desconto para você" é compromisso.
    /\b(?:fa[çc]o|fazemos|aplico|aplicamos|dou|damos|ofere[çc]o|oferecemos|consigo|conseguimos)\s+(?:(?:um|o|esse|este)\s+|\d{1,2}\s*%\s*(?:de\s+)?)?desconto\b/i,
    /\bte\s+fa[çc]o\s+por\s+r\$\s*\d/i,
    /\bpor\s+r\$\s*\d+[.,]\d{2}\s+(?:cada|a\s+unidade)/i,
    /\bpre[çc]o\s+especial\b/i,
  ],
};

/**
 * Marcadores de PERGUNTA/HIPÓTESE. Se o trecho ao redor da promessa tem um deles,
 * não é compromisso: "Vou verificar o estoque", "consigo desconto se você fechar
 * 50 peças", "entrega amanhã?". A janela é de 60 caracteres para cada lado —
 * o suficiente para o verbo condutor ("vou ver se", "vamos confirmar").
 */
/**
 * Só condutor de FUTURO/VERIFICAÇÃO e condicional. "se" solto ficou de fora: em
 * "te aviso se chegar" ele marca hipótese, mas em "se precisar, entrego amanhã"
 * a entrega prometida é real — e o custo de errar para o lado do aviso é baixo.
 */
const HEDGE = /\b(?:vou|vamos|irei|iremos|preciso|precisamos|deixa eu|deixe-me|verificar|verifico|checar|checo|conferir|confirmo|consultar|consulto|talvez|caso|question[aá]rio|pode\s+ser)\b|\?/i;

/** Detecta as promessas operacionais do texto. Determinístico — sem IA. */
export function detectarPromessas(texto: string): PromessaDetectada[] {
  const t = String(texto ?? "");
  if (!t.trim()) return [];
  const achadas: PromessaDetectada[] = [];
  const vistos = new Set<TipoPromessa>();
  for (const tipo of Object.keys(PADROES) as TipoPromessa[]) {
    for (const re of PADROES[tipo]) {
      const m = t.match(re);
      if (!m) continue;
      // Contexto ao redor do trecho: pergunta/hipótese desarma o compromisso.
      // Janela larga atrás (o condutor vem antes) e curta à frente, cortada no
      // fim da frase: "posso fechar?" depois do ponto não desarma a promessa.
      const inicio = Math.max(0, (m.index ?? 0) - 60);
      const posFim = (m.index ?? 0) + m[0].length;
      const bruto = t.slice(posFim, posFim + 15);
      const corte = bruto.search(/[.!?\n]/);
      const fim = posFim + (corte >= 0 ? corte : bruto.length);
      if (HEDGE.test(t.slice(inicio, fim))) continue;
      if (!vistos.has(tipo)) {
        vistos.add(tipo);
        achadas.push({ tipo, trecho: m[0] });
      }
      break;
    }
  }
  return achadas;
}

/** A fonte confirma o tipo de promessa para esta finalidade? */
export function fonteConfirma(
  finalidade: string,
  tipo: TipoPromessa,
): boolean {
  return FONTES_QUE_CONFIRMAM[tipo].some((fonte) => podeEnviar(finalidade, fonte));
}

/**
 * Confere cada sugestão. `finalidade` é a da capacidade (ex.: `suggest_reply`) —
 * é ela que decide quais fontes valem, não o que o modelo afirmou.
 */
export function conferirSugestoes(
  sugestoes: Array<{ type: string; text: string }>,
  finalidade: string,
): SugestaoConferida[] {
  return (Array.isArray(sugestoes) ? sugestoes : []).map((s) => {
    const promessas = detectarPromessas(s?.text ?? "");
    const unverified = promessas
      .map((p) => p.tipo)
      .filter((tipo) => !fonteConfirma(finalidade, tipo));
    return {
      tipo: String(s?.type ?? ""),
      trecho: String(s?.text ?? ""),
      promessas,
      unverified: Array.from(new Set(unverified)),
    };
  });
}

/** Houve alguma promessa sem fonte? É o gatilho do aviso na interface. */
export function temPromessaNaoConfirmada(conferidas: SugestaoConferida[]): boolean {
  return conferidas.some((c) => c.unverified.length > 0);
}
