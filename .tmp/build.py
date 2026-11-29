#!/usr/bin/env python3
# Monta a migration 20261014102610_remove_tags.sql a partir das definicoes REAIS
# extraidas do banco local (.tmp/defs2.sql, pg_get_functiondef).
import io, re, sys

WS = "/home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/remover-tags-banco-2610130119031f"
MARK = "CREATE OR REPLACE FUNCTION public."

raw = io.open(WS + "/.tmp/defs2.sql", encoding="utf-8").read()
# separa por funcao
partes = re.split(r"\n\n(?=" + re.escape(MARK) + r")", raw)
defs = {}
for p in partes:
    p = p.strip("\n")
    if not p.startswith(MARK):
        continue
    nome = p[len(MARK):].split("(", 1)[0]
    defs[nome] = p
faltando = [n for n in ("merge_contacts_atomic", "search_contacts", "talkx_resolve_audience",
                        "talkx_audience_query", "replace_ai_conversation_tags",
                        "add_wa_tag_if_not_exists", "remove_wa_tag_by_prefix",
                        "remove_wa_label_from_all_contacts", "rename_wa_label_on_all_contacts",
                        "talkx_segment_tags") if n not in defs]
if faltando:
    sys.exit("FALTANDO: " + ", ".join(faltando))

# ---------- versoes SEM tags ----------
v = {}
v["merge"] = defs["merge_contacts_atomic"]
v["merge"] = v["merge"].replace(
    "'contact_type','avatar_url','tags')", "'contact_type','avatar_url')")
antes = v["merge"]
v["merge"] = v["merge"].replace(
    "    tags = CASE WHEN p_merged_fields ? 'tags' THEN ARRAY(\n"
    "      SELECT DISTINCT value FROM jsonb_array_elements_text(p_merged_fields->'tags') AS value\n"
    "    ) ELSE tags END,\n", "")
assert v["merge"] != antes, "merge: CASE de tags nao removido"
antes = v["merge"]
v["merge"] = v["merge"].replace("'avatar_url','tags')", "'avatar_url')")
assert v["merge"] == antes, "merge: whitelist ja ajustada"

v["aq"] = defs["talkx_audience_query"].replace("            WHEN 'tags' THEN 'array'\n", "")
assert v["aq"] != defs["talkx_audience_query"], "audience_query: whitelist de tags nao removida"

v["ra"] = defs["talkx_resolve_audience"].replace(
    "               'avatar_url', c.avatar_url,\n               'tags', c.tags\n",
    "               'avatar_url', c.avatar_url\n")
assert v["ra"] != defs["talkx_resolve_audience"], "resolve_audience: 'tags' nao removido"

# search_contacts novo (10 args, sem tag_filter e sem a coluna tags no retorno)
sc_old = defs["search_contacts"]
sc_new = sc_old
sc_new = sc_new.replace(
    "search_contacts(search_term text DEFAULT ''::text, contact_type_filter text DEFAULT NULL::text, "
    "company_filter text DEFAULT NULL::text, job_title_filter text DEFAULT NULL::text, "
    "tag_filter text DEFAULT NULL::text, date_from timestamp with time zone DEFAULT NULL::timestamp with time zone, ",
    "search_contacts(search_term text DEFAULT ''::text, contact_type_filter text DEFAULT NULL::text, "
    "company_filter text DEFAULT NULL::text, job_title_filter text DEFAULT NULL::text, "
    "date_from timestamp with time zone DEFAULT NULL::timestamp with time zone, ")
sc_new = sc_new.replace("avatar_url text, tags text[], notes text", "avatar_url text, notes text")
before = sc_new
sc_new = sc_new.replace("c.phone, c.email, c.avatar_url, c.tags, c.notes, c.contact_type,",
                        "c.phone, c.email, c.avatar_url, c.notes, c.contact_type,")
assert sc_new != before, "search_contacts: c.tags nao removido do select"
before = sc_new
sc_new = sc_new.replace("    AND (tag_filter           IS NULL OR tag_filter = ANY(c.tags))\n", "")
assert sc_new != before, "search_contacts: predicado tag_filter nao removido"
for proibido in ("tag_filter", "tags"):
    assert proibido not in sc_new, "search_contacts novo ainda cita " + proibido
v["sc"] = sc_new
