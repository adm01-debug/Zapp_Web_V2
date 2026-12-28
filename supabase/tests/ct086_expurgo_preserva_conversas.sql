-- ct086_expurgo_preserva_conversas — prova de 20261213180000_ct086_expurgo_preserva_conversas.sql
--
-- O QUE PROVA. O expurgo definitivo da lixeira nunca apaga interação: contato com mensagem,
-- histórico de consentimento ou ligação fica na lixeira intacto; só o contato vencido e sem
-- nenhuma interação é apagado. Superfície mínima criada à mão (roles, auth.uid, contacts e três
-- tabelas de interação com o mesmo ON DELETE de produção: CASCADE em messages e
-- contact_consent_history, SET NULL em calls). A migration é aplicada 2x (reaplicável).
--   T1-T5 só o contato A (vencido, sem interação) some; mensagem, consentimento e ligação ficam;
--   T6    pedir só contato com conversa -> recusa 22023, nada apagado;
--   T7    contato com menos de 30 dias -> recusa 22023;
--   T8    authenticated não executa contact_has_interactions.
--
-- COMO RODA (Postgres descartável):
--   docker run --rm -d --name zapp-ct086 -v "$PWD:/repo:ro" -e POSTGRES_PASSWORD=test_only postgres:17-alpine
--   docker exec -i zapp-ct086 psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
--     -v mig=/repo/supabase/migrations/20261213180000_ct086_expurgo_preserva_conversas.sql \
--     < supabase/tests/ct086_expurgo_preserva_conversas.sql
-- VERMELHO esperado no estado anterior: com a função de 20261213173000 no lugar, T2/T3 falham
-- (o DELETE em contacts leva a mensagem de B em cascata).

\if :{?mig}
\else
  \set mig 'supabase/migrations/20261213180000_ct086_expurgo_preserva_conversas.sql'
\endif

DO $$ BEGIN CREATE ROLE anon; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE authenticated; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE service_role; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-0000000000aa'::uuid $$;
CREATE TABLE public.contacts (id uuid PRIMARY KEY, deleted_at timestamptz);
CREATE TABLE public.messages (id serial PRIMARY KEY, contact_id uuid REFERENCES public.contacts(id) ON DELETE CASCADE, body text);
CREATE TABLE public.contact_consent_history (id serial PRIMARY KEY, contact_id uuid REFERENCES public.contacts(id) ON DELETE CASCADE);
CREATE TABLE public.calls (id serial PRIMARY KEY, contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL);
CREATE TABLE public.copilot_sessions (contact_id uuid); CREATE TABLE public.copilot_feedback (contact_id uuid);
CREATE TABLE public.copilot_help_requests (contact_id uuid); CREATE TABLE public.copilot_outcomes (contact_id uuid);
CREATE TABLE public.copilot_conversation_scores (contact_id uuid);
CREATE FUNCTION public.is_admin_or_supervisor(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION public.contact_trash_purge_after(timestamptz) RETURNS timestamptz LANGUAGE sql AS $$ SELECT $1 + interval '30 days' $$;
\i :mig
\i :mig
-- A: sem interação, vencido -> apaga. B: com mensagem. C: com consentimento. D: com ligação. E: recente, sem interação.
INSERT INTO public.contacts VALUES
 ('00000000-0000-0000-0000-00000000000a', now()-interval '40 days'),
 ('00000000-0000-0000-0000-00000000000b', now()-interval '40 days'),
 ('00000000-0000-0000-0000-00000000000c', now()-interval '40 days'),
 ('00000000-0000-0000-0000-00000000000d', now()-interval '40 days'),
 ('00000000-0000-0000-0000-00000000000e', now()-interval '5 days');
INSERT INTO public.messages(contact_id, body) VALUES ('00000000-0000-0000-0000-00000000000b','oi');
INSERT INTO public.contact_consent_history(contact_id) VALUES ('00000000-0000-0000-0000-00000000000c');
INSERT INTO public.calls(contact_id) VALUES ('00000000-0000-0000-0000-00000000000d');
DO $$
DECLARE n int;
BEGIN
  n := public.purge_contacts(ARRAY['00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-00000000000d','00000000-0000-0000-0000-00000000000e']::uuid[]);
  IF n <> 1 THEN RAISE EXCEPTION 'T1: esperava 1 apagado, veio %', n; END IF;
  IF EXISTS (SELECT 1 FROM public.contacts WHERE id='00000000-0000-0000-0000-00000000000a') THEN RAISE EXCEPTION 'T1: A deveria sumir'; END IF;
  IF (SELECT count(*) FROM public.contacts) <> 4 THEN RAISE EXCEPTION 'T2: B, C, D, E deveriam ficar'; END IF;
  IF (SELECT count(*) FROM public.messages) <> 1 THEN RAISE EXCEPTION 'T3: mensagem de B sumiu'; END IF;
  IF (SELECT count(*) FROM public.contact_consent_history) <> 1 THEN RAISE EXCEPTION 'T4: consentimento de C sumiu'; END IF;
  IF (SELECT contact_id FROM public.calls) IS NULL THEN RAISE EXCEPTION 'T5: ligacao de D ficou orfa'; END IF;
  RAISE NOTICE 'T1-T5 ok';
  BEGIN
    PERFORM public.purge_contacts(ARRAY['00000000-0000-0000-0000-00000000000b']::uuid[]);
    RAISE EXCEPTION 'T6: deveria recusar contato com conversa';
  EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'T6 ok: %', SQLERRM; END;
  BEGIN
    PERFORM public.purge_contacts(ARRAY['00000000-0000-0000-0000-00000000000e']::uuid[]);
    RAISE EXCEPTION 'T7: deveria recusar contato com menos de 30 dias';
  EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'T7 ok: %', SQLERRM; END;
  IF has_function_privilege('authenticated','public.contact_has_interactions(uuid)','EXECUTE') THEN RAISE EXCEPTION 'T8: authenticated nao deve executar contact_has_interactions'; END IF;
  RAISE NOTICE 'T8 ok';
END $$;
