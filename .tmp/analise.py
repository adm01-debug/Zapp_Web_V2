import json, subprocess, csv, sys

paths = json.load(open('.tmp/lotes.json'))['B04-misc-40']
BASE, DIA, ORIG = '7a15852791', 'HEAD', 'a9b4d6c6fb'

tipos = {r['path']: r['tipo'] for r in csv.DictReader(open('.tmp/matriz.csv'))}


def h(rev, p):
    r = subprocess.run(['git', 'rev-parse', f'{rev}:{p}'], capture_output=True, text=True)
    return r.stdout.strip()[:10] if r.returncode == 0 else None


def dif(revA, revB, p):
    r = subprocess.run(['git', 'diff', '--numstat', revA, revB, '--', p], capture_output=True, text=True)
    out = r.stdout.strip()
    if not out:
        return None
    a, d, _ = out.split('\t', 2)
    return (a, d)


print(f"{'path':50} {'tipo':9} {'base':11} {'dia':11} {'orig':11} {'dia-sz':8} {'orig-sz':8}")
for p in paths:
    db = dif(BASE, DIA, p)
    ob = dif(BASE, ORIG, p)
    f = lambda x: ('+' + x[0] + '/-' + x[1]) if x else '='
    print(f"{p[:50]:50} {tipos.get(p,'?'):9} {str(h(BASE,p)):11} {str(h(DIA,p)):11} {str(h(ORIG,p)):11} {f(db):8} {f(ob):8}")
