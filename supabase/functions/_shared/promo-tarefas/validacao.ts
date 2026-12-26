/**
 * Formato ÚNICO da recusa por validação (HTTP 422) em todas as edges do kit
 * (`tarefas-api`, `tarefas-inbox`, `eventos-inbox`):
 *
 *   {
 *     "erro": "contrato_invalido",          // o mesmo campo de sempre
 *     "codigo": "contrato_invalido",        // igual a `erro`, para quem lê o formato novo
 *     "mensagem": "texto curto em PT-BR",
 *     "campos": [
 *       { "campo": "dados.valor_total", "motivo": "obrigatorio", "mensagem": "..." }
 *     ]
 *   }
 *
 * `erro` continua existindo e com o mesmo valor: quem já lê `corpo.erro`
 * (bancadas, despachantes que gravam o corpo em `ultimo_erro`) não muda nada.
 * `campos` é sempre uma lista — vazia quando a recusa não é de um campo só
 * (ex.: coluna cheia). Contexto extra (`tipo`, `versao`, `detalhes`, `ok`,
 * `campo`) vai AO LADO destes quatro, nunca no lugar deles.
 *
 * Nada aqui carrega o VALOR recebido: só o caminho do campo e o motivo. O
 * valor pode ser dado pessoal, e o corpo da recusa acaba gravado no log do
 * remetente.
 */
import { z, type ZodError, type ZodIssue } from 'https://deno.land/x/zod@v3.22.4/mod.ts';

export const STATUS_VALIDACAO = 422;

/** Por que um campo foi recusado. Lista fechada: o remetente pode ramificar nela. */
export const MOTIVOS_DE_CAMPO = [
  'obrigatorio', // ausente ou null
  'tipo_invalido', // veio número onde se espera texto, lista onde se espera objeto...
  'vazio', // texto vazio, lista vazia
  'formato_invalido', // não é uuid, data, `dominio.fato`...
  'valor_invalido', // fora da lista de valores aceitos
  'nao_previsto', // campo que o contrato não tem (ou que a API não deixa mudar)
  'menor_que_minimo', // número/lista/texto abaixo do mínimo
  'regra_de_negocio', // o valor é bem formado, mas a regra do quadro/tarefa não deixa
] as const;

export type MotivoDoCampo = typeof MOTIVOS_DE_CAMPO[number];

export interface CampoInvalido {
  /** Caminho a partir da raiz do corpo: `dados.valor_total`, `patch.status`, `ids.pedido_id`. */
  campo: string;
  motivo: MotivoDoCampo;
  mensagem: string;
}

export interface ErroDeValidacao {
  erro: string;
  codigo: string;
  mensagem: string;
  campos: CampoInvalido[];
}

/** Zod da resposta 422: é o que os testes de contrato cobram de toda edge. */
export const CampoInvalidoSchema = z.object({
  campo: z.string().min(1),
  motivo: z.enum(MOTIVOS_DE_CAMPO),
  mensagem: z.string().min(1),
}).strict();

export const ErroDeValidacaoSchema = z.object({
  erro: z.string().regex(/^[a-z][a-z0-9_]*$/),
  codigo: z.string().regex(/^[a-z][a-z0-9_]*$/),
  mensagem: z.string().min(1),
  campos: z.array(CampoInvalidoSchema),
}).passthrough().refine((e) => e.erro === e.codigo, { message: 'erro_e_codigo_diferentes' });

const MENSAGEM_DO_MOTIVO: Record<MotivoDoCampo, string> = {
  obrigatorio: 'campo obrigatório ausente',
  tipo_invalido: 'tipo de valor errado',
  vazio: 'valor vazio',
  formato_invalido: 'formato inválido',
  valor_invalido: 'valor fora dos aceitos',
  nao_previsto: 'campo não previsto',
  menor_que_minimo: 'abaixo do mínimo',
  regra_de_negocio: 'a regra do quadro não permite',
};

/** Texto de cada código de recusa. Código sem texto aqui cai no genérico. */
export const MENSAGENS: Readonly<Record<string, string>> = {
  // envelope (tarefas-inbox e eventos-inbox)
  evento_id_invalido: 'evento_id ausente ou fora do formato uuid',
  tipo_invalido: 'tipo ausente ou fora do formato dominio.fato',
  dados_invalidos: 'dados tem de ser um objeto',
  ids_invalidos: 'ids tem de ser um objeto de textos com nomes terminados em _id',
  ocorrido_em_invalido: 'ocorrido_em tem de ser data/hora ISO 8601',
  envelope_invalido: 'envelope fora do contrato',
  // envelope v2
  correlacao_ausente: 'envelope v2 exige correlacao_id (uuid), no topo ou em ids',
  contrato_versao_ausente: 'envelope v2 exige versao explícita no corpo',
  ocorrido_em_ausente: 'envelope v2 exige ocorrido_em (data/hora ISO 8601)',
  ids_ausentes: 'envelope v2 exige ao menos um id de negócio em ids',
  // contrato do tipo (contratos/registro.json)
  contrato_invalido: 'corpo do evento fora do contrato registrado para tipo e versao',
  contrato_nao_registrado: 'tipo e versao sem contrato registrado',
  // tarefas-api: forma do pedido
  acao_desconhecida: 'acao tem de ser listar ou atualizar',
  responsavel_id_invalido: 'responsavel_id ausente ou fora do formato uuid',
  tarefa_id_invalido: 'tarefa_id ausente ou fora do formato uuid',
  autor_id_invalido: 'autor_id ausente ou fora do formato uuid',
  versao_invalida: 'versao tem de ser número inteiro',
  patch_invalido: 'patch tem de ser um objeto',
  // tarefas-api: regras do banco
  campo_nao_permitido: 'campo que a API não deixa mudar',
  campo_travado: 'campo travado pela regra que criou a tarefa',
  conclusao_por_evento: 'esta tarefa só conclui pelo evento da regra',
  checklist_obrigatorio: 'há item obrigatório do checklist pendente',
  coluna_cheia: 'a coluna de destino está cheia',
  limite_por_pessoa: 'o responsável já está no limite de tarefas da coluna',
  coluna_incoerente: 'coluna e status não combinam',
  motivo_cancelamento_obrigatorio: 'o quadro exige motivo para cancelar',
  motivo_cancelamento_invalido: 'motivo de cancelamento fora da lista do quadro',
  resultado_obrigatorio: 'o quadro exige resultado para concluir',
};

