#!/usr/bin/env python3
# Parte 2: monta o arquivo da migration.
import io

WS = "/home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/remover-tags-banco-2610130119031f"
exec(io.open(WS + "/.tmp/build.py", encoding="utf-8").read())

ARQ = WS + "/supabase/migrations/20261014102610_remove_tags.sql"

def uma_linha(sql):
    linhas = [l for l in sql.splitlines() if not l.strip().startswith("--")]
    return " ".join(" ".join(linhas).split())

SC10 = ("public.search_contacts(text,text,text,text,timestamp with time zone,text,text,integer,integer,boolean)")
SC11 = ("public.search_contacts(text,text,text,text,text,timestamp with time zone,text,text,integer,integer,boolean)")

TAB_AI = ("create table public.ai_conversation_tags ("
          "id uuid default gen_random_uuid() not null, "
          "contact_id uuid not null, "
          "tag_name text not null, "
          "confidence numeric default 0.0, "
          "source text default 'ai'::text, "
          "created_at timestamp with time zone default now(), "
          "constraint ai_conversation_tags_pkey primary key (id), "
          "constraint ai_conversation_tags_contact_id_fkey foreign key (contact_id) references public.contacts(id), "
          "constraint ai_conversation_tags_source_known check (source is null or source = any (array['ai','human','manual'])))")

POL = [
 'create policy "Admins can delete ai tags" on public.ai_conversation_tags as permissive for delete to authenticated using (is_admin_or_supervisor(auth.uid()))',
 'create policy "Admins can update ai tags" on public.ai_conversation_tags as permissive for update to authenticated using (is_admin_or_supervisor(auth.uid()))',
 'create policy "Agents can delete tags on assigned contacts" on public.ai_conversation_tags as permissive for delete to authenticated using ((EXISTS ( SELECT 1 FROM (contacts c JOIN profiles p ON ((p.id = c.assigned_to))) WHERE ((c.id = ai_conversation_tags.contact_id) AND (p.user_id = auth.uid())))) OR is_admin_or_supervisor(auth.uid()))',
 'create policy "Authenticated can view ai tags" on public.ai_conversation_tags as permissive for select to authenticated using (is_contact_visible_to_user(contact_id, auth.uid()))',
 'create policy "Users can insert ai tags for assigned contacts" on public.ai_conversation_tags as permissive for insert to authenticated with check ((contact_id IN ( SELECT c.id FROM contacts c WHERE (c.assigned_to IN ( SELECT profiles.id FROM profiles WHERE (profiles.user_id = auth.uid()))))) OR is_admin_or_supervisor(auth.uid()))',
]

rollback = [
 "alter table public.contacts add column if not exists tags text[] default '{}'::text[]",
 "update public.contacts c set tags = a.tags from public.arquivo_contacts_tags_20261012 a where a.contact_id = c.id",
 "create index if not exists idx_contacts_tags_gin on public.contacts using gin (tags)",
 TAB_AI,
 "alter table public.ai_conversation_tags enable row level security",
 "create index idx_ai_conversation_tags_contact_id on public.ai_conversation_tags using btree (contact_id)",
 "create unique index ai_conversation_tags_contact_tag_uidx on public.ai_conversation_tags using btree (contact_id, tag_name)",
] + POL + [
 "grant select, insert, update, delete, truncate, references, trigger, maintain on table public.ai_conversation_tags to anon, authenticated, service_role",
 "drop function if exists " + SC10,
 uma_linha(defs["search_contacts"]),
 "revoke all on function " + SC11 + " from public, anon",
 "grant execute on function " + SC11 + " to authenticated, service_role, postgres",
 uma_linha(defs["replace_ai_conversation_tags"]),
 uma_linha(defs["add_wa_tag_if_not_exists"]),
 uma_linha(defs["remove_wa_tag_by_prefix"]),
 uma_linha(defs["remove_wa_label_from_all_contacts"]),
 uma_linha(defs["rename_wa_label_on_all_contacts"]),
 uma_linha(defs["talkx_segment_tags"]),
 uma_linha(defs["merge_contacts_atomic"]),
 uma_linha(defs["talkx_resolve_audience"]),
 uma_linha(defs["talkx_audience_query"]),
 "drop table public.arquivo_contacts_tags_20261012",
]
# remove a linha vazia acidental
rollback = [r for r in rollback if r.strip()]

