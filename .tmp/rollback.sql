\set ON_ERROR_STOP on
drop function if exists public.ingest_inbound_message(uuid, text, text, text, text, text, text, timestamptz, boolean, text, text, text);
drop function if exists public.drain_inbound_message_effects(uuid, text);
drop table if exists public.inbound_message_effects;
select 'R1_drain_sobrando='||count(*) from pg_proc where proname='drain_inbound_message_effects';
select 'R1_tabela_sobrando='||count(*) from pg_class where relname='inbound_message_effects' and relkind='r';
select 'R1_ingest_12_args_sobrando='||count(*) from pg_proc where proname='ingest_inbound_message' and pronargs=12;
select 'R1_ingest_8_args_ok='||count(*) from pg_proc where proname='ingest_inbound_message' and pronargs=8;
select 'R1_sem_optout_resolve='||count(*) from pg_constraint where conname='inbound_message_effects_effect_check';
