// Edge `eventos-inbox`: recebedor genérico da malha (grava em evento_inbox sem duplicar).
// Deploy com verify_jwt = false (a autenticação é a assinatura HMAC).
// Segredo: PROMO_EVENTOS_WEBHOOK_SECRETS — texto (vários por vírgula = rotação) ou
// chaves com nome: {"ativa":"...","proxima":"..."} / {"champions":{"ativa":"..."}}.
// Contrato: PROMO_EVENTOS_CONTRATO = off (padrão) | avisar | exigir (contratos/registro.json).
// Envelope: PROMO_EVENTOS_ENVELOPE = v1 (padrão) | v2 (cobra correlacao_id).
// Assinatura: PROMO_EVENTOS_ASSINATURA = estrito (padrão, só HMAC com x-timestamp)
//   | transicao (aceita também quem assina só o corpo cru, sem carimbo — sem
//   proteção contra réplica; é o dialeto de Champions, Gifts, Design e Estoki).
//
// A caixa é a do kit (`criarCaixaSupabase`, RPC `eventos_receber`), embrulhada pelo
// efeito do Zapp (`comEspelhoDeColaboradores`): o DP publica
// `colaborador.criado/atualizado/desligado` e sem o espelho em `external_collaborators`
// o aviso a colaborador fica sem destino no WhatsApp.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { lerModoAssinatura } from '../_shared/promo-tarefas/assinatura.ts';
import { lerChaves, lerModoEnvelope, todasAsChaves } from '../_shared/promo-tarefas/envelope.ts';
import { criarCaixaSupabase, criarHandlerRecebedor, lerModoContrato } from '../_shared/promo-tarefas/eventos.ts';
import { type ClienteRpc, comEspelhoDeColaboradores } from './caixa.ts';

/** Monta o handler com o cliente ja pronto (o teste injeta um fake). */
export function criarHandler(
  cliente: ClienteRpc,
  env: (nome: string) => string | undefined = (n) => Deno.env.get(n),
) {
  const caixa = comEspelhoDeColaboradores(criarCaixaSupabase(cliente), cliente);
  return criarHandlerRecebedor({
    segredos: todasAsChaves(lerChaves(env('PROMO_EVENTOS_WEBHOOK_SECRETS'))),
    caixa,
    // PROMO_EVENTOS_CONTRATO: off (padrao, nada muda) | avisar (log) | exigir (422).
    modoContrato: lerModoContrato(env('PROMO_EVENTOS_CONTRATO')),
    // PROMO_EVENTOS_ENVELOPE: v1 (padrao, nada muda) | v2 (correlacao obrigatoria).
    modoEnvelope: lerModoEnvelope(env('PROMO_EVENTOS_ENVELOPE')),
    // PROMO_EVENTOS_ASSINATURA: estrito (padrao, nada muda) | transicao (aceita
    // tambem o dialeto sem carimbo, que e o que os emissores de hoje mandam).
    modoAssinatura: lerModoAssinatura(env('PROMO_EVENTOS_ASSINATURA')),
  });
}

// Dentro do guarda: assim o módulo pode ser importado em teste sem subir porta
// nem exigir SUPABASE_URL (EX-03).
if (import.meta.main) {
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  }) as unknown as ClienteRpc;

  Deno.serve(criarHandler(supabase));
}
