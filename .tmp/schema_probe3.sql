\pset pager off
select 'contacts_fk' as q, conname, pg_get_constraintdef(oid) from pg_constraint where conrelid='public.contacts'::regclass and contype='f';
select 'wconn_def' as q, column_name, is_nullable, column_default from information_schema.columns where table_schema='public' and table_name='whatsapp_connections' and column_name in ('created_at','updated_at','capabilities');
select 'auth_users_col' as q, column_name, is_nullable, data_type from information_schema.columns where table_schema='auth' and table_name='users' and is_nullable='NO' order by ordinal_position;
select 'profiles_col' as q, column_name, is_nullable, data_type, column_default from information_schema.columns where table_schema='public' and table_name='profiles' and is_nullable='NO' order by ordinal_position;
