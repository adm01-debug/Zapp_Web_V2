/**
 * Chave de negócio do evento (E015): o que decide se dois publishes são o MESMO
 * fato ou dois fatos diferentes.
 *
 * Por que existe: `eventos_publicar` colapsa dois publishes com a mesma chave em
 * um evento só. Isso evita a segunda conta a pagar quando o gatilho roda de novo,
 * mas apaga fato NOVO se a chave não carregar o que mudou. Os três casos medidos:
 * arte reprovada que volta (ciclo), pedido que sai em três remessas (remessa) e
 * pagamento estornado que precisa ser refeito (pagamento).
 *
 * O formato de cada tipo é declarado no registro de contratos
 * (`contratos/registro.json`, campo `chave_negocio`) e conferido por
 * `scripts/check-contratos.mjs`. Aqui ficam o leitor do formato e os construtores,
 * para o produtor não montar a chave à mão.
 *
 * Limite: o banco cobra chave NÃO VAZIA e unicidade por tipo; o formato por tipo é
 * cobrado aqui, em TypeScript. Produtor escrito em SQL ainda consegue gravar chave
 * fora do formato — quem fecha isso é a etapa de adoção de cada sistema, que passa
 * a usar estes construtores.
 */
import { registroDo } from './contrato.ts';

/** Um `{nome}` dentro do formato. `{ciclo}`, `{k}`, `{tentativa}` e `{versao}` só aceitam número. */
const PLACEHOLDER = /^\{([a-z][a-z0-9_]*)\}$/;
const SO_NUMERO = ['ciclo', 'k', 'parcela', 'tentativa', 'remessa', 'versao'];
/** Pedaço de chave: id, uuid, número ou código. Nunca `:`, que separa os campos. */
const VALOR = '[A-Za-z0-9_.-]+';
const LITERAL = /^[a-z][a-z0-9_]*$/;

/** Tipos cujo fato se repete por ciclo e cuja chave TEM de terminar em `:v<n>`. */
export const TIPOS_COM_CICLO = ['os.fechada', 'triagem.ok', 'gravacao.concluida'] as const;

function escapar(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Confere se um formato declarado no registro é legível por este módulo.
 * Devolve o motivo, ou null quando está bom.
 */
export function conferirFormatoDeclarado(formato: string): string | null {
  if (!formato || formato !== formato.trim()) return 'formato_vazio_ou_com_espaco';
  const campos = formato.split(':');
  if (campos.length < 2) return 'formato_sem_dois_campos';
  let temPlaceholder = false;
  for (const campo of campos) {
    if (!campo) return 'campo_vazio';
    const partes = campo.match(/\{[^{}]*\}|[^{}]+/g) ?? [];
    if (partes.join('') !== campo) return `campo_invalido:${campo}`;
    for (const parte of partes) {
      if (parte.startsWith('{')) {
        if (!PLACEHOLDER.test(parte)) return `placeholder_invalido:${parte}`;
        temPlaceholder = true;
      } else if (!LITERAL.test(parte)) {
        return `literal_invalido:${parte}`;
      }
    }
  }
  return temPlaceholder ? null : 'formato_sem_placeholder';
}

/** Formato declarado → expressão que a chave tem de casar inteira. */
export function padraoDaChave(formato: string): RegExp {
  const motivo = conferirFormatoDeclarado(formato);
  if (motivo) throw new Error(`formato_de_chave_invalido: ${formato} (${motivo})`);
  const corpo = formato.split(':').map((campo) =>
    (campo.match(/\{[^{}]*\}|[^{}]+/g) ?? []).map((parte) => {
      const m = parte.match(PLACEHOLDER);
      if (!m) return escapar(parte);
      return SO_NUMERO.includes(m[1]) ? '\\d+' : VALOR;
    }).join('')
  ).join(':');
  return new RegExp(`^${corpo}$`);
}

/** Formato declarado para o tipo, ou undefined quando o registro não declara. */
export function formatoDaChave(tipo: string, versao = 1): string | undefined {
  return registroDo(tipo, versao)?.chave_negocio;
}

/**
 * Confere a chave de um publish. Devolve o motivo da recusa, ou null quando passa.
 * Motivos: `chave_ausente`, `chave_invalida`, `chave_sem_ciclo`,
 * `chave_fora_do_formato:<formato>`.
 */
export function conferirChaveNegocio(tipo: string, versao: number, chave: unknown): string | null {
  if (typeof chave !== 'string' || !chave.trim()) return 'chave_ausente';
  const valor = chave.trim();
  if (valor !== chave || valor.length > 200 || !/^[A-Za-z0-9_.:-]+$/.test(valor)) return 'chave_invalida';
  const formato = formatoDaChave(tipo, versao);
  if (formato) {
    return padraoDaChave(formato).test(valor) ? null : `chave_fora_do_formato:${formato}`;
  }
  if ((TIPOS_COM_CICLO as readonly string[]).includes(tipo) && !/:v\d+$/.test(valor)) {
    return 'chave_sem_ciclo';
  }
  if (!valor.includes(':')) return 'chave_invalida';
  return null;
}

// --- construtores: o produtor usa estes, não concatenação à mão ---------------

/** `venda:{id}` — a venda aprovada do Champions. */
export function chaveVenda(id: string): string {
  return `venda:${id}`;
}

/** `os:{id}:v{ciclo}` — cada reabertura/reciclo da O.S. é um ciclo novo. */
export function chaveOs(id: string, ciclo: number): string {
  return `os:${id}:v${ciclo}`;
}

/** `pedido:{id}:remessa:{remessa_id}` — entrega parcial: uma chave por remessa. */
export function chavePedidoRemessa(pedidoId: string, remessaId: string): string {
  return `pedido:${pedidoId}:remessa:${remessaId}`;
}

/**
 * `compra:{oc}:parcela:{k}:pagamento:{pagamento_id}` — com o pagamento_id, o
 * repagamento depois de um estorno publica evento NOVO em vez de ser engolido.
 */
export function chavePagamento(oc: string, parcela: number, pagamentoId: string): string {
  return `compra:${oc}:parcela:${parcela}:pagamento:${pagamentoId}`;
}
