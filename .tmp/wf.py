import subprocess, re

files = ['.github/workflows/ci.yml', '.github/workflows/db-guard.yml', '.github/workflows/db-live-guard.yml',
         '.github/workflows/deploy-functions.yml', '.github/workflows/types-sync.yml']
revs = {'base': '7a15852791', 'dia': 'HEAD', 'orig': 'a9b4d6c6fb'}


def content(rev, p):
    r = subprocess.run(['git', 'show', f'{rev}:{p}'], capture_output=True, text=True)
    return r.stdout


for f in files:
    print('=' * 70)
    print(f)
    for name, rev in revs.items():
        c = content(rev, f)
        lines = c.splitlines()
        # top-level keys under jobs: two-space indented "name:"
        jobs = [l.strip().rstrip(':') for l in lines if re.match(r'^  [A-Za-z0-9_.-]+:$', l)]
        print(f"  {name:4} lines={len(lines):4} jobs={len(jobs)}: {', '.join(jobs)}")
