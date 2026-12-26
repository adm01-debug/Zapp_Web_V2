// Edge `eventos-inbox`: recebedor genérico da malha (grava em evento_inbox sem duplicar).
// Deploy com verify_jwt = false (a autenticação é a assinatura HMAC).
// Segredo: PROMO_EVENTOS_WEBHOOK_SECRETS — texto (vários por vírgula = rotação) ou
// chaves com nome: {"ativa":"...","proxima":"..."} / {"champions":{"ativa":"..."}}.
// Contrato: PROMO_EVENTOS_CONTRATO = off (padrão) | avisar | exigir (422 no formato único; contratos/registro.json).
// Envelope: PROMO_EVENTOS_ENVELOPE = v1 (padrão) | v2 (cobra correlacao_id)
//   | transicao (aceita o v1 e avisa: x-promo-descontinuado; com
//   PROMO_EVENTOS_ENVELOPE_SUNSET=AAAA-MM-DD também o cabeçalho Sunset).
// Assinatura: PROMO_EVENTOS_ASSINATURA = estrito (padrão, só HMAC com x-timestamp)
//   | transicao (aceita também quem assina só o corpo cru, sem carimbo — sem
//   proteção contra réplica; é o dialeto de Champions, Gifts, Design e Estoki).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { lerModoAssinatura } from '../_shared/promo-tarefas/assinatura.ts';
import { lerChaves, lerModoEnvelope, todasAsChaves } from '../_shared/promo-tarefas/envelope.ts';
import { criarCaixaSupabase, criarHandlerRecebedor, lerModoContrato } from '../_shared/promo-tarefas/eventos.ts';
import { lerData } from '../_shared/promo-tarefas/versionamento.ts';

// Dentro do guarda: assim o módulo pode ser importado em teste sem subir porta
// nem exigir SUPABASE_URL (EX-03).
if (import.meta.main) {
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  Deno.serve(criarHandlerRecebedor({
    segredos: todasAsChaves(lerChaves(Deno.env.get('PROMO_EVENTOS_WEBHOOK_SECRETS'))),
    caixa: criarCaixaSupabase(supabase),
    // PROMO_EVENTOS_CONTRATO: off (padrao, nada muda) | avisar (log) | exigir (422).
    modoContrato: lerModoContrato(Deno.env.get('PROMO_EVENTOS_CONTRATO')),
    // PROMO_EVENTOS_ENVELOPE: v1 (padrao, nada muda) | v2 (correlacao obrigatoria)
    // | transicao (aceita v1 e avisa que sai).
    modoEnvelope: lerModoEnvelope(Deno.env.get('PROMO_EVENTOS_ENVELOPE')),
    sunsetEnvelopeV1: lerData(Deno.env.get('PROMO_EVENTOS_ENVELOPE_SUNSET')),
    // PROMO_EVENTOS_ASSINATURA: estrito (padrao, nada muda) | transicao (aceita
    // tambem o dialeto sem carimbo, que e o que os emissores de hoje mandam).
    modoAssinatura: lerModoAssinatura(Deno.env.get('PROMO_EVENTOS_ASSINATURA')),
  }));
}
