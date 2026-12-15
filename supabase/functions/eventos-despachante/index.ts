// Edge `eventos-despachante`: entrega a outbox aos destinos, assinada.
// Chamada pelo cron (pg_cron + pg_net) a cada minuto com `x-cron-secret`.
// Segredos: PROMO_EVENTOS_CRON_SECRET e um por destino (nome em evento_destinos.segredo_env).
// O segredo do destino pode guardar várias chaves com nome ({"ativa":"...","proxima":"..."});
// a usada é a de evento_destinos.nome_chave.
// Deploy com verify_jwt = false (a autenticação é o x-cron-secret).
import { createClient } from 'npm:@supabase/supabase-js@2.87.1';
import { criarFilaSupabase, criarHandlerDespachante } from '../_shared/promo-tarefas/eventos.ts';

// Só variáveis com o prefixo do kit podem ser lidas como segredo de destino.
const segredoDe = (nome: string) => (nome.startsWith('PROMO_EVENTOS_') ? Deno.env.get(nome) : undefined);

// Dentro do guarda: assim o módulo pode ser importado em teste sem subir porta
// nem exigir SUPABASE_URL (EX-03).
if (import.meta.main) {
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  Deno.serve(criarHandlerDespachante({
    segredoCron: Deno.env.get('PROMO_EVENTOS_CRON_SECRET'),
    fila: criarFilaSupabase(supabase),
    segredoDe,
  }));
}
