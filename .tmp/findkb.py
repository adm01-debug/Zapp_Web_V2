import sqlite3, os
cands = [
 '/home/joaquim_ataides/.cache/n132/kanban.db',
 '/home/joaquim_ataides/.cache/kbq/kanban.db',
 '/home/joaquim_ataides/.cache/kbq/k.db',
 '/home/joaquim_ataides/.cache/kanbanq/k.db',
 '/home/joaquim_ataides/.cache/kbpeek/kanban.db',
]
for p in cands:
    if not os.path.exists(p):
        print(p, "MISSING"); continue
    try:
        db = sqlite3.connect('file:%s?mode=ro' % p, uri=True)
        tabs = [r[0] for r in db.execute("select name from sqlite_master where type='table'")]
        hit = None
        if 'tasks' in tabs:
            row = db.execute("select 1 from tasks where id='t_b7b5d9f3'").fetchone()
            hit = bool(row)
            n = db.execute("select count(*) from tasks").fetchone()[0]
        print(p, "size=", os.path.getsize(p), "tables=", tabs[:6], "has_task=", hit, "n=", n if 'tasks' in tabs else '-')
    except Exception as e:
        print(p, "ERR", e)
