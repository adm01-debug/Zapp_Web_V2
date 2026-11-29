import re, os

for wf in ['.github/workflows/db-guard.yml', '.github/workflows/deploy-functions.yml']:
    print('=' * 60)
    print(wf)
    txt = open(wf, encoding='utf-8').read()
    refs = set(re.findall(r'(?:scripts|supabase|docs|src)/[A-Za-z0-9_./@-]+', txt))
    missing = sorted(r for r in refs if not os.path.exists(r))
    print('refs:', len(refs), 'missing:', len(missing))
    for m in missing:
        print('  FALTA', m)
