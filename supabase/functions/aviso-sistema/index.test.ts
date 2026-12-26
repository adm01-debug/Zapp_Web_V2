import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { assinar } from "../_shared/promo-tarefas/assinatura.ts";
import { type Deps, tratar } from "./index.ts";

const SEGREDO = "s".repeat(40);
const AGORA = 1_766_000_000_000;
const BASE = {
  titulo: "Fluxo falhou",
  texto: "O fluxo de estoque parou.",
  chave_de_repeticao: "n8n:1:2",
  destinatario: { email: "pessoa@example.com" },
};

function cenario(data: unknown = { resultado: "entregue", aviso_id: "a1", lido: false }) {
  const chamadas: Record<string, unknown>[] = [];
  const deps: Deps = {
    lerSegredo: (nome) => (nome === "AVISO_SISTEMA_SEGREDO_N8N" ? `${"x".repeat(40)},${SEGREDO}` : undefined),
    rpc: (args) => {
      chamadas.push(args);
      return Promise.resolve({ data, error: null });
    },
    agoraMs: () => AGORA,
  };
  return { deps, chamadas };
}

async function pedido(
  corpo: unknown,
  opcoes: { segredo?: string; sistema?: string; atrasoSegundos?: number; adulterar?: boolean } = {},
): Promise<Request> {
  const texto = typeof corpo === "string" ? corpo : JSON.stringify(corpo);
  const ts = String(Math.floor(AGORA / 1000) - (opcoes.atrasoSegundos ?? 0));
  return new Request("http://local/aviso-sistema", {
    method: "POST",
    headers: {
      "x-sistema": opcoes.sistema ?? "n8n",
      "x-timestamp": ts,
      "x-webhook-signature": await assinar(opcoes.segredo ?? SEGREDO, ts, texto),
    },
    body: opcoes.adulterar ? texto.replace("estoque", "outro") : texto,
  });
}

Deno.test("aviso assinado chega a RPC com o sistema do cabecalho e aceita o segredo em rotacao", async () => {
  const { deps, chamadas } = cenario();
  const res = await tratar(await pedido({ ...BASE, sistema: "outro" }), deps);
  assertEquals(res.status, 200);
  assertEquals((await res.json()).resultado, "entregue");
  assertEquals(chamadas[0].p_sistema, "n8n");
  assertEquals(chamadas[0].p_email, "pessoa@example.com");
  assertEquals(chamadas[0].p_consultar, false);
});

Deno.test("recusa assinatura errada, corpo adulterado, carimbo velho e sistema sem segredo sem tocar no banco", async () => {
  const { deps, chamadas } = cenario();
  for (
    const opcoes of [
      { segredo: "z".repeat(40) },
      { adulterar: true },
      { atrasoSegundos: 301 },
      { sistema: "promo_360" },
      { sistema: "../x" },
    ]
  ) {
    const res = await tratar(await pedido(BASE, opcoes), deps);
    assertEquals(res.status, 401, JSON.stringify(opcoes));
    await res.body?.cancel();
  }
  assertEquals(chamadas.length, 0);
});

Deno.test("segredo curto nao vale", async () => {
  const { deps } = cenario();
  deps.lerSegredo = () => "curto";
  const res = await tratar(await pedido(BASE, { segredo: "curto" }), deps);
  assertEquals(res.status, 401);
  await res.body?.cancel();
});

Deno.test("valida os campos (texto ate 700, um destinatario so)", async () => {
  const { deps, chamadas } = cenario();
  const casos: [unknown, string][] = [
    ["{", "json_invalido"],
    [{ ...BASE, texto: "a".repeat(701) }, "texto_invalido"],
    [{ ...BASE, titulo: "duas\nlinhas" }, "titulo_invalido"],
    [{ ...BASE, chave_de_repeticao: "" }, "chave_de_repeticao_invalida"],
    [{ ...BASE, destinatario: {} }, "destinatario_invalido"],
    [{ ...BASE, destinatario: { email: "a@b.c", colaborador_id: "1" } }, "destinatario_invalido"],
    [{ ...BASE, acao: "apagar" }, "acao_invalida"],
  ];
  for (const [corpo, erro] of casos) {
    const res = await tratar(await pedido(corpo), deps);
    assertEquals(res.status, 400);
    assertEquals((await res.json()).erro, erro);
  }
  assertEquals(chamadas.length, 0);
});

Deno.test("traduz o resultado em status HTTP", async () => {
  for (
    const [resultado, status] of [["duplicado", 200], ["sem_destinatario", 422], ["desconhecido", 404], ["?", 503]] as const
  ) {
    const { deps } = cenario({ resultado });
    const res = await tratar(await pedido(BASE), deps);
    assertEquals(res.status, status);
    await res.body?.cancel();
  }
});

Deno.test("consulta dispensa titulo e texto; erro da RPC vira 503 sem vazar detalhe", async () => {
  const { deps, chamadas } = cenario({ resultado: "duplicado", lido: true });
  const consulta = { acao: "consultar", chave_de_repeticao: "k", destinatario: { colaborador_id: "dp-1" } };
  const ok = await tratar(await pedido(consulta), deps);
  assertEquals((await ok.json()).lido, true);
  assertEquals(chamadas[0].p_consultar, true);
  assertEquals(chamadas[0].p_colaborador_id, "dp-1");

  deps.rpc = () => Promise.resolve({ data: null, error: { message: "detalhe interno" } });
  const falha = await tratar(await pedido(BASE), deps);
  assertEquals(falha.status, 503);
  assertEquals(await falha.json(), { ok: false, erro: "indisponivel" });
});
