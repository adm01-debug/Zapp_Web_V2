#!/usr/bin/env python3
"""Envia os anexos do WhaTicket para o bucket privado `whaticket-historico`, um por conteúdo (SHA-256).

    SUPABASE_URL=... SUPABASE_SECRET_KEY=... python3 scripts/whaticket/enviar_arquivos.py \
        --raiz ~/projetos/_arquivos/whaticket --teto-gb 70 [--limite 100] [--paralelo 4]

Só lê a cópia. Antes de enviar confere o SHA-256 do arquivo com o índice; depois, compara tamanho e MD5 (ETag)
devolvidos pelo Storage, sem baixar de volta. Retomável: o que já foi conferido fica em estado/envio-zapp.sqlite.
Documentos primeiro, dos mais novos para os mais antigos; acima de 50 MB por último, em partes e um de cada vez.
"""
from __future__ import annotations

import argparse
import base64
import fcntl
import hashlib
import http.client
import json
import os
import sqlite3
import sys
import threading
import time
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from pathlib import Path
from urllib.parse import quote, urlsplit

sys.path.insert(0, str(Path(__file__).parent))
from mapear import caminho_do_arquivo  # noqa: E402

BUCKET = "whaticket-historico"
MAXIMO = 50 * 1024 * 1024
PARTE = 6 * 1024 * 1024  # tamanho exigido pelo envio retomável do Supabase
local = threading.local()
um_grande = threading.Lock()


def pedir(metodo: str, caminho: str, corpo=None, cabecalhos=None):
    """Uma conexão por thread; tenta de novo só o que é passageiro."""
    host, chave = urlsplit(os.environ["SUPABASE_URL"]).netloc, os.environ["SUPABASE_SECRET_KEY"]
    for n in range(6):
        try:
            c = getattr(local, "c", None)
            if c is None:
                c = local.c = http.client.HTTPSConnection(host, timeout=180)
            c.request(metodo, caminho, corpo, {"apikey": chave, "Authorization": f"Bearer {chave}", **(cabecalhos or {})})
            r = c.getresponse()
            dados = r.read()
            if r.status < 520 and r.status not in (408, 429, 500, 502, 503, 504):
                return r.status, {k.lower(): v for k, v in r.getheaders()}, dados
            motivo = f"HTTP {r.status}"
        except (OSError, http.client.HTTPException) as e:
            local.c, motivo = None, type(e).__name__
        time.sleep(min(2**n, 30))
    raise RuntimeError(f"sem resposta boa após 6 tentativas ({motivo})")


def confere_etag(etag: str, dados: bytes) -> bool:
    """MD5 simples, ou o do S3 em partes ("<md5 dos md5>-<n>"), cujo tamanho de parte não vem na resposta."""
    if "-" not in etag:
        return etag == hashlib.md5(dados).hexdigest()
    n = int(etag.split("-")[1])
    for mb in (5, 6, 8, 10, 16, 20, 25, 32, 50):
        p = mb << 20
        partes = [dados[i:i + p] for i in range(0, len(dados), p)]
        if len(partes) == n and etag == f"{hashlib.md5(b''.join(hashlib.md5(x).digest() for x in partes)).hexdigest()}-{n}":
            return True
    return False


def enviar_grande(base: Path, sha: str, relativo: str, bytes_: int, mime: str) -> int:
    soma, partes = hashlib.sha256(), []
    with open(base / relativo, "rb") as f:
        while b := f.read(PARTE):
            soma.update(b)
            partes.append(hashlib.md5(b).digest())
    if soma.hexdigest() != sha:
        raise ValueError("arquivo local diferente do índice")
    nome = caminho_do_arquivo(sha, relativo)
    meta = ",".join(f"{k} {base64.b64encode(v.encode()).decode()}" for k, v in
                    {"bucketName": BUCKET, "objectName": nome, "contentType": mime, "cacheControl": "31536000"}.items())
    tus = {"Tus-Resumable": "1.0.0"}
    st, h, r = pedir("POST", "/storage/v1/upload/resumable", b"", {**tus, "Upload-Length": str(bytes_), "Upload-Metadata": meta, "x-upsert": "false"})
    if st == 201:
        destino = urlsplit(h["location"])
        destino = destino.path + (f"?{destino.query}" if destino.query else "")
        with open(base / relativo, "rb") as f:
            pos = 0
            while pos < bytes_:
                f.seek(pos)
                st, h, r = pedir("PATCH", destino, f.read(PARTE), {**tus, "Upload-Offset": str(pos), "Content-Type": "application/offset+octet-stream"})
                if st == 409:  # a parte chegou, mas a resposta se perdeu: pergunta onde parou
                    st, h, r = pedir("HEAD", destino, None, tus)
                if st not in (200, 204):
                    raise ValueError(f"parte recusada (HTTP {st}): {r[:160].decode(errors='replace')}")
                pos = int(h["upload-offset"])
    elif st != 409 and b"exists" not in r:
        raise ValueError(f"envio em partes recusado (HTTP {st}): {r[:160].decode(errors='replace')}")
    st, _, r = pedir("GET", f"/storage/v1/object/info/authenticated/{BUCKET}/{quote(nome)}")
    d = json.loads(r) if st == 200 else {}
    etag, certo = str(d.get("etag", "")).strip('W/"'), f"{hashlib.md5(b''.join(partes)).hexdigest()}-{len(partes)}"
    if int(d.get("size") or -1) != bytes_ or etag != certo:
        raise ValueError(f"Storage devolveu arquivo diferente ({d.get('size')} bytes, etag {etag}, esperado {certo})")
    return bytes_


