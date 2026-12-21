-- Projetos aceitos pelas tabelas external_* do canal de mensagem.
--
-- 20261214120000_external_send_message.sql criou external_groups,
-- external_channel_routing e external_message_log com
-- CHECK (project IN ('promo_gifts','promo_champions','promo_zapp')), e essas
-- tabelas JA ESTAO APLICADAS EM PRODUCAO (projeto tnnnlkbymytvtqngbbqh, com
-- ledger). CREATE TABLE IF NOT EXISTS nao reexecuta, entao editar a migration
-- antiga NAO muda o banco que ja existe: qualquer project fora dos 3 leva
-- 23514 (violation of check constraint) no primeiro INSERT e o chamador recebe
-- erro generico de banco em vez de enviar.
--
-- Este arquivo alinha as tres tabelas com a lista de PROJECTS da edge
-- external-send-message (10 sistemas consumidores). E agnostico ao nome da
-- constraint: procura em pg_constraint a CHECK da coluna project de cada tabela
-- e troca pela versao nomeada. Reaplicar nao quebra.
--
-- Rollback:
--   alter table public.external_groups drop constraint if exists external_groups_project_chk;
--   alter table public.external_channel_routing drop constraint if exists external_channel_routing_project_chk;
--   alter table public.external_message_log drop constraint if exists external_message_log_project_chk;
--   -- e recriar o CHECK antigo de 3 valores, se for o caso.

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
$mig$;