export function mensagemDo(codigo: string): string {
  return MENSAGENS[codigo] ?? 'pedido fora do contrato';
}

export function campo(caminho: string, motivo: MotivoDoCampo, mensagem?: string): CampoInvalido {
  return { campo: caminho, motivo, mensagem: mensagem ?? MENSAGEM_DO_MOTIVO[motivo] };
}

/** Os quatro campos do formato único, com o contexto extra ao lado (nunca por cima). */
export function erroDeValidacao<T extends Record<string, unknown>>(
  codigo: string,
  campos: CampoInvalido[] = [],
  extras?: T,
): ErroDeValidacao & T {
  return { ...(extras ?? {} as T), erro: codigo, codigo, mensagem: mensagemDo(codigo), campos };
}

export function respostaDeValidacao(
  codigo: string,
  campos: CampoInvalido[] = [],
  extras?: Record<string, unknown>,
): Response {
  return new Response(JSON.stringify(erroDeValidacao(codigo, campos, extras)), {
    status: STATUS_VALIDACAO,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

// -----------------------------------------------------------------------------
// Zod -> campos
// -----------------------------------------------------------------------------
function valorNoCaminho(entrada: unknown, caminho: ReadonlyArray<string | number>): unknown {
  let atual = entrada;
  for (const passo of caminho) {
    if (atual === null || typeof atual !== 'object') return undefined;
    atual = (atual as Record<string | number, unknown>)[passo];
  }
  return atual;
}

function textoDoCaminho(caminho: ReadonlyArray<string | number>): string {
  return caminho.reduce<string>(
    (acc, passo) => (typeof passo === 'number' ? `${acc}[${passo}]` : acc ? `${acc}.${passo}` : passo),
    '',
  ) || '(corpo)';
}

/** Motivo de um valor que não é o esperado, olhando o próprio valor. */
function motivoPeloValor(valor: unknown): MotivoDoCampo {
  if (valor === undefined || valor === null) return 'obrigatorio';
  if (valor === '') return 'vazio';
  if (typeof valor !== 'string') return 'tipo_invalido';
  return 'valor_invalido';
}

function motivoDaIssue(issue: ZodIssue, entrada: unknown): MotivoDoCampo {
  switch (issue.code) {
    case 'invalid_type':
      return issue.received === 'undefined' || issue.received === 'null' ? 'obrigatorio' : 'tipo_invalido';
    case 'too_small': {
      const valor = valorNoCaminho(entrada, issue.path);
      if ((typeof valor === 'string' || Array.isArray(valor)) && valor.length === 0) return 'vazio';
      return 'menor_que_minimo';
    }
    case 'invalid_string':
      return 'formato_invalido';
    case 'invalid_enum_value':
    case 'invalid_literal':
    case 'invalid_union_discriminator':
      return motivoPeloValor(valorNoCaminho(entrada, issue.path));
    case 'unrecognized_keys':
      return 'nao_previsto';
    default:
      return 'formato_invalido';
  }
}

/**
 * As issues do Zod viram `campos`, uma por caminho (a primeira vence: um texto
 * vazio falha no `min(1)` e no `regex`, e o motivo útil é `vazio`), na ordem
 * em que o Zod as achou. `entrada` é o corpo cru: é por ele que se distingue
 * "ausente" de "vazio" de "tipo errado" quando a issue não diz.
 */
export function camposDoZod(erro: ZodError, entrada: unknown): CampoInvalido[] {
  const vistos = new Set<string>();
  const campos: CampoInvalido[] = [];
  for (const issue of erro.issues) {
    const caminhos = issue.code === 'unrecognized_keys'
      ? issue.keys.map((k) => [...issue.path, k])
      : [issue.path];
    for (const caminho of caminhos) {
      const texto = textoDoCaminho(caminho);
      if (vistos.has(texto)) continue;
      vistos.add(texto);
      campos.push(campo(texto, motivoDaIssue(issue, entrada)));
    }
  }
  return campos;
}
