#!/usr/bin/env python3
"""Descobre quem assinava em cada conta do WhaTicket, dia a dia, e grava <raiz>/autoria.json.

O WhaTicket devolve o nome ATUAL da conta. Conta reaproveitada atribui as mensagens de quem saiu a quem entrou.
A assinatura no começo da mensagem ("*Fulana - Compras:*") é da época e por isso vale mais.

    python3 scripts/whaticket/autoria.py --raiz ~/projetos/_arquivos/whaticket
Quem mudou de nome aparece sempre com o nome atual: <raiz>/nomes_atuais.json traz {assinatura antiga: nome atual}.
O resultado tem nome de funcionário: fica na pasta da cópia, nunca no repositório.
"""
from __future__ import annotations

import argparse
import bisect
import json
import os
import re
import sys
from collections import Counter, defaultdict
from multiprocessing import Pool
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from mapear import codigo, nome_na_assinatura  # noqa: E402

FUNCAO = re.compile(r"gest|compra|log[ií]st|financ|comerc|\brh\b|diret|analist|coord|design|assist|market|vend|atend|\bti\b|sistem|estoque|expedi|"
                    r"suport|estagi|recrut|or[cç]ament|p[oó]s|qualidade|superv", re.I)
MINIMO = 20


def chave(nome: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"\s*-\s*", " - ", nome)).strip().casefold()


def _ler(caminhos):
    k = Counter()
    for p in caminhos:
        for l in open(p, encoding="utf-8"):
            if '"autor": "atendente"' in l:
                d = json.loads(l)
                a = nome_na_assinatura(d["texto"] or "")
                if a:
                    k[a, codigo(d) or "", d["data_utc"][:10]] += 1
    return k


def montar(contagem: Counter) -> dict:
    total, grafia = Counter(), defaultdict(Counter)
    for (nome, _, _), n in contagem.items():
        total[chave(nome)] += n
        grafia[chave(nome)][re.sub(r"\s+", " ", nome)] += n
    nomes = {c: grafia[c].most_common(1)[0][0] for c, n in total.items() if n >= MINIMO and FUNCAO.search(c)}
    dias = defaultdict(lambda: defaultdict(Counter))
    for (nome, cod, dia), n in contagem.items():
        if cod and chave(nome) in nomes:
            dias[cod][dia][chave(nome)] += n
    # Dia em que ninguém tem ao menos 80% das assinaturas da conta não serve para deduzir.
    contas = {}
    for cod, por_dia in dias.items():
        contas[cod] = []
        for dia in sorted(por_dia):
            (quem, n), soma = por_dia[dia].most_common(1)[0], sum(por_dia[dia].values())
            contas[cod].append([dia, quem if n / soma >= 0.8 else None])
    return {"nomes": nomes, "contas": contas}


class Autoria:
    """quem(linha) -> (nome, origem). origem: assinatura, periodo, conta ou None."""

    def __init__(self, dados: dict, nomes_atuais: dict | None = None):
        self.atuais = {chave(k): v for k, v in (nomes_atuais or {}).items()}
        # Nome antigo por extenso ("Fulana - Compras"), com espaço, hífen e maiúscula livres.
        self.antigos = [(re.compile(r"(?<!\w)" + r"\s*-\s*".join(re.escape(p).replace(r"\ ", r"\s+") for p in c.split(" - ")) + r"(?!\w)", re.I), v)
                        for c, v in sorted(self.atuais.items(), key=lambda x: -len(x[0]))]
        self.nomes, self.contas = {**dados["nomes"], **self.atuais}, dados["contas"]
        self.dias = {c: [d for d, _ in v] for c, v in self.contas.items()}

    def assinar_com_nome_atual(self, msgs: list[dict]) -> list[dict]:
        """Troca o nome antigo na assinatura e nos avisos do sistema ("Fulana - Compras aceitou a conversa"). Chamar depois de conciliar, que compara o texto original."""
        for m in msgs if self.antigos else ():
            if m["autor"] == "atendente":
                for antigo, atual in self.antigos:
                    m["conteudo"] = antigo.sub(lambda _: atual, m["conteudo"])
        return msgs

    def quem(self, linha: dict) -> tuple[str | None, str | None]:
        if linha["autor"] != "atendente":
            return None, None
        a = nome_na_assinatura(linha.get("texto") or "")
        if a and chave(a) in self.nomes:
            return self.nomes[chave(a)], "assinatura"
        cod, da_conta = codigo(linha), linha.get("atendente_nome") or None
        dias = self.dias.get(cod)
        if dias:
            dia, v = linha["data_utc"][:10], self.contas[cod]
            i = bisect.bisect_left(dias, dia)
            if i < len(dias) and dias[i] == dia:
                vizinhos = {v[i][1]}
            else:
                # Sem assinatura no dia: só deduz se a mesma pessoa assinava antes e depois, ou se só há um lado.
                vizinhos = {v[j][1] for j in (i - 1, i) if 0 <= j < len(v)}
            if len(vizinhos) == 1 and None not in vizinhos:
                return self.nomes[vizinhos.pop()], "periodo"
            return None, None  # houve troca de pessoa: não se inventa autor
        return da_conta, "conta" if da_conta else None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raiz", type=Path, required=True)
    raiz = ap.parse_args().raiz
    fs = [e.path for d in ("timeline", "timeline/grupos") for e in os.scandir(raiz / d) if e.name.endswith(".jsonl")]
    with Pool(6) as p:
        r = montar(sum(p.imap_unordered(_ler, [fs[i::200] for i in range(200)]), Counter()))
    tmp = raiz / "autoria.json.tmp"
    tmp.write_text(json.dumps(r, ensure_ascii=False, indent=0), encoding="utf-8")
    tmp.replace(raiz / "autoria.json")
    print(f"{len(r['nomes'])} assinaturas reconhecidas em {len(r['contas'])} contas")


if __name__ == "__main__":
    main()
