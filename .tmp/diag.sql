BEGIN;
SET LOCAL session_replication_role = replica;
INSERT INTO public.contacts (id,name,phone,contact_type) VALUES ('c0000000-0000-0000-0000-0000000000d1','D1','+5511900000999','cliente');
INSERT INTO public.sla_rules (name, first_response_minutes, resolution_minutes, priority, contact_id, is_active)
  VALUES ('diag-5',5,60,0,'c0000000-0000-0000-0000-0000000000d1',true);
INSERT INTO public.messages (contact_id,sender,content,status,created_at,status_updated_at)
  VALUES ('c0000000-0000-0000-0000-0000000000d1','contact','oi','delivered', now()-interval '2 minutes', now()-interval '2 minutes');
SET LOCAL session_replication_role = origin;
SELECT public.sla_first_response_sweep() AS acted;
SELECT id, first_response_at, first_response_breached FROM public.conversation_sla WHERE contact_id='c0000000-0000-0000-0000-0000000000d1';
SELECT tgname, tgenabled FROM pg_trigger WHERE tgrelid='public.messages'::regclass AND NOT tgisinternal;
INSERT INTO public.messages (contact_id,sender,content,status,created_at,status_updated_at)
  VALUES ('c0000000-0000-0000-0000-0000000000d1','agent','ola','sent', now(), now());
SELECT id, first_response_at, first_response_breached FROM public.conversation_sla WHERE contact_id='c0000000-0000-0000-0000-0000000000d1';
ROLLBACK;
