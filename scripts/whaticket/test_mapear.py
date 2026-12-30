"""Rodar: python3 -m unittest scripts/whaticket/test_mapear.py  (dados fictícios)."""
import itertools
import sys
import unittest
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from autoria import Autoria, montar  # noqa: E402
from mapear import canonico, caminho_do_arquivo, conciliar, mapear, nome_na_assinatura, ordenar, resumo, segundos, tipo_zapp  # noqa: E402

ACEITOS = {"text", "image", "audio", "video", "document", "sticker", "location", "contact", "indisponivel"}
ORIGENS = ["texto", "chat", "text", "image", "audio", "video", "document", "application", "sticker", "lottieSticker", "location",
           "contact", "missed", "viewOnce", "product", "font", "message", "*", "tipo-que-ainda-nao-existe"]


def linha(**k):
    return {"id": "m1", "atendimento": "a1", "data_utc": "2025-03-12T14:00:00.000Z", "autor": "cliente", "atendente": None, "atendente_id": None,
            "atendente_nome": None, "nota_interna": False, "apagada": False, "texto": "Olá", "tipo": "chat", **k}


def msg(i, em, texto="ok", autor="cliente", tipo="chat", **k):
    return mapear(linha(id=i, data_utc=em, texto=texto, autor=autor, tipo=tipo, **k), "c", 0)


def zapp(i, em, texto="ok", autor="cliente", tipo="text"):
    return {"id": i, "em": segundos(em), "autor": autor, "tipo": tipo, "resumo": resumo(texto)}


class Mapear(unittest.TestCase):
    def test_todas_as_combinacoes_viram_linha_valida_sem_perder_nada(self):
        n = 0
        for origem, autor, arq, nota, apagada, texto, nome, cod in itertools.product(
                ORIGENS, ("cliente", "atendente"), (True, False), (True, False), (True, False), ("", "  ", "Bom dia"), (None, "Fulana"), (None, "u9")):
            if autor == "cliente" and (nome or cod):
                continue
            n += 1
            a = {"sha256": "a" * 64} if arq else None
            m = mapear(linha(tipo=origem, autor=autor, nota_interna=nota, apagada=apagada, texto=texto, atendente_nome=nome, atendente_id=cod), "c", n, a)
            with self.subTest(origem=origem, autor=autor, arq=arq, texto=texto):
                self.assertIn(m["tipo"], ACEITOS)
                self.assertTrue(m["conteudo"].strip())
                self.assertEqual((m["autor"], m["nota_interna"], m["apagada"], m["tipo_origem"]), (autor, nota, apagada, origem))
                self.assertEqual(m["arquivo_sha256"], a["sha256"] if a else None)
                self.assertEqual((m["atendente_nome"], m["atendente_codigo"]), (nome, cod))
                if texto.strip():
                    self.assertEqual(m["conteudo"], texto)
                if m["tipo"] in ("image", "audio", "video", "document", "sticker", "indisponivel") and not arq:
                    self.assertTrue(m["aviso"])
        self.assertGreater(n, 800)

    def test_apagada_mantem_o_conteudo(self):
        m = mapear(linha(apagada=True, texto="preço 10"), "c", 0)
        self.assertEqual((m["conteudo"], m["apagada"]), ("preço 10", True))

    def test_caractere_nulo_nao_derruba(self):
        self.assertEqual(mapear(linha(texto="a\x00b"), "c", 0)["conteudo"], "a\ufffdb")

    def test_tipo_desconhecido_com_arquivo_vira_documento(self):
        self.assertEqual((tipo_zapp("novo", True), tipo_zapp("novo", False)), ("document", "indisponivel"))

    def test_nono_digito(self):
        self.assertEqual(canonico("+55 (11) 98888-7777"), canonico("551188887777"))
        self.assertNotEqual(canonico("5511988887777"), canonico("5521988887777"))
        self.assertEqual(canonico("15517868412"), "15517868412")

    def test_le_a_assinatura(self):
        self.assertEqual(nome_na_assinatura("*Beltrana - Gestora de Contas:*\nSegue"), "Beltrana - Gestora de Contas")
        self.assertIsNone(nome_na_assinatura("*123*\nx"))

    def test_caminho(self):
        self.assertEqual(caminho_do_arquivo("ab" + "0" * 62, "55/x.PDF"), "ab/ab" + "0" * 62 + ".pdf")
        self.assertEqual(caminho_do_arquivo("ab" + "0" * 62, "55/x"), "ab/ab" + "0" * 62)


