/**
 * Prova do recebedor `eventos-inbox` sem banco e sem porta: cliente RPC fake,
 * assinatura HMAC de verdade (WebCrypto) e o handler do kit.
 *
 *   deno test --allow-env supabase/functions/eventos-inbox/
 */
import { assert, assertEquals } from "jsr:@std/assert@1";
import {
  assinarCorpo,
  cabecalhosAssinados,
} from "../_shared/promo-tarefas/assinatura.ts";
import { criarHandler } from "./index.ts";
import { colaboradorDoEnvelope, telefoneDoEvento } from "./caixa.ts";

const UUID = "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0";
const SEGREDO = "segredo-de-teste-do-zapp-32-chars";

interface Chamada {
  fn: string;
  args: Record<string, unknown>;
}

function clienteFake(respostas: Record<string, unknown> = {}) {
  const chamadas: Chamada[] = [];
  return {
    chamadas,
    rpc(fn: string, args: Record<string, unknown>) {
      chamadas.push({ fn, args });
      const data = fn in respostas ? respostas[fn] : true;
      return Promise.resolve({ data, error: null });
    },
  };
}

const env = (
  nome: string,
) => (nome === "PROMO_EVENTOS_WEBHOOK_SECRETS" ? SEGREDO : undefined);

function envelope(extra: Record<string, unknown> = {}) {
  return {
    evento_id: UUID,
    tipo: "colaborador.atualizado",
    versao: 1,
    origem: "departamento_pessoal",
    ocorrido_em: new Date().toISOString(),
    ids: { dp_colaborador_id: "colab-1" },
    dados: {
      colaborador_id: "colab-1",
      nome: "Fulana de Tal",
      nome_social: null,
      email_corporativo: "fulana@promobrindes.com.br",
      status: "ativo",
      telefone: "+55 (11) 98888-7777",
    },
    ...extra,
  };
}

async function postar(
  handler: (r: Request) => Promise<Response>,
  corpo: unknown,
  opcoes: {
    assinatura?: boolean;
    segredo?: string;
    dialetoCorpo?: boolean;
  } = {},
) {
  const texto = JSON.stringify(corpo);
  const cabecalhos = opcoes.assinatura === false
    ? { "content-type": "application/json" }
    : opcoes.dialetoCorpo
    ? {
      "content-type": "application/json",
      "x-webhook-signature": await assinarCorpo(
        opcoes.segredo ?? SEGREDO,
        texto,
      ),
    }
    : await cabecalhosAssinados(opcoes.segredo ?? SEGREDO, texto);
  return handler(
    new Request("https://zapp.test/functions/v1/eventos-inbox", {
      method: "POST",
      headers: cabecalhos,
      body: texto,
    }),
  );
}

Deno.test("recusa metodo que nao seja POST", async () => {
  const handler = criarHandler(clienteFake(), env);
  const res = await handler(
    new Request("https://zapp.test/functions/v1/eventos-inbox", {
      method: "GET",
    }),
  );
  assertEquals(res.status, 405);
});

Deno.test("sem segredo configurado falha fechado e nao grava", async () => {
  const fake = clienteFake();
  const handler = criarHandler(fake, () => undefined);
  const res = await postar(handler, envelope());
  assertEquals(res.status, 500);
  assertEquals((await res.json()).erro, "sem_segredo");
  assertEquals(fake.chamadas.length, 0);
});

Deno.test("sem assinatura nao grava", async () => {
  const fake = clienteFake();
  const handler = criarHandler(fake, env);
  const res = await postar(handler, envelope(), { assinatura: false });
  assertEquals(res.status, 401);
  assertEquals(fake.chamadas.length, 0);
});

Deno.test("assinatura errada nao grava", async () => {
  const fake = clienteFake();
  const handler = criarHandler(fake, env);
  const res = await postar(handler, envelope(), {
    segredo: "outro-segredo-qualquer-de-32-chars",
  });
  assertEquals(res.status, 401);
  assertEquals(fake.chamadas.length, 0);
});

Deno.test("envelope invalido responde 400 e nao grava", async () => {
  const fake = clienteFake();
  const handler = criarHandler(fake, env);
  const res = await postar(handler, {
    evento_id: "nao-e-uuid",
    tipo: "x",
    origem: "y",
    ids: {},
    dados: {},
  });
  assertEquals(res.status, 400);
  assertEquals(fake.chamadas.length, 0);
});

