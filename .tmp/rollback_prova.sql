-- Executa as linhas do "-- Rollback (SQL executavel, na ordem)" da migration
-- 20261013230009_admin_inbox_silence.sql, confere que os objetos sumiram e
-- desfaz no final (o banco volta ao estado pos-migration).
\set ON_ERROR_STOP on
begin;
drop function if exists public.admin_inbox_silence();
drop index if exists public.idx_messages_sender_created_at;
alter table public.global_settings drop constraint if exists global_settings_inbox_silence_minutes_range;
delete from public.global_settings where key = 'inbox_silence_minutes';
select
  to_regclass('public.idx_messages_sender_created_at') is null as indice_removido,
  not exists (select 1 from public.global_settings where key = 'inbox_silence_minutes') as chave_removida,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'admin_inbox_silence') as funcao_restante;
rollback;
