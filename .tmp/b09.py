import subprocess, json

B09 = '73b2df110'
files = subprocess.run(['git', 'show', '--name-only', '--format=', B09], capture_output=True, text=True).stdout.split()
print('B09 changed files:', files)
for f in files:
    def h(rev):
        r = subprocess.run(['git', 'rev-parse', f'{rev}:{f}'], capture_output=True, text=True)
        return r.stdout.strip()[:10] if r.returncode == 0 else '-'
    print(f, 'B09=', h(B09), 'dia=', h('d723a90107'), 'orig=', h('a9b4d6c6fb'))
