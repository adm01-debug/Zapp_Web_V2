import io
fix = "supabase/migrations/20261010124150_talkx_n102_window_fixes.sql"
lines = io.open(fix, encoding="utf-8").read().split("\n")
assert lines[1].startswith("-- Rollback: "), lines[1][:40]
sql = lines[1][len("-- Rollback: "):]
marker = "; delete from public.talkx_settings"
i = sql.index(marker)
stmt1 = sql[: i + 1].strip()
stmt2 = sql[i + 2 :].strip()
rb_head = ("-- Rollback: recria public.talkx_campaign_window_open no corpo anterior de "
           "20261009203548 e remove 'dnd_hours' so no default desta serie (preserva valor de outro dono).")
new = [lines[0], rb_head, "-- Rollback (SQL executavel, na ordem):",
       "--   " + stmt1, "--   " + stmt2] + lines[2:]
io.open(fix, "w", encoding="utf-8").write("\n".join(new))
print("ok linhas=%d" % len(new))
print("stmt1_chars=%d stmt2_chars=%d" % (len(stmt1), len(stmt2)))
