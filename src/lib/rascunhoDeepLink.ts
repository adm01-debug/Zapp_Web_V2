/**
 * Busca do rascunho de um link externo (`?draft_url=`) fora do Zapp.
 *
 * O Promo_Finance_V2 (issue #4086) não quer o texto da cobrança na query string
 * — ele fica no histórico do navegador e no log de acesso. No lugar, o link
 * traz um endereço HTTPS que devolve `{ "texto": "..." }`, com `ref` e `origem`
 * repassados pelo Zapp.
 *
 * Regras do pedido:
 * - só HTTPS e só host permitido: allowlist `VITE_DEEP_LINK_DRAFT_HOSTS`, o
 *   próprio Zapp ou o host de quem abriu o link (`document.referrer`). O JWT da
 *   sessão nunca vai para um host escolhido livremente por quem monta o link;
 * - o token só é enviado quando a sessão existe e o host passou na allowlist;
 * - timeout curto e descarte em qualquer erro: o link abre a conversa vazia em
 *   vez de falhar, e o rascunho é consumido uma vez só.
 */
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabase } from '@/integrations/supabase/client';
import {
  DEEP_LINK_RASCUNHO_TIMEOUT_MS,
  normalizarRascunhoUrlDeepLink,
  normalizarTextoDeepLink,
  referenciaDoRascunho,
} from './deepLinkZapp';

