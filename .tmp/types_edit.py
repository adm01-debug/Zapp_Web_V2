#!/usr/bin/env python3
# types.ts: aplica SO os efeitos da migration remove_tags_20261014102610.
import io

WS = "/home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/remover-tags-banco-2610130119031f"
ARQ = WS + "/src/integrations/supabase/types.ts"
NOVO = "/tmp/types.novo.ts"

s = io.open(ARQ, encoding="utf-8").read()
g = io.open(NOVO, encoding="utf-8").read()
NL = chr(10)
FECHA = NL + "      }"


def bloco(texto, inicio):
    i = texto.index(inicio)
    j = texto.index(FECHA, i) + len(FECHA)
    if texto[j] == ",":
        j += 1
    if texto[j] == NL:
        j += 1
    return i, j


def tira_entrada(texto, nome):
    ini = NL + "      " + nome + ": {"
    i = texto.index(ini)
    fim_linha = texto.index(NL, i + 1)
    if texto[fim_linha - 1] == "}":      # entrada de uma linha so
        return texto[:i] + texto[fim_linha:]
    i, j = bloco(texto, ini)
    assert nome in texto[i:j], nome
    return texto[:i] + texto[j:]


n0 = len(s)

for nome in ("replace_ai_conversation_tags", "add_wa_tag_if_not_exists", "remove_wa_tag_by_prefix",
             "remove_wa_label_from_all_contacts", "rename_wa_label_on_all_contacts", "talkx_segment_tags"):
    s = tira_entrada(s, nome)

# contacts.tags
i, j = bloco(s, NL + "      contacts: {")
trecho = s[i:j]
novo = "".join(l for l in trecho.splitlines(keepends=True)
               if l.strip() not in ("tags: string[] | null", "tags?: string[] | null"))
assert len(novo) < len(trecho)
s = s[:i] + novo + s[j:]

# search_contacts: sem tag_filter e sem tags
i, j = bloco(s, NL + "      search_contacts: {")
trecho = s[i:j]
novo = "".join(l for l in trecho.splitlines(keepends=True)
               if l.strip() not in ("tag_filter: string", "tags: string[]"))
assert len(novo) < len(trecho)
s = s[:i] + novo + s[j:]

# entra a tabela de arquivo (ordem alfabetica: antes de audio_meme_favorites)
i_n, j_n = bloco(g, NL + "      arquivo_contacts_tags_20261012: {")
bloco_novo = g[i_n:j_n]
i = s.index(NL + "      audio_meme_favorites: {")
s = s[:i] + bloco_novo + s[i:]

io.open(ARQ, "w", encoding="utf-8").write(s)
print("antes=%d depois=%d delta=%d" % (n0, len(s), len(s) - n0))
