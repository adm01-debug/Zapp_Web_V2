do $$
declare
  v_view text;
begin
  foreach v_view in array array['evento_fila_saude', 'pode_fechar_sinais_pendentes'] loop
    if to_regclass(format('public.%I', v_view)) is null then
      raise notice 'skip %: view ausente neste banco', v_view;
      continue;
    end if;
    execute format('alter view public.%I set (security_invoker = true)', v_view);
  end loop;
end $$

do $$
declare
  v_faltando text;
begin
  select string_agg(v.relname, ', ' order by v.relname)
    into v_faltando
    from pg_class v
    join pg_namespace n on n.oid = v.relnamespace
   where n.nspname = 'public'
     and v.relkind = 'v'
     and v.relname in ('evento_fila_saude', 'pode_fechar_sinais_pendentes')
     and not coalesce(array_to_string(v.reloptions, ',') ~ 'security_invoker=(on|true|yes|1)', false);

  if v_faltando is not null then
    raise exception 'security_invoker nao aplicado em: %', v_faltando;
  end if;
end $$
