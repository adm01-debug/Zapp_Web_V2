// `cliente.respondeu` v1 — despachante.
//
// Prova (a) fail-closed sem `x-cron-secret`; (b) o body do evento obedece ao contrato
// v1 (ids + recebido_em/canal, sem texto/telefone/nome, chave resposta:{id});
// (c) entrega 2xx da baixa; (d) 5xx incrementa tentativas e esgota no teto;
// (e) segredo ausente no Vault nao entrega e conta falha; (f) sistema sem destino
// ativo nao e entregue nem contado como falha da fila.
//
// Run with: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/cliente-respondeu-despachar/index.test.ts
import { assert, assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import {
  cadastrarDestinoNoBanco,
  drenar,
  handleClienteRespondeuDespachar,
  MAX_TENTATIVAS,
  montarEvento,
  normalizarLimite,
  validarDestino,
  type Destino,
  type Pendente,
} from "./index.ts";

const SEGREDO = "cron-segredo-local";

function pendente(parcial: Partial<Pendente> = {}): Pendente {
  return {
    id: "fila-1",
    zapp_mensagem_id: "6b0f5c9e-0000-4000-8000-000000000001",
    zapp_conversa_id: "6b0f5c9e-0000-4000-8000-000000000002",
    zapp_conexao_id: "6b0f5c9e-0000-4000-8000-000000000003",
    singu_empresa_id: "48213",
    singu_contato_id: "991",
    gifts_orcamento_id: null,
    canal: "whatsapp",
    recebido_em: "2026-12-19T12:00:00+00:00",
    sistema: "champions",
    tentativas: 0,
    ...parcial,
  };
}

function destino(parcial: Partial<Destino> = {}): Destino {
  return { sistema: "champions", url: "https://champions.local/eventos", segredo_vault_nome: "champions_secret", ...parcial };
}

Deno.test("(a) sem x-cron-secret -> 401 e a fila nao e lida", async () => {
  let leu = 0;
  const res = await handleClienteRespondeuDespachar(new Request("https://local/x", { method: "POST" }), {
    cronSecret: SEGREDO,
    lerPendentes: (n) => { leu += n; return Promise.resolve([]); },
  });
  assertEquals(res.status, 401);
  assertEquals(leu, 0);
});

Deno.test("(a) segredo vazio no ambiente -> 401 (fail-closed)", async () => {
  const req = new Request("https://local/x", { method: "POST", headers: { "x-cron-secret": SEGREDO } });
  const res = await handleClienteRespondeuDespachar(req, { cronSecret: "" });
  assertEquals(res.status, 401);
});

Deno.test("(b) contrato v1: ids e metadados, sem texto/telefone/nome", () => {
  const evento = montarEvento(pendente());
  assertEquals(evento.evento, "cliente.respondeu");
  assertEquals(evento.versao, "1");
  assertEquals(evento.chave, "resposta:6b0f5c9e-0000-4000-8000-000000000001");
  const dados = evento.dados as Record<string, unknown>;
  assertEquals(dados.zapp_mensagem_id, "6b0f5c9e-0000-4000-8000-000000000001");
  assertEquals(dados.zapp_conversa_id, "6b0f5c9e-0000-4000-8000-000000000002");
  assertEquals(dados.zapp_conexao_id, "6b0f5c9e-0000-4000-8000-000000000003");
  assertEquals(dados.singu_empresa_id, "48213");
  assertEquals(dados.recebido_em, "2026-12-19T12:00:00+00:00");
  assertEquals(dados.canal, "whatsapp");
  const json = JSON.stringify(evento);
  for (const proibido of ["texto", "telefone", "phone", "name", "nome", "content"]) {
    assert(!json.includes(proibido), `o payload nao pode ter ${proibido}`);
  }
});

Deno.test("(c) 2xx -> baixa como entregue", async () => {
  const baixas: Array<Record<string, unknown>> = [];
  const resultado = await drenar({
    lerPendentes: () => Promise.resolve([pendente()]),
    lerDestinos: () => Promise.resolve([destino()]),
    lerSegredo: () => Promise.resolve("segredo-do-champions"),
    postar: (_u, corpo, segredo) => {
      assert(segredo === "segredo-do-champions");
      assert(corpo.includes("cliente.respondeu"));
      return Promise.resolve({ ok: true, status: 202 });
    },
    marcarEntregue: (id, httpStatus) => { baixas.push({ id, httpStatus }); return Promise.resolve(); },
  }, 100);
  assertEquals(resultado.entregues, 1);
  assertEquals(resultado.falhas, 0);
  assertEquals(baixas.length, 1);
  assertEquals(baixas[0].httpStatus, 202);
});

Deno.test("(d) 5xx incrementa tentativas e esgota no teto", async () => {
  const falhas: number[] = [];
  const esgotados: number[] = [];
  const base = {
    lerPendentes: () => Promise.resolve([pendente({ tentativas: 0 })]),
    lerDestinos: () => Promise.resolve([destino()]),
    lerSegredo: () => Promise.resolve("s"),
    postar: () => Promise.resolve({ ok: false, status: 503 }),
    marcarFalha: (_id: string, tentativas: number) => { falhas.push(tentativas); return Promise.resolve(); },
    marcarEsgotado: (_id: string, tentativas: number) => { esgotados.push(tentativas); return Promise.resolve(); },
  };
  const r1 = await drenar({ ...base, lerPendentes: () => Promise.resolve([pendente({ tentativas: 0 })]) }, 100);
  assertEquals(r1.falhas, 1);
  assertEquals(falhas[0], 1);

  const r2 = await drenar({ ...base, lerPendentes: () => Promise.resolve([pendente({ tentativas: MAX_TENTATIVAS - 1 })]) }, 100);
  assertEquals(r2.esgotados, 1);
  assertEquals(esgotados[0], MAX_TENTATIVAS);
});

Deno.test("(e) segredo ausente no Vault nao entrega e conta falha recuperavel", async () => {
  let postou = 0;
  const resultado = await drenar({
    lerPendentes: () => Promise.resolve([pendente()]),
    lerDestinos: () => Promise.resolve([destino()]),
    lerSegredo: () => Promise.resolve(""),
    postar: () => { postou += 1; return Promise.resolve({ ok: true, status: 200 }); },
    marcarFalha: () => Promise.resolve(),
  }, 100);
  assertEquals(postou, 0);
  assertEquals(resultado.falhas, 1);
});

Deno.test("(f) sistema sem destino ativo nao entrega e continua pendente", async () => {
  let postou = 0;
  const resultado = await drenar({
    lerPendentes: () => Promise.resolve([pendente({ sistema: "gifts" })]),
    lerDestinos: () => Promise.resolve([destino({ sistema: "champions" })]),
    postar: () => { postou += 1; return Promise.resolve({ ok: true, status: 200 }); },
  }, 100);
  assertEquals(postou, 0);
  assertEquals(resultado.sem_destino, 1);
  assertEquals(resultado.falhas, 0);
});

Deno.test("limite preso a [1, LIMITE_MAXIMO]", () => {
  assertEquals(normalizarLimite(0), 1);
  assertEquals(normalizarLimite(99999), 200);
  assertEquals(normalizarLimite("50"), 50);
  assertEquals(normalizarLimite("abc"), 100);
});

Deno.test("(g) cadastro de consumidor valida sistema/url/segredo", () => {
  const bom = validarDestino({
    sistema: "champions",
    url: "https://champions.local/functions/v1/cliente-respondeu-receber",
    segredo: "x".repeat(32),
  });
  assert(bom.ok);
  if (bom.ok) {
    assertEquals(bom.destino.sistema, "champions");
    assertEquals(bom.destino.segredo_vault_nome, "champions_cliente_respondeu_secret");
  }

  // sistema fora do padrao, url sem https e segredo curto sao recusados.
  assertEquals(validarDestino({ sistema: "Champions", url: "https://a.local", segredo: "y".repeat(32) }).ok, false);
  assertEquals(validarDestino({ sistema: "c", url: "https://a.local", segredo: "y".repeat(32) }).ok, false);
  assertEquals(validarDestino({ sistema: "gifts", url: "http://a.local", segredo: "y".repeat(32) }).ok, false);
  assertEquals(validarDestino({ sistema: "gifts", url: "https://a.local", segredo: "curto" }).ok, false);
  assertEquals(validarDestino(null).ok, false);
});

Deno.test("(h) cadastro exige x-cron-secret mesmo em ?acao=destino", async () => {
  const req = new Request("https://zapp.local/cliente-respondeu-despachar?acao=destino", {
    method: "POST",
    body: JSON.stringify({ sistema: "gifts", url: "https://g.local/x", segredo: "z".repeat(32) }),
    headers: { "content-type": "application/json" },
  });
  const resp = await handleClienteRespondeuDespachar(req, { cronSecret: SEGREDO });
  assertEquals(resp.status, 401);
});

Deno.test("(i) cadastro recusa corpo invalido antes de tocar no banco", async () => {
  const req = new Request("https://zapp.local/cliente-respondeu-despachar?acao=destino", {
    method: "POST",
    body: JSON.stringify({ sistema: "gifts", url: "ftp://g.local/x", segredo: "z".repeat(32) }),
    headers: { "content-type": "application/json", "x-cron-secret": SEGREDO },
  });
  const resp = await handleClienteRespondeuDespachar(req, { cronSecret: SEGREDO });
  assertEquals(resp.status, 400);
});

Deno.test("(j) RPC returns table vem como ARRAY e vira destino, nao undefined", async () => {
  const original = globalThis.fetch;
  // PostgREST responde ARRAY para funcao `returns table` — foi o que quebrou em producao.
  globalThis.fetch = (() =>
    Promise.resolve(
      new Response(
        JSON.stringify([{ sistema: "gifts", url: "https://g.local/x", ativo: true, segredo_atualizado: true }]),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    )) as typeof fetch;
  try {
    const gravado = await cadastrarDestinoNoBanco({
      sistema: "gifts",
      url: "https://g.local/x",
      segredo_vault_nome: "gifts_cliente_respondeu_secret",
      segredo: "z".repeat(32),
    });
    assertEquals(gravado.sistema, "gifts");
    assertEquals(gravado.url, "https://g.local/x");
    assertEquals(gravado.ativo, true);
    assertEquals(gravado.segredo_atualizado, true);
  } finally {
    globalThis.fetch = original;
  }
});

