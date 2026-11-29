\pset pager off
select 'messages_uq' as q, conname, pg_get_constraintdef(oid) from pg_constraint where conrelid='public.messages'::regclass and contype in ('u','p');
select 'contacts_uq' as q, conname, pg_get_constraintdef(oid) from pg_constraint where conrelid='public.contacts'::regclass and contype in ('u','p');
select 'conv_col' as q, column_name, is_nullable, data_type, column_default from information_schema.columns where table_schema='public' and table_name='contacts' and column_name like 'conversation_status%';
select 'trg_contacts' as q, tgname, pg_get_triggerdef(oid) from pg_trigger where tgrelid='public.contacts'::regclass and not tgisinternal;
select 'priv' as q,
 has_table_privilege('service_role','public.contacts','update') as sr_upd_contacts,
 has_table_privilege('service_role','public.messages','insert') as sr_ins_messages,
 has_table_privilege('service_role','public.feature_flags','select') as sr_sel_flags;
