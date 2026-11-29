import sqlite3, sys
db = "file:/mnt/c/Users/Joaquim Ataides/AppData/Local/hermes/kanban/boards/zapp-web-v2/kanban.db?mode=ro"
c = sqlite3.connect(db, uri=True)
tabs = [r[0] for r in c.execute("select name from sqlite_master where type='table'")]
print("TABLES:", tabs)
cols = [r[1] for r in c.execute("pragma table_info(tasks)")]
print("COLS:", cols)
row = c.execute("select id,status,assignee,title from tasks where id=?", ("t_ea61fa94",)).fetchone()
print("ROW:", row)
for k in ("body", "description"):
    if k in cols:
        v = c.execute(f"select {k} from tasks where id=?", ("t_ea61fa94",)).fetchone()[0]
        print(f"--- {k} ---")
        print(v)
