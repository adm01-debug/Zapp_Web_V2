/**
 * tarefas-inbox — recebe os eventos da malha e cria/conclui tarefas pelas regras.
 *
 * Envelope (o mesmo do kit de eventos, RB-004):
 *   { "evento_id": uuid, "tipo": "pagamento.solicitado", "origem": "supply",
 *     "ids": { "supply_pedido_compra_id": ... }, "dados": { ... } }
 * Os `ids` entram nas regras como campos de `dados` (os de `dados` vencem).
 *
 * Três travas contra duplicata (anexo de tarefas §2.3), todas na função SQL:
 *   1. `tarefa_inbox.evento_id` único → o mesmo evento reenviado responde 200 e não faz nada;
 *   2. `tarefas.chave_idempotencia` única (`regra:chave_de_negocio`) → dois eventos do mesmo fato, uma tarefa;
 *   3. conclusão por evento só mexe em tarefa aberta → o segundo "efetuado" não reabre nem duplica.
 */
import type { BancoTarefas } from './banco.ts';
import type { ModoAssinatura } from './assinatura.ts';
import { json, lerPostAssinado, type LogErro, motivoDoErro, registradorDe } from './http.ts';
import { lerEnvelope } from './eventos.ts';

export function criarHandlerInbox(opts: {
  segredos: string[];
  /** 'transicao' aceita também o dialeto sem carimbo (ver assinatura.ts); padrão 'estrito'. */
  modoAssinatura?: ModoAssinatura;
  banco: BancoTarefas;
  agoraMs?: () => number;
  logErro?: LogErro;
}): (req: Request) => Promise<Response> {
  return async (req) => {
    const lido = await lerPostAssinado(req, opts.segredos, opts.agoraMs?.(), opts.modoAssinatura);
    if ('resposta' in lido) return lido.resposta;
    const lidoEnvelope = lerEnvelope(lido.corpo);
    if ('erro' in lidoEnvelope) return json({ erro: lidoEnvelope.erro }, 400);
    const { evento_id, tipo, origem, ids, dados } = lidoEnvelope.envelope;
    try {
      const resultado = await opts.banco.processarEvento({
        evento_id,
        tipo,
        origem,
        // ids universais (Parte 2.5) ficam disponíveis às regras como campos de `dados`
        dados: { ...ids, ...dados },
      });
      return json({ ok: true, ...resultado });
    } catch (erro) {
      // 500 = o remetente tenta de novo; a trava 1 garante que a nova tentativa não duplica.
      registradorDe(opts.logErro)('tarefas-inbox: falha ao processar', tipo, evento_id, motivoDoErro(erro));
      return json({ erro: 'falha_ao_processar' }, 500);
    }
  };
}
