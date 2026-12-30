/**
 * Backend simulado da caixa de entrada para MEDIR quantos pedidos a tela faz ao abrir.
 *
 * Um login, 50 conversas com foto em bucket privado, atendentes, reações e tempo real
 * respondendo como o servidor (Phoenix). Nada sai da máquina: todo pedido ao host da
 * Supabase é atendido aqui e registrado, um a um, em `Medicao.pedidos`.
 *
 * Por que existe: em 22/12/2026 um único login levou o banco de 316 para 1.564 pedidos
 * por minuto e ele caiu por 55 minutos.
 */
import type { BrowserContext, Page, Route } from '@playwright/test';
import { simularTempoReal, type EscutaTempoReal } from './tempo-real-simulado';
import { FAKE_USER_ID, installFakeSession } from './talkx-demo';
import { SUPABASE_STORAGE_KEY, SUPABASE_URL } from './supabase-env';

export interface Pedido {
  /** Milissegundos desde o início da navegação. */
  t: number;
  metodo: string;
  /** Endereço sem ids nem filtros (ex.: `rest/v1/contacts`, `storage/v1/object/sign/avatars`). */
  endereco: string;
  url: string;
  corpo?: string | null;
}

export interface Medicao {
  pedidos: Pedido[];
  /** Verificações de CORS (OPTIONS) feitas pelo navegador, contadas pelo protocolo dele. */
  opcoes: number;
  /** Conexões de tempo real abertas e canais pedidos em cada uma. */
  conexoesTempoReal: number;
  canais: string[];
  errosPagina: string[];
  /** Quantas vezes o documento carregou (1 = nunca recarregou sozinho). */
  cargasDaPagina: number;
  inicio: number;
  /** Entrega um evento do banco a todos os canais que escutam a tabela. */
  emitir: (tabela: string, tipo: 'INSERT' | 'UPDATE', novo: Record<string, unknown>, antigo?: Record<string, unknown>) => void;
}

