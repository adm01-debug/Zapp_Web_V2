#!/usr/bin/env bash
# Imprime uma parte de uma migration de lote (trecho entre "-- >>> PARTE X" e "-- <<< PARTE X").
# O lote e UM arquivo so porque o caminho oficial (db-migrate.yml) aplica uma versao pendente por
# vez; cada teste de contrato continua provando so a sua parte, na base minima dele.
# Uso: bash scripts/db-audit/parte-da-migration.sh <arquivo.sql> <PARTE>
set -euo pipefail
arquivo="${1:?arquivo ausente}"; parte="${2:?parte ausente}"
awk -v p="$parte" '
  $0 == "-- >>> PARTE " p { dentro = 1; achou = 1; next }
  $0 == "-- <<< PARTE " p { dentro = 0; fechou = 1 }
  dentro { print }
  END { if (!achou || !fechou) { print "parte " p " nao encontrada" > "/dev/stderr"; exit 1 } }
' "$arquivo"
