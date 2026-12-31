#!/usr/bin/env bash
# Imprime uma parte de uma migration de lote: o trecho entre "-- >>> PARTE X" e "-- <<< PARTE X".
# O lote e um arquivo so porque cada aplicacao no banco pede uma aprovacao; cada teste de contrato
# continua provando so a parte dele, na base minima dele.
# Uso: bash scripts/db-audit/parte-da-migration.sh <arquivo.sql> <PARTE>
set -euo pipefail
arquivo="${1:?arquivo ausente}"; parte="${2:?parte ausente}"
awk -v p="$parte" '
  $1 == "--" && $2 == ">>>" && $3 == "PARTE" && $4 == p { dentro = 1; achou = 1; next }
  $1 == "--" && $2 == "<<<" && $3 == "PARTE" && $4 == p { dentro = 0; fechou = 1 }
  dentro { print }
  END { if (!achou || !fechou) { print "parte " p " nao encontrada" > "/dev/stderr"; exit 1 } }
' "$arquivo"
