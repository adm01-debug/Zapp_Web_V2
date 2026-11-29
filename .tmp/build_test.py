#!/usr/bin/env python3
# Gera supabase/tests/remove_tags.sql. O bloco do rollback (T8) e extraido do
# cabecalho da PROPRIA migration, para nao haver duas copias divergentes.
import io

WS = "/home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/remover-tags-banco-2610130119031f"
MIG = WS + "/supabase/migrations/20261014102610_remove_tags.sql"
OUT = WS + "/supabase/tests/remove_tags.sql"

rb = []
for l in io.open(MIG, encoding="utf-8").read().splitlines():
    if l.startswith("--   ") and l.rstrip().endswith(";"):
        rb.append(l[len("--   "):].rstrip()[:-1] + ";")
assert len(rb) == 27, len(rb)
bloco_rollback = "\n".join(rb)

TESTE = r"""-- remove_tags.sql
-- Prova de contrato da migration 20261014102610_remove_tags (cartao t_b7b5d9f3).
--
-- Roda como postgres no banco local da tarefa:
--   zapp-db-local psql <copia> <conjunto> < supabase/tests/remove_tags.sql
-- Tudo dentro de BEGIN..ROLLBACK: nenhuma fixture persiste.
--
-- O que prova:
--   T0  a coluna contacts.tags, o indice idx_contacts_tags_gin e a tabela ai_conversation_tags
--       NAO existem; as seis RPCs de etiqueta NAO existem; search_contacts so tem a assinatura
--       sem tag_filter; NENHUMA funcao do banco cita contacts.tags;
--   T1  a tabela de arquivo existe com RLS ligada, SEM policy e sem leitura para anon/authenticated;
--   T2  merge_contacts_atomic segue mesclando de verdade e RECUSA o campo 'tags';
--   T3  search_contacts continua buscando e a assinatura antiga (com tag_filter) nao existe;
--   T4  talkx_audience_query RECUSA a regra de campo 'tags' e segue aceitando 'company';
--       talkx_resolve_audience (admin real) responde e as linhas nao trazem a chave 'tags';
--   T5  a ACL de search_contacts: EXECUTE so para authenticated/service_role, nunca anon/PUBLIC;
--   T6  as colunas dos OUTROS conceitos (e-mail, base de conhecimento, modelos do Talk X,
--       negocios) continuam intactas;
--   T7  o rollback do cabecalho da migration (as MESMAS linhas '--   '), EXECUTADO: a coluna, o
--       indice, a tabela (+ policies/indices), as seis RPCs e o tratamento de 'tags' em
--       merge/audience voltam; as 3 etiquetas arquivadas voltam para os contatos; e a REGRA de
--       arquivamento (bloco 1 da migration) guarda as 3 linhas de novo, de forma idempotente.

\set ON_ERROR_STOP on

begin;

-- ===== fixtures ==============================================================
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-0000-0000-0000000a0001', 'authenticated', 'authenticated', 'admin.tags@test.local', '', now(), now(), now()),
  ('00000000-0000-0000-0000-0000000b0002', 'authenticated', 'authenticated', 'colega.tags@test.local', '', now(), now(), now());

insert into public.user_roles (user_id, role)
values ('00000000-0000-0000-0000-0000000a0001', 'admin');

insert into public.contacts (id, name, phone, conversation_status, assigned_to)
values
  ('00000000-0000-0000-0000-0000000e0001', 'Um',  '+551990000001', 'open',
   (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000a0001')),
  ('00000000-0000-0000-0000-0000000e0002', 'Dois', '+551990000002', 'open',
   (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000a0001')),
  ('00000000-0000-0000-0000-0000000e0003', 'Tres', '+551990000003', 'open',
   (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000a0001')),
  -- quarto contato: so para a mescla do T2 (nao tem linha no arquivo)
  ('00000000-0000-0000-0000-0000000e0004', 'Quatro', '+551990000004', 'open',
   (select id from public.profiles where user_id = '00000000-0000-0000-0000-0000000a0001'));

-- As 3 linhas que a migration arquivou em producao. No banco local a base de replay nao tem
-- contato com etiqueta, entao aqui elas sao semeadas no proprio arquivo — o que se prova e que
-- a VOLTA (update ... from arquivo) devolve cada uma ao contato certo.
insert into public.arquivo_contacts_tags_20261012 (contact_id, tags)
values
  ('00000000-0000-0000-0000-0000000e0001', array['cliente','vip']),
  ('00000000-0000-0000-0000-0000000e0002', array['VIP']),
  ('00000000-0000-0000-0000-0000000e0003', array['Bloqueado','vip']);

-- ===== T0: os objetos de tag sumiram ========================================
do $$
declare
  v_n integer;
  v_txt text;
begin
  select count(*) into v_n from information_schema.columns
   where table_schema = 'public' and table_name = 'contacts' and column_name = 'tags';
  if v_n <> 0 then raise exception 'T0 FALHOU: contacts.tags ainda existe'; end if;

  select count(*) into v_n from pg_indexes
   where schemaname = 'public' and indexname = 'idx_contacts_tags_gin';
  if v_n <> 0 then raise exception 'T0 FALHOU: idx_contacts_tags_gin ainda existe'; end if;

  select count(*) into v_n from information_schema.tables
   where table_schema = 'public' and table_name = 'ai_conversation_tags';
  if v_n <> 0 then raise exception 'T0 FALHOU: ai_conversation_tags ainda existe'; end if;

  select count(*) into v_n from pg_proc
   where pronamespace = 'public'::regnamespace
     and proname in ('replace_ai_conversation_tags','add_wa_tag_if_not_exists','remove_wa_tag_by_prefix',
                     'remove_wa_label_from_all_contacts','rename_wa_label_on_all_contacts','talkx_segment_tags');
  if v_n <> 0 then raise exception 'T0 FALHOU: % funcao(oes) de etiqueta ainda existem', v_n; end if;

  select count(*) into v_n from pg_proc
   where pronamespace = 'public'::regnamespace and proname = 'search_contacts';
  if v_n <> 1 then raise exception 'T0 FALHOU: search_contacts tem % assinatura(s), esperado 1', v_n; end if;
  if to_regprocedure('public.search_contacts(text,text,text,text,text,timestamp with time zone,text,text,integer,integer,boolean)') is not null then
    raise exception 'T0 FALHOU: a assinatura antiga (com tag_filter) ainda existe';
  end if;

  -- a coluna tags saiu do retorno da funcao
  select array_to_string(proargnames, ',') into v_txt from pg_proc
   where oid = 'public.search_contacts(text,text,text,text,timestamp with time zone,text,text,integer,integer,boolean)'::regprocedure;
  if v_txt is null or position(',tags,' in ',' || v_txt || ',') > 0 then
    raise exception 'T0 FALHOU: tag_filter/tags continuam na assinatura de search_contacts (%)', v_txt;
  end if;

  -- nenhuma funcao de public cita a coluna
  select count(*) into v_n from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
     and position('contacts.tags' in pg_get_functiondef(p.oid)) > 0;
  if v_n <> 0 then raise exception 'T0 FALHOU: % funcao(oes) ainda citam contacts.tags', v_n; end if;

  raise notice 'T0 OK: coluna, indice, tabela e as 6 RPCs de etiqueta sumiram';
end $$;

-- ===== T1: o arquivo ========================================================
do $$
declare v_n integer;
begin
  if not (select relrowsecurity from pg_class where oid = 'public.arquivo_contacts_tags_20261012'::regclass) then
    raise exception 'T1 FALHOU: arquivo sem RLS ligada';
  end if;
  select count(*) into v_n from pg_policy where polrelid = 'public.arquivo_contacts_tags_20261012'::regclass;
  if v_n <> 0 then raise exception 'T1 FALHOU: arquivo tem % policy(ies), esperado nenhuma', v_n; end if;
  if has_table_privilege('anon', 'public.arquivo_contacts_tags_20261012', 'SELECT')
     or has_table_privilege('authenticated', 'public.arquivo_contacts_tags_20261012', 'SELECT') then
    raise exception 'T1 FALHOU: arquivo legivel por anon/authenticated';
  end if;
  if not has_table_privilege('service_role', 'public.arquivo_contacts_tags_20261012', 'SELECT') then
    raise exception 'T1 FALHOU: arquivo nao legivel pelo service_role';
  end if;
  select count(*) into v_n from public.arquivo_contacts_tags_20261012;
  if v_n <> 3 then raise exception 'T1 FALHOU: arquivo com % linhas, esperado 3', v_n; end if;
  -- chave primaria: reexecutar a regra nao duplica
  insert into public.arquivo_contacts_tags_20261012 (contact_id, tags)
  values ('00000000-0000-0000-0000-0000000e0001', array['x'])
  on conflict (contact_id) do nothing;
  select count(*) into v_n from public.arquivo_contacts_tags_20261012;
  if v_n <> 3 then raise exception 'T1 FALHOU: on conflict do nothing duplicou o arquivo (% linhas)', v_n; end if;
  raise notice 'T1 OK: arquivo com RLS, sem policy, so service_role le, 3 linhas';
end $$;

-- ===== T2: merge_contacts_atomic ============================================
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000a0001","role":"authenticated"}';
do $$
declare v_res jsonb; v_n integer; v_sobrou integer;
begin
  -- 'tags' saiu da whitelist da mescla
  begin
    perform public.merge_contacts_atomic('00000000-0000-0000-0000-0000000e0001',
      array['00000000-0000-0000-0000-0000000e0004']::uuid[], '{"tags":["vip"]}'::jsonb);
    raise exception 'T2 FALHOU: a mescla aceitou o campo tags';
  exception when others then
    if sqlerrm like '%aceitou o campo tags%' or position('invalid_contact_merge_fields' in sqlerrm) = 0 then
      raise exception 'T2 FALHOU: mescla com tags deu erro inesperado (%)', sqlerrm;
    end if;
  end;

  -- mescla de verdade continua funcionando, sem tags
  v_res := public.merge_contacts_atomic('00000000-0000-0000-0000-0000000e0001',
    array['00000000-0000-0000-0000-0000000e0004']::uuid[], '{"company":"Acme Tags"}'::jsonb);
  if v_res is null then raise exception 'T2 FALHOU: mescla valida devolveu null'; end if;
  select count(*) into v_sobrou from public.contacts where id = '00000000-0000-0000-0000-0000000e0004';
  if v_sobrou <> 0 then raise exception 'T2 FALHOU: o contato secundario nao foi absorvido'; end if;
  if (select company from public.contacts where id = '00000000-0000-0000-0000-0000000e0001') <> 'Acme Tags' then
    raise exception 'T2 FALHOU: a mescla nao aplicou company no primario';
  end if;
  raise notice 'T2 OK: mescla funciona e o campo tags e recusado';
end $$;

-- ===== T3: search_contacts ==================================================
do $$
declare v_n integer;
begin
  select count(*) into v_n from public.search_contacts('Um', null, null, null, null, 'name', 'asc', 50, 0, false);
  if v_n < 1 then raise exception 'T3 FALHOU: a busca nao achou o contato pelo nome'; end if;
  -- ainda na lista, sem o filtro por tag
  select count(*) into v_n from public.search_contacts('', null, null, null, null, 'name', 'asc', 50, 0, false);
  if v_n < 3 then raise exception 'T3 FALHOU: a busca sem filtros devolveu % linhas, esperado >= 3', v_n; end if;
  raise notice 'T3 OK: search_contacts funciona na assinatura nova (sem tag_filter)';
end $$;

-- ===== T4: publico do Talk X ================================================
do $$
declare v_res jsonb; v_n integer;
begin
  -- regra de campo 'tags' e recusada
  begin
    perform public.talkx_audience_query(
      '{"groups":[{"match":"and","rules":[{"field":"tags","op":"contains","value":"vip"}]}]}'::jsonb, null, true);
    raise exception 'T4 FALHOU: a regra de campo tags foi aceita';
  exception when others then
    if sqlerrm like '%regra de campo tags foi aceita%' or position('invalid_talkx_audience_field' in sqlerrm) = 0 then
      raise exception 'T4 FALHOU: regra tags deu erro inesperado (%)', sqlerrm;
    end if;
  end;

  -- campo valido continua aceito
  select count(*) into v_n from public.talkx_audience_query(
    '{"groups":[{"match":"and","rules":[{"field":"company","op":"contains","value":"Acme"}]}]}'::jsonb, null, true);
  if v_n < 0 then raise exception 'T4 FALHOU'; end if;

  -- o resolver (admin real) responde e nao devolve a chave tags
  v_res := public.talkx_resolve_audience(
    '{"groups":[{"match":"and","rules":[{"field":"company","op":"contains","value":"Acme"}]}]}'::jsonb,
    null, 'sample', 5, null);
  if v_res is null or (v_res ->> 'mode') <> 'sample' then
    raise exception 'T4 FALHOU: talkx_resolve_audience nao respondeu no modo sample (%)', v_res;
  end if;
  if exists (select 1 from jsonb_array_elements(v_res -> 'rows') r where r ? 'tags') then
    raise exception 'T4 FALHOU: as linhas do publico ainda trazem a chave tags';
  end if;
  raise notice 'T4 OK: publico do Talk X funciona e nao trata mais tag de contato';
end $$;

-- ===== T5: ACL de search_contacts ===========================================
do $$
begin
  if has_function_privilege('anon', 'public.search_contacts(text,text,text,text,timestamp with time zone,text,text,integer,integer,boolean)', 'EXECUTE') then
    raise exception 'T5 FALHOU: EXECUTE de search_contacts aberto para anon';
  end if;
  if exists (select 1 from pg_proc p, aclexplode(p.proacl) g
              where p.oid = 'public.search_contacts(text,text,text,text,timestamp with time zone,text,text,integer,integer,boolean)'::regprocedure
                and g.grantee = 0) then
    raise exception 'T5 FALHOU: EXECUTE de search_contacts aberto para PUBLIC';
  end if;
  if not has_function_privilege('authenticated', 'public.search_contacts(text,text,text,text,timestamp with time zone,text,text,integer,integer,boolean)', 'EXECUTE')
     or not has_function_privilege('service_role', 'public.search_contacts(text,text,text,text,timestamp with time zone,text,text,integer,integer,boolean)', 'EXECUTE') then
    raise exception 'T5 FALHOU: EXECUTE de search_contacts faltando para authenticated/service_role';
  end if;
  raise notice 'T5 OK: ACL de search_contacts preservada (authenticated + service_role)';
end $$;

-- ===== T6: os outros 'tags' ficam intactos ==================================
do $$
declare v_falta text;
begin
  select string_agg(x.tab || '.' || x.col, ', ') into v_falta
    from (values
      ('email_threads','tags'), ('knowledge_base_articles','tags'), ('talkx_templates','tags'),
      ('talkx_template_versions','tags'), ('sales_deals','tags')
    ) as x(tab, col)
   where not exists (select 1 from information_schema.columns c
                      where c.table_schema = 'public' and c.table_name = x.tab and c.column_name = x.col);
  if v_falta is not null then
    raise exception 'T6 FALHOU: coluna de outro conceito desapareceu: %', v_falta;
  end if;
  -- funcoes do Talk X que mexem em MODELO continuam de pe
  if to_regprocedure('public.update_talkx_template_with_snapshot(uuid,timestamp with time zone,text,text,text,text,text,text,text[],text,text[])') is null then
    raise exception 'T6 FALHOU: a funcao de MODELO do Talk X (com p_tags) sumiu';
  end if;
  raise notice 'T6 OK: e-mail, base de conhecimento, modelos do Talk X e negocios intactos';
end $$;

-- ===== T7: o rollback do cabecalho, EXECUTADO ===============================
-- Bloco gerado a partir das linhas '--   ' da migration: nao ha copia divergente.
\echo '>>> T7: executando o rollback do cabecalho da migration'
__ROLLBACK__
do $$
declare v_n integer; v_tags text[]; v_pol integer;
begin
  select count(*) into v_n from information_schema.columns
   where table_schema = 'public' and table_name = 'contacts' and column_name = 'tags';
  if v_n <> 1 then raise exception 'T7 FALHOU: o rollback nao devolveu contacts.tags'; end if;

  select count(*) into v_n from pg_indexes
   where schemaname = 'public' and indexname = 'idx_contacts_tags_gin';
  if v_n <> 1 then raise exception 'T7 FALHOU: o rollback nao devolveu idx_contacts_tags_gin'; end if;

  select count(*) into v_n from information_schema.tables
   where table_schema = 'public' and table_name = 'ai_conversation_tags';
  if v_n <> 1 then raise exception 'T7 FALHOU: o rollback nao devolveu ai_conversation_tags'; end if;
  select count(*) into v_pol from pg_policy where polrelid = 'public.ai_conversation_tags'::regclass;
  if v_pol <> 5 then raise exception 'T7 FALHOU: o rollback devolveu % policies, esperado 5', v_pol; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.ai_conversation_tags'::regclass) then
    raise exception 'T7 FALHOU: o rollback devolveu a tabela sem RLS';
  end if;

  select count(*) into v_n from pg_proc
   where pronamespace = 'public'::regnamespace
     and proname in ('replace_ai_conversation_tags','add_wa_tag_if_not_exists','remove_wa_tag_by_prefix',
                     'remove_wa_label_from_all_contacts','rename_wa_label_on_all_contacts','talkx_segment_tags');
  if v_n <> 6 then raise exception 'T7 FALHOU: o rollback devolveu % RPCs de etiqueta, esperado 6', v_n; end if;

  if to_regprocedure('public.search_contacts(text,text,text,text,text,timestamp with time zone,text,text,integer,integer,boolean)') is null then
    raise exception 'T7 FALHOU: o rollback nao devolveu a assinatura antiga de search_contacts';
  end if;
  if position('tag_filter' in (select prosrc from pg_proc where oid = 'public.search_contacts(text,text,text,text,text,timestamp with time zone,text,text,integer,integer,boolean)'::regprocedure)) = 0 then
    raise exception 'T7 FALHOU: search_contacts do rollback nao trata tag_filter';
  end if;
  if position('''tags''' in (select pg_get_functiondef(oid) from pg_proc where oid = 'public.merge_contacts_atomic(uuid,uuid[],jsonb)'::regprocedure)) = 0 then
    raise exception 'T7 FALHOU: merge_contacts_atomic do rollback nao trata o campo tags';
  end if;
  if position('''tags''' in (select pg_get_functiondef(oid) from pg_proc where oid = 'public.talkx_audience_query(jsonb,uuid[],boolean)'::regprocedure)) = 0 then
    raise exception 'T7 FALHOU: talkx_audience_query do rollback nao trata o campo tags';
  end if;

  -- as 3 etiquetas arquivadas voltaram para os contatos
  if (select tags from public.contacts where id = '00000000-0000-0000-0000-0000000e0001') <> array['cliente','vip'] then
    raise exception 'T7 FALHOU: a etiqueta do contato 1 nao voltou';
  end if;
  if (select tags from public.contacts where id = '00000000-0000-0000-0000-0000000e0003') <> array['Bloqueado','vip'] then
    raise exception 'T7 FALHOU: a etiqueta do contato 3 nao voltou';
  end if;
  select count(*) into v_n from public.contacts where cardinality(tags) > 0;
  if v_n <> 3 then raise exception 'T7 FALHOU: % contatos com etiqueta apos o rollback, esperado 3', v_n; end if;
  raise notice 'T7 OK: o rollback devolve coluna, indice, tabela, RPCs, contratos e as 3 etiquetas';
end $$;

-- ===== T8: a regra de arquivamento (bloco 1 da migration) guarda as 3 linhas =
do $$
declare v_n integer;
begin
  create table public.arquivo_contacts_tags_20261012 (
    contact_id uuid primary key,
    tags text[] not null,
    arquivado_em timestamp with time zone not null default now()
  );
  insert into public.arquivo_contacts_tags_20261012 (contact_id, tags)
  select c.id, c.tags from public.contacts c
   where c.tags is not null and cardinality(c.tags) > 0
  on conflict (contact_id) do nothing;
  get diagnostics v_n = row_count;
  if v_n <> 3 then raise exception 'T8 FALHOU: a regra arquivou % linhas, esperado 3', v_n; end if;
  insert into public.arquivo_contacts_tags_20261012 (contact_id, tags)
  select c.id, c.tags from public.contacts c
   where c.tags is not null and cardinality(c.tags) > 0
  on conflict (contact_id) do nothing;
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'T8 FALHOU: a regra nao e idempotente (% linhas na 2a passada)', v_n; end if;
  select count(*) into v_n from public.arquivo_contacts_tags_20261012;
  if v_n <> 3 then raise exception 'T8 FALHOU: arquivo com % linhas, esperado 3', v_n; end if;
  raise notice 'T8 OK: a regra de arquivamento guarda as 3 linhas e e idempotente';
end $$;

rollback;
-- Nada persiste: as fixtures, o rollback e o T8 voltam ao estado aplicado.
"""

io.open(OUT, "w", encoding="utf-8").write(TESTE.replace("__ROLLBACK__", bloco_rollback))
print("ESCRITO=" + OUT)
