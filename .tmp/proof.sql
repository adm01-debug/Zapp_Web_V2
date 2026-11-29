\set ON_ERROR_STOP on
-- Prova #190: decisao explicita de opt-out indeterminada vira pendencia duravel,
-- na MESMA transacao do ingest, sem atribuicao/supressao otimista; idempotente
-- por redelivery; drenagem reavalia pela fonte autoritativa e baixa.
insert into public.whatsapp_connections (id, name, phone_number)
values ('c0a00000-0000-4000-8000-000000000001','Conexao Prova','5511900000000')
on conflict (id) do nothing;

-- 1) 'indeterminate' -> pendencia 'optout_resolve', pendente, sem supressao
select '1_outcome='||outcome from public.ingest_inbound_message(
  'c0a00000-0000-4000-8000-000000000001','5511988887777','Prova Ind','preciso falar com vc',
  'text', null, 'ext-ind-1', '2026-10-11T12:00:00Z', false, 'indeterminate', null, null);
select '1_resolve='||count(*)||' pendente='||bool_and(applied_at is null)
from public.inbound_message_effects where external_id='ext-ind-1' and effect='optout_resolve';
select '1_sem_supressao='||count(*) from public.inbound_message_effects
where external_id='ext-ind-1' and effect='optout_suppress';

-- 2) redelivery do MESMO external_id -> idempotente (continua 1 linha)
select '2_outcome='||outcome from public.ingest_inbound_message(
  'c0a00000-0000-4000-8000-000000000001','5511988887777','Prova Ind','preciso falar com vc',
  'text', null, 'ext-ind-1', '2026-10-11T12:00:00Z', false, 'indeterminate', null, null);
select '2_total='||count(*) from public.inbound_message_effects where external_id='ext-ind-1';

-- 3) decisao invalida reaproveitada como string livre -> rejeitada (22023)
do $$ begin
  perform public.ingest_inbound_message('c0a00000-0000-4000-8000-000000000001','5511988887777','x','oi','text',null,'ext-bad','2026-10-11T12:00:00Z',false,'talvez',null,null);
  raise exception 'NAO_DEVERIA_ACEITAR';
exception when sqlstate '22023' then raise notice '3_ok_invalido_rejeitado';
end $$;

-- 4) drenagem como service_role reavalia (fonte autoritativa) e baixa
select set_config('request.jwt.claim.role','service_role',false);
select set_config('request.jwt.claims','{"role":"service_role"}',false);
select '4_drenagem='||public.drain_inbound_message_effects('c0a00000-0000-4000-8000-000000000001','ext-ind-1')::text;
select '4_baixada='||count(*) from public.inbound_message_effects
where external_id='ext-ind-1' and applied_at is not null;

-- 5) 'matched' com keyword do chamador -> optout_suppress (sem lista fixa no SQL)
select '5_outcome='||outcome from public.ingest_inbound_message(
  'c0a00000-0000-4000-8000-000000000001','5511977776666','Prova Mat','quero sair da lista',
  'text', null, 'ext-mat-1','2026-10-11T12:05:00Z', false, 'matched', 'sair', null);
select '5_supressao='||count(*) from public.inbound_message_effects
where external_id='ext-mat-1' and effect='optout_suppress';

-- 6) fromMe=true nao enfileira efeito
select '6_outcome='||outcome from public.ingest_inbound_message(
  'c0a00000-0000-4000-8000-000000000001','5511966665555','Prova FromMe','sair','text',null,'ext-fromme-1','2026-10-11T12:06:00Z', true, 'indeterminate', null, null);
select '6_fromme_efeitos='||count(*) from public.inbound_message_effects where external_id='ext-fromme-1';

-- 7) RLS ligada e sem policy permissiva
select '7_rls='||relrowsecurity from pg_class where relname='inbound_message_effects';
select '7_policies='||count(*) from pg_policies where tablename='inbound_message_effects';
