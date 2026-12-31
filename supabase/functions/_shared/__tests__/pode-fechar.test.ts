/**
 * "Pode fechar" do cliente -> evento do kit (cliente.sinalizou_fechamento@v1).
 *
 * Run with: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/_shared/__tests__/pode-fechar.test.ts
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  type ChamarEventosPublicar,
  chaveDeNegocio,
  detectarPodeFechar,
  IDADE_MAXIMA_MS,
  montarPublicacao,
  normalizarTexto,
  ORIGEM_EVENTO,
  publicarSinalPodeFechar,
  sinalizarPodeFechar,
  type SinalPodeFechar,
  TIPO_EVENTO,
  VERSAO_EVENTO,
} from "../pode-fechar.ts";

const MENSAGEM_ID = "c0ffee00-0000-4000-8000-000000000002";
const CONTATO_ID = "c0ffee00-0000-4000-8000-000000000001";
const CONEXAO_ID = "11111111-2222-4333-8444-555555555555";

const sinal = (extra: Partial<SinalPodeFechar> = {}): SinalPodeFechar => ({
  mensagemId: MENSAGEM_ID,
  conversaId: CONTATO_ID,
  conexaoId: CONEXAO_ID,
  recebidoEm: "2026-12-14T18:29:00.000Z",
  ...extra,
});

Deno.test("detecta os gatilhos que apareceram em producao", () => {
  const reais = [
    "Podemos fechar tbm Esse pedido?",
    "Pode fechar ou n\u00e3o ?",
    "Fico agradecido pela boa vontade em ajudar no pre\u00e7o, podemos fechar ent\u00e3o, 50 unidades do Pad mouse",
    "Mais pode fechar 120.00 blz",
    "Pode fechar nosso",
    "Me confirma se podemos fechar messe valoor",
  ];
  for (const texto of reais) {
    assertEquals(detectarPodeFechar(texto), "pode_fechar", texto);
  }
});

Deno.test("gatilhos secundarios: fecha pedido, emitir pedido, ja pode", () => {
  assertEquals(detectarPodeFechar("Fecha esse pedido pra mim"), "fecha_pedido");
  assertEquals(
    detectarPodeFechar("Pode emitir o pedido"),
    "pode_emitir_pedido",
  );
  assertEquals(detectarPodeFechar("Ja pode fechar"), "ja_pode_fechar");
});

Deno.test("negacao explicita nao vira sinal", () => {
  assertEquals(detectarPodeFechar("N\u00e3o pode fechar ainda"), null);
  assertEquals(detectarPodeFechar("N\u00e3o \u00e9 para fechar"), null);
  assertEquals(detectarPodeFechar("Ainda n\u00e3o"), null);
});

Deno.test("condicional nao vira sinal (falso positivo medido em 14/12/2026)", () => {
  assertEquals(
    detectarPodeFechar(
      "Se for sem grava\u00e7\u00e3o pode fechar o pedido direto aqui pelo site: https://x",
    ),
    null,
  );
});

Deno.test("contexto que nao e venda nao vira sinal", () => {
  const casos = [
    "pode fechar a conta",
    "pode fechar o chamado",
    "pode fechar esse ticket",
    "pode fechar o atendimento",
    "fecha o protocolo",
    "pode emitir a nota",
    "pode gerar o boleto",
  ];
  for (const frase of casos) {
    assertEquals(
      detectarPodeFechar(frase),
      null,
      `falso positivo de contexto: ${frase}`,
    );
  }
});

Deno.test("contexto de venda continua disparando ao lado do nao-venda", () => {
  assertEquals(
    detectarPodeFechar("pode fechar o pedido e o chamado"),
    "pode_fechar",
  );
  assertEquals(detectarPodeFechar("pode fechar o pedido"), "pode_fechar");
});

Deno.test("texto vazio ou sem texto (midia) nao vira sinal", () => {
  assertEquals(detectarPodeFechar(null), null);
  assertEquals(detectarPodeFechar(undefined), null);
  assertEquals(detectarPodeFechar("   "), null);
});

Deno.test("normalizacao tira acento, caixa e pontuacao", () => {
  assertEquals(
    normalizarTexto("  Podemos FECHAR, ent\u00e3o! "),
    "podemos fechar entao",
  );
});

Deno.test("montarPublicacao monta o envelope exato do contrato v1", () => {
  const p = montarPublicacao(sinal(), "pode_fechar");
  assertEquals(p.p_tipo, TIPO_EVENTO);
  assertEquals(p.p_origem, ORIGEM_EVENTO);
  assertEquals(p.p_versao, VERSAO_EVENTO);
  assertEquals(p.p_chave_unica, `sinal:${MENSAGEM_ID}`);
  assertEquals(chaveDeNegocio(sinal()), p.p_chave_unica);
  // `additionalProperties: false` no contrato: nenhum campo alem destes.
  assertEquals(p.p_dados, {
    gatilho: "pode_fechar",
    recebido_em: "2026-12-14T18:29:00.000Z",
    canal: "whatsapp",
  });
  assertEquals(p.p_ids, {
    zapp_mensagem_id: MENSAGEM_ID,
    zapp_conversa_id: CONTATO_ID,
    zapp_conexao_id: CONEXAO_ID,
  });
});

Deno.test("envelope nao vaza dado pessoal (texto, telefone, nome, wamid)", () => {
  const p = montarPublicacao(sinal(), "pode_fechar");
  const bruto = JSON.stringify({ ids: p.p_ids, dados: p.p_dados });
  for (const proibido of ["Podemos fechar", "5511999998888", "wamid.", "Cliente Teste"]) {
    assertEquals(bruto.includes(proibido), false, `envelope vazou: ${proibido}`);
  }
});

Deno.test("envelope fora do contrato vira falhou antes de chamar o RPC", async () => {
  let chamou = false;
  const chamar: ChamarEventosPublicar = () => {
    chamou = true;
    return Promise.resolve({ data: "x", error: null });
  };
  // `zapp_mensagem_id` tem minLength 1 no contrato: id vazio e recusado aqui,
  // nao na entrega (onde viraria fila de falha do destino).
  const r = await publicarSinalPodeFechar(sinal({ mensagemId: "" }), "pode_fechar", chamar);
  assertEquals(r.status, "falhou");
  assertEquals(chamou, false, "nao pode publicar o que o destino recusaria");
  assertEquals(r.motivo?.startsWith("contrato: ") ?? false, true);
});

Deno.test("publicar devolve publicado com o evento_id", async () => {
  let recebido: unknown = null;
  const chamar: ChamarEventosPublicar = (p) => {
    recebido = p;
    return Promise.resolve({
      data: "9f1c2b34-0000-4000-8000-000000000000",
      error: null,
    });
  };
  const r = await publicarSinalPodeFechar(sinal(), "pode_fechar", chamar);
  assertEquals(r.status, "publicado");
  assertEquals(r.eventoId, "9f1c2b34-0000-4000-8000-000000000000");
  assertEquals((recebido as { p_tipo: string }).p_tipo, TIPO_EVENTO);
});

Deno.test("sem destino ativo: kit guarda o fato e a rotina reporta sem_destino", async () => {
  const chamar: ChamarEventosPublicar = () =>
    Promise.resolve({ data: null, error: null });
  const r = await publicarSinalPodeFechar(sinal(), "pode_fechar", chamar);
  assertEquals(r.status, "sem_destino");
  assertEquals(r.eventoId, null);
});

Deno.test("recusa do banco vira falhou, nunca excecao", async () => {
  const chamar: ChamarEventosPublicar = () =>
    Promise.resolve({
      data: null,
      error: { message: "chave_negocio_obrigatoria: x" },
    });
  const r = await publicarSinalPodeFechar(sinal(), "pode_fechar", chamar);
  assertEquals(r.status, "falhou");
  assertEquals(r.motivo, "chave_negocio_obrigatoria: x");
});

Deno.test("excecao no transporte tambem vira falhou", async () => {
  const chamar: ChamarEventosPublicar = () =>
    Promise.reject(new Error("network down"));
  const r = await publicarSinalPodeFechar(sinal(), "pode_fechar", chamar);
  assertEquals(r.status, "falhou");
  assertEquals(r.motivo, "network down");
});

// ---------------------------------------------------------------------------
// Entrada pela Evolution: e por ela que chegam as mensagens em producao.
// ---------------------------------------------------------------------------
const AGORA = Date.parse("2026-12-31T12:00:00.000Z");

type Banco = Parameters<typeof sinalizarPodeFechar>[0];

function bancoFalso(opcoes: {
  mensagem?: Record<string, unknown> | null;
  publicar?: { data: unknown; error: { message: string } | null };
} = {}) {
  const chamadas: { tabela: string; filtros: Record<string, unknown> }[] = [];
  const publicacoes: Record<string, unknown>[] = [];
  const trilha: { linha: Record<string, unknown>; opcoes: unknown }[] = [];
  const mensagem = opcoes.mensagem === undefined
    ? {
      id: MENSAGEM_ID,
      contact_id: CONTATO_ID,
      whatsapp_connection_id: CONEXAO_ID,
      created_at: "2026-12-31T11:59:00+00:00",
    }
    : opcoes.mensagem;
  const db = {
    from: (tabela: string) => {
      const filtros: Record<string, unknown> = {};
      const consulta = {
        select: () => consulta,
        eq: (coluna: string, valor: unknown) => {
          filtros[coluna] = valor;
          return consulta;
        },
        maybeSingle: () => {
          chamadas.push({ tabela, filtros });
          return Promise.resolve({
            data: tabela === "messages" ? mensagem : { phone: "5511900000000" },
            error: null,
          });
        },
        upsert: (linha: Record<string, unknown>, opcoesUpsert: unknown) => {
          trilha.push({ linha, opcoes: opcoesUpsert });
          return Promise.resolve({ error: null });
        },
      };
      return consulta;
    },
    rpc: (nome: string, args: Record<string, unknown>) => {
      publicacoes.push({ nome, ...args });
      return Promise.resolve(
        opcoes.publicar ?? { data: "eeeeeeee-0000-4000-8000-000000000001", error: null },
      );
    },
  };
  return { db: db as unknown as Banco, chamadas, publicacoes, trilha };
}

Deno.test("evolution: publica com os ids internos da mensagem gravada e grava a trilha", async () => {
  const { db, chamadas, publicacoes, trilha } = bancoFalso();
  const resultado = await sinalizarPodeFechar(db, "3EB0PODE", "Pode fechar!", AGORA);
  assertEquals(resultado?.status, "publicado");
  assertEquals(chamadas[0], {
    tabela: "messages",
    filtros: { external_id: "3EB0PODE", sender: "contact" },
  });
  assertEquals(publicacoes.length, 1);
  assertEquals(publicacoes[0].p_chave_unica, `sinal:${MENSAGEM_ID}`);
  assertEquals(publicacoes[0].p_ids, {
    zapp_mensagem_id: MENSAGEM_ID,
    zapp_conversa_id: CONTATO_ID,
    zapp_conexao_id: CONEXAO_ID,
  });
  assertEquals(trilha.length, 1);
  assertEquals(trilha[0].linha.external_id, "3EB0PODE");
  assertEquals(trilha[0].linha.status, "publicado");
  assertEquals(trilha[0].opcoes, { onConflict: "external_id", ignoreDuplicates: true });
});

Deno.test("evolution: mensagem comum nao consulta o banco", async () => {
  const { db, chamadas, publicacoes } = bancoFalso();
  assertEquals(await sinalizarPodeFechar(db, "3EB0OI", "Bom dia, tudo bem?", AGORA), null);
  assertEquals(await sinalizarPodeFechar(db, "3EB0NADA", null, AGORA), null);
  assertEquals(chamadas.length + publicacoes.length, 0);
});

Deno.test("evolution: grupo (sem linha gravada) e mensagem antiga nao viram sinal", async () => {
  const grupo = bancoFalso({ mensagem: null });
  assertEquals(await sinalizarPodeFechar(grupo.db, "3EB0GRUPO", "pode fechar", AGORA), null);
  const antiga = bancoFalso({
    mensagem: {
      id: MENSAGEM_ID,
      contact_id: CONTATO_ID,
      whatsapp_connection_id: CONEXAO_ID,
      created_at: new Date(AGORA - IDADE_MAXIMA_MS - 1000).toISOString(),
    },
  });
  assertEquals(await sinalizarPodeFechar(antiga.db, "3EB0VELHA", "pode fechar", AGORA), null);
  assertEquals(grupo.publicacoes.length + antiga.publicacoes.length, 0);
  assertEquals(grupo.trilha.length + antiga.trilha.length, 0);
});

Deno.test("evolution: falha do kit fica na trilha e nunca derruba o webhook", async () => {
  const recusado = bancoFalso({ publicar: { data: null, error: { message: "kit fora" } } });
  const resultado = await sinalizarPodeFechar(recusado.db, "3EB0FALHA", "pode fechar", AGORA);
  assertEquals(resultado?.status, "falhou");
  assertEquals(recusado.trilha[0].linha.motivo, "kit fora");
  const quebrado = { from: () => { throw new Error("banco fora"); }, rpc: () => Promise.resolve({ data: null, error: null }) };
  assertEquals((await sinalizarPodeFechar(quebrado, "3EB0QUEDA", "pode fechar", AGORA))?.status, "falhou");
});

Deno.test("evolution-webhook: a mensagem recebida passa pelo detector", async () => {
  const fonte = await Deno.readTextFile(new URL("../../evolution-webhook/index.ts", import.meta.url));
  const recebimento = fonte.slice(fonte.indexOf("await handleIncomingMessage("), fonte.indexOf("-> handleOutgoingWhatsAppMessage"));
  assertEquals(recebimento.includes("sinalizarPodeFechar(db, externalId, recebida.content)"), true);
});
