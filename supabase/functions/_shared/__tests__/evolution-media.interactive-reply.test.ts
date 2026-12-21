/**
 * L-02 — resposta do cliente a botão/lista chega legível no inbox.
 *
 * `parseMessageContent` devolve o texto que o cliente tocou (tipo 'text',
 * `interactiveReply: true`) nos quatro formatos, em camelCase v2/Baileys e no
 * casing do pb.go do GO. Sem rótulo, o content fica vazio e o webhook cai para
 * o id (`extractInteractiveResponseId`), que também aceita o casing do GO.
 * Fixtures sintéticas; o formato do GO segue o encoding/json do pb.go (oneof sem tag json).
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parseMessageContent } from "../evolution-media.ts";
import { extractInteractiveResponseId } from "../evolution-webhook-messages.ts";

const parse = (message: Record<string, unknown>) => parseMessageContent(message, {});

Deno.test("L-02: buttonsResponseMessage v2 devolve o rótulo do botão", () => {
  const r = parse({ buttonsResponseMessage: { selectedButtonId: "opt_1", selectedDisplayText: "Quero comprar" } });
  assertEquals(r, { content: "Quero comprar", messageType: "text", mediaUrl: null, interactiveReply: true });
});

Deno.test("L-02: buttonsResponseMessage do GO (oneof Response) devolve o rótulo", () => {
  const message = {
    buttonsResponseMessage: { selectedButtonID: "opt_2", Response: { SelectedDisplayText: "Falar com vendedor" } },
  };
  assertEquals(parse(message).content, "Falar com vendedor");
  assertEquals(extractInteractiveResponseId(message), "opt_2");
});

Deno.test("L-02: templateButtonReplyMessage devolve o rótulo; id aceita selectedID", () => {
  assertEquals(parse({ templateButtonReplyMessage: { selectedId: "t1", selectedDisplayText: "Sim" } }).content, "Sim");
  assertEquals(extractInteractiveResponseId({ templateButtonReplyMessage: { selectedID: "t2" } }), "t2");
});

Deno.test("L-02: listResponseMessage devolve o título; id aceita selectedRowID", () => {
  const v2 = { listResponseMessage: { title: "Plano Ouro", singleSelectReply: { selectedRowId: "row_ouro" } } };
  assertEquals(parse(v2).content, "Plano Ouro");
  assertEquals(extractInteractiveResponseId(v2), "row_ouro");
  const go = { listResponseMessage: { title: "Plano Prata", singleSelectReply: { selectedRowID: "row_prata" } } };
  assertEquals(parse(go).content, "Plano Prata");
  assertEquals(extractInteractiveResponseId(go), "row_prata");
});

Deno.test("L-02: interactiveResponseMessage devolve body.text; id aceita paramsJSON", () => {
  const message = {
    interactiveResponseMessage: {
      body: { text: "Agendar visita" },
      nativeFlowResponseMessage: { name: "quick_reply", paramsJSON: JSON.stringify({ id: "agendar" }) },
    },
  };
  assertEquals(parse(message).content, "Agendar visita");
  assertEquals(extractInteractiveResponseId(message), "agendar");
});

Deno.test("L-02: interactiveResponseMessage do GO (oneof aninhado) devolve body.text e o id", () => {
  // encoding/json do whatsmeow: o oneof sem tag json sai com o nome do campo Go.
  const message = {
    interactiveResponseMessage: {
      body: { text: "Agendar visita", format: 1 },
      InteractiveResponseMessage: {
        NativeFlowResponseMessage: { name: "quick_reply", paramsJSON: JSON.stringify({ id: "agendar_go" }), version: 3 },
      },
    },
  };
  assertEquals(parse(message).content, "Agendar visita");
  assertEquals(parse(message).interactiveReply, true);
  assertEquals(extractInteractiveResponseId(message), "agendar_go");
  const semRotulo = {
    interactiveResponseMessage: {
      InteractiveResponseMessage: { NativeFlowResponseMessage: { paramsJSON: JSON.stringify({ id: "talkx_optout" }) } },
    },
  };
  assertEquals(parse(semRotulo).content, "");
  assertEquals(extractInteractiveResponseId(semRotulo), "talkx_optout");
});

Deno.test("L-02: sem rótulo o content fica vazio (o webhook usa o id)", () => {
  const message = { buttonsResponseMessage: { selectedButtonId: "talkx_optout" } };
  assertEquals(parse(message), { content: "", messageType: "text", mediaUrl: null, interactiveReply: true });
  assertEquals(extractInteractiveResponseId(message), "talkx_optout");
});

Deno.test("L-02: resposta dentro de ephemeralMessage também é lida", () => {
  const r = parse({ ephemeralMessage: { message: { listResponseMessage: { title: "Item A" } } } });
  assertEquals(r.content, "Item A");
  assertEquals(r.interactiveReply, true);
});

Deno.test("L-02: payload desconhecido segue com content vazio e sem flag", () => {
  assertEquals(parse({ protocolMessage: { type: 0 } }), {
    content: "",
    messageType: "text",
    mediaUrl: null,
    caption: null,
    mediaFilename: null,
  });
});
