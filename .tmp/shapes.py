import subprocess

for sha in ['d6a22ac2ae', 'a0e491f109', '72ce8439a5', 'bef9ad743c', '247cd39270']:
    st = subprocess.run(['git', 'show', '--stat', '--format=%h %s', sha], capture_output=True, text=True).stdout
    print('=' * 70)
    print(st[-2500:])