async function tokenDaSessao(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

export interface PedidoRascunhoDeepLink {
  /** `draft_url` já normalizado (HTTPS) vindo da query do link. */
  url: string;
  origem: string | null;
  ref: string | null;
  /** Token da sessão do Zapp; só vai para host permitido. */
  accessToken?: string | null;
  /** Referrer do documento que abriu o Zapp (host de quem emitiu o link). */
  referrerHost?: string | null;
  /** Só para teste: substitui a regra de allowlist. */
  hostPermitido?: (hostname: string) => boolean;
  /** Só para teste: substitui `fetch`. */
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

function hostsDoAmbiente(): string[] {
  const bruto = import.meta.env.VITE_DEEP_LINK_DRAFT_HOSTS;
  return (typeof bruto === 'string' ? bruto : '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

/** Host do rascunho: allowlist do env, o próprio Zapp ou quem abriu o link. */
export function hostDoRascunhoPermitido(
  hostname: string,
  referrerHost?: string | null,
): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host) return false;
  const referrer = (referrerHost ?? '').trim().toLowerCase();
  if (referrer && host === referrer) return true;
  const proprio = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
  if (proprio && host === proprio) return true;
  return hostsDoAmbiente().some(
    (permitido) => host === permitido || host.endsWith(`.${permitido}`),
  );
}

function hostDoReferrer(referrer?: string): string | null {
  if (!referrer) return null;
  try {
    return new URL(referrer).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function urlComContexto(url: string, origem: string | null, ref: string | null): string {
  const comContexto = new URL(url);
  // O emissor usa `origem`/`ref` para saber qual rascunho entregar; os que já
  // estiverem no endereço original prevalecem.
  if (origem && !comContexto.searchParams.has('origem')) {
    comContexto.searchParams.set('origem', origem);
  }
  if (ref && !comContexto.searchParams.has('ref')) comContexto.searchParams.set('ref', ref);
  return comContexto.toString();
}

/**
 * Devolve o texto do rascunho, ou `null` quando o link não tem `draft_url`, o
 * host não é permitido, a resposta não é 2xx/JSON com `texto`, deu timeout ou
 * o texto veio vazio. Nunca lança.
 */
export async function buscarRascunhoDeepLink(
  pedido: PedidoRascunhoDeepLink,
): Promise<string | null> {
  const url = normalizarRascunhoUrlDeepLink(pedido.url);
  if (!url) return null;

  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  const permitido = pedido.hostPermitido
    ? pedido.hostPermitido(host)
    : hostDoRascunhoPermitido(
        host,
        pedido.referrerHost ??
          hostDoReferrer(typeof document !== 'undefined' ? document.referrer : undefined),
      );
  if (!permitido) return null;

  const fetchImpl = pedido.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    pedido.timeoutMs ?? DEEP_LINK_RASCUNHO_TIMEOUT_MS,
  );
  try {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (pedido.accessToken) headers.authorization = `Bearer ${pedido.accessToken}`;
    const resposta = await fetchImpl(urlComContexto(url, pedido.origem, pedido.ref), {
      method: 'GET',
      headers,
      signal: controller.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!resposta.ok) return null;
    const corpo: unknown = await resposta.json();
    if (!corpo || typeof corpo !== 'object') return null;
    const texto = (corpo as { texto?: unknown }).texto;
    if (typeof texto !== 'string') return null;
    return normalizarTextoDeepLink(texto);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Resultado da busca de rascunho: o texto, a recusa ou a falha de rede. */
export type ResultadoRascunho =
  | { estado: 'ok'; texto: string }
  | { estado: 'recusado'; motivo: 'sem_referencia' | 'indisponivel' }
  | { estado: 'falha'; motivo: 'sem_sessao' | 'rede' };

/**
 * Mesmo resultado da busca, distinguindo recusa de falha de rede (o código
 * `rascunho_indisponivel` da edge) para a tela poder oferecer "tentar de novo"
 * só quando adianta: rascunho inválido, vencido ou de outro usuário é recusa
 * genérica, sem revelar qual foi o caso.
 */
export async function buscarRascunhoDoZappComResultado(
  url: string,
  timeoutMs: number = DEEP_LINK_RASCUNHO_TIMEOUT_MS,
): Promise<ResultadoRascunho> {
  const referencia = referenciaDoRascunho(url);
  if (!referencia) return { estado: 'recusado', motivo: 'sem_referencia' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const token = await tokenDaSessao();
    if (!token) return { estado: 'falha', motivo: 'sem_sessao' };
    const resposta = await fetch(`${SUPABASE_URL}/functions/v1/deep-link-draft`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        authorization: `Bearer ${token}`,
        apikey: SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ draft: referencia }),
      signal: controller.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (resposta.status === 404) {
      const recusa = (await resposta.json().catch(() => null)) as { erro?: unknown } | null;
      if (recusa?.erro === 'rascunho_indisponivel') {
        return { estado: 'recusado', motivo: 'indisponivel' };
      }
      return { estado: 'falha', motivo: 'rede' };
    }
    if (!resposta.ok) return { estado: 'falha', motivo: 'rede' };
    const corpo: unknown = await resposta.json();
    if (!corpo || typeof corpo !== 'object') return { estado: 'falha', motivo: 'rede' };
    const texto = (corpo as { texto?: unknown }).texto;
    if (typeof texto !== 'string') return { estado: 'falha', motivo: 'rede' };
    const normalizado = normalizarTextoDeepLink(texto);
    if (!normalizado) return { estado: 'recusado', motivo: 'indisponivel' };
    return { estado: 'ok', texto: normalizado };
  } catch {
    return { estado: 'falha', motivo: 'rede' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Rascunho emitido pelo próprio Zapp (`POST /functions/v1/deep-link-draft`).
 *
 * O texto vem no corpo da resposta, nunca na URL; a chamada leva a sessão de
 * quem abriu o link. Recusa (inválida, vencida, de outro usuário), falha de
 * rede e timeout viram `null`: a conversa abre vazia, como manda o contrato do
 * link.
 */
export async function buscarRascunhoDoZapp(
  url: string,
  timeoutMs: number = DEEP_LINK_RASCUNHO_TIMEOUT_MS,
): Promise<string | null> {
  const resultado = await buscarRascunhoDoZappComResultado(url, timeoutMs);
  return resultado.estado === 'ok' ? resultado.texto : null;
}

/**
 * Caminho usado pela tela: pega o token da sessão do Zapp e busca o rascunho.
 * Nunca lança; devolve `null` quando não há o que aplicar.
 */
export async function buscarRascunhoDoLink(
  rascunhoUrl: string,
  origem: string | null,
  ref: string | null,
): Promise<string | null> {
  return buscarRascunhoDeepLink({
    url: rascunhoUrl,
    origem,
    ref,
    accessToken: await tokenDaSessao(),
  });
}
