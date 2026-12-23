/**
 * Assinatura dos eventos da malha (RB-003/RB-004): HMAC-SHA256 em hex sobre
 * `${x-timestamp}.${corpo cru}`, enviada em `x-webhook-signature: sha256=<hex>`.
 * O carimbo entra na conta (não dá para reaproveitar uma assinatura antiga) e
 * só vale dentro da janela (padrão 5 min). Vários segredos = rotação sem parada.
 *
 * Só WebCrypto: roda igual no Deno (edge) e no Node 20+.
 */
export const JANELA_SEGUNDOS = 300;
export const CABECALHO_ASSINATURA = 'x-webhook-signature';
export const CABECALHO_TIMESTAMP = 'x-timestamp';

const codificador = new TextEncoder();

async function hmacHex(segredo: string, mensagem: string): Promise<string> {
  const chave = await crypto.subtle.importKey(
    'raw',
    codificador.encode(segredo),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const assinatura = await crypto.subtle.sign('HMAC', chave, codificador.encode(mensagem));
  return [...new Uint8Array(assinatura)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Valor do cabeçalho `x-webhook-signature` para este corpo e carimbo. */
export async function assinar(segredo: string, timestamp: string, corpo: string): Promise<string> {
  return `sha256=${await hmacHex(segredo, `${timestamp}.${corpo}`)}`;
}

/** Cabeçalhos prontos para um POST assinado. */
export async function cabecalhosAssinados(
  segredo: string,
  corpo: string,
  agoraMs: number = Date.now(),
): Promise<Record<string, string>> {
  const timestamp = String(Math.floor(agoraMs / 1000));
  return {
    'content-type': 'application/json',
    [CABECALHO_TIMESTAMP]: timestamp,
    [CABECALHO_ASSINATURA]: await assinar(segredo, timestamp, corpo),
  };
}

function iguaisEmTempoConstante(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferenca === 0;
}

export type MotivoAssinatura =
  | 'sem_segredo'
  | 'sem_assinatura'
  | 'carimbo_invalido'
  | 'fora_da_janela'
  | 'assinatura_invalida';

export type ResultadoAssinatura =
  | { ok: true }
  | { ok: false; motivo: MotivoAssinatura };

export async function conferirAssinatura(opts: {
  segredos: string[];
  assinatura: string | null;
  timestamp: string | null;
  corpo: string;
  agoraMs?: number;
  janelaSegundos?: number;
}): Promise<ResultadoAssinatura> {
  const segredos = opts.segredos.filter((s) => s.length > 0);
  if (segredos.length === 0) return { ok: false, motivo: 'sem_segredo' };
  if (!opts.assinatura) return { ok: false, motivo: 'sem_assinatura' };
  if (!opts.timestamp || !/^\d{9,11}$/.test(opts.timestamp)) return { ok: false, motivo: 'carimbo_invalido' };
  const agora = Math.floor((opts.agoraMs ?? Date.now()) / 1000);
  if (Math.abs(agora - Number(opts.timestamp)) > (opts.janelaSegundos ?? JANELA_SEGUNDOS)) {
    return { ok: false, motivo: 'fora_da_janela' };
  }
  const recebida = opts.assinatura.trim().toLowerCase();
  for (const segredo of segredos) {
    if (iguaisEmTempoConstante(recebida, await assinar(segredo, opts.timestamp, opts.corpo))) return { ok: true };
  }
  return { ok: false, motivo: 'assinatura_invalida' };
}

/**
 * Dialeto da assinatura recebida:
 *   'kit'   — HMAC de `${carimbo}.${corpo}` com `x-timestamp` (RB-004, acima);
 *   'corpo' — HMAC do corpo cru, sem carimbo, como Champions/Gifts/Design/Estoki
 *             e o receptor do Finance já assinam em produção.
 * O dialeto 'corpo' NÃO protege contra réplica: só existe para a transição.
 */
export type Dialeto = 'kit' | 'corpo';

/** 'estrito' = só o dialeto do kit (padrão); 'transicao' = aceita os dois. */
export type ModoAssinatura = 'estrito' | 'transicao';

export type ResultadoAssinaturaCompativel =
  | { ok: true; dialeto: Dialeto }
  | { ok: false; motivo: MotivoAssinatura };

/** PROMO_EVENTOS_ASSINATURA: `transicao` aceita os dois dialetos; qualquer outra coisa = estrito. */
export function lerModoAssinatura(valor: string | undefined | null): ModoAssinatura {
  return valor === 'transicao' ? 'transicao' : 'estrito';
}

/** Valor do cabeçalho no dialeto 'corpo': HMAC do corpo cru, sem carimbo. */
export async function assinarCorpo(segredo: string, corpo: string): Promise<string> {
  return `sha256=${await hmacHex(segredo, corpo)}`;
}

/** Só o hex do HMAC, com ou sem o prefixo `sha256=`; null se não for hex de 64. */
function somenteHex(assinatura: string): string | null {
  const bruta = assinatura.trim().toLowerCase();
  const hex = bruta.startsWith('sha256=') ? bruta.slice(7) : bruta;
  return /^[0-9a-f]{64}$/.test(hex) ? hex : null;
}

/**
 * Como `conferirAssinatura`, mas diz em que dialeto o evento veio e, no modo
 * 'transicao', aceita também o dialeto 'corpo' (sem carimbo). Em 'estrito' o
 * contrato é o de hoje: sem carimbo válido, recusa com `carimbo_invalido`.
 */
export async function conferirAssinaturaCompativel(opts: {
  segredos: string[];
  assinatura: string | null;
  timestamp: string | null;
  corpo: string;
  agoraMs?: number;
  janelaSegundos?: number;
  modo?: ModoAssinatura;
}): Promise<ResultadoAssinaturaCompativel> {
  const segredos = opts.segredos.filter((s) => s.length > 0);
  if (segredos.length === 0) return { ok: false, motivo: 'sem_segredo' };
  if (!opts.assinatura) return { ok: false, motivo: 'sem_assinatura' };
  const recebida = somenteHex(opts.assinatura);
  const carimbo = opts.timestamp?.trim();
  if (carimbo || (opts.modo ?? 'estrito') === 'estrito') {
    if (!carimbo || !/^\d{9,11}$/.test(carimbo)) return { ok: false, motivo: 'carimbo_invalido' };
    const agora = Math.floor((opts.agoraMs ?? Date.now()) / 1000);
    if (Math.abs(agora - Number(carimbo)) > (opts.janelaSegundos ?? JANELA_SEGUNDOS)) {
      return { ok: false, motivo: 'fora_da_janela' };
    }
    if (recebida) {
      for (const segredo of segredos) {
        if (iguaisEmTempoConstante(recebida, await hmacHex(segredo, `${carimbo}.${opts.corpo}`))) {
          return { ok: true, dialeto: 'kit' };
        }
      }
    }
    return { ok: false, motivo: 'assinatura_invalida' };
  }
  if (recebida) {
    for (const segredo of segredos) {
      if (iguaisEmTempoConstante(recebida, await hmacHex(segredo, opts.corpo))) {
        return { ok: true, dialeto: 'corpo' };
      }
    }
  }
  return { ok: false, motivo: 'assinatura_invalida' };
}

/** Segredos da variável de ambiente (separados por vírgula; o 1º é o atual). */
export function lerSegredos(valor: string | undefined | null): string[] {
  return (valor ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}
