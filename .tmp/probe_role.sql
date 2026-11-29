\pset pager off
select 'member' as q, r as role, pg_has_role('postgres', r, 'member') as is_member from (values ('anon'),('authenticated'),('service_role'),('supabase_admin')) v(r);
do $$ begin
  set local role service_role;
  raise notice 'set_role_service_role_ok current_user=%', current_user;
  reset role;
exception when others then raise notice 'set_role_service_role_fail: %', sqlerrm; end $$;
do $$ begin
  set local role authenticated;
  raise notice 'set_role_auth_ok current_user=%', current_user;
  reset role;
exception when others then raise notice 'set_role_auth_fail: %', sqlerrm; end $$;
