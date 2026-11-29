import sqlite3
db = sqlite3.connect('file:/home/joaquim_ataides/.cache/n132/kanban.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
t = dict(db.execute("select * from tasks where id='t_b7b5d9f3'").fetchone())
for k in ('id','status','assignee','title','created_at','updated_at','parents','metadata'):
    if k in t: print(k, '=', t[k])
print('==== BODY ====')
print(t.get('body') or t.get('description') or '')
print('==== COMMENTS ====')
for c in db.execute("select created_at, author, body from task_comments where task_id='t_b7b5d9f3' order by created_at"):
    print('---', c['created_at'], c['author'])
    print(c['body'])
