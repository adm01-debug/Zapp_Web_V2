/**
 * X039/X041 sem Bitrix — prova de que `pedido.formalizado` (o evento de venda fechada
 * do Champions no barramento `promo-tarefas`) vira conversao de origem `deal` no Talk X,
 * atribuida ao ultimo envio dentro da janela, e que nada e inventado quando falta
 * contato, valor ou envio.
 *
 * Roda a migration REAL `20261221120000_integ_pedido_formalizado_atribui_conversao_talkx.sql`
 * num Postgres descartavel, sobre um subconjunto minimo do schema (as tabelas do
 * Talk X/Crm no formato das migrations de origem, `evento_inbox` e a regra de
 * `record_talkx_conversion` copiada em espirito: teto, source e dedupe).
 *
 * Liga com:
 *   TALKX_PEDIDO_DB_DSN — DSN de um Postgres VAZIO e descartavel (nunca producao)
 *   PSQL_BIN            — opcional, default `psql`
 * Sem o DSN, registra UM teste ignorado e o CI segue verde.
 */
const dsn = Deno.env.get("TALKX_PEDIDO_DB_DSN");
const psqlBin = Deno.env.get("PSQL_BIN") ?? "psql";
const enabled = Boolean(dsn);
const aqui = new URL(".", import.meta.url).pathname;
const MIGRATION = new URL(
  "../../../migrations/20261221120000_integ_pedido_formalizado_atribui_conversao_talkx.sql",
  new URL(`file://${aqui}`),
).pathname;

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(msg);
}

function assertEqual<T>(actual: T, expected: T, msg: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${msg} — esperado ${JSON.stringify(expected)}, obtido ${JSON.stringify(actual)}`);
  }
}

async function psql(sql: string): Promise<string> {
  const p = new Deno.Command(psqlBin, {
    args: [dsn as string, "-v", "ON_ERROR_STOP=1", "-X", "-q", "-A", "-t", "-f", "-"],
    stdin: "piped",
    stdout: "piped",
    stderr: "piped",
  }).spawn();
  const writer = p.stdin.getWriter();
  await writer.write(new TextEncoder().encode(sql));
  await writer.close();
  const out = await p.output();
  const erro = new TextDecoder().decode(out.stderr);
  if (!out.success) throw new Error(`psql falhou: ${erro}`);
  return new TextDecoder().decode(out.stdout).trim();
}

/** Uma linha de resultado que deve ser jsonb. */
async function json(sql: string): Promise<Record<string, unknown>> {
  return JSON.parse(await psql(sql));
}

const ESQUEMA = `
create schema if not exists public;
create schema if not exists auth;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create or replace function extensions.gen_random_uuid() returns uuid
  language sql as $$ select gen_random_uuid() $$;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
end $$;

-- auth.role() como no Supabase: o que a regra de record_talkx_conversion confere.
create or replace function auth.role() returns text language sql stable as $$ select 'service_role'::text $$;

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  name text
);

create table public.crm_contact_links (
  id uuid primary key default gen_random_uuid(),
  zapp_contact_id uuid not null references public.contacts(id) on delete cascade,
  external_contact_id text not null,
  external_company_id text,
  link_source text not null default 'phone_lookup',
  linked_at timestamptz not null default now(),
  verified_at timestamptz,
  unique (zapp_contact_id),
  unique (external_contact_id)
);

create table public.talkx_campaigns (id uuid primary key default gen_random_uuid());

create table public.talkx_recipients (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.talkx_campaigns(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  sent_at timestamptz,
  unique (campaign_id, contact_id)
);

create table public.talkx_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.talkx_settings (key, value) values
  ('attribution_window_days', '30'),
  ('conversion_max_value', '100000');

create table public.talkx_conversions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.talkx_campaigns(id) on delete cascade,
  recipient_id uuid references public.talkx_recipients(id) on delete set null,
  link_id uuid,
  value numeric(12,2),
  source text,
  external_ref text,
  occurred_at timestamptz not null default now(),
  currency text not null default 'BRL',
  attribution jsonb
);
create unique index talkx_conversions_dedupe_key
  on public.talkx_conversions (campaign_id, source, external_ref)
  where external_ref is not null and source is not null;

