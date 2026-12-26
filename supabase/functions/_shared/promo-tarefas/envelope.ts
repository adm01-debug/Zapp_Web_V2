/**
 * Envelope v2 do kit de eventos (E014). O v1 (assinatura.ts + eventos.ts)
 * continua valendo: este arquivo só acrescenta o que o v2 cobra.
 *
 *  - `correlacao_id` acompanha o evento de ponta a ponta (um pedido, uma OS).
 *    Vem no topo do corpo OU dentro de `ids` — os dois chegam no mesmo lugar.
 *  - O recebedor aceita o nome CURTO de id do contrato antigo e grava o
 *    UNIVERSAL da Parte 2.5 (`pedido_id` -> `champions_pedido_id`).
 *  - O segredo de um destino pode guardar VÁRIAS chaves com NOME. O destino
 *    confere com todas; o despachante assina com a do `nome_chave` daquele
 *    destino (`evento_destinos.nome_chave`). Rotação = trocar um nome no
 *    banco, sem janela de apagão e sem redeploy.
 *  - `x-evento-contrato: <tipo>@<versao>` viaja no cabeçalho. É INFORMATIVO
 *    (aparece no log HTTP do destino): não entra na assinatura, logo ninguém
 *    o confere — quem manda é o corpo assinado.
 *
 * `versao` do envelope É a versão do contrato (contratos/registro.json é
 * indexado por tipo+versao). O v2 não cria um segundo campo para a mesma
 * coisa: cobra que `versao` venha explícita no corpo.
 */
import { UUID } from './http.ts';
import { campo, type CampoInvalido } from './validacao.ts';

export const CABECALHO_CONTRATO = 'x-evento-contrato';
export const CHAVE_PADRAO = 'ativa';

// -----------------------------------------------------------------------------
// Chaves com nome (rotação)
// -----------------------------------------------------------------------------
export type MapaDeChaves = Record<string, string>;

/**
 * Lê o valor de uma variável de segredo em três formatos:
 *  - texto puro, um ou vários separados por vírgula (v1)  -> ativa, ativa_2, ...
 *  - `{"ativa":"k1","proxima":"k2"}`                      -> ativa, proxima
 *  - `{"champions":{"ativa":"k1","proxima":"k2"}}`         -> champions.ativa, ...
 * JSON quebrado devolve mapa vazio (fail-closed: sem chave ninguém assina nem
 * confere, e o kit responde 500 `sem_segredo` em vez de aceitar sem conferir).
 */
export function lerChaves(valor: string | undefined | null): MapaDeChaves {
  const texto = (valor ?? '').trim();
  if (!texto) return {};
  const mapa: MapaDeChaves = {};
  // `[` tambem entra aqui: lista nao e mapa de chaves, e sem isso ela cairia no
  // formato v1 e viraria "segredo" picado na virgula.
  if (texto.startsWith('{') || texto.startsWith('[')) {
    let cru: unknown;
    try {
      cru = JSON.parse(texto);
    } catch {
      return {};
    }
    if (!cru || typeof cru !== 'object' || Array.isArray(cru)) return {};
    for (const [nome, v] of Object.entries(cru as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) {
        mapa[nome] = v.trim();
      } else if (v && typeof v === 'object' && !Array.isArray(v)) {
        for (const [sub, s] of Object.entries(v as Record<string, unknown>)) {
          if (typeof s === 'string' && s.trim()) mapa[`${nome}.${sub}`] = s.trim();
        }
      }
    }
    return mapa;
  }
  texto.split(',').map((s) => s.trim()).filter(Boolean)
    .forEach((s, i) => {
      mapa[i === 0 ? CHAVE_PADRAO : `${CHAVE_PADRAO}_${i + 1}`] = s;
    });
  return mapa;
}

/** Todas as chaves do mapa, sem repetir: é com elas que o destino confere. */
export function todasAsChaves(mapa: MapaDeChaves): string[] {
  return [...new Set(Object.values(mapa))];
}

/** A chave de um nome (o do destino). Nome vazio ou ausente = `ativa`. */
export function chaveNomeada(mapa: MapaDeChaves, nome?: string | null): string | undefined {
  return mapa[(nome ?? '').trim() || CHAVE_PADRAO];
}

