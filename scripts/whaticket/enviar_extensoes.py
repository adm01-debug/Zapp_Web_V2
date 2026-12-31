"""Mesmo conteúdo recebido com extensões diferentes (.cdr/.zip): sobe um objeto por extensão, para todo caminho existir."""
import collections, sqlite3, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from enviar_arquivos import enviar  # noqa: E402
from mapear import caminho_do_arquivo  # noqa: E402
R = Path(sys.argv[1]); m = sqlite3.connect(f"file:{R}/estado/midia.sqlite?mode=ro", uri=True); d = collections.defaultdict(dict)
for s, c, b, t in m.execute("select sha256,caminho,bytes,content_type from anexos where status='ok' and sha256 in (select sha256 from anexos where status='ok' group by sha256 having count(*)>1)"):
    d[s].setdefault(caminho_do_arquivo(s, c), (c, b, (t or "application/octet-stream").split(";")[0].strip()))
n = 0
for s, x in d.items():
    if len(x) > 1:
        for c, b, t in x.values():
            enviar((R / "midia").resolve(), s, c, b, t); n += 1
print("objetos conferidos no bucket:", n)