-- Espelha a regra da X041 (20261009031958): teto, origem valida e dedupe.
create or replace function public.record_talkx_conversion(
  p_campaign_id uuid, p_external_ref text, p_value numeric, p_source text,
  p_currency text default 'BRL', p_link_id uuid default null,
  p_recipient_id uuid default null, p_occurred_at timestamptz default now(),
  p_attribution jsonb default null
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_max numeric; v_id uuid;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'talkx_conversion_service_role_only' using errcode = '42501';
  end if;
  v_max := coalesce((select (value #>> '{}')::numeric from public.talkx_settings where key = 'conversion_max_value'), 100000);
  if p_value < 0 then raise exception 'talkx_conversion_value_negative' using errcode = '22023'; end if;
  if p_value > v_max then raise exception 'talkx_conversion_value_exceeds_max' using errcode = '22023'; end if;
  if p_source not in ('whatsapp','manual','import','api','checkout','deal') then
    raise exception 'talkx_conversion_invalid_source' using errcode = '22023';
  end if;
  insert into public.talkx_conversions
    (campaign_id, recipient_id, value, source, external_ref, occurred_at, currency, attribution)
  values (p_campaign_id, p_recipient_id, p_value, p_source, p_external_ref, p_occurred_at, p_currency, p_attribution)
  on conflict (campaign_id, source, external_ref) where external_ref is not null and source is not null
  do nothing returning id into v_id;
  if v_id is null then return jsonb_build_object('status', 'duplicate'); end if;
  return jsonb_build_object('status', 'recorded', 'id', v_id);
end $$;

create table public.evento_inbox (
  evento_id uuid primary key,
  tipo text not null,
  origem text,
  ocorrido_em timestamptz,
  ids jsonb not null default '{}'::jsonb,
  dados jsonb not null default '{}'::jsonb,
  recebido_em timestamptz not null default now(),
  processado_em timestamptz
);
`;

const CONTATO = "11111111-1111-4111-8111-111111111111";
const EMPRESA = "empresa-singu-1";
const CAMPANHA = "22222222-2222-4222-8222-222222222222";
const RECIPIENTE = "33333333-3333-4333-8333-333333333333";
const PEDIDO = "44444444-4444-4444-8444-444444444444";

/** Publica no formato do kit: `eventos_receber` grava e o gatilho aplica. */
async function receberEvento(opts: {
  eventoId: string;
  ids: Record<string, unknown>;
  dados: Record<string, unknown>;
  tipo?: string;
}): Promise<Record<string, unknown>> {
  const tipo = opts.tipo ?? "pedido.formalizado";
  await psql(`
    insert into public.evento_inbox (evento_id, tipo, origem, ocorrido_em, ids, dados)
    values ('${opts.eventoId}', '${tipo}', 'champions', now(),
            '${JSON.stringify(opts.ids)}'::jsonb, '${JSON.stringify(opts.dados)}'::jsonb);
  `);
  const linhas = await psql(
    `select coalesce(json_agg(t), '[]'::json) from public.talkx_compra_evento t where champions_pedido_id = '${opts.ids.champions_pedido_id}';`,
  );
  const lista = JSON.parse(linhas) as Record<string, unknown>[];
  return lista[0] ?? {};
}

async function preparar(): Promise<void> {
  await psql(`drop schema if exists public cascade; drop schema if exists auth cascade;`);
  await psql(ESQUEMA);
  await psql(await Deno.readTextFile(MIGRATION));
  await psql(`
    insert into public.contacts (id, name) values ('${CONTATO}', 'Fulana');
    insert into public.crm_contact_links (zapp_contact_id, external_contact_id, external_company_id, verified_at)
      values ('${CONTATO}', 'singu-contato-1', '${EMPRESA}', now());
    insert into public.talkx_campaigns (id) values ('${CAMPANHA}');
    insert into public.talkx_recipients (id, campaign_id, contact_id, sent_at)
      values ('${RECIPIENTE}', '${CAMPANHA}', '${CONTATO}', now() - interval '5 days');
  `);
}

const EVENTO = "55555555-5555-4555-8555-555555555555";

Deno.test({
  name: "pedido.formalizado vira conversao deal no ultimo envio da janela (DB real)",
  ignore: !enabled,
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await preparar();
    const trilha = await receberEvento({
      eventoId: EVENTO,
      ids: { champions_pedido_id: PEDIDO, singu_empresa_id: EMPRESA, singu_contato_id: "singu-contato-1" },
      dados: {
        numero: "PED-1",
        formalizado_em: new Date().toISOString(),
        meio: "email_resposta",
        valor_total: 1500.5,
      },
    });
    assertEqual(trilha.status, "atribuida", "o pedido deveria ter sido atribuido");
    assertEqual(trilha.recipient_id, RECIPIENTE, "deveria apontar para o ultimo envio ao contato");
    assertEqual(trilha.zapp_contact_id, CONTATO, "deveria ter resolvido o contato do Zapp pelo vinculo do Singu");

    const conv = await json(`select json_build_object(
      'value', value::float8, 'source', source, 'external_ref', external_ref,
      'recipient_id', recipient_id, 'campaign_id', campaign_id, 'model', attribution->>'model'
    ) from public.talkx_conversions where external_ref = 'pedido:${PEDIDO}';`);
    assertEqual(conv.value, 1500.5, "o valor da venda deveria ser o valor_total do pedido");
    assertEqual(conv.source, "deal", "a conversao precisa ser de origem deal para entrar na receita");
    assertEqual(conv.recipient_id, RECIPIENTE, "a conversao deveria carregar o envio atribuido");
    assertEqual(conv.campaign_id, CAMPANHA, "a conversao deveria pertencer a campanha do envio");
    assertEqual(conv.model, "last_touch", "a atribuicao precisa declarar o modelo");

    // Reentrega do mesmo pedido (outro evento, mesma chave de negocio) nao duplica receita.
    const repetido = await receberEvento({
      eventoId: "66666666-6666-4666-8666-666666666666",
      ids: { champions_pedido_id: PEDIDO, singu_empresa_id: EMPRESA },
      dados: { numero: "PED-1", formalizado_em: new Date().toISOString(), meio: "email_link", valor_total: 1500.5 },
    });
    assertEqual(repetido.status, "duplicada", "o mesmo pedido nao pode gerar segunda conversao");
    assertEqual(
      Number(await psql(`select count(*) from public.talkx_conversions where external_ref = 'pedido:${PEDIDO}';`)),
      1,
      "deveria existir uma unica conversao para o pedido",
    );
  },
});

Deno.test({
  name: "sem envio na janela, sem valor e acima do teto: nada e inventado (DB real)",
  ignore: !enabled,
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await preparar();
    // envio antigo fora da janela de 30 dias
    await psql(`update public.talkx_recipients set sent_at = now() - interval '200 days';`);
    const antigo = await receberEvento({
      eventoId: "77777777-7777-4777-8777-777777777777",
      ids: { champions_pedido_id: "pedido-velho", singu_empresa_id: EMPRESA },
      dados: { formalizado_em: new Date().toISOString(), valor_total: 900 },
    });
    assertEqual(antigo.status, "sem_envio_na_janela", "envio de 200 dias atras nao atribui venda");

    // envio recente, mas sem valor no pedido
    await psql(`update public.talkx_recipients set sent_at = now() - interval '2 days';`);
    const semValor = await receberEvento({
      eventoId: "88888888-8888-4888-8888-888888888888",
      ids: { champions_pedido_id: "pedido-sem-valor", singu_empresa_id: EMPRESA },
      dados: { formalizado_em: new Date().toISOString() },
    });
    assertEqual(semValor.status, "sem_valor", "pedido sem valor_total nao vira receita");

    // valor acima de conversion_max_value
    const caro = await receberEvento({
      eventoId: "99999999-9999-4999-8999-999999999999",
      ids: { champions_pedido_id: "pedido-caro", singu_empresa_id: EMPRESA },
      dados: { formalizado_em: new Date().toISOString(), valor_total: 250000 },
    });
    assertEqual(caro.status, "acima_do_teto", "valor acima do teto nao entra na receita");

    // pedido de empresa sem vinculo no Zapp
    const semContato = await receberEvento({
      eventoId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      ids: { champions_pedido_id: "pedido-sem-contato", singu_empresa_id: "empresa-desconhecida" },
      dados: { formalizado_em: new Date().toISOString(), valor_total: 400 },
    });
    assertEqual(semContato.status, "sem_contato", "sem vinculo com o Singu a venda nao e atribuida");

    assertEqual(
      Number(await psql(`select count(*) from public.talkx_conversions;`)),
      0,
      "nenhuma conversao deveria ter sido gravada nos casos recusados",
    );
    assertEqual(
      Number(await psql(`select count(*) from public.talkx_compra_evento where status <> 'atribuida';`)),
      4,
      "todo pedido recusado precisa de trilha com o motivo",
    );
  },
});

Deno.test({
  name: "empresa com dois contatos ligados no Zapp e ambiguidade, nao chute (DB real)",
  ignore: !enabled,
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await preparar();
    await psql(`
      insert into public.contacts (id, name) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Fulano da empresa ${EMPRESA}');
      insert into public.contacts (id, name) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Beltrana');
      insert into public.crm_contact_links (zapp_contact_id, external_contact_id, external_company_id)
        values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'singu-contato-2', '${EMPRESA}');
      insert into public.talkx_recipients (id, campaign_id, contact_id, sent_at)
        values ('77777777-7777-4777-8777-777777777777', '${CAMPANHA}', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', now() - interval '3 days');
    `);
    const ambiguo = await receberEvento({
      eventoId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      ids: { champions_pedido_id: "pedido-ambiguo", singu_empresa_id: EMPRESA },
      dados: { formalizado_em: new Date().toISOString(), valor_total: 700 },
    });
    assertEqual(ambiguo.status, "sem_contato", "empresa com dois contatos ligados nao define o comprador");

    // Com o contato do pedido (E102/E103), a mesma empresa resolve sem ambiguidade.
    const explicito = await receberEvento({
      eventoId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      ids: { champions_pedido_id: "pedido-explicito", singu_empresa_id: EMPRESA, singu_contato_id: "singu-contato-2" },
      dados: { formalizado_em: new Date().toISOString(), valor_total: 700 },
    });
    assertEqual(explicito.status, "atribuida", "o id do contato do Singu resolve a ambiguidade");
    assertEqual(explicito.zapp_contact_id, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "deveria ser o contato do pedido");
  },
});

Deno.test({
  name: "outros tipos de evento nao tem efeito e o replay reprocessa sem duplicar (DB real)",
  ignore: !enabled,
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    await preparar();
    const outro = await receberEvento({
      eventoId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      tipo: "colaborador.atualizado",
      ids: { champions_pedido_id: "pedido-nenhum", dp_colaborador_id: "x" },
      dados: { valor_total: 100 },
    });
    assertEqual(outro, {}, "evento de outro tipo nao pode criar trilha de compra");

    // Evento gravado SEM o gatilho (simula caixa anterior ao deploy): replay aplica.
    await psql(`drop trigger evento_inbox_pedido_formalizado on public.evento_inbox;`);
    await psql(`
      insert into public.evento_inbox (evento_id, tipo, origem, ids, dados) values
        ('ffffffff-ffff-4fff-8fff-ffffffffffff', 'pedido.formalizado', 'champions',
         '{"champions_pedido_id":"pedido-replay","singu_empresa_id":"${EMPRESA}"}'::jsonb,
         '{"formalizado_em":"${new Date().toISOString()}","valor_total":1200}'::jsonb);
    `);
    assertEqual(
      Number(await psql(`select count(*) from public.talkx_compra_evento;`)),
      0,
      "sem gatilho nada deveria ter sido aplicado",
    );
    const replay = await json(`select public.eventos_reaplicar_pedidos(10);`);
    assertEqual(replay.reaplicados, 1, "o replay deveria reaplicar o pedido pendente");
    assertEqual(
      Number(await psql(`select count(*) from public.talkx_conversions where external_ref = 'pedido:pedido-replay';`)),
      1,
      "o replay deveria gravar a conversao",
    );
    const replay2 = await json(`select public.eventos_reaplicar_pedidos(10);`);
    assertEqual(replay2.reaplicados, 0, "evento ja processado nao e reaplicado");
  },
});
