import subprocess

out = subprocess.run(['git', 'log', '--all', '--format=%h|%p|%s', '--grep=lote B'], capture_output=True, text=True).stdout
print(out)
print('=== all sync commits ===')
out2 = subprocess.run(['git', 'log', '--all', '--format=%h|%p|%ad|%s', '--date=short', '--grep=sync'], capture_output=True, text=True).stdout
print('\n'.join(out2.splitlines()[:40]))
