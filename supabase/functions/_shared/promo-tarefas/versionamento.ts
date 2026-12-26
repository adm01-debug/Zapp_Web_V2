/**
 * Versionamento de contratos (v1/v2) com descontinuação sem quebra.
 *
 * Duas coisas têm versão na malha:
 *   - o CONTRATO de cada tipo (`tipo@versao` em contratos/registro.json);
 *   - o ENVELOPE (v1 = sem correlação obrigatória; v2 = correlação, versão,
 *     ocorrido_em e ids cobrados; ver envelope.ts).
 *
 * Regra de compatibilidade retroativa: enquanto uma versão está descontinuada
 * ela continua ACEITA exatamente como antes (mesmo 2xx, mesma recusa 422 para o
 * que já era inválido). O que muda é só o aviso na resposta, para o remetente
 * migrar antes da data:
 *   - `Deprecation: @<epoch>`  (RFC 9745) — desde quando está descontinuada;
 *   - `Sunset: <data HTTP>`    (RFC 8594) — data prometida para sair;
 *   - `x-promo-descontinuado: contrato tarefa.concluida@1; substituto=2; remover_apos=2027-06-30`
 *     (vários avisos vêm separados por vírgula; `substituto=pedido.formalizado@2`
 *     quando quem substitui é outro tipo).
 * O despachante lê esse cabeçalho no 2xx e o devolve no resumo do lote.
 *
 * Sair de vez (apagar a versão do registro) continua barrado pela trava
 * contratos/compat.lock.json (`contrato_removido`): é decisão de quem é dono.
 */
import { type Descontinuacao, REGISTRO, type Registro } from './contratos.gerado.ts';

export const CABECALHO_DESCONTINUADO = 'x-promo-descontinuado';

export interface AvisoDeDescontinuacao {
  /** `contrato <tipo>@<versao>` ou `envelope@1`. */
  alvo: string;
  substituto: number;
  /** Quando quem substitui é OUTRO tipo (pedido.criado@1 -> pedido.formalizado@2). */
  substituto_tipo?: string;
  desde?: string;
  remover_apos?: string;
  /** Por que o aviso (ex.: a falta do v2 que o modo `transicao` deixou passar). */
  motivo?: string;
}

const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** `AAAA-MM-DD` válida, ou undefined (para env var mal escrita não virar cabeçalho errado). */
export function lerData(valor: string | undefined | null): string | undefined {
  if (!valor || !DATA.test(valor)) return undefined;
  const ms = Date.parse(`${valor}T00:00:00Z`);
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== valor) return undefined;
  return valor;
}

/** A marca de descontinuação de `tipo@versao`, ou null se a versão está em dia (ou não existe). */
export function descontinuacaoDo(tipo: string, versao: number, registro: Registro = REGISTRO): Descontinuacao | null {
  return registro.eventos.find((e) => e.tipo === tipo && e.versao === versao)?.descontinuado ?? null;
}

export function avisoDoContrato(
  tipo: string,
  versao: number,
  registro: Registro = REGISTRO,
): AvisoDeDescontinuacao | null {
  const d = descontinuacaoDo(tipo, versao, registro);
  if (!d) return null;
  return {
    alvo: `contrato ${tipo}@${versao}`,
    substituto: d.substituto,
    ...(d.substituto_tipo ? { substituto_tipo: d.substituto_tipo } : {}),
    desde: d.desde,
    remover_apos: d.remover_apos,
  };
}

/** Envelope v1 aceito no modo `transicao`: avisa que o v2 é o substituto. */
export function avisoDoEnvelopeV1(falta: string, remover_apos?: string): AvisoDeDescontinuacao {
  return { alvo: 'envelope@1', substituto: 2, motivo: falta, ...(remover_apos ? { remover_apos } : {}) };
}

function epoch(data: string): number {
  return Math.floor(Date.parse(`${data}T00:00:00Z`) / 1000);
}

function textoDoAviso(a: AvisoDeDescontinuacao): string {
  let t = `${a.alvo}; substituto=${a.substituto_tipo ? `${a.substituto_tipo}@${a.substituto}` : a.substituto}`;
  if (a.remover_apos) t += `; remover_apos=${a.remover_apos}`;
  if (a.motivo) t += `; motivo=${a.motivo}`;
  return t;
}

/** Os cabeçalhos de aviso de uma lista (vazia = nenhum). Datas: a mais cedo vence. */
export function cabecalhosDeDescontinuacao(avisos: AvisoDeDescontinuacao[]): Record<string, string> {
  if (avisos.length === 0) return {};
  const h: Record<string, string> = { [CABECALHO_DESCONTINUADO]: avisos.map(textoDoAviso).join(', ') };
  const desde = avisos.map((a) => a.desde).filter((d): d is string => !!d).sort()[0];
  const sai = avisos.map((a) => a.remover_apos).filter((d): d is string => !!d).sort()[0];
  // RFC 9745 pede data: sem `desde` (envelope v1 em transição) fica só o x-promo-descontinuado.
  if (desde) h['deprecation'] = `@${epoch(desde)}`;
  if (sai) h['sunset'] = new Date(epoch(sai) * 1000).toUTCString();
  return h;
}

/** Põe os avisos na resposta (2xx ou 422) sem mexer no corpo nem no status. */
export function comAvisos(res: Response, avisos: AvisoDeDescontinuacao[]): Response {
  if (avisos.length === 0) return res;
  for (const [k, v] of Object.entries(cabecalhosDeDescontinuacao(avisos))) res.headers.set(k, v);
  return res;
}
