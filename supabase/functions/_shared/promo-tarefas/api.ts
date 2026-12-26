/**
 * tarefas-api — leitura e mudança das tarefas por outro sistema (ex.: "Minhas
 * tarefas" do Zapp, anexo de tarefas §2.4), sempre por POST assinado:
 *
 *   { "acao": "listar",    "responsavel_id": uuid, "desde_seq": 0 }
 *   { "acao": "atualizar", "tarefa_id": uuid, "versao": 3, "autor_id": uuid,
 *     "patch": { "status": "doing", "prazo": "..." } }
 *
 * Quem decide conflito é a `versao` (versão velha → 409). Campo travado, campo
 * fora da lista, "concluir à mão" uma tarefa que só fecha por evento e mover
 * para coluna cheia ou além do limite por pessoa do quadro (A-05), cancelar sem
 * motivo da lista do quadro (A-04, `patch.motivo_cancelamento`) e concluir sem o
 * resultado que o quadro exige (A-06, `patch.resultado`) → 422.
 *
 * Pedido fora do contrato (`PedidoApiSchema`: acao, ids uuid, versao inteira,
 * patch objeto) também é 422. Toda recusa 422 sai no formato único de
 * `validacao.ts` (`erro`, `codigo`, `mensagem`, `campos`).
 */
import { z, type ZodError } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import type { BancoTarefas, ResultadoAtualizacao } from './banco.ts';
import { json, lerPostAssinado, type LogErro, motivoDoErro, registradorDe, UUID } from './http.ts';
import { campo, camposDoZod, type CampoInvalido, respostaDeValidacao } from './validacao.ts';

const STATUS_HTTP: Record<string, number> = {
  nao_encontrada: 404,
  versao_desatualizada: 409,
};

/** Recusa do banco que é validação (422), com o campo do `patch` que a causou. */
const CAMPO_DA_RECUSA: Record<string, (r: ResultadoAtualizacao) => CampoInvalido[]> = {
  campo_nao_permitido: (r) => [campo(`patch.${r.campo ?? '?'}`, 'nao_previsto', 'campo que a API não deixa mudar')],
  campo_travado: (r) => [campo(`patch.${r.campo ?? '?'}`, 'regra_de_negocio', 'campo travado pela regra')],
  conclusao_por_evento: () => [campo('patch.status', 'regra_de_negocio', 'só conclui pelo evento da regra')],
  checklist_obrigatorio: () => [campo('patch.status', 'regra_de_negocio', 'checklist obrigatório pendente')],
  coluna_cheia: () => [],
  limite_por_pessoa: () => [],
  coluna_incoerente: () => [],
  motivo_cancelamento_obrigatorio: () => [campo('patch.motivo_cancelamento', 'obrigatorio')],
  motivo_cancelamento_invalido: () => [campo('patch.motivo_cancelamento', 'valor_invalido')],
  resultado_obrigatorio: () => [campo('patch.resultado', 'obrigatorio')],
};

// -----------------------------------------------------------------------------
// Contrato do pedido (zod)
// -----------------------------------------------------------------------------
const Uuid = z.string().min(1).regex(UUID);

/** `desde_seq` ausente, negativo ou não numérico vira 0 (como sempre foi). */
export const PedidoListarSchema = z.object({
  acao: z.literal('listar'),
  responsavel_id: Uuid,
  desde_seq: z.unknown().transform((v) => (typeof v === 'number' && v >= 0 ? v : 0)),
});

export const PedidoAtualizarSchema = z.object({
  acao: z.literal('atualizar'),
  tarefa_id: Uuid,
  autor_id: Uuid,
  versao: z.number().int(),
  patch: z.record(z.unknown()),
});

/** O pedido da tarefas-api. Chave fora do contrato é descartada (como sempre foi). */
export const PedidoApiSchema = z.discriminatedUnion('acao', [PedidoListarSchema, PedidoAtualizarSchema]);
export type PedidoApi = z.infer<typeof PedidoApiSchema>;

/** Código da recusa: o do primeiro campo que falhou, na ordem em que a API sempre conferiu. */
const CODIGO_POR_CAMPO: Array<[string, string]> = [
  ['acao', 'acao_desconhecida'],
  ['responsavel_id', 'responsavel_id_invalido'],
  ['tarefa_id', 'tarefa_id_invalido'],
  ['autor_id', 'autor_id_invalido'],
  ['versao', 'versao_invalida'],
  ['patch', 'patch_invalido'],
];

function codigoDoErro(erro: ZodError): string {
  for (const [nome, codigo] of CODIGO_POR_CAMPO) {
    if (erro.issues.some((i) => i.path[0] === nome)) return codigo;
  }
  return 'acao_desconhecida';
}

/** Valida o corpo da tarefas-api: o pedido tipado, ou a recusa no formato único (422). */
export function lerPedidoApi(corpo: Record<string, unknown>): { pedido: PedidoApi } | { recusa: Response } {
  const r = PedidoApiSchema.safeParse(corpo);
  if (r.success) return { pedido: r.data };
  return { recusa: respostaDeValidacao(codigoDoErro(r.error), camposDoZod(r.error, corpo)) };
}

export function criarHandlerApi(opts: {
  segredos: string[];
  banco: BancoTarefas;
  agoraMs?: () => number;
  logErro?: LogErro;
}): (req: Request) => Promise<Response> {
  return async (req) => {
    const lido = await lerPostAssinado(req, opts.segredos, opts.agoraMs?.());
    if ('resposta' in lido) return lido.resposta;
    const lidoPedido = lerPedidoApi(lido.corpo);
    if ('recusa' in lidoPedido) return lidoPedido.recusa;
    const c = lidoPedido.pedido;
    try {
      if (c.acao === 'listar') {
        return json({ ok: true, ...(await opts.banco.listar({ responsavel_id: c.responsavel_id, desde_seq: c.desde_seq }) as object) });
      }
      const r = await opts.banco.atualizar({
        tarefa_id: c.tarefa_id,
        versao: c.versao,
        patch: c.patch,
        autor_id: c.autor_id,
      });
      if (r.ok) return json(r, 200);
      const camposDaRecusa = CAMPO_DA_RECUSA[r.erro ?? ''];
      // Recusa de regra = validação: formato único, com `ok`, `campo` e `versao` do banco ao lado.
      if (camposDaRecusa) return respostaDeValidacao(r.erro!, camposDaRecusa(r), r as unknown as Record<string, unknown>);
      return json(r, STATUS_HTTP[r.erro ?? ''] ?? 400);
    } catch (erro) {
      registradorDe(opts.logErro)('tarefas-api: falha', c.acao, motivoDoErro(erro));
      return json({ erro: 'falha_interna' }, 500);
    }
  };
}
