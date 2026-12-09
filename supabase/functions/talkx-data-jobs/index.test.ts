/**
 * X038 — testes do executor dos jobs de dados do Talk X.
 *
 * Cobrem o contrato que estava faltando: o job `sync_contact_attributes` (registrado e
 * habilitado no banco, `last_started_at` nulo) agora tem quem o execute — respeitando
 * `enabled`/`interval_minutes`, varrendo em lotes e gravando os atributos do CRM na
 * projeção pela RPC de merge.
 *
 * Sem rede, sem banco e sem env: tudo entra por `_injected`.
 */
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  buildAttributeRows,
  handleTalkxDataJobs,
  isJobDue,
  sentimentForExternalCrm,
  SYNC_JOB,
} from './index.ts';

const SERVICE_KEY = 'service-key-teste';

function req(headers: Record<string, string> = {}): Request {
  return new Request('http://localhost/talkx-data-jobs', {
    method: 'POST',
    headers: { Authorization: `Bearer ${SERVICE_KEY}`, ...headers },
  });
}

/** Fake mínimo do client Supabase: só os métodos usados pelo handler. */
function fakeDb(opts: {
  jobRow?: Record<string, unknown> | null;
  links?: Record<string, unknown>[];
  rpcResult?: number;
  cronSecret?: string;
} = {}) {
  const upserts: Record<string, unknown>[] = [];
  const rpcCalls: { name: string; args: unknown }[] = [];
  const linkQueries: { select?: string; orders: string[]; gte: string[] } = { orders: [], gte: [] };
  const db = {
    from(table: string) {
      if (table === 'talkx_data_jobs') {
        const chain: Record<string, unknown> = {};
        const builder = {
          select: () => builder,
          eq: () => builder,
          maybeSingle: async () => ({ data: opts.jobRow === undefined ? null : opts.jobRow, error: null }),
          upsert: async (row: Record<string, unknown>) => { upserts.push(row); return { error: null }; },
        };
        Object.assign(chain, builder);
        return builder;
      }
      const builder: Record<string, unknown> = {};
      const self = {
        select: (cols: string) => { linkQueries.select = cols; return self; },
        order: (col: string) => { linkQueries.orders.push(col); return self; },
        not: () => self,
        limit: async () => ({ data: opts.links ?? [], error: null }),
        gte: (col: string) => { linkQueries.gte.push(col); return self; },
      };
      return self;
    },
    rpc: async (name: string, args?: unknown) => {
      rpcCalls.push({ name, args });
      if (name === 'get_talkx_cron_secret') return { data: opts.cronSecret ?? null, error: null };
      return { data: opts.rpcResult ?? 0, error: null };
    },
    auth: { getUser: async () => ({ data: { user: null }, error: new Error('nao usado') }) },
  };
  return { db, upserts, rpcCalls, linkQueries };
}

function fakeExternal(rows: Record<string, unknown>[]) {
  return {
    from: () => ({
      select: () => ({
        in: async () => ({ data: rows, error: null }),
      }),
    }),
  };
}

Deno.test('recusa requisicao sem credencial valida', async () => {
  const { db } = fakeDb();
  const res = await handleTalkxDataJobs(
    new Request('http://localhost/talkx-data-jobs', { method: 'POST' }),
    { supabase: db, credential: SERVICE_KEY },
  );
  assertEquals(res.status, 401);
});

Deno.test('aceita x-cron-secret do Vault sem Bearer', async () => {
  const { db } = fakeDb({ cronSecret: 'segredo-cron', jobRow: { enabled: false } });
  const res = await handleTalkxDataJobs(
    new Request('http://localhost/talkx-data-jobs', { method: 'POST', headers: { 'x-cron-secret': 'segredo-cron' } }),
    { supabase: db, credential: SERVICE_KEY },
  );
  assertEquals(res.status, 200);
});

Deno.test('x-cron-secret errado nao autoriza (fail-closed)', async () => {
  const { db } = fakeDb({ cronSecret: 'segredo-cron' });
  const res = await handleTalkxDataJobs(
    new Request('http://localhost/talkx-data-jobs', { method: 'POST', headers: { 'x-cron-secret': 'errado' } }),
    { supabase: db, credential: SERVICE_KEY },
  );
  assertEquals(res.status, 401);
});

Deno.test('job desativado nao varre nada', async () => {
  const { db, rpcCalls } = fakeDb({ jobRow: { job: SYNC_JOB, enabled: false, interval_minutes: 360, last_finished_at: null } });
  const res = await handleTalkxDataJobs(req(), { supabase: db, credential: SERVICE_KEY });
  const body = await res.json();
  assertEquals(res.status, 200);
  assertEquals(body.data.skipped, 'disabled');
  assertEquals(rpcCalls.filter((c) => c.name === 'talkx_apply_contact_attributes_batch').length, 0);
});

Deno.test('job dentro do intervalo devolve not_due sem tocar o banco', async () => {
  const agora = new Date('2026-12-04T12:00:00Z');
  const { db } = fakeDb({
    jobRow: { job: SYNC_JOB, enabled: true, interval_minutes: 360, last_finished_at: '2026-12-04T11:00:00Z' },
  });
  const res = await handleTalkxDataJobs(req(), { supabase: db, credential: SERVICE_KEY, now: () => agora });
  const body = await res.json();
  assertEquals(body.data.skipped, 'not_due');
});