class DeQuemE(unittest.TestCase):
    ANA, BIA = "Ana - Compras", "Bia - Compras"

    def setUp(self):
        c = Counter({(self.ANA, "u1", "2024-01-10"): 30, (self.ANA, "u1", "2024-03-10"): 30, (self.BIA, "u1", "2024-06-01"): 30,
                     (self.ANA, "u1", "2024-08-01"): 5, (self.BIA, "u1", "2024-08-01"): 5, (self.BIA, "u1", "2024-09-01"): 9,
                     ("Oferta da semana", "u1", "2024-01-10"): 900})
        self.a = Autoria(montar(c))

    def quem(self, dia, texto="oi", autor="atendente", cod="u1", nome="Bia - Compras"):
        return self.a.quem(linha(autor=autor, atendente_id=cod, atendente_nome=nome, texto=texto, data_utc=dia + "T12:00:00.000Z"))

    def test_conta_reaproveitada_a_assinatura_vence_o_nome_da_conta(self):
        self.assertEqual(self.quem("2024-01-10", "*Ana - Compras:*\nOi"), (self.ANA, "assinatura"))
        self.assertEqual(mapear(linha(autor="atendente", atendente_id="u1", atendente_nome=self.BIA, texto="*Ana - Compras:*\nOi"), "c", 0,
                                autoria=self.a)["dados"], {"atendente_origem": "assinatura", "conta_whaticket": self.BIA})

    def test_sem_assinatura_vale_quem_usava_a_conta_na_epoca(self):
        self.assertEqual(self.quem("2024-02-01"), (self.ANA, "periodo"))
        self.assertEqual(self.quem("2024-12-01"), (self.BIA, "periodo"))

    def test_na_troca_de_pessoa_nao_se_inventa(self):
        self.assertEqual(self.quem("2024-04-20"), (None, None))
        self.assertEqual(self.quem("2024-08-01"), (None, None))

    def test_quem_mudou_de_nome_aparece_com_o_nome_atual(self):
        a = Autoria(montar(Counter({(self.ANA, "u1", "2024-01-10"): 30})), {"ana-compras": "Leo - Compras"})
        l = linha(autor="atendente", atendente_id="u1", atendente_nome="Leo - Compras", data_utc="2024-01-10T12:00:00.000Z", texto="*Ana - Compras:*\nFalar com Ana")
        m = mapear(l, "c", 0, autoria=a)
        self.assertEqual((m["atendente_nome"], m["dados"]), ("Leo - Compras", {"atendente_origem": "assinatura"}))
        self.assertEqual(a.assinar_com_nome_atual([m])[0]["conteudo"], "*Leo - Compras:*\nFalar com Ana")
        self.assertEqual(a.quem({**l, "texto": "oi", "data_utc": "2024-05-01T12:00:00.000Z"}), ("Leo - Compras", "periodo"))
        aviso = {**m, "conteudo": "Bia - Compras *transferiu* a conversa para ANA  -Compras"}
        self.assertEqual(a.assinar_com_nome_atual([aviso])[0]["conteudo"], "Bia - Compras *transferiu* a conversa para Leo - Compras")
        cliente = {**m, "autor": "cliente", "conteudo": "*Ana - Compras:*\nOi"}
        self.assertEqual(a.assinar_com_nome_atual([cliente])[0]["conteudo"], "*Ana - Compras:*\nOi")

    def test_titulo_de_propaganda_nao_vira_atendente(self):
        self.assertEqual(self.quem("2024-01-10", "*Oferta da semana:*\n10%")[0], self.ANA)

    def test_conta_que_nunca_assina_fica_com_o_nome_dela_e_cliente_nunca_tem_atendente(self):
        self.assertEqual(self.quem("2024-01-10", cod="u7", nome="Caio"), ("Caio", "conta"))
        self.assertEqual(self.quem("2024-01-10", cod=None, nome=None), (None, None))
        self.assertEqual(self.quem("2024-01-10", "*Ana - Compras:*\nOi", autor="cliente"), (None, None))


class Ordem(unittest.TestCase):
    def test_mesmo_instante_segue_a_entrega_do_whaticket(self):
        a, b, c = (linha(id=i, data_utc=d) for i, d in (("z", "2025-01-01T10:00:00.000Z"), ("a", "2025-01-01T10:00:00.000Z"), ("m", "2025-01-01T09:00:00.000Z")))
        self.assertEqual([x["id"] for x in ordenar([b, c, a], {"z": 0, "a": 1, "m": 2})], ["m", "z", "a"])


class Conciliar(unittest.TestCase):
    T = "2026-09-01T12:00:%02d.000Z"

    def test_dois_ok_seguidos_casam_um_a_um(self):
        m = [msg("1", self.T % 0), msg("2", self.T % 10)]
        self.assertEqual(conciliar(m, [zapp("z2", self.T % 10), zapp("z1", self.T % 0)])["ja_no_zapp"], 2)
        self.assertEqual([x["message_id"] for x in m], ["z1", "z2"])

    def test_dois_ok_e_so_um_no_zapp(self):
        m = [msg("1", self.T % 0), msg("2", self.T % 10)]
        conciliar(m, [zapp("z", self.T % 10)])
        self.assertEqual([x["message_id"] for x in m], [None, "z"])

    def test_lado_da_conversa_nao_se_mistura(self):
        m = [msg("1", self.T % 0, autor="atendente")]
        self.assertEqual(conciliar(m, [zapp("z", self.T % 0)]), {"ja_no_zapp": 0, "possivel_repetida": 0})

    def test_texto_diferente_no_mesmo_segundo_fica_visivel(self):
        m = [msg("1", self.T % 0, "sim")]
        conciliar(m, [zapp("z", self.T % 1, "não")])
        self.assertEqual((m[0]["message_id"], m[0]["possivel_repetida"]), (None, True))

    def test_foto_e_audio_sem_legenda(self):
        m = [mapear(linha(id="1", data_utc=self.T % 0, texto="", tipo="image"), "c", 0, {"sha256": "a" * 64})]
        conciliar(m, [zapp("a", self.T % 1, "[Áudio]", tipo="audio"), zapp("i", self.T % 20, "[Imagem]", tipo="image")])
        self.assertEqual(m[0]["message_id"], "i")

    def test_foto_distante_nao_e_dada_como_repetida(self):
        m = [mapear(linha(id="1", data_utc="2026-09-01T12:00:00.000Z", texto="", tipo="image"), "c", 0, {"sha256": "a" * 64})]
        conciliar(m, [zapp("i", "2026-09-01T12:10:00.000Z", "[Imagem]", tipo="image")])
        self.assertIsNone(m[0]["message_id"])

    def test_nota_interna_nunca_casa(self):
        m = [msg("1", self.T % 0, autor="atendente", nota_interna=True)]
        self.assertEqual(conciliar(m, [zapp("z", self.T % 0, autor="atendente")])["ja_no_zapp"], 0)


if __name__ == "__main__":
    unittest.main()
