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
 *
 * Validação: envelope fora do contrato (EnvelopeSchema) → 422 no formato único
 * de validacao.ts. `modoContrato` (padrão `off`, nada muda) confere também o
 * corpo contra contratos/registro.json, como o `eventos-inbox`: `avisar` só
 * registra, `exigir` recusa com 422.
 *
 * Versão (versionamento.ts): `modoEnvelope` (padrão `v1`, nada muda) segue a
 * mesma regra do `eventos-inbox` — `v2` recusa o que falta, `transicao` aceita
 * e avisa — e toda versão de contrato marcada `descontinuado` no registro
 * continua aceita, com os cabeçalhos Deprecation/Sunset/x-promo-descontinuado.
 */
import type { BancoTarefas } from './banco.ts';
import type { ModoAssinatura } from './assinatura.ts';
import { json, lerPostAssinado, type LogErro, motivoDoErro, registradorDe } from './http.ts';
import { type ModoEnvelope, normalizarIds } from './envelope.ts';
import {
  conferirContratoDoEnvelope,
  conferirVersaoDoEnvelope,
  lerEnvelope,
  type ModoContrato,
  recusaDoEnvelope,
  registrarAvisos,
} from './eventos.ts';
import type { Registro } from './contratos.gerado.ts';
import { comAvisos } from './versionamento.ts';

export function criarHandlerInbox(opts: {
  segredos: string[];
  /** 'transicao' aceita também o dialeto sem carimbo (ver assinatura.ts); padrão 'estrito'. */
  modoAssinatura?: ModoAssinatura;
  /** Quanto cobra do contrato registrado: `off` (padrão) | `avisar` | `exigir`. */
  modoContrato?: ModoContrato;
  /** `v1` (padrão) | `v2` | `transicao`, como no eventos-inbox. */
  modoEnvelope?: ModoEnvelope;
  /** Fim prometido do envelope v1 (AAAA-MM-DD) no modo `transicao`: vira `Sunset`. */
  sunsetEnvelopeV1?: string;
  /** Só para teste: registro com versões marcadas `descontinuado`. Padrão: o gerado. */
  registro?: Registro;
  banco: BancoTarefas;
  agoraMs?: () => number;
  logErro?: LogErro;
}): (req: Request) => Promise<Response> {
  return async (req) => {
    const lido = await lerPostAssinado(req, opts.segredos, opts.agoraMs?.(), opts.modoAssinatura);
    if ('resposta' in lido) return lido.resposta;
    const lidoEnvelope = lerEnvelope(lido.corpo);
    if ('erro' in lidoEnvelope) return recusaDoEnvelope(lidoEnvelope);
    // O contrato descreve ids universais: confere com os apelidos já trocados,
    // sem mudar o que vai para as regras (elas recebem os ids como vieram).
    const universal = { ...lidoEnvelope.envelope, ids: normalizarIds(lidoEnvelope.envelope.ids) };
    const log = registradorDe(opts.logErro);
    const versao = conferirVersaoDoEnvelope({
      corpo: lido.corpo,
      envelope: universal,
      modo: opts.modoEnvelope ?? 'v1',
      sunsetV1: opts.sunsetEnvelopeV1,
      registro: opts.registro,
    });
    if ('recusa' in versao) return versao.recusa;
    const { avisos } = versao;
    registrarAvisos(log, 'tarefas-inbox', avisos, universal.evento_id);
    const recusa = conferirContratoDoEnvelope({
      envelope: universal,
      modo: opts.modoContrato ?? 'off',
      log,
      rotulo: 'tarefas-inbox',
    });
    if (recusa) return comAvisos(recusa, avisos);
    const { evento_id, tipo, origem, ids, dados } = lidoEnvelope.envelope;
    try {
      const resultado = await opts.banco.processarEvento({
        evento_id,
        tipo,
        origem,
        // ids universais (Parte 2.5) ficam disponíveis às regras como campos de `dados`
        dados: { ...ids, ...dados },
      });
      // Tipo que nada aqui usa: 200 (a entrega deu certo), com o motivo na resposta e no log.
      if (resultado.sem_tratador) log('tarefas-inbox: sem_tratador', tipo, evento_id);
      return comAvisos(json({ ok: true, ...resultado }), avisos);
    } catch (erro) {
      // 500 = o remetente tenta de novo; a trava 1 garante que a nova tentativa não duplica.
      log('tarefas-inbox: falha ao processar', tipo, evento_id, motivoDoErro(erro));
      return json({ erro: 'falha_ao_processar' }, 500);
    }
  };
}
