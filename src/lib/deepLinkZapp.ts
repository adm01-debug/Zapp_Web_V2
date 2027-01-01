/**
 * Entrada por link no Zapp: `?view=inbox&telefone=` e `?view=groups&grupos=`.
 *
 * O Promo_Finance_V2 abre o Zapp por link em vez de mandar `wa.me`: sem número o
 * WhatsApp pessoal de quem clicou escolhia o destinatário, a mensagem saía de um
 * celular particular e não ficava registrada. O link só entrega o combinado se o
 * Zapp resolver o destinatário e deixar o texto no compositor: este módulo é a
 * metade pura (parse + normaliza??o); a navega??o fica em `EntradaDeepLinkZapp`.
 */

/** Teto do texto que o emissor codifica na URL. */
export const DEEP_LINK_TEXTO_MAX = 2000;

/**
 * Teto do rascunho guardado por referência: o mesmo do texto na URL.
 *
 * O emissor não é obrigado a conhecer o teto — a gravação recusa acima dele em
 * vez de cortar, e quem chamou recebe o erro em vez de um texto pela metade.
 */
export const DEEP_LINK_RASCUNHO_TEXTO_MAX = DEEP_LINK_TEXTO_MAX;

/** Teto do endereço que entrega o rascunho (`draft_url`). */
export const DEEP_LINK_RASCUNHO_URL_MAX = 2000;

/** Espera máxima pelo rascunho: o link não pode travar a abertura da conversa. */
export const DEEP_LINK_RASCUNHO_TIMEOUT_MS = 5000;

/** Teto de grupos por link: um broadcast maior que isso é erro do emissor. */
export const DEEP_LINK_GRUPOS_MAX = 50;

export interface DestinoDeepLinkZapp {
  /** Telefone do contato em `55` + DDD + número, só dígitos. */
  telefone: string | null;
  /** Ids (`whatsapp_groups.id`) do broadcast, já validados e sem repeti??o. */
  grupos: string[];
  texto: string | null;
  /** Endereço de onde o Zapp busca o rascunho — só usado quando não há `texto`. */
  rascunhoUrl: string | null;
  origem: string | null;
  ref: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Telefone do link no formato que o Zapp usa (`55` + DDD + número), ou `null`
 * quando o link traz algo que não é telefone brasileiro completo.
 */
export function normalizarTelefoneDeepLink(bruto: string | null | undefined): string | null {
  const digitos = String(bruto ?? '').replace(/\D/g, '');
  if (digitos.length < 10) return null;
  const nacional =
    digitos.startsWith('55') && (digitos.length === 12 || digitos.length === 13)
      ? digitos.slice(2)
      : digitos;
  if (nacional.length < 10 || nacional.length > 11) return null;
  return `55${nacional}`;
}

/** Ids de grupo do link (`a,b,c`), só UUID v?lido, sem repeti??o e com teto. */
export function normalizarGruposDeepLink(bruto: string | null | undefined): string[] {
  const vistos = new Set<string>();
  for (const parte of String(bruto ?? '').split(',')) {
    const id = parte.trim().toLowerCase();
    if (UUID.test(id)) vistos.add(id);
    if (vistos.size >= DEEP_LINK_GRUPOS_MAX) break;
  }
  return [...vistos];
}

/** Texto do link: sem espaços nas pontas, cortado no teto; vazio vira `null`. */
export function normalizarTextoDeepLink(bruto: string | null | undefined): string | null {
  const texto = String(bruto ?? '').trim();
  if (!texto) return null;
  return texto.slice(0, DEEP_LINK_TEXTO_MAX);
}

/**
 * Endereço de onde buscar o rascunho: `draft_url` (ou `rascunho_url`).
 *
 * Só HTTPS, com teto de tamanho. O texto integral na URL vaza o conteúdo da
 * cobrança para o histórico do navegador e para o log de quem clica — o emissor
 * (Promo Finance) troca o `texto` por um endereço que devolve `{ texto }` para
 * quem está autenticado. A validação de host fica com quem faz o pedido
 * (`EntradaDeepLinkZapp`), que conhece a origem do link.
 */
export function normalizarRascunhoUrlDeepLink(bruto: string | null | undefined): string | null {
  const valor = String(bruto ?? '').trim();
  if (!valor || valor.length > DEEP_LINK_RASCUNHO_URL_MAX) return null;
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  // A referência é o último caminho de um endereço emitido pelo Zapp
  // (`POST /functions/v1/deep-link-draft` devolve a URL inteira). Link que traz
  // `?draft=` está no formato do próprio Zapp.
  const referencia = url.searchParams.get('draft');
  if (referencia && !REFERENCIA_DEEP_LINK.test(referencia.toLowerCase())) return null;
  return url.toString();
}

/** Formato da referência: 32 hex (128 bits), sem o hífen para caber no endereço. */
export const REFERENCIA_DEEP_LINK = /^[0-9a-f]{32}$/;

/** `draft=<referência>` de um endereço do Zapp (e só isso: não confunde com outro link). */
export function referenciaDoRascunho(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const referencia = new URL(url).searchParams.get('draft')?.toLowerCase() ?? '';
    return REFERENCIA_DEEP_LINK.test(referencia) ? referencia : null;
  } catch {
    return null;
  }
}

/** Destino completo a partir da query (`window.location.search` ou só `?a=b`). */
export function lerDestinoDeepLink(search: string): DestinoDeepLinkZapp {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const rascunhoUrl = normalizarRascunhoUrlDeepLink(params.get('draft_url') ?? params.get('rascunho_url'));
  return {
    telefone: normalizarTelefoneDeepLink(params.get('telefone')),
    grupos: normalizarGruposDeepLink(params.get('grupos')),
    texto: normalizarTextoDeepLink(params.get('texto')),
    rascunhoUrl,
    origem: params.get('origem')?.trim() || null,
    ref: params.get('ref')?.trim() || null,
  };
}

/** Se a query traz algum destinatário — evita montar destino para link comum. */
export function temDestinoDeepLink(search: string): boolean {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  return Boolean(params.get('telefone')?.trim() || params.get('grupos')?.trim());
}

/**
 * URL sem os parâmetros do link, preservando `view` e o resto.
 *
 * O link é consumido UMA vez: deixá-lo na URL fazia o F5 e o voltar do navegador
 * reabrirem a conversa e reaplicarem o rascunho que o atendente já tinha usado.
 */
export function urlSemDestinoDeepLink(href: string): string {
  const url = new URL(href);
  for (const chave of ['telefone', 'grupos', 'texto', 'draft_url', 'rascunho_url', 'draft', 'origem', 'ref']) {
    url.searchParams.delete(chave);
  }
  return url.toString();
}
