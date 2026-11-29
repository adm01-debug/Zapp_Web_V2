select tgname, pg_get_triggerdef(oid) from pg_trigger where tgrelid='public.messages'::regclass and not tgisinternal;
select column_name from information_schema.columns where table_name='messages' and column_name='updated_at';
