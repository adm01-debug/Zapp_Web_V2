import json, subprocess, difflib

paths = json.load(open('.tmp/lotes.json'))['B04-misc-40']
done = {'.github/workflows/ci.yml', '.github/workflows/db-guard.yml', '.github/workflows/db-live-guard.yml',
        '.github/workflows/deploy-functions.yml', '.github/workflows/types-sync.yml', 'playwright.config.ts',
        'docs/COMPLETE_SYSTEM_FEATURES.md', 'docs/adr/README.md', 'docs/ia/IA-010-ambiente-de-ensaios.md',
        'docs/ia/IA-010-ambiente-de-ensaio.md'}


def blob(rev, p):
    r = subprocess.run(['git', 'show', f'{rev}:{p}'], capture_output=True)
    return r.stdout if r.returncode == 0 else None


def ident(rev, p):
    r = subprocess.run(['git', 'rev-parse', f'{rev}:{p}'], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else None


for p in paths:
    if p in done:
        continue
    b, d, o = ident('7a15852791', p), ident('HEAD', p), ident('a9b4d6c6fb', p)
    tag = []
    if d == o:
        tag.append('DIA==ORIG')
    if b is None:
        tag.append('add/add')
    if d is None:
        tag.append('so-orig')
    if o is None:
        tag.append('so-dia')
    only_dia = only_orig = 0
    if d and o and d != o:
        a = blob('HEAD', p).decode('utf-8', 'replace').splitlines()
        c = blob('a9b4d6c6fb', p).decode('utf-8', 'replace').splitlines()
        sm = difflib.SequenceMatcher(None, a, c, autojunk=False)
        for op, i1, i2, j1, j2 in sm.get_opcodes():
            if op in ('delete', 'replace'):
                only_dia += i2 - i1
            if op in ('insert', 'replace'):
                only_orig += j2 - j1
    print(f"{p:70} {' '.join(tag):18} dia-linhas={only_dia:5} orig-linhas={only_orig:5}")
