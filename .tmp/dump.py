import sqlite3
p='/mnt/c/Users/Joaquim Ataides/AppData/Local/hermes/kanban/boards/zapp-web-v2/kanban.db'
c=sqlite3.connect('file:%s?mode=ro&immutable=1' % p, uri=True)
b=c.execute("select body from tasks where id='t_e2520d55'").fetchone()[0]
print(b)
