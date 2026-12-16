do $mig$
declare
  v_projetos constant text := $p$'promo_gifts', 'promo_champions', 'promo_zapp',
                         'promo_supply', 'departamento_pessoal', 'fator_x',
                         'singu', 'lalamove', 'promo_finance', 'loggi_flow'$p$;
  v_tabela  text;
  v_con     text;
begin
  foreach v_tabela in array array[
    'external_groups',
    'external_channel_routing',
    'external_message_log'
  ] loop
    -- tabela pode nao existir em ambiente que nunca rodou a migration base
    if to_regclass(format('public.%I', v_tabela)) is null then
      continue;
    end if;

    -- remove QUALQUER check que restrinja a coluna project, seja qual for o nome
    for v_con in
      select c.conname
      from pg_constraint c
      where c.conrelid = format('public.%I', v_tabela)::regclass
        and c.contype = 'c'
        and pg_get_constraintdef(c.oid) like '%project%'
    loop
      execute format('alter table public.%I drop constraint %I', v_tabela, v_con);
    end loop;

    execute format(
      'alter table public.%I add constraint %I check (project in (%s))',
      v_tabela, v_tabela || '_project_chk', v_projetos
    );
  end loop;
end
$mig$