const TOTAL_CONVERSAS = 50;
const AGORA = Date.now();
const uuid = (prefixo: string, n: number) => `${prefixo}0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const iso = (minutosAtras: number) => new Date(AGORA - minutosAtras * 60_000).toISOString();
const foto = (nome: string) => `${SUPABASE_URL}/storage/v1/object/public/avatars/${nome}.jpg`;

const FILAS = [1, 2, 3].map((n) => ({
  id: uuid('f11a', n), name: `Fila ${n}`, color: '#3b82f6', description: null, is_active: true,
  max_wait_time_minutes: 30, priority: n, created_at: iso(9000), updated_at: iso(9000), created_by: null,
}));

const PERFIS = [
  { n: 0, id: FAKE_USER_ID, name: 'Atendente Teste' },
  ...[1, 2, 3, 4, 5, 6].map((n) => ({ n, id: uuid('a9e0', n), name: `Colega ${n}` })),
].map(({ n, id, name }) => ({
  id, user_id: id, name, nickname: null, email: `pessoa${n}@test.local`, role: n === 0 ? 'admin' : 'agent',
  avatar_url: foto(`perfis/${n}`), is_active: true, access_level: null, birthday: null, can_download: false,
  created_at: iso(9000), updated_at: iso(9000), department: 'Comercial', department_id: null, job_title: 'Vendas',
  max_chats: 10, permissions: null, phone: null, session_invalidated_at: null, signature: null,
}));

const CONEXOES = [1, 2, 3].map((n) => ({
  id: uuid('c0e0', n), name: `Conexão ${n}`, phone_number: `551199999000${n}`, instance_id: `inst-${n}`,
  status: 'connected', is_default: n === 1, health_status: 'healthy', health_reason: null, health_response_ms: 90,
  last_health_check: iso(1), capabilities: {}, created_at: iso(9000), updated_at: iso(1), created_by: null,
  farewell_enabled: false, farewell_message: null, qr_code: null, retry_count: 0, max_retries: 5,
  auto_reconnect_enabled: true, battery_level: null, is_plugged: null, reconnect_interval_seconds: 30,
  reconnect_max_attempts: 5, instance_token_secret_id: null,
}));

export const CONTATOS = Array.from({ length: TOTAL_CONVERSAS }, (_, i) => i + 1).map((n) => ({
  id: uuid('c0a7', n), name: `Cliente ${String(n).padStart(2, '0')}`, surname: null, nickname: null,
  phone: `55119${String(80000000 + n)}`, phone_search_digits: `119${80000000 + n}`, email: `cliente${n}@test.local`,
  avatar_url: foto(`contatos/${n}`), avatar_fetch_attempted_at: null, company: `Empresa ${n}`, job_title: null,
  assigned_to: n % 7 === 0 ? null : PERFIS[n % 7].id, queue_id: FILAS[n % 3].id, whatsapp_connection_id: CONEXOES[n % 3].id,
  channel_type: 'whatsapp', channel_connection_id: null, contact_type: n % 5 === 0 ? 'fornecedor' : 'cliente', group_category: null,
  conversation_status: 'open', conversation_status_changed_at: iso(n * 3), tags: ['vip'], notes: null,
  ai_priority: 'normal', ai_sentiment: 'neutral', ai_projection_analysis_id: null, ai_projection_updated_at: null,
  anonymized_at: null, blocked_at: null, blocked_by: null, city: null, state: null, address: null, address_number: null,
  neighborhood: null, postal_code: null, latitude: null, longitude: null, consent_status: null, deleted_at: null,
  is_lid_legacy: false, last_seen_at: null, lead_origin: null, lead_score: 10, risk_score: 0, presence_status: null,
  presence_updated_at: null, zapp_ultimo_sinal_em: null, created_at: iso(5000 + n), updated_at: iso(n * 3),
  // 1 em cada 3 ainda espera a 1ª resposta: é quando a linha mostra o relógio de SLA.
  conversation_sla: [{ first_message_at: iso(n * 3 + 20), first_response_at: n % 3 === 0 ? null : iso(n * 3 + 15), first_response_breached: false }],
}));

/** 12 mensagens por conversa; a mais recente é do cliente e está sem ler em 1 a cada 3. */
const MENSAGENS = CONTATOS.flatMap((contato, i) => Array.from({ length: 12 }, (_, k) => {
  const doCliente = k % 2 === 0;
  return {
    id: uuid('d5a0', i * 100 + k), contact_id: contato.id, content: `Mensagem ${k} de ${contato.name}`,
    created_at: iso((i + 1) * 3 + k), updated_at: iso((i + 1) * 3 + k), sender: doCliente ? 'contact' : 'agent',
    agent_id: doCliente ? null : PERFIS[1].id, is_read: !(k === 0 && i % 3 === 0), status: doCliente ? 'received' : 'read',
    status_updated_at: null, message_type: 'text', media_url: null, media_type: null, media_mimetype: null,
    media_filename: null, media_size: null, media_meta: null, caption: null, external_id: `ext-${i}-${k}`,
    client_message_id: null, is_deleted: false, is_edited: false, link_preview: null, reply_to_id: null, ptt: false,
    transcription: null, transcription_status: null, transcribed_at: null, whatsapp_connection_id: contato.whatsapp_connection_id,
    whatsapp_group_id: null, sender_display_name: null, sender_participant_jid: null, channel_type: 'whatsapp',
    channel_connection_id: null, anonymized_at: null, audio_meme_id: null, manually_resolved_at: null,
    delivery_attempt_count: 0, delivery_claim_expires_at: null, delivery_claim_token: null, delivery_claimed_at: null,
    delivery_claimed_by: null, delivery_last_claim_token: null, delivery_post_started_at: null,
  };
})).sort((a, b) => b.created_at.localeCompare(a.created_at));

export function mensagemNova(n: number, contato = CONTATOS[n % TOTAL_CONVERSAS]): Record<string, unknown> {
  const agora = new Date().toISOString();
  return { ...MENSAGENS[0], id: uuid('e7e0', n), external_id: `vivo-${n}`, contact_id: contato.id, content: `Ao vivo ${n}`, created_at: agora, updated_at: agora, sender: 'contact', agent_id: null, is_read: false };
}

const PERMISSAO = { id: 'perm-1', name: 'inbox.view', description: null, category: 'geral' };
const BOOT = {
  profile: PERFIS[0], roles: ['admin'], permissions: [PERMISSAO],
  role_permissions: [{ role: 'admin', permission_id: PERMISSAO.id, permission: PERMISSAO }],
  global_settings: [], user_settings: { onboarding_completed: true }, departments: [], unread_notifications: 0,
  fetched_at: new Date(AGORA).toISOString(),
};

const RPCS: Record<string, unknown> = {
  app_bootstrap: BOOT,
  // Tudo ligado: é o pior caso de pedidos para um login.
  evaluate_feature_flags: ['crm.integration', 'inbox.status-fsm', 'inbox.talk-me', 'video_call'],
  user_has_permission: true, is_admin_or_supervisor: true, current_profile_id: FAKE_USER_ID,
  inbox_unread_total: 17, get_visible_agent_ids: PERFIS.map((p) => p.id),
  get_team_profiles: PERFIS,
  get_team_inbox: [{
    conversation_id: uuid('7ea0', 1), conversation_name: 'Equipe', conversation_type: 'group', department_id: null,
    is_muted: false, last_message_at: iso(5), last_message_text: 'oi', last_sender_id: PERFIS[1].id, member_count: 5, unread_count: 2,
  }],
  talk_me_list_queues: FILAS.map((f) => ({ queue_id: f.id, queue_name: f.name, queue_color: f.color, waiting_count: 1, oldest_waiting_at: iso(9) })),
  my_network_status: { allowed: true },
};

/** Tabelas com linhas; o resto responde vazio (como o banco faz quando não há registro). */
const TABELAS: Record<string, Record<string, unknown>[]> = {
  contacts: CONTATOS, messages: MENSAGENS, profiles: PERFIS, queues: FILAS, whatsapp_connections: CONEXOES,
  whatsapp_connections_public: CONEXOES, whatsapp_connections_safe: CONEXOES,
  user_roles: [{ role: 'admin', user_id: FAKE_USER_ID }],
  user_settings: [{ user_id: FAKE_USER_ID, onboarding_completed: true }],
  queue_members: FILAS.map((f, n) => ({ id: uuid('b0b0', n), queue_id: f.id, profile_id: FAKE_USER_ID, is_active: true, profiles: PERFIS[0] })),
  feature_flags: ['crm.integration', 'inbox.status-fsm', 'inbox.talk-me', 'video_call'].map((key) => ({ key, enabled: true, description: null, updated_at: iso(1) })),
};

/** Filtros `eq`/`in`/`is` do PostgREST: o suficiente para a tela receber só o que pediu. */
function filtrar(linhas: Record<string, unknown>[], params: URLSearchParams): Record<string, unknown>[] {
  let saida = linhas;
  for (const [coluna, valor] of params) {
    if (['select', 'order', 'limit', 'offset', 'or', 'and', 'on_conflict'].includes(coluna) || coluna.includes('.')) continue;
    if (valor.startsWith('eq.')) saida = saida.filter((l) => !(coluna in l) || String(l[coluna]) === valor.slice(3));
    else if (valor.startsWith('in.(')) {
      const alvo = new Set(valor.slice(4, -1).split(',').map((v) => v.replace(/^"|"$/g, '')));
      saida = saida.filter((l) => !(coluna in l) || alvo.has(String(l[coluna])));
    } else if (/^(gt|gte)\./.test(valor)) saida = saida.filter((l) => !(coluna in l) || String(l[coluna]) >= valor.slice(valor.indexOf('.') + 1));
    else if (/^(lt|lte)\./.test(valor)) saida = saida.filter((l) => !(coluna in l) || String(l[coluna]) < valor.slice(valor.indexOf('.') + 1));
  }
  const limite = Number(params.get('limit') ?? 1000);
  return saida.slice(0, limite);
}

/** Leitura conjunta da conversa: o PostgREST devolve as tabelas ligadas dentro do contato. */
function comTabelasLigadas(contato: Record<string, unknown>): Record<string, unknown> {
  return {
    ...contato, conversation_memory: null, csat_surveys: [], sales_deals: [], conversation_events: [],
    conversation_analyses: [], conversation_tasks: [], conexao: CONEXOES.find((c) => c.id === contato.whatsapp_connection_id) ?? null,
  };
}

export function enderecoDe(url: string): string {
  const { pathname } = new URL(url);
  const caminho = pathname.replace(/^\//, '');
  if (caminho.startsWith('storage/v1/object/')) return caminho.split('/').slice(0, 5).join('/');
  return caminho;
}

async function responder(route: Route): Promise<void> {
  const pedido = route.request();
  const url = new URL(pedido.url());
  const metodo = pedido.method();
  const json = (corpo: unknown, status = 200, headers: Record<string, string> = {}) => route.fulfill({
    status, contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', ...headers },
    body: metodo === 'HEAD' ? '' : JSON.stringify(corpo),
  });
  const caminho = url.pathname;
  if (caminho.startsWith('/auth/v1/user')) return json({ id: FAKE_USER_ID, aud: 'authenticated', role: 'authenticated', email: 'visual@test.local', app_metadata: { provider: 'email' }, user_metadata: {}, identities: [], factors: [], created_at: iso(9000) });
  if (caminho.startsWith('/auth/v1/')) return json({});
  if (caminho.startsWith('/storage/v1/object/sign/')) {
    const [bucket, ...resto] = caminho.slice('/storage/v1/object/sign/'.length).split('/');
    if (metodo === 'GET') return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>' });
    if (resto.length) return json({ signedURL: `/object/sign/${bucket}/${resto.join('/')}?token=t` });
    const { paths = [] } = (pedido.postDataJSON() ?? {}) as { paths?: string[] };
    return json(paths.map((path) => ({ path, error: null, signedURL: `/object/sign/${bucket}/${path}?token=t` })));
  }
  // CRM externo sem cadastro do contato: resposta válida, para a tela não repetir a consulta.
  if (caminho === '/functions/v1/crm-integration') return json({ data: { found: false }, meta: { record_count: 0, duration_ms: 4, severity: 'ok' } });
  if (caminho.startsWith('/rest/v1/rpc/')) return json(RPCS[caminho.slice('/rest/v1/rpc/'.length)] ?? null);
  if (caminho.startsWith('/rest/v1/')) {
    if (metodo !== 'GET' && metodo !== 'HEAD') return json([], metodo === 'POST' ? 201 : 200);
    let linhas = filtrar(TABELAS[caminho.slice('/rest/v1/'.length)] ?? [], url.searchParams);
    if (url.searchParams.get('select')?.includes('conversation_memory(')) linhas = linhas.map(comTabelasLigadas);
    const objeto = (pedido.headers()['accept'] ?? '').includes('pgrst.object');
    if (objeto && linhas.length === 0) return json({ code: 'PGRST116', message: 'no rows', details: 'The result contains 0 rows', hint: null }, 406);
    return json(objeto ? linhas[0] : linhas, 200, { 'content-range': linhas.length ? `0-${linhas.length - 1}/${linhas.length}` : '*/0' });
  }
  return json({});
}

/** Conta conexões e canais e deixa o teste entregar eventos do banco. */
async function ligarTempoReal(page: Page, medicao: Medicao): Promise<void> {
  const escutas = new Set<EscutaTempoReal>();
  await simularTempoReal(page, {
    aoConectar: () => { medicao.conexoesTempoReal += 1; },
    aoEntrar: (escuta) => { medicao.canais.push(escuta.topico); escutas.add(escuta); },
    aoSair: (escuta) => { escutas.delete(escuta); },
  });
  medicao.emitir = (tabela, tipo, novo, antigo = {}) => {
    for (const escuta of escutas) {
      const ids = escuta.bindings.filter((b) => b.table === tabela).map((b) => b.id);
      if (!ids.length) continue;
      const columns = Object.keys(novo).map((name) => ({ name, type: Array.isArray(novo[name]) ? '_text' : typeof novo[name] === 'boolean' ? 'bool' : 'text' }));
      escuta.enviar('postgres_changes', { ids, data: { schema: 'public', table: tabela, type: tipo, commit_timestamp: new Date().toISOString(), columns, record: novo, old_record: antigo, errors: null } });
    }
  };
}

/** O que sai do normal: só a carga inicial falha, banco fora do ar, token recusado (401) ou ninguém logado. */
export type Falha = 'boot' | 'banco' | 'token-recusado' | 'sem-sessao' | null;

const FALHA_APOS_MS = 1_000;

async function contarOpcoes(context: BrowserContext, page: Page, medicao: Medicao): Promise<void> {
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  cdp.on('Network.requestWillBeSent', (evento) => {
    if (evento.request.method === 'OPTIONS' && evento.request.url.startsWith(SUPABASE_URL)) medicao.opcoes += 1;
  });
}

/** `soma`: outra aba da mesma pessoa conta na mesma medição. */
export async function prepararMedicao(context: BrowserContext, page: Page, falha: Falha = null, soma?: Medicao): Promise<Medicao> {
  const medicao: Medicao = soma ?? {
    pedidos: [], opcoes: 0, conexoesTempoReal: 0, canais: [], errosPagina: [], cargasDaPagina: 0, inicio: Date.now(), emitir: () => undefined,
  };
  page.on('pageerror', (erro) => medicao.errosPagina.push(erro.message));
  // Nada além do app sai da máquina (fontes, mapas, telemetria).
  await context.route((url) => !['127.0.0.1', 'localhost'].includes(url.hostname), (route) => route.abort());
  await page.route((url) => url.origin === SUPABASE_URL, async (route) => {
    const pedido = route.request();
    const endereco = enderecoDe(pedido.url());
    // A foto em si (GET da URL assinada) vai ao armazenamento/CDN pelo <img>, sem banco: fica fora da conta.
    const imagem = pedido.method() === 'GET' && endereco.startsWith('storage/v1/object/');
    if (!imagem) medicao.pedidos.push({ t: Date.now() - medicao.inicio, metodo: pedido.method(), endereco, url: pedido.url(), corpo: pedido.postData() });
    if (falha === 'token-recusado' && endereco !== 'auth/v1/health') {
      await route.fulfill({
        status: 401, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ code: 'PGRST301', message: 'JWT expired', details: null, hint: null }),
      });
      return;
    }
    const caiu = falha === 'banco' ? endereco.startsWith('rest/') : falha === 'boot' && endereco === 'rest/v1/rpc/app_bootstrap';
    if (caiu) {
      await new Promise((r) => setTimeout(r, FALHA_APOS_MS));
      await route.fulfill({
        status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ code: '57014', message: 'canceling statement due to statement timeout', details: null, hint: null }),
      }).catch(() => undefined);
      return;
    }
    await responder(route);
  });
  await ligarTempoReal(page, medicao);
  page.on('domcontentloaded', () => { medicao.cargasDaPagina += 1; });
  if (falha === 'sem-sessao') {
    await contarOpcoes(context, page, medicao);
    return medicao;
  }
  await installFakeSession(page);
  // `session_id` no token: sem ele o app pula o aviso de dispositivo novo, que existe no login real.
  await page.addInitScript((chave) => {
    const sessao = JSON.parse(localStorage.getItem(chave) ?? '{}') as { access_token: string };
    const partes = sessao.access_token.split('.');
    const claims = JSON.parse(atob(partes[1].replace(/-/g, '+').replace(/_/g, '/'))) as Record<string, unknown>;
    partes[1] = btoa(JSON.stringify({ ...claims, session_id: 'sessao-medicao' })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    localStorage.setItem(chave, JSON.stringify({ ...sessao, access_token: partes.join('.') }));
  }, SUPABASE_STORAGE_KEY);
  // Aba "Todas": a escolha lembrada do atendente. É a lista mais longa, com as 50 conversas.
  await page.addInitScript((chave) => { localStorage.setItem(chave, JSON.stringify({ chipTab: 'all' })); }, `zapp.inbox.filters:${FAKE_USER_ID}`);
  await contarOpcoes(context, page, medicao);
  return medicao;
}

/** Maior número de pedidos em qualquer janela de 10 segundos. */
export function picoEm10s(pedidos: Pedido[]): number {
  const tempos = pedidos.map((p) => p.t).sort((a, b) => a - b);
  let pico = 0;
  for (let fim = 0, inicio = 0; fim < tempos.length; fim += 1) {
    while (tempos[fim] - tempos[inicio] > 10_000) inicio += 1;
    pico = Math.max(pico, fim - inicio + 1);
  }
  return pico;
}

/** Contagem por endereço, do maior para o menor. */
export function porEndereco(pedidos: Pedido[]): [string, number][] {
  const conta = new Map<string, number>();
  for (const p of pedidos) {
    const chave = `${p.metodo} ${p.endereco}`;
    conta.set(chave, (conta.get(chave) ?? 0) + 1);
  }
  return [...conta].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
