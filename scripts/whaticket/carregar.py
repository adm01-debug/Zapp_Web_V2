#!/usr/bin/env python3
"""Carrega a cópia local do WhaTicket no histórico do Zapp (migration 20261230200000).

    python3 scripts/whaticket/carregar.py --raiz ~/projetos/_arquivos/whaticket --psql "<comando psql>" \
        [--conversas arquivo_com_ids] [--conexao <uuid>] [--gravar]

Sem --gravar só traduz, valida e conta. Só lê a cópia. Cada lote entra inteiro ou não entra, e repetir não
duplica: a chave é o id da mensagem no WhaTicket. Para na primeira recusa do banco. Os arquivos sobem ao
Storage por enviar_arquivos.py; repetir a carga marca os que chegaram desde a anterior.
"""
from __future__ import annotations

import argparse
import csv
import fcntl
import gzip
import json
import shlex
import shutil
import sqlite3
import subprocess
import sys
import time
import uuid
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from autoria import Autoria  # noqa: E402
from mapear import caminho_do_arquivo, canonico, conciliar, digitos, mapear, ordenar  # noqa: E402

ZAPP_DESDE = "2026-08-01"  # o Zapp começou a receber em 27/08/2026
LIVRE_MIN = 30 * 10**9


class Copia:
    def __init__(self, raiz: Path):
        self.raiz = raiz
        self.indice = {r["contato_id"]: r for r in csv.DictReader(open(raiz / "timeline/indice.csv", encoding="utf-8"))}
        self.midia = sqlite3.connect(f"file:{raiz}/estado/midia.sqlite?mode=ro", uri=True, timeout=600)
        envio = raiz / "estado/envio-zapp.sqlite"  # registro de enviar_arquivos.py: só o que já foi conferido no Storage
        self.enviados = set()
        for tentativa in range(30 if envio.exists() else 0):  # o envio grava no mesmo registro
            try:
                self.enviados = {s for (s,) in sqlite3.connect(f"file:{envio}?mode=ro", uri=True, timeout=30).execute("select sha256 from enviados")}
                break
            except sqlite3.OperationalError as e:
                if "locked" not in str(e) or tentativa == 29:
                    raise
        self.complemento = {}
        for nome in ("contatos", "localizacoes"):
            for l in open(raiz / f"complemento-20261226/{nome}.jsonl", encoding="utf-8"):
                d = json.loads(l)
                self.complemento[d["id"]] = {k: v for k, v in d["dados"].items() if k != "conversa"}
        self.autoria = Autoria(json.loads((raiz / "autoria.json").read_text(encoding="utf-8")),
                               json.loads(a.read_text(encoding="utf-8")) if (a := raiz / "nomes_atuais.json").exists() else None)  # gerado por autoria.py

    def linhas(self, r: dict) -> list[dict]:
        if not r["jsonl"]:
            return []
        p = Path(r["jsonl"])
        p = p if p.is_absolute() else self.raiz / "timeline" / p
        ls = [json.loads(l) for l in open(p, encoding="utf-8")]
        posicao = {}
        for a in sorted({x["atendimento"] for x in ls}):
            f = self.raiz / f"bruto/mensagens/{a}.jsonl.gz"
            if f.exists():
                for l in gzip.open(f, "rt", encoding="utf-8"):
                    posicao.setdefault(json.loads(l)["id"], len(posicao))
        return ordenar(ls, posicao)

    def arquivos(self, atendimentos: set[str]) -> dict[str, dict]:
        out = {}
        for a in atendimentos:
            for i, sha, caminho, n, ct in self.midia.execute(
                    "select msg_id, sha256, caminho, bytes, content_type from anexos where ticket_id=? and status='ok'", (a,)):
                out[i] = {"sha256": sha, "caminho": caminho_do_arquivo(sha, caminho), "bytes": n,
                          "mimetype": (ct or "application/octet-stream").split(";")[0].strip().lower(), "enviado": sha in self.enviados}
        return out

    def traduzir(self, r: dict) -> tuple[list[dict], dict[str, dict]]:
        ls = self.linhas(r)
        arq = self.arquivos({x["atendimento"] for x in ls})
        usados = {}
        msgs = []
        for i, l in enumerate(ls):
            a = arq.get(l["id"])
            if bool(a) != bool(l.get("anexo_relativo")):
                raise SystemExit(f"índice de anexos e linha do tempo discordam na mensagem {l['id']}")
            if a:
                usados[a["sha256"]] = a
            msgs.append(mapear(l, r["contato_id"], i, a, self.complemento.get(l["id"]), self.autoria))
        return msgs, usados


