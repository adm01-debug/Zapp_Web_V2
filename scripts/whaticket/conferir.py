#!/usr/bin/env python3
"""Compara o histórico gravado no Zapp com a cópia do WhaTicket, mensagem por mensagem. Só lê.

    python3 scripts/whaticket/conferir.py --raiz ~/projetos/_arquivos/whaticket --psql "<comando psql>" [--conversas ids]
Sai com 1 se houver qualquer diferença.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from carregar import Banco, Copia, lista  # noqa: E402
from mapear import segundos  # noqa: E402

CAMPOS = ("atendimento_id", "ordem", "autor", "atendente_codigo", "atendente_nome", "tipo", "tipo_origem", "conteudo", "arquivo_sha256",
          "aviso", "nota_interna", "apagada", "dados")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raiz", type=Path, required=True)
    ap.add_argument("--psql", required=True)
    ap.add_argument("--conversas", type=Path)
    a = ap.parse_args()
    copia, db, conta, erros = Copia(a.raiz), Banco(a.psql), Counter(), []
    for i in a.conversas.read_text().split() if a.conversas else sorted(copia.indice):
        r = copia.indice[i]
        esperadas, _ = copia.traduzir(r)
        copia.autoria.assinar_com_nome_atual(esperadas)
        conv = db.consultar(lista(f"SELECT * FROM public.historico_conversas WHERE id = '{i}'"))
        if len(conv) != 1:
            erros.append(f"{i}: conversa ausente")
            continue
        conta[f"conversa {conv[0]['situacao']}"] += 1
        gravadas = db.consultar(lista(f"SELECT m.*, extract(epoch FROM m.criada_em)::float8 AS em FROM public.mensagens_historico m "
                                      f"WHERE conversa_id = '{i}' ORDER BY criada_em, ordem"))
        conta.update(mensagens=len(gravadas), anexos=sum(bool(g["arquivo_sha256"]) for g in gravadas), ja_no_zapp=sum(bool(g["message_id"]) for g in gravadas),
                     possivel_repetida=sum(g["possivel_repetida"] for g in gravadas), notas=sum(g["nota_interna"] for g in gravadas), apagadas=sum(g["apagada"] for g in gravadas))
        if [g["id"] for g in gravadas] != [e["id"] for e in esperadas]:
            erros.append(f"{i}: sequência diferente ({len(gravadas)} gravadas, {len(esperadas)} esperadas)")
            continue
        for g, e in zip(gravadas, esperadas):
            dif = [c for c in CAMPOS if g[c] != e[c]] + (["criada_em"] if abs(g["em"] - segundos(e["criada_em"])) > 0.001 else [])
            if dif:
                erros.append(f"{g['id']}: {', '.join(dif)}")
    print(json.dumps({**conta, "diferencas": len(erros)}, ensure_ascii=False))
    for e in erros[:20]:
        print("  ", e)
    return bool(erros)


if __name__ == "__main__":
    sys.exit(main())
