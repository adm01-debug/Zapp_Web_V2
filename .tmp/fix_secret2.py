import re, pathlib
p = pathlib.Path("supabase/functions/message-delivery/index.test.ts")
t = p.read_text()
t = re.sub(r"token=sk-live-[^)'\"]*", "token=chave-falsa-de-teste-0000", t)
t = t.replace("includes('SUPERSEGREDO')", "includes('chave-falsa-de-teste-0000')")
p.write_text(t)
print("sk-live left:", t.count("sk-live"))
print("SUPERSEGREDO left:", t.count("SUPERSEGREDO"))
