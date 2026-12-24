-- 20261221170000_views_evento_fila_saude_pode_fechar_security_invoker
-- Conserta o INV-LIVE (VIEW) do DB Live Guard (#3461/#3462): duas views de
-- public rodavam com os direitos do DONO (BYPASSRLS), ignorando a RLS da base.
--
-- Views atingidas (listadas pelo proprio guard, run 50743435014):
--   * public.evento_fila_saude            -- 20261219160000_promo_eventos.sql (E016)
--   * public.pode_fechar_sinais_pendentes -- 20261219160200_pode_fechar_sinais.sql
--
-- Nenhuma das duas declarava `security_invoker = true`. Como o dono delas e
-- `postgres` (BYPASSRLS), qualquer leitor passaria por cima da RLS das tabelas
-- base. Hoje o unico leitor e `service_role` (o resto ja foi revogado de
-- anon/authenticated em cada migration), entao o defeito e latente; a correcao
-- alinha as duas ao padrao usado em talkx_campaign_metrics/gmail_accounts_safe
-- e fecha a brecha antes de qualquer grant futuro.
--
-- NATUREZA: metadado de view (ALTER VIEW ... SET), idempotente, sem DDL de
-- tabela e sem perda de dado. Nao recria as views: o corpo e os grants ficam
-- exatamente como estao em producao (CREATE OR REPLACE VIEW zeraria reloptions).
--
-- Rollback:
--   ALTER VIEW public.evento_fila_saude RESET (security_invoker);
--   ALTER VIEW public.pode_fechar_sinais_pendentes RESET (security_invoker);

-- CREATE OR REPLACE VIEW zera reloptions, entao o atributo e aplicado sempre,
-- depois de existir tabela base. View ausente (banco parcial) vira NOTICE.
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
end $$;

-- Prova local: as duas views passam a declarar security_invoker.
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
end $$;
