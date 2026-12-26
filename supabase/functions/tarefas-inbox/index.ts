// Edge `tarefas-inbox` do sistema dono das tarefas. Deploy com verify_jwt = false
// (a autenticação é a assinatura HMAC). Segredo: PROMO_TAREFAS_WEBHOOK_SECRETS.
// Assinatura: PROMO_EVENTOS_ASSINATURA = estrito (padrão) | transicao (aceita
// também quem assina só o corpo cru, sem carimbo).
// Contrato: PROMO_TAREFAS_CONTRATO = off (padrão) | avisar | exigir (422 no
// formato único; contratos/registro.json).
// Envelope: PROMO_TAREFAS_ENVELOPE = v1 (padrão) | v2 | transicao (aceita o v1 e
// avisa; PROMO_TAREFAS_ENVELOPE_SUNSET=AAAA-MM-DD vira o cabeçalho Sunset).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { lerModoAssinatura, lerSegredos } from '../_shared/promo-tarefas/assinatura.ts';
import { criarBancoSupabase } from '../_shared/promo-tarefas/bancoSupabase.ts';
import { lerModoContrato } from '../_shared/promo-tarefas/eventos.ts';
import { lerModoEnvelope } from '../_shared/promo-tarefas/envelope.ts';
import { criarHandlerInbox } from '../_shared/promo-tarefas/inbox.ts';
import { lerData } from '../_shared/promo-tarefas/versionamento.ts';

// Dentro do guarda: assim o módulo pode ser importado em teste sem subir porta
// nem exigir SUPABASE_URL (EX-03).
if (import.meta.main) {
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  Deno.serve(criarHandlerInbox({
    segredos: lerSegredos(Deno.env.get('PROMO_TAREFAS_WEBHOOK_SECRETS')),
    banco: criarBancoSupabase(supabase),
    modoAssinatura: lerModoAssinatura(Deno.env.get('PROMO_EVENTOS_ASSINATURA')),
    modoContrato: lerModoContrato(Deno.env.get('PROMO_TAREFAS_CONTRATO')),
    modoEnvelope: lerModoEnvelope(Deno.env.get('PROMO_TAREFAS_ENVELOPE')),
    sunsetEnvelopeV1: lerData(Deno.env.get('PROMO_TAREFAS_ENVELOPE_SUNSET')),
  }));
}
