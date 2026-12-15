// Edge `eventos-inbox`: recebedor da malha de eventos do ecossistema Promo.
//
// Por que existe: o DP V3 publica `colaborador.criado/atualizado/desligado` e o
// coordenador do ecossistema pediu, no mural (14/12 22:57), a porta de entrada de
// cada sistema consumidor. Sem ela o DP tem "0 destinos" e o espelho de
// colaboradores do canal (`external_collaborators`) ficava vazio, entao o aviso a
// colaborador nao tinha destino no WhatsApp.
//
// Contrato (kit promo-tarefas 0.19.1, `_shared/promo-tarefas/` copiado sem alteracao):
//  - POST com `x-timestamp` + `x-webhook-signature: sha256=<hmac>` sobre `${ts}.${corpo}`;
//  - envelope unico `{ evento_id, tipo, versao, origem, ocorrido_em, ids, dados }`;
//  - dedup pelo `evento_id` unico em `evento_inbox` (200 com `repetido: true`).
//
// Deploy com verify_jwt = false: a autenticacao e a assinatura HMAC, nao JWT.
// Segredos: PROMO_EVENTOS_WEBHOOK_SECRETS (varios por virgula = rotacao sem parada).
// Sem segredo a funcao e fail-closed (500 `sem_segredo`, nada e gravado).
// Modos opcionais do kit: PROMO_EVENTOS_CONTRATO (off|avisar|exigir),
// PROMO_EVENTOS_ENVELOPE (v1|v2) e PROMO_EVENTOS_ASSINATURA (estrito|transicao).
import { createClient } from 'npm:@supabase/supabase-js@2.87.1';
import { lerModoAssinatura, lerSegredos } from '../_shared/promo-tarefas/assinatura.ts';
import { lerModoEnvelope } from '../_shared/promo-tarefas/envelope.ts';
import { criarHandlerRecebedor, lerModoContrato } from '../_shared/promo-tarefas/eventos.ts';
import { comEspelhoDeColaboradores, criarCaixaSupabase, type ClienteRpc } from './caixa.ts';

/** Monta o handler com o cliente ja pronto (o teste injeta um fake). */
export function criarHandler(cliente: ClienteRpc, env: (nome: string) => string | undefined = (n) => Deno.env.get(n)) {
  const caixa = comEspelhoDeColaboradores(criarCaixaSupabase(cliente), cliente);
  return criarHandlerRecebedor({
    segredos: lerSegredos(env('PROMO_EVENTOS_WEBHOOK_SECRETS')),
    caixa,
    modoContrato: lerModoContrato(env('PROMO_EVENTOS_CONTRATO')),
    modoEnvelope: lerModoEnvelope(env('PROMO_EVENTOS_ENVELOPE')),
    modoAssinatura: lerModoAssinatura(env('PROMO_EVENTOS_ASSINATURA')),
  });
}

// Dentro do guarda: o modulo pode ser importado em teste sem subir porta nem exigir
// SUPABASE_URL.
if (import.meta.main) {
  const cliente = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  }) as unknown as ClienteRpc;
  Deno.serve(criarHandler(cliente));
}