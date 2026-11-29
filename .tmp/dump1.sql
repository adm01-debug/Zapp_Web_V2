\pset pager off
select p.oid, p.proname, pg_get_function_identity_arguments(p.oid) args,
       pg_get_function_result(p.oid) ret, l.lanname, p.prosecdef,
       array_to_string(p.proconfig, ',') proconfig,
       coalesce((select string_agg(a.grantee::regrole::text || '=' || a.privilege_type || (case when a.is_grantable then '*' else '' end), ' ')
                 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a), '(default)') acl
from pg_proc p join pg_language l on l.oid=p.prolang join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public'
  and p.proname in ('merge_contacts_atomic','search_contacts','contacts_count_by_type','talkx_resolve_audience',
    'talkx_audience_query','talkx_segment_tags','replace_ai_conversation_tags','add_wa_tag_if_not_exists',
    'remove_wa_tag_by_prefix','remove_wa_label_from_all_contacts','rename_wa_label_on_all_contacts')
order by p.proname, args;
\echo === OBJETOS QUE CITAM contacts.tags OU ai_conversation_tags ===
select c.relkind, n.nspname||'.'||c.relname nome
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in ('ai_conversation_tags','idx_contacts_tags_gin');
\echo === COLUNA tags ===
select column_name, data_type, is_nullable, column_default from information_schema.columns
where table_schema='public' and table_name='contacts' and column_name='tags';
\echo === INDICES em contacts que citam tags ===
select indexname, indexdef from pg_indexes where schemaname='public' and tablename in ('contacts') and indexdef ilike '%tags%';
\echo === POLICIES ai_conversation_tags ===
select polname, polcmd, pg_get_expr(polqual,polrelid) using_expr, pg_get_expr(polwithcheck,polrelid) check_expr
from pg_policy where polrelid='public.ai_conversation_tags'::regclass;
\echo === DEPENDENCIAS DA COLUNA tags ===
select c.relname, d.deptype, pg_get_constraintdef(con.oid)
from pg_attribute a
join pg_depend d on d.refobjid=a.attrelid and d.refobjsubid=a.attnum and d.classid='pg_class'::regclass
left join pg_constraint con on con.oid=d.objid and d.classid='pg_class'::regclass
join pg_class c on c.oid=d.objid and d.classid='pg_class'::regclass
where a.attrelid='public.contacts'::regclass and a.attname='tags'
union all
select 'view/proc', d.deptype::text, null where false;