def enviar(base: Path, sha: str, relativo: str, bytes_: int, mime: str) -> int:
    if bytes_ > MAXIMO:
        with um_grande:
            return enviar_grande(base, sha, relativo, bytes_, mime)
    dados = (base / relativo).read_bytes()
    if len(dados) != bytes_ or hashlib.sha256(dados).hexdigest() != sha:
        raise ValueError("arquivo local diferente do índice")
    alvo = f"{BUCKET}/{quote(caminho_do_arquivo(sha, relativo))}"
    st, _, r = pedir("POST", f"/storage/v1/object/{alvo}", dados, {"Content-Type": mime, "x-upsert": "false", "Cache-Control": "max-age=31536000"})
    if st != 200 and b"Duplicate" not in r and b"already exists" not in r:
        raise PermissionError(f"HTTP {st}: {r[:200].decode(errors='replace')}")
    # `info` devolve só os metadados: HEAD no objeto entra no log como se o arquivo inteiro tivesse saído.
    st, _, r = pedir("GET", f"/storage/v1/object/info/authenticated/{alvo}")
    d = json.loads(r) if st == 200 else {}
    etag = str(d.get("etag", "")).strip('W/"')
    if st != 200 or int(d.get("size") or -1) != bytes_ or not confere_etag(etag, dados):
        raise ValueError(f"Storage devolveu arquivo diferente (HTTP {st}, {d.get('size')} bytes, etag {etag})")
    return bytes_


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--raiz", type=Path, required=True)
    ap.add_argument("--teto-gb", type=float, required=True, help="para ao somar isto no bucket, contando rodadas anteriores")
    ap.add_argument("--limite", type=int)
    ap.add_argument("--paralelo", type=int, default=4)
    ap.add_argument("--so-grandes", action="store_true")
    ap.add_argument("--primeiro", type=Path, help="arquivo com os sha256 que passam à frente na fila")
    a = ap.parse_args()
    trava = open(a.raiz / "estado/envio-zapp.trava", "w")
    try:
        fcntl.flock(trava, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        raise SystemExit("já existe um envio em andamento")
    reg = sqlite3.connect(a.raiz / "estado/envio-zapp.sqlite")
    reg.execute("create table if not exists enviados (sha256 text primary key, bytes int not null, em text default current_timestamp)")
    feitos = {s for (s,) in reg.execute("select sha256 from enviados")}
    soma = reg.execute("select coalesce(sum(bytes), 0) from enviados").fetchone()[0]
    ix = sqlite3.connect(f"file:{a.raiz}/estado/midia.sqlite?mode=ro", uri=True, timeout=30)
    fila = [x for x in ix.execute(
        "select sha256, caminho, bytes, content_type from anexos where status='ok' group by sha256 "
        "order by bytes > ?, tipo not in ('document','application'), max(atualizado) desc, sha256", (MAXIMO,)) if x[0] not in feitos]
    if a.primeiro:
        frente = set(a.primeiro.read_text().split())
        fila.sort(key=lambda x: x[0] not in frente)
    if a.so_grandes:
        fila = [x for x in fila if x[2] > MAXIMO]
    base, inicio, n, enviados, falhas = (a.raiz / "midia").resolve(), time.time(), 0, 0, []
    teto, it, aberto, fim = a.teto_gb * 1e9, iter(fila[:a.limite] if a.limite else fila), {}, False
    with ThreadPoolExecutor(a.paralelo) as ex:
        while True:
            while not fim and len(aberto) < a.paralelo * 2:
                x = next(it, None)
                if x is None or soma + sum(v[2] for v in aberto.values()) + x[2] > teto or len(falhas) >= 5:
                    fim = True
                    break
                aberto[ex.submit(enviar, base, x[0], x[1], x[2], (x[3] or "application/octet-stream").split(";")[0].strip())] = x
            if not aberto:
                break
            for f in wait(aberto, return_when=FIRST_COMPLETED).done:
                x = aberto.pop(f)
                try:
                    b = f.result()
                except Exception as e:  # noqa: BLE001 - registra e para na quinta
                    falhas.append(f"{x[0][:12]} {e}")
                    fim = fim or isinstance(e, PermissionError)
                    continue
                reg.execute("insert or ignore into enviados (sha256, bytes) values (?, ?)", (x[0], b))
                reg.commit()
                soma, enviados, n = soma + b, enviados + b, n + 1
                if n % 1000 == 0:
                    print(f"{n} arquivos · {enviados / 1e9:.1f} GB · {enviados / 1e6 / (time.time() - inicio):.1f} MB/s", flush=True)
    s = time.time() - inicio
    print(json.dumps({"enviados": n, "gb": round(enviados / 1e9, 2), "total_no_bucket_gb": round(soma / 1e9, 2), "segundos": round(s),
                      "mb_por_s": round(enviados / 1e6 / max(s, 1), 1), "na_fila": len(fila) - n, "falhas": falhas[:10]}, ensure_ascii=False))
    return bool(falhas)


if __name__ == "__main__":
    sys.exit(main())