// -----------------------------------------------------------------------------
// Apelidos de id
// -----------------------------------------------------------------------------
/**
 * Nome curto do contrato de 26/11 -> id universal da Parte 2.5. Acrescentar
 * aqui (e só aqui) quando aparecer outro produtor com nome curto.
 */
export const APELIDOS_DE_ID: Readonly<Record<string, string>> = {
  pedido_id: 'champions_pedido_id',
  os_id: 'design_os_id',
  compra_id: 'supply_pedido_compra_id',
};

/**
 * Troca o nome curto pelo universal. Se o universal já veio no corpo, ele
 * manda e o curto é descartado (não há como gravar dois valores no mesmo id).
 */
export function normalizarIds(ids: Record<string, string>): Record<string, string> {
  const saida: Record<string, string> = {};
  for (const [nome, valor] of Object.entries(ids)) {
    const universal = APELIDOS_DE_ID[nome];
    if (!universal) {
      saida[nome] = valor;
      continue;
    }
    if (ids[universal] === undefined) saida[universal] = valor;
  }
  return saida;
}

/** `ids` sem a correlação: é o que o contrato do tipo descreve (só ids de negócio). */
export function idsSemCorrelacao(ids: Record<string, string>): Record<string, string> {
  if (ids.correlacao_id === undefined) return ids;
  const { correlacao_id: _fora, ...resto } = ids;
  return resto;
}

// -----------------------------------------------------------------------------
// Correlação obrigatória (v2)
// -----------------------------------------------------------------------------
/**
 * `v1` aceita o envelope antigo; `v2` recusa (422) o que falta do v2;
 * `transicao` aceita o v1 mas avisa na resposta que ele está descontinuado
 * (ver versionamento.ts) — o degrau entre os dois, para migrar sem quebrar.
 */
export type ModoEnvelope = 'v1' | 'v2' | 'transicao';

/** PROMO_EVENTOS_ENVELOPE: `v2` cobra correlação; `transicao` avisa; qualquer outra coisa = v1. */
export function lerModoEnvelope(valor: string | undefined | null): ModoEnvelope {
  return valor === 'v2' || valor === 'transicao' ? valor : 'v1';
}

/** A correlação do evento, venha ela no topo do corpo ou dentro de `ids`. */
export function correlacaoDe(e: { correlacao_id?: string; ids: Record<string, string> }): string | undefined {
  return e.correlacao_id ?? e.ids.correlacao_id;
}

/**
 * O que o v2 cobra além do v1. Devolve o código da recusa (422) ou null.
 * Lê o corpo CRU de propósito: `lerEnvelope` normaliza `versao` ausente para 1
 * e `ocorrido_em` ausente para null, e o v2 existe justamente para não aceitar
 * esse silêncio.
 */
export function conferirEnvelopeV2(opts: {
  corpo: Record<string, unknown>;
  ids: Record<string, string>;
  correlacao_id?: string;
}): string | null {
  const c = opts.correlacao_id;
  if (!c || !UUID.test(c)) return 'correlacao_ausente';
  if (typeof opts.corpo.versao !== 'number') return 'contrato_versao_ausente';
  const quando = opts.corpo.ocorrido_em;
  if (typeof quando !== 'string' || Number.isNaN(Date.parse(quando))) return 'ocorrido_em_ausente';
  if (Object.keys(idsSemCorrelacao(opts.ids)).length === 0) return 'ids_ausentes';
  return null;
}

/** O campo de cada falta do v2, para a recusa 422 no formato único. */
export function camposDaFaltaV2(
  codigo: string,
  corpo: Record<string, unknown>,
  correlacao_id?: string,
): CampoInvalido[] {
  switch (codigo) {
    case 'correlacao_ausente':
      return [campo('correlacao_id', correlacao_id ? 'formato_invalido' : 'obrigatorio')];
    case 'contrato_versao_ausente':
      return [campo('versao', corpo.versao === undefined || corpo.versao === null ? 'obrigatorio' : 'tipo_invalido')];
    case 'ocorrido_em_ausente':
      return [campo('ocorrido_em', typeof corpo.ocorrido_em === 'string' ? 'formato_invalido' : 'obrigatorio')];
    case 'ids_ausentes':
      return [campo('ids', 'vazio', 'nenhum id de negócio')];
    default:
      return [];
  }
}
