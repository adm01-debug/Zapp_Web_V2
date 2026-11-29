import subprocess, re, difflib

def content(rev, p):
    return subprocess.run(['git', 'show', f'{rev}:{p}'], capture_output=True, text=True).stdout

for p in ['.github/workflows/db-guard.yml', '.github/workflows/deploy-functions.yml']:
    print('=' * 70)
    print(p)
    dia = [l.strip() for l in content('HEAD', p).splitlines() if re.match(r'^\s*(- )?(name|run|uses):', l)]
    orig = [l.strip() for l in content('a9b4d6c6fb', p).splitlines() if re.match(r'^\s*(- )?(name|run|uses):', l)]
    d = set(dia); o = set(orig)
    print('--- só na dia ---')
    for x in sorted(d - o)[:60]:
        print('  D+', x[:150])
    print('--- só na origin ---')
    for x in sorted(o - d)[:60]:
        print('  O+', x[:150])
