import sqlite3, json, sys
db = sqlite3.connect('/home/joaquim_ataides/.hermes/kanban.db')
db.row_factory = sqlite3.Row
cur = db.cursor()
print("TABLES:", [r[0] for r in cur.execute("select name from sqlite_master where type='table'")])
