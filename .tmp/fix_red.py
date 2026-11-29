import io, sys

def edit(path, pairs):
    with io.open(path, encoding='utf-8') as fh:
        src = fh.read()
    for old, new in pairs:
        n = src.count(old)
        if n != 1:
            print('FALHOU: %s -> %d de %r' % (path, n, old[:80]))
            sys.exit(1)
        src = src.replace(old, new)
    with io.open(path, 'w', encoding='utf-8') as fh:
        fh.write(src)
    print('ok %s (%d)' % (path, len(pairs)))

edit('src/hooks/tasks/__tests__/workItemFilters.test.ts', [
 ("    expect(filtersFromSearch('?q=liga&prio=urgent&contact=c1&alarm=1&done=0')).toEqual({\n      q: 'liga', prio: 'urgent', contact: 'c1', alarm: true, done: false,\n    });",
  "    expect(filtersFromSearch('?q=liga&prio=urgent&contact=c1&alarm=1&done=0')).toEqual({\n      q: 'liga', prio: 'urgent', contact: 'c1', alarm: true, done: false, due: 'all',\n    });"),
])

edit('src/hooks/tasks/__tests__/useTasksFilters.test.tsx', [
 ("    expect(result.current.filters).toEqual({ q: 'liga', prio: 'high', contact: null, alarm: true, done: false });",
  "    expect(result.current.filters).toEqual({ q: 'liga', prio: 'high', contact: null, alarm: true, done: false, due: 'all' });"),
 ("    expect(result.current.filters).toEqual({ q: '', prio: 'urgent', contact: 'c7', alarm: true, done: false });",
  "    expect(result.current.filters).toEqual({ q: '', prio: 'urgent', contact: 'c7', alarm: true, done: false, due: 'all' });"),
])

print('OK')
