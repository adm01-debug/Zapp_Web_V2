from pathlib import Path

p = Path("src/components/inbox/tabs/__tests__/TasksTab.test.tsx")
s = p.read_text()
a = "getByRole('button', { name: /concluir tarefa/i })"
b = "getByRole('checkbox', { name: /concluir tarefa/i })"
c = "getByRole('button', { name: /reabrir tarefa/i })"
d = "getByRole('checkbox', { name: /reabrir tarefa/i })"
assert s.count(a) == 1, s.count(a)
assert s.count(c) == 1, s.count(c)
s = s.replace(a, b).replace(c, d)
p.write_text(s)
print("ok")
