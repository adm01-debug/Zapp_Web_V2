#!/usr/bin/env bash
# Prova de mutacao: quebra o comportamento de `failed` no componente e mostra
# que o teste NOVO falha; depois restaura o arquivo.
set -u
export PATH="$HOME/.local/libexec/hermes-guard:$HOME/.local/bin:$HOME/.local/opt/node/bin:$HOME/.bun/bin:$PATH"
CO=src/components/team-chat/TeamMessageItem.tsx
TEST=src/components/team-chat/__tests__/TeamMessageItem.status.test.tsx
NOME='falha no envio'

mutar () { # $1 = script python de mutacao, $2 = rotulo
  python3 "$1" || exit 1
  echo "--- MUTACAO: $2 ---"
  bunx vitest run "$TEST" -t "$NOME" 2>&1 | rg -e '×|✓|AssertionError|expected|Tests ' | head -12
  git checkout -- "$CO"
}

cat > .tmp/m1.py <<'PY'
import io
p='src/components/team-chat/TeamMessageItem.tsx'
s=io.open(p,encoding='utf-8').read()
old="    : displayStatus === 'pending' ? Clock\n    : AlertCircle;"
new="    : displayStatus === 'pending' ? Clock\n    : Check;"
assert s.count(old)==1
io.open(p,'w',encoding='utf-8').write(s.replace(old,new))
PY

cat > .tmp/m2.py <<'PY'
import io
p='src/components/team-chat/TeamMessageItem.tsx'
s=io.open(p,encoding='utf-8').read()
old="                                : '[&>svg]:text-primary-foreground',"
new="                                : '[&>svg]:text-info',"
assert s.count(old)==1
io.open(p,'w',encoding='utf-8').write(s.replace(old,new))
PY

cat > .tmp/m3.py <<'PY'
import io
p='src/components/team-chat/TeamMessageItem.tsx'
s=io.open(p,encoding='utf-8').read()
old="  failed: 'Falha no envio',"
new="  failed: 'Falhou',"
assert s.count(old)==1
io.open(p,'w',encoding='utf-8').write(s.replace(old,new))
PY

mutar .tmp/m1.py "icone de falha trocado por Check"
mutar .tmp/m2.py "cor de falha trocada por text-info"
mutar .tmp/m3.py "rotulo de falha trocado"
echo "--- estado final do componente (deve ser limpo) ---"
git status --short "$CO"
