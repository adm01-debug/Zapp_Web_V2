import subprocess

for sha in ['d6a22ac2ae', 'a0e491f109', '72ce8439a5', 'bef9ad743c', '247cd39270', '3eed7f4bc9']:
    files = subprocess.run(['git', 'show', '--name-only', '--format=', sha], capture_output=True, text=True).stdout.split()
    print('=' * 60)
    print(sha)
    for f in files:
        def h(rev):
            r = subprocess.run(['git', 'rev-parse', f'{rev}:{f}'], capture_output=True, text=True)
            return r.stdout.strip()[:8] if r.returncode == 0 else '-'
        a, b, c, d = h(sha), h('d723a90107'), h('a9b4d6c6fb'), h('7a15852791')
        tag = 'ORIG' if a == c else ('DIA' if a == b else ('BASE' if a == d else 'FUSAO'))
        print(f"  {tag:5} {f}")
