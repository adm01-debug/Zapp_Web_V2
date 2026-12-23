#!/bin/sh
# Decide se a Vercel monta este deploy.
# Contrato: exit 1 = buildar, exit 0 = pular.
# Ref: https://vercel.com/docs/projects/project-configuration#ignorecommand
#
# Desde 21/12/2026 so a producao (main) monta: o preview de cada branch gastava
# build minutes sem ninguem usar. Na producao, mudanca so de documentacao
# (docs/ e arquivos .md) ou do grafo (graphify-out/) nao muda o site e e pulada.

if [ "$VERCEL_ENV" != "production" ]; then
  echo "ignore-build: preview — skipping (so a main monta)."
  exit 0
fi

# Compara com o ultimo deploy que deu certo; se esse commit nao estiver no clone
# raso da Vercel, compara com o commit anterior. Erro no git builda (fail-open).
BASE="$VERCEL_GIT_PREVIOUS_SHA"
git cat-file -e "$BASE" 2>/dev/null || BASE="HEAD^"
if git diff --quiet "$BASE" HEAD -- ':!docs' ':!*.md' ':!graphify-out' 2>/dev/null; then
  echo "ignore-build: production — so documentacao/grafo mudou, skipping."
  exit 0
fi

echo "ignore-build: production deploy — building."
exit 1