Deno.test("colaborador.atualizado grava a caixa e alimenta o espelho com telefone", async () => {
  const fake = clienteFake();
  const handler = criarHandler(fake, env);
  const res = await postar(handler, envelope());
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { ok: true, repetido: false });

  const receber = fake.chamadas.find((c) => c.fn === "eventos_receber");
  assert(receber, "a caixa tem que receber o envelope");
  assertEquals(receber.args.p_tipo, "colaborador.atualizado");
  assertEquals(receber.args.p_ids, { dp_colaborador_id: "colab-1" });

  const espelho = fake.chamadas.find((c) =>
    c.fn === "external_sync_colaborador"
  );
  assert(espelho, "o espelho tem que ser alimentado");
  assertEquals(espelho.args, {
    p_dp_colaborador_id: "colab-1",
    p_email: "fulana@promobrindes.com.br",
    p_full_name: "Fulana de Tal",
    p_phone_e164: "5511988887777",
    p_active: true,
  });
});

Deno.test("colaborador.desligado rebaixa o espelho sem apagar a linha", async () => {
  const fake = clienteFake();
  const handler = criarHandler(fake, env);
  const res = await postar(
    handler,
    envelope({ tipo: "colaborador.desligado" }),
  );
  assertEquals(res.status, 200);
  const espelho = fake.chamadas.find((c) =>
    c.fn === "external_sync_colaborador"
  );
  assertEquals(espelho?.args.p_active, false);
});

Deno.test("sem telefone no recorte o espelho fica nulo e nao inventa numero", async () => {
  const fake = clienteFake();
  const handler = criarHandler(fake, env);
  const corpo = envelope();
  delete (corpo.dados as Record<string, unknown>).telefone;
  const res = await postar(handler, corpo);
  assertEquals(res.status, 200);
  const espelho = fake.chamadas.find((c) =>
    c.fn === "external_sync_colaborador"
  );
  assertEquals(espelho?.args.p_phone_e164, null);
});

Deno.test("evento repetido responde 200 com repetido=true e nao reaplica o efeito", async () => {
  const fake = clienteFake({ eventos_receber: false });
  const handler = criarHandler(fake, env);
  const res = await postar(handler, envelope());
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { ok: true, repetido: true });
  assertEquals(
    fake.chamadas.filter((c) => c.fn === "external_sync_colaborador").length,
    0,
  );
});

Deno.test("tipo fora do colaborador so grava na caixa", async () => {
  const fake = clienteFake();
  const handler = criarHandler(fake, env);
  const res = await postar(
    handler,
    envelope({
      tipo: "pedido.compra_emitida",
      ids: { promo_supply_pedido_id: "x" },
    }),
  );
  assertEquals(res.status, 200);
  assertEquals(fake.chamadas.map((c) => c.fn), ["eventos_receber"]);
});

Deno.test("dialeto sem carimbo so passa em modo transicao", async () => {
  const estrito = clienteFake();
  const resEstrito = await postar(criarHandler(estrito, env), envelope(), {
    dialetoCorpo: true,
  });
  assertEquals(resEstrito.status, 401);
  assertEquals(estrito.chamadas.length, 0);

  const transicao = clienteFake();
  const handler = criarHandler(
    transicao,
    (n) =>
      n === "PROMO_EVENTOS_WEBHOOK_SECRETS"
        ? SEGREDO
        : n === "PROMO_EVENTOS_ASSINATURA"
        ? "transicao"
        : undefined,
  );
  const res = await postar(handler, envelope(), { dialetoCorpo: true });
  assertEquals(res.status, 200);
  assertEquals(transicao.chamadas.map((c) => c.fn), [
    "eventos_receber",
    "external_sync_colaborador",
  ]);
});

Deno.test("telefoneDoEvento so aceita 12 a 15 digitos", () => {
  assertEquals(
    telefoneDoEvento({ telefone: "+55 11 98888-7777" }),
    "5511988887777",
  );
  assertEquals(telefoneDoEvento({ telefone: "11 98888-7777" }), null);
  assertEquals(telefoneDoEvento({}), null);
});

Deno.test("colaboradorDoEnvelope exige id do DP e e-mail", () => {
  const base = envelope();
  assertEquals(colaboradorDoEnvelope(base)?.dp_colaborador_id, "colab-1");
  const semEmail = envelope({ dados: { colaborador_id: "colab-1" } });
  assertEquals(colaboradorDoEnvelope(semEmail), null);
  const semId = envelope({ ids: {}, dados: { email_corporativo: "a@b.com" } });
  assertEquals(colaboradorDoEnvelope(semId), null);
});
