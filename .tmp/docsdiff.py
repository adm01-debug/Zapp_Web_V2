import subprocess

files = ['docs/COMPLETE_SYSTEM_FEATURES.md', 'docs/adr/README.md', 'docs/ia/IA-010-ambiente-de-ensaio.md']
for f in files:
    print('=' * 78)
    print('FILE', f)
    for label, a, b in [('base->dia', '7a15852791', 'HEAD'), ('base->orig', '7a15852791', 'a9b4d6c6fb')]:
        d = subprocess.run(['git', 'diff', '-U1', '--no-color', a, b, '--', f], capture_output=True, text=True).stdout
        print('---', label, '---')
        print(d[:4000])
