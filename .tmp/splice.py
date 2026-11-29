#!/usr/bin/env python3
"""Troca o bloco de cabecalho/rollback da migration pelo texto de .tmp/rollback_novo.txt.

So o cabecalho muda: o SQL do arquivo a partir da linha '--' (linha 8) fica intacto.
"""
import sys

MIG = "supabase/migrations/20261013023000_sla_open_rows_sweep.sql"
NOVO = ".tmp/rollback_novo.txt"

orig = open(MIG, encoding="utf-8").read().split("\n")
novo = open(NOVO, encoding="utf-8").read().rstrip("\n").split("\n")

# linhas 1..7 (indices 0..6) sao o cabecalho antigo; a linha 8 e '--'
assert orig[0].startswith("-- sla_open_rows_sweep"), orig[0]
assert orig[7] == "--", repr(orig[7])
assert orig[1].startswith("-- Rollback:"), orig[1]

novo_arquivo = "\n".join(novo + orig[7:])
open(MIG, "w", encoding="utf-8").write(novo_arquivo)
print("cabecalho trocado; linhas do arquivo:", len(novo_arquivo.split("\n")))
print("linha 2 =", novo_arquivo.split("\n")[1][:80])
