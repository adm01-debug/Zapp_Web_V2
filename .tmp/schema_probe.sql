\pset pager off
select 'roles' as q, rolname, rolsuper, rolbypassrls from pg_roles where rolname in ('postgres','supabase_admin','anon','authenticated','service_role') order by rolname;
select 'func' as q, p.oid::regprocedure as sig, p.prosecdef, p.proconfig from pg_proc p where p.proname='ingest_inbound_message';
select 'acl' as q,
  has_function_privilege('anon','public.ingest_inbound_message(uuid,text,text,text,text,text,text,timestamptz)','execute') as anon,
  has_function_privilege('authenticated','public.ingest_inbound_message(uuid,text,text,text,text,text,text,timestamptz)','execute') as authenticated,
  has_function_privilege('service_role','public.ingest_inbound_message(uuid,text,text,text,text,text,text,timestamptz)','execute') as service_role;
select 'flag' as q, key, enabled from public.feature_flags where key='inbox.status-fsm';
select 'contacts_col' as q, column_name, is_nullable, data_type, column_default from information_schema.columns where table_schema='public' and table_name='contacts' order by ordinal_position;
select 'wconn_col' as q, column_name, is_nullable, data_type from information_schema.columns where table_schema='public' and table_name='whatsapp_connections' order by ordinal_position;
select 'messages_col' as q, column_name, is_nullable, data_type, column_default from information_schema.columns where table_schema='public' and table_name='messages' order by ordinal_position;
select 'messages_uq' as q, conname, pg_get_constraintdef(oid) from pg_constraint where conrelid='public.messages'::regclass and contype in ('u','p');
select 'contacts_uq' as q, conname, pg_get_constraintdef(oid) from pg_constraint where conrelid='public.contacts'::regclass and contype in ('u','p');
