// IA-065 — a análise recebe o contexto OPERACIONAL real (fila, canal/conexão,
// cargo/departamento do atendente) em vez de o modelo só inferir a área.
//
// Run with: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read \
//   supabase/functions/ai-conversation-analysis/contexto-operacional.test.ts

import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import {
  formatOperationalContext,
  hasOperationalContext,
  loadOperationalContext,
} from "../_shared/ai-conversation-pipeline.ts";

type Rows = Record<string, Record<string, Record<string, unknown>>>;

/** Client fake encadeável: from(t).select(c).eq('id', v).maybeSingle(). */
function fakeClient(rows: Rows, opts: { throwOn?: string; errorOn?: string } = {}) {
  const calls: Array<{ table: string; columns: string; id: unknown }> = [];
  const client = {
    from(table: string) {
      if (opts.throwOn === table) throw new Error("rede caiu");
      let columns = "";
      let id: unknown = null;
      const builder = {
        select(c: string) { columns = c; return builder; },
        eq(_col: string, v: unknown) { id = v; return builder; },
        maybeSingle() {
          calls.push({ table, columns, id });
          if (opts.errorOn === table) return Promise.resolve({ data: null, error: { message: "falhou" } });
          return Promise.resolve({ data: rows[table]?.[String(id)] ?? null, error: null });
        },
      };
      return builder;
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

const ROWS: Rows = {
  contacts: {
    c1: { queue_id: "q1", channel_type: "whatsapp", whatsapp_connection_id: "w1", assigned_to: "u1" },
    c2: { queue_id: null, channel_type: null, whatsapp_connection_id: null, assigned_to: null },
  },
  queues: { q1: { name: "Compras" } },
  whatsapp_connections: { w1: { name: "PRINCIPAL" } },
  profiles: { u1: { department: "Suprimentos", job_title: "Comprador" } },
};

Deno.test("loadOperationalContext resolve fila, canal, conexão, departamento e cargo", async () => {
  const { client, calls } = fakeClient(ROWS);
  const ctx = await loadOperationalContext(client, "c1");
  assertEquals(ctx, {
    queueName: "Compras",
    channelType: "whatsapp",
    connectionName: "PRINCIPAL",
    agentDepartment: "Suprimentos",
    agentJobTitle: "Comprador",
  });
  // Atendente: só cargo/departamento — nunca nome, e-mail ou role.
  const perfil = calls.find((c) => c.table === "profiles");
  assertEquals(perfil?.columns, "department, job_title");
});

Deno.test("loadOperationalContext com ids nulos não consulta as tabelas filhas", async () => {
  const { client, calls } = fakeClient(ROWS);
  const ctx = await loadOperationalContext(client, "c2");
  assertEquals(calls.map((c) => c.table), ["contacts"]);
  assert(ctx);
  assertEquals(hasOperationalContext(ctx), false);
  assertEquals(formatOperationalContext(ctx), "");
});

Deno.test("loadOperationalContext devolve null quando o client lança ou o contato falha", async () => {
  assertEquals(await loadOperationalContext(fakeClient(ROWS, { throwOn: "contacts" }).client, "c1"), null);
  assertEquals(await loadOperationalContext(fakeClient(ROWS, { errorOn: "contacts" }).client, "c1"), null);
});

Deno.test("loadOperationalContext: falha numa tabela filha só zera aquele campo", async () => {
  const ctx = await loadOperationalContext(fakeClient(ROWS, { errorOn: "queues" }).client, "c1");
  assertEquals(ctx?.queueName, null);
  assertEquals(ctx?.agentDepartment, "Suprimentos");
});

Deno.test("formatOperationalContext: vazio sem dados; com dados cita fila, canal e departamento", () => {
  assertEquals(formatOperationalContext(null), "");
  const linha = formatOperationalContext({
    queueName: "Compras",
    channelType: "whatsapp",
    connectionName: "PRINCIPAL",
    agentDepartment: "Suprimentos",
    agentJobTitle: "Comprador",
  });
  assert(linha.includes("Contexto operacional (dado real do sistema, NÃO infira)"));
  assert(linha.includes("Fila: Compras"));
  assert(linha.includes("Canal: whatsapp (conexão PRINCIPAL)"));
  assert(linha.includes("cargo Comprador, departamento Suprimentos"));
});

Deno.test("index.ts injeta o contexto operacional no prompt e grava em coverage", async () => {
  const fonte = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
  assert(fonte.includes("loadOperationalContext(supabase, visibleContactId)"));
  assert(fonte.includes("contactContext += formatOperationalContext(operational)"));
  assert(fonte.includes("{ operational }"));
});