Deno.test('job vencido varre os vinculos e grava atributos na projecao', async () => {
  const links = [
    { zapp_contact_id: 'c1', external_contact_id: 'e1', linked_at: '2026-12-01T00:00:00Z' },
    { zapp_contact_id: 'c2', external_contact_id: 'e2', linked_at: '2026-12-01T00:00:01Z' },
  ];
  const { db, upserts, rpcCalls } = fakeDb({
    jobRow: { job: SYNC_JOB, enabled: true, interval_minutes: 360, last_finished_at: '2026-12-04T00:00:00Z' },
    links,
    rpcResult: 2,
  });
  const external = fakeExternal([
    { id: 'e1', relationship_stage: 'cliente', relationship_score: 8, sentiment: 'positive', source: 'site' },
    { id: 'e2', relationship_stage: 'prospect', relationship_score: 3, sentiment: 'neutral', source: 'indicacao' },
  ]);
  const res = await handleTalkxDataJobs(req(), {
    supabase: db, external, credential: SERVICE_KEY, now: () => new Date('2026-12-04T12:00:00Z'),
  });
  const body = await res.json();
  assertEquals(res.status, 200);
  assertEquals(body.data.processed, 2);
  assertEquals(body.data.updated, 2);
  const write = rpcCalls.find((c) => c.name === 'talkx_apply_contact_attributes_batch');
  const rows = (write!.args as { p_rows: Record<string, unknown>[] }).p_rows;
  assertEquals(rows.length, 2);
  assertEquals(rows[0].crm_sentiment, 'positivo');
  assertEquals(rows[0].relationship_stage, 'cliente');
  // marca o início e o fim — sem isso o painel ficaria "em execução" para sempre
  assertEquals(upserts.some((u) => 'last_started_at' in u), true);
  assertEquals(upserts.some((u) => 'last_finished_at' in u), true);
});

Deno.test('pagina crm_contact_links pela coluna real (linked_at, nao created_at)', async () => {
  const links = [
    { zapp_contact_id: 'c1', external_contact_id: 'e1', linked_at: '2026-12-01T00:00:00Z' },
    { zapp_contact_id: 'c2', external_contact_id: 'e2', linked_at: '2026-12-01T00:00:01Z' },
    { zapp_contact_id: 'c3', external_contact_id: 'e3', linked_at: '2026-12-01T00:00:02Z' },
  ];
  const { db, linkQueries } = fakeDb({
    jobRow: { job: SYNC_JOB, enabled: true, interval_minutes: 360, last_finished_at: null },
    links,
  });
  const res = await handleTalkxDataJobs(req(), {
    supabase: db, credential: SERVICE_KEY, env: () => undefined, batchSize: 2,
  });
  const body = await res.json();
  assertEquals(res.status, 200);
  assertEquals(body.data.error, null);
  // PostgREST devolve 42703 (undefined_column) se pedirmos coluna inexistente.
  assertEquals(linkQueries.select?.includes('linked_at'), true);
  assertEquals(linkQueries.select?.includes('created_at'), false);
  assertEquals(linkQueries.orders.includes('linked_at'), true);
  // virou o cursor: segunda volta do lote filtra por linked_at
  assertEquals(linkQueries.gte.includes('linked_at'), true);
});

Deno.test('sem configuracao do CRM externo nao grava e nao falha', async () => {
  const links = [{ zapp_contact_id: 'c1', external_contact_id: 'e1', linked_at: '2026-12-01T00:00:00Z' }];
  const { db, rpcCalls } = fakeDb({
    jobRow: { job: SYNC_JOB, enabled: true, interval_minutes: 360, last_finished_at: null },
    links,
  });
  const res = await handleTalkxDataJobs(req(), {
    supabase: db, credential: SERVICE_KEY, env: () => undefined,
  });
  const body = await res.json();
  assertEquals(res.status, 200);
  assertEquals(body.data.processed, 1);
  assertEquals(rpcCalls.filter((c) => c.name === 'talkx_apply_contact_attributes_batch').length, 0);
});

Deno.test('isJobDue: nunca executou roda; dentro do ciclo nao', () => {
  const agora = new Date('2026-12-04T12:00:00Z');
  assertEquals(isJobDue(360, null, agora), true);
  // 2h atras: ja passou do ciclo de 6h? nao -> ainda nao venceu
  assertEquals(isJobDue(360, '2026-12-04T10:00:00Z', agora), false);
  // 7h atras: vencido
  assertEquals(isJobDue(360, '2026-12-04T05:00:00Z', agora), true);
});

Deno.test('buildAttributeRows: vinculo quebrado no CRM nao derruba o lote', () => {
  const rows = buildAttributeRows(
    [{ zapp_contact_id: 'c1', external_contact_id: 'e1' }, { zapp_contact_id: 'c2', external_contact_id: 'sumiu' }],
    [{ id: 'e1', relationship_stage: 'cliente', relationship_score: 7, sentiment: 'negative', source: 'evento' }],
  );
  assertEquals(rows.length, 1);
  assertEquals(rows[0].contact_id, 'c1');
  assertEquals(rows[0].crm_sentiment, 'negativo');
});

Deno.test('sentimentForExternalCrm traduz vocabulario do CRM', () => {
  assertEquals(sentimentForExternalCrm('positive'), 'positivo');
  assertEquals(sentimentForExternalCrm('negative'), 'negativo');
  assertEquals(sentimentForExternalCrm('neutral'), 'neutro');
  assertEquals(sentimentForExternalCrm(''), null);
  assertEquals(sentimentForExternalCrm(null), null);
});