cab = []
cab.append("-- remove_tags")
cab.append("-- Rollback: recria contacts.tags (text[] default '{}') e devolve as tags arquivadas aos contatos, o "
           "indice idx_contacts_tags_gin, a tabela ai_conversation_tags (RLS, 5 policies, 2 indices, grants), as "
           "seis RPCs de etiqueta, search_contacts com tag_filter e a coluna tags no retorno, e devolve o campo "
           "'tags' a merge_contacts_atomic, talkx_resolve_audience e talkx_audience_query; por ultimo dropa a "
           "tabela de arquivo.")
cab.append("-- Rollback (SQL executável, na ordem):")
for r in rollback:
    cab.append("--   " + uma_linha(r) + ";")

corpo = []
corpo.append("")
corpo.append("-- ===== 1. Arquivo das etiquetas antes de derrubar a coluna =====================")
corpo.append("-- Tabela de arquivo: guarda (contact_id, tags, arquivado_em) das linhas com etiqueta.")
corpo.append("-- RLS ligada, NENHUMA policy: so o dono e o service_role (BYPASSRLS) leem.")
corpo.append("create table public.arquivo_contacts_tags_20261012 (")
corpo.append("  contact_id uuid primary key,")
corpo.append("  tags text[] not null,")
corpo.append("  arquivado_em timestamp with time zone not null default now()")
corpo.append(");")
corpo.append("")
corpo.append("insert into public.arquivo_contacts_tags_20261012 (contact_id, tags)")
corpo.append("select c.id, c.tags")
corpo.append("  from public.contacts c")
corpo.append(" where c.tags is not null and cardinality(c.tags) > 0")
corpo.append("on conflict (contact_id) do nothing;")
corpo.append("")
corpo.append("alter table public.arquivo_contacts_tags_20261012 enable row level security;")
corpo.append("revoke all on table public.arquivo_contacts_tags_20261012 from public, anon, authenticated;")
corpo.append("grant select on table public.arquivo_contacts_tags_20261012 to service_role;")
corpo.append("")
corpo.append("-- ===== 2. Funcoes que liam contacts.tags, sem ela ==============================")
corpo.append(v["merge"] + ";")
corpo.append("")
corpo.append(v["ra"] + ";")
corpo.append("")
corpo.append(v["aq"] + ";")
corpo.append("")
corpo.append("-- ===== 3. search_contacts sem o parametro tag_filter e sem a coluna tags =======")
corpo.append("-- Muda o retorno (sai a coluna tags): a assinatura antiga precisa sair antes.")
corpo.append("drop function public.search_contacts(text,text,text,text,text,timestamp with time zone,text,text,integer,integer,boolean);")
corpo.append(v["sc"] + ";")
corpo.append("")
corpo.append("revoke all on function public.search_contacts(text,text,text,text,timestamp with time zone,text,text,integer,integer,boolean) from public, anon;")
corpo.append("grant execute on function public.search_contacts(text,text,text,text,timestamp with time zone,text,text,integer,integer,boolean) to authenticated, service_role;")
corpo.append("")
corpo.append("-- ===== 4. RPCs de etiqueta que escreviam ou liam tags =========================")
corpo.append("drop function public.replace_ai_conversation_tags(uuid, jsonb);")
corpo.append("drop function public.add_wa_tag_if_not_exists(uuid, text, text);")
corpo.append("drop function public.remove_wa_tag_by_prefix(uuid, text);")
corpo.append("drop function public.remove_wa_label_from_all_contacts(uuid, text);")
corpo.append("drop function public.rename_wa_label_on_all_contacts(uuid, text, text);")
corpo.append("drop function public.talkx_segment_tags(uuid);")
corpo.append("")
corpo.append("-- ===== 5. Tabela, indice e coluna =============================================")
corpo.append("-- drop table leva junto as 5 policies, a FK para contacts e os 2 indices.")
corpo.append("drop table public.ai_conversation_tags;")
corpo.append("drop index public.idx_contacts_tags_gin;")
corpo.append("alter table public.contacts drop column tags;")
corpo.append("")

io.open(ARQ, "w", encoding="utf-8").write("\n".join(cab) + "\n" + "\n".join(corpo) + "\n")
print("ESCRITO=" + ARQ)
print("LINHAS_ROLLBACK=" + str(len(rollback)))
