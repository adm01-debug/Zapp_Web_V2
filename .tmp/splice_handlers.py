p = 'supabase/functions/_shared/evolution-webhook-handlers.ts'
with open(p, encoding='utf-8') as fh:
    src = fh.read().split('\n')

assert src[192] == '', repr(src[192])
assert src[193].startswith('// Presen'), repr(src[193])
assert src[289] == '}', repr(src[289])
assert src[290] == '', repr(src[290])
assert src[291] == '// deno-lint-ignore no-explicit-any', repr(src[291])

with open('.tmp/presence_new.txt', encoding='utf-8') as fh:
    new = fh.read().rstrip('\n').split('\n')

out = src[:193] + new + src[290:]
with open(p, 'w', encoding='utf-8') as fh:
    fh.write('\n'.join(out))
print('spliced', len(src), '->', len(out))