class Banco:
    def __init__(self, comando: str):
        self.cmd = shlex.split(comando)

    def consultar(self, sql: str) -> list:
        """Uma transação; devolve a última consulta como lista de objetos."""
        for tentativa in range(40):
            p = self._rodar(sql)
            if p.returncode != 2:  # 2 = sem conexão: a transação não valeu e repetir não duplica
                break
            print(f"sem conexão, tentativa {tentativa + 1}: {p.stderr.strip()[:160]}", flush=True)
            time.sleep(30)
        if p.returncode:
            raise SystemExit(f"o banco recusou: {p.stderr.strip()[:600]}")
        return json.loads(p.stdout.strip() or "[]")

    def _rodar(self, sql: str):
        return subprocess.run([*self.cmd, "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-1", "-f", "-"], input="SET LOCAL ROLE service_role;\n" + sql,
                              capture_output=True, text=True, timeout=300)


def literal(v) -> str:
    j = json.dumps(v, ensure_ascii=False)
    m = f"$j{uuid.uuid4().hex}$"
    return f"{m}{j}{m}::jsonb"


def lista(sql: str) -> str:
    return f"SELECT coalesce(json_agg(q), '[]') FROM ({sql}) q;"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--raiz", type=Path, required=True)
    ap.add_argument("--psql", help="comando psql do banco de destino")
    ap.add_argument("--conexao", type=uuid.UUID)
    ap.add_argument("--conversas", type=Path, help="só estas (um id de contato do WhaTicket por linha)")
    ap.add_argument("--lote", type=int, default=1000)
    ap.add_argument("--descricao", default="carga do histórico")
    ap.add_argument("--gravar", action="store_true")
    ap.add_argument("--pular-completas", action="store_true", help="não reenvia conversa que já está inteira no banco")
    a = ap.parse_args()
    if a.gravar and not (a.psql and a.conexao):
        ap.error("--gravar precisa de --psql e --conexao")
    copia = Copia(a.raiz)
    ids = a.conversas.read_text().split() if a.conversas else sorted(copia.indice)
    faltam = [i for i in ids if i not in copia.indice]
    if faltam:
        raise SystemExit(f"{len(faltam)} conversa(s) fora do índice, ex.: {faltam[0]}")
    conta, inicio = Counter(), time.time()
    if not a.gravar:
        for i in ids:
            msgs, arq = copia.traduzir(copia.indice[i])
            conta.update(conversas=1, mensagens=len(msgs), com_arquivo=sum(bool(m["arquivo_sha256"]) for m in msgs))
            conta.update(f"tipo {m['tipo']}" for m in msgs)
            conta.update(f"autoria {(m['dados'] or {}).get('atendente_origem', 'sem nome')}" for m in msgs if m["autor"] == "atendente")
            if len(msgs) != int(copia.indice[i]["mensagens"] or 0):
                conta["contagem diferente do índice"] += 1
        print(json.dumps({"simulacao": True, **conta}, ensure_ascii=False))
        return 0

    trava = open(a.raiz / "estado/carga-zapp.trava", "w")
    try:
        fcntl.flock(trava, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        raise SystemExit("já existe uma carga em andamento")
    db = Banco(a.psql)
    telefones = {canonico(r["numero"]) for r in copia.indice.values() if r["grupo"] not in ("True", "1")}
    carga = db.consultar(f"INSERT INTO public.historico_cargas (descricao) VALUES ({literal(a.descricao)} #>> '{{}}') RETURNING to_json(id);")
    espera, arquivos = [], {}

    def gravar(parte: list[dict]) -> None:
        if not parte:
            return
        shas = {m["arquivo_sha256"] for m in parte if m["arquivo_sha256"]}
        res = db.consultar(lista(f"SELECT * FROM public.historico_gravar_lote('{carga}', {literal([arquivos[s] for s in shas])}, {literal(parte)})"))[0]
        conta.update(gravadas=res["gravadas"], ja_existiam=res["ja_existiam"])

    for k in range(0, len(ids), 200):
        if shutil.disk_usage(a.raiz).free < LIVRE_MIN:
            raise SystemExit("menos de 30 GB livres no disco: parei")
        bloco = [copia.indice[i] for i in ids[k:k + 200]]
        if a.pular_completas:
            alvo = ",".join(f"'{r['contato_id']}'" for r in bloco)
            tem = {x["id"]: x["n"] for x in db.consultar(lista(
                f"SELECT h.id, (SELECT count(*) FROM public.mensagens_historico m WHERE m.conversa_id = h.id) AS n FROM public.historico_conversas h WHERE h.id IN ({alvo})"))}
            conta["puladas"] += sum(tem.get(r["contato_id"]) == int(r["mensagens"] or 0) for r in bloco)
            bloco = [r for r in bloco if tem.get(r["contato_id"]) != int(r["mensagens"] or 0)]
            if not bloco:
                continue
        pedido = [{"id": r["contato_id"], "telefone": digitos(r["numero"]), "nome": r["nome"], "grupo": r["grupo"] in ("True", "1"),
                   "primeira": r["primeira"] or None, "pendente": None, "com55": canonico("55" + digitos(r["numero"])) in telefones} for r in bloco]
        ligadas = {x["id"]: x for x in db.consultar(lista(f"SELECT * FROM public.historico_ligar_conversas('{carga}', '{a.conexao}', {literal(pedido)})"))}
        existentes = {x["contact_id"]: [] for x in ligadas.values() if x["situacao"] == "existente"}
        if existentes:
            alvo = ",".join(f"'{c}'" for c in existentes)
            for z in db.consultar(lista(
                    "SELECT contact_id, id, extract(epoch FROM created_at)::float8 AS em, CASE sender WHEN 'contact' THEN 'cliente' ELSE 'atendente' END AS autor, "
                    "message_type AS tipo, md5(regexp_replace(lower(content), '\\s+', '', 'g')) AS resumo FROM public.messages "
                    f"WHERE contact_id IN ({alvo}) AND created_at >= '{ZAPP_DESDE}'")):
                existentes[z.pop("contact_id")].append(z)
        for r in bloco:
            liga = ligadas[r["contato_id"]]
            conta[f"conversa {liga['situacao']}"] += 1
            msgs, arq = copia.traduzir(r)
            if liga["situacao"] == "existente" and msgs:
                conta.update(conciliar(msgs, [dict(z) for z in existentes[liga["contact_id"]]]))
            copia.autoria.assinar_com_nome_atual(msgs)
            espera += msgs
            arquivos.update(arq)
            conta["mensagens"] += len(msgs)
            while len(espera) >= a.lote:
                gravar(espera[:a.lote])
                del espera[:a.lote]
        gravar(espera)  # o bloco termina inteiro no banco antes do próximo
        espera.clear()
        arquivos.clear()
        print(json.dumps({"conversas": k + len(bloco), "mensagens": conta["mensagens"], "gravadas": conta["gravadas"], "ja_existiam": conta["ja_existiam"],
                          "segundos": round(time.time() - inicio)}), flush=True)
    conta["segundos"] = round(time.time() - inicio)
    db.consultar(f"UPDATE public.historico_cargas SET encerrada_em = now(), relatorio = {literal(conta)} WHERE id = '{carga}' RETURNING to_json(id);")
    print(json.dumps({"carga": carga, **conta}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
