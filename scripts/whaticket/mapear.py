"""Traduz uma conversa da cópia do WhaTicket para o histórico do Zapp. Funções puras: não leem disco nem banco."""
from __future__ import annotations

import datetime as dt
import hashlib
import re
from collections import defaultdict

TEXTO = {"chat", "texto", "text", "", None}
DIRETOS = {"image", "audio", "video", "document", "sticker", "location", "contact"}
PARA_DOCUMENTO = {"application", "product", "font", "message", "*"}
MARCADOR = {"image": "[Imagem]", "audio": "[Áudio]", "video": "[Vídeo]", "document": "[Documento]", "sticker": "[Figurinha]",
            "location": "[Localização]", "contact": "[Contato]"}
AVISO = {"missed": "Mensagem que o WhatsApp não entregou", "viewOnce": "Mídia de visualização única, não fornecida pelo WhatsApp"}
ASSINATURA = re.compile(r"^\s*\*\s*([^*\n:]{2,60}?)\s*:?\s*\*\s*:?\s*\n")


def digitos(numero: str | None) -> str:
    return re.sub(r"\D", "", numero or "")


def canonico(numero: str | None) -> str:
    """Mesma pessoa com e sem o nono dígito cai na mesma chave."""
    n = digitos(numero)
    return n[:4] + n[5:] if n.startswith("55") and len(n) == 13 and n[4] == "9" else n


def tipo_zapp(origem: str | None, tem_arquivo: bool) -> str:
    if origem in TEXTO:
        return "text"
    if origem in DIRETOS:
        return origem
    if origem == "lottieSticker":
        return "sticker"
    if origem in PARA_DOCUMENTO:
        return "document"
    if origem in AVISO:
        return "indisponivel"
    return "document" if tem_arquivo else "indisponivel"


def nome_na_assinatura(texto: str) -> str | None:
    """'*Andriele - Gestora de Contas:*\\n...' -> 'Andriele - Gestora de Contas'."""
    m = ASSINATURA.match(texto or "")
    return m.group(1).strip() if m and re.search(r"[^\W\d_]", m.group(1)) else None


def codigo(linha: dict) -> str | None:
    return linha.get("atendente_id") or linha.get("atendente") or None


def caminho_do_arquivo(sha256: str, arquivo: str) -> str:
    ext = re.search(r"\.([A-Za-z0-9]{1,8})$", arquivo or "")
    return f"{sha256[:2]}/{sha256}" + (f".{ext.group(1).lower()}" if ext else "")


def mapear(linha: dict, conversa_id: str, ordem: int, arquivo: dict | None = None, complemento: dict | None = None,
           autoria=None) -> dict:
    origem = linha.get("tipo") or ""
    # O Postgres não guarda o caractere nulo; é o único que se troca, e fica visível.
    texto = (linha.get("texto") or "").replace("\x00", "\ufffd")
    tipo = tipo_zapp(origem, arquivo is not None)
    aviso = None
    if arquivo is None and tipo not in ("text", "location", "contact"):
        aviso = AVISO.get(origem, "Arquivo não fornecido pelo WhaTicket")
    if texto.strip():
        conteudo = texto
    elif tipo == "indisponivel":
        conteudo = f"[{aviso}]"
    else:
        conteudo = MARCADOR.get(tipo, "[Mensagem sem texto]")
    da_conta = linha.get("atendente_nome") or None
    dados = dict(complemento or {})
    nome, de_onde = autoria.quem(linha) if autoria else (da_conta, "conta" if da_conta else None)
    if de_onde:
        dados["atendente_origem"] = de_onde
    if da_conta and da_conta != nome:
        dados["conta_whaticket"] = da_conta  # o que o WhaTicket mostra hoje, para conferência
    return {
        "id": linha["id"], "conversa_id": conversa_id, "atendimento_id": linha["atendimento"], "criada_em": linha["data_utc"],
        "ordem": ordem, "autor": linha["autor"], "atendente_codigo": codigo(linha),
        "atendente_nome": nome, "tipo": tipo, "tipo_origem": origem, "conteudo": conteudo,
        "arquivo_sha256": arquivo["sha256"] if arquivo else None, "aviso": aviso, "nota_interna": bool(linha.get("nota_interna")),
        "apagada": bool(linha.get("apagada")), "possivel_repetida": False, "message_id": None, "dados": dados or None,
    }


def ordenar(linhas: list[dict], posicao: dict[str, int]) -> list[dict]:
    """Data original; no mesmo instante, a ordem em que o próprio WhaTicket entregou."""
    return sorted(linhas, key=lambda x: (x["data_utc"], posicao.get(x["id"], 1 << 30), x["id"]))


def segundos(iso: str) -> float:
    return dt.datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp()


def resumo(texto: str | None) -> str:
    return hashlib.md5(re.sub(r"\s+", "", (texto or "").lower()).encode()).hexdigest()


def conciliar(msgs: list[dict], zapp: list[dict]) -> dict[str, int]:
    """Marca o que já está em public.messages. Cada mensagem do Zapp casa com uma só do histórico.

    zapp: id, em (segundos), autor ('cliente'/'atendente'), tipo, resumo (md5 do texto sem espaços).
    Primeiro casa os pares certos (mesmo texto, os mais próximos antes); o que só coincide no horário fica
    como possível repetida e continua visível: é melhor rever uma repetida do que perder uma verdadeira.
    """
    livres = defaultdict(list)
    for z in zapp:
        livres[z["autor"]].append(z)
    pares, fracos = [], []
    for i, m in enumerate(msgs):
        if m["nota_interna"]:
            continue
        t, r = segundos(m["criada_em"]), resumo(m["conteudo"])
        com_texto = not m["conteudo"].startswith("[")
        for z in livres[m["autor"]]:
            d = abs(z["em"] - t)
            if d > 1800:
                continue
            igual, mesmo_tipo = z["resumo"] == r, z["tipo"] == m["tipo"]
            if igual and mesmo_tipo and (com_texto or d <= 60):
                pares.append((d, i, z["id"]))
            elif d <= 5 and mesmo_tipo:
                fracos.append((d, i, z["id"]))
    usados, feitos = set(), set()
    conta = {"ja_no_zapp": 0, "possivel_repetida": 0}
    for lista, certo in ((sorted(pares), True), (sorted(fracos), False)):
        for _, i, zid in lista:
            if i in feitos or zid in usados:
                continue
            feitos.add(i)
            usados.add(zid)
            if certo:
                msgs[i]["message_id"] = zid
                conta["ja_no_zapp"] += 1
            else:
                msgs[i]["possivel_repetida"] = True
                conta["possivel_repetida"] += 1
    return conta
