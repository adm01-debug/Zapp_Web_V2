import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { Logger, checkRateLimit, getClientIP, getCorsHeaders, handleCors, internalErrorResponse } from "../_shared/validation.ts";
import { proxyToEvolution, resolvePrivateBucketUrl } from "../_shared/evolution-api-proxy.ts";
import { resetInstanceTokenCache, resolveInstanceToken } from "../_shared/evolution-instance-token.ts";
import {
  goErrorText,
  goUnreachableMessage,
  instanceTokenInvalidMessage,
  instanceTokenMissingMessage,
  lookupGoInstanceToken,
  readJsonSafe,
  safeFetch,
} from "../_shared/evolution-go-token-sync.ts";
import { goHistoryNotSupported } from "../_shared/evolution-sync-actions.ts";
import { timingSafeStringEqual } from "../_shared/cron-secret-auth.ts";
import { writeConnectionAuditLog } from "../_shared/connection-audit.ts";
import { qrErrorMessage, recordQrAttemptForInstance, type QrAttemptStatus, type QrAttemptsDb } from "../_shared/qr-attempts.ts";

/**
 * Ação da Evolution v2 sem equivalente na Evolution GO: responde 200 com
 * `notSupported` (falha explícita e tratável pela tela) em vez de repassar e
 * colher o 404 do GO — que, além de virar erro genérico, alimentava o circuit breaker.
 */
function goActionNotSupported(actionName: string, corsHeaders: Record<string, string>): Response {
  return new Response(JSON.stringify({
    success: false, notSupported: true,
    message: `${actionName} não é suportado na Evolution GO.`,
  }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

// ─── E023: recorte das consultas da Evolution ao contato visível ───
/** Teto de `check-numbers` por chamada — acima disso a rota virava varredura. */
export const CHECK_NUMBERS_MAX = 20;
/** Cota por usuário para `check-numbers` (janela deslizante simples). */
export const CHECK_NUMBERS_LIMIT = 30;
export const CHECK_NUMBERS_WINDOW_MS = 60_000;

function forbiddenResponse(message: string, req: Request): Response {
  return new Response(JSON.stringify({ error: true, message }), {
    status: 403,
    headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
  });
}

/**
 * Número completo (DDI+DDD+número) ou JID → só dígitos, com 10 a 15 dígitos
 * (E.164). Sem teto mínimo qualquer sufixo de 8 dígitos passaria como "número".
 */
export function normalizeStatusNumber(value: unknown): string | null {
  const digits = String(value ?? '').split('@')[0].replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

/**
 * O provedor devolve o status com o JID completo do autor. Comparação só por
 * igualdade do número inteiro: casar sufixo fazia um contato de DDD diferente
 * com o mesmo final aparecer na aba de outro.
 */
export function statusRecordMatchesNumber(record: unknown, number: string): boolean {
  const registro = (record ?? {}) as Record<string, unknown>;
  const key = (registro.key ?? {}) as Record<string, unknown>;
  const candidatos = [
    registro.remoteJid, registro.remoteJidAlt, registro.participant,
    key.remoteJid, key.remoteJidAlt, key.participant,
  ];
  return candidatos.some((candidato) => {
    const digitos = String(candidato ?? '').split('@')[0].replace(/\D/g, '');
    return digitos !== '' && digitos === number;
  });
}

/**
 * B2 (12/10/2026): a instância pode não existir mais no provedor (apagada lá
 * antes, ou linha local órfã de uma criação incompleta). O proxy traduz o 404 do
 * provedor para `{ error: true, status: 404, message }` e os forks variam na
 * mensagem. Reconhecer esses sinais permite RECONCILIAR (apagar a linha local e
 * devolver `INSTANCE_GONE`, que o front já trata) em vez de devolver um erro
 * genérico que deixa a conexão fantasma presa na lista.
 */
export function isInstanceGonePayload(payload: { error?: unknown; status?: unknown; message?: unknown }): boolean {
  if (!payload || payload.error !== true) return false;
  if (Number(payload.status) === 404) return true;
  const message = String(payload.message ?? '').toLowerCase();
  return message.includes('not found')
    || message.includes('não encontr')
    || message.includes('nao encontr')
    || message.includes('does not exist')
    || message.includes('não existe')
    || message.includes('nao existe');
}
/**
 * SL-017: estado da janela de manutenção (proteção contra bloqueio da Meta) a
 * partir do valor bruto de `global_settings.whatsapp_maintenance_until`.
 * Ativa só com data válida no futuro; `until` sai em ISO (ou null). Usada pelo
 * gate das ações de reconexão e pela leitura `maintenance-status` do banner —
 * as duas decidem igual.
 */
export function maintenanceWindowState(value: unknown, nowMs: number): { until: string | null; active: boolean } {
  if (value === null || value === undefined || value === '') return { until: null, active: false };
  const until = new Date(value as string);
  if (Number.isNaN(until.getTime())) return { until: null, active: false };
  return { until: until.toISOString(), active: until.getTime() > nowMs };
}

import { classifyEvolutionAction, decideControlAuthz, decideMessageAuthorAuthz, decideSendAuthz, extractTargetMessageExternalId, sanitizeStatusPayload, type EvolutionAuthzDecision, type MessageAuthorRow } from "../_shared/evolution-control-authz.ts";
import { AUTO_PAUSE_MINUTES, AUTO_PAUSE_REASON, PAUSE_BLOCKED_ACTIONS } from "../_shared/instance-pause-actions.ts";
import { isInstancePaused } from "../_shared/instance_pause.ts";
// E45 (SL-050): o corpo passa por schema (ação conhecida + instância alvo).
import { EvolutionApiRequestSchema, GROUP_JID_PATTERN, INSTANCE_NAME_PATTERN, WHATSAPP_NUMBER_OR_JID_PATTERN, evolutionApiRequiresInstance, parseBody, resolveEvolutionInstanceName, validationErrorResponse } from "../_shared/schemas.ts";
// R2-API-015: rotas de ciclo de sessão (connect/status/disconnect) por flavor.
import {
  formatPairingCode,
  pairingCodeFromResponse,
  pairingValidity,
  qrFromV2Connect,
  resolveEvolutionFlavor,
  resolvePairingRoute,
  resolveSessionApiKey,
  resolveSessionRoute,
  sessionStateFromV2,
} from "../_shared/evolution-session-routes.ts";

/** Dependências injetáveis nos testes (mesma forma das edges com guard). */
export interface EvolutionApiDeps {
  /** client service-role (grava/atualiza whatsapp_connections etc.). */
  supabase?: SupabaseClient;
  /** client do chamador (anon key + JWT do caller) — usado para resolver papel. */
  callerClient?: SupabaseClient;
  /** chave de serviço (testes). */
  serviceKey?: string;
  /** anon key (testes). */
  anonKey?: string;
}

export async function handleEvolutionApi(req: Request, _injected?: EvolutionApiDeps): Promise<Response> {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  const corsHeaders = getCorsHeaders(req);

  const ip = getClientIP(req);
  const userAgent = req.headers.get('user-agent');
  const rl = checkRateLimit(`evolution:${ip}`, 120, 60_000);
  if (!rl.allowed) {
    return new Response(JSON.stringify({ error: 'Rate limit exceeded' }), {
      status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const evolutionApiUrl = (Deno.env.get('EVOLUTION_API_URL') || '').replace(/\/+$/, '');
  const evolutionApiKey = Deno.env.get('EVOLUTION_API_KEY');

  if (!evolutionApiUrl || !evolutionApiKey) {
    return new Response(JSON.stringify({ error: 'Evolution API not configured', message: 'Please configure EVOLUTION_API_URL and EVOLUTION_API_KEY secrets' }), {
      status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabase = _injected?.supabase
    ?? createClient(supabaseUrl, _injected?.serviceKey ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
  // Midia privada e assinada com o JWT de quem chamou: as policies de SELECT em
  // storage.objects (contato atribuido / admin / membro da conversa) decidem o que ele
  // pode mandar para a GO — o service_role nao passa por cima da autorizacao por objeto.
  const callerClient = _injected?.callerClient
    ?? createClient(supabaseUrl, _injected?.anonKey ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: req.headers.get('Authorization') || '' } },
  });

  // E25: toda ação requer JWT válido — evolution-api não tem endpoints públicos.
  const { data: { user: _callerUser }, error: _callerAuthError } = await callerClient.auth.getUser();
  if (_callerAuthError || !_callerUser) {
    return new Response(JSON.stringify({ error: true, message: 'Não autenticado.' }), {
      status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const url = new URL(req.url);
  const pathParts = url.pathname.split('/').filter(Boolean);
  const pathAction = pathParts[pathParts.length - 1];

  let _bodyCache: Record<string, unknown> | null = null;
  const json = async () => {
    if (_bodyCache !== null) return _bodyCache;
    try { _bodyCache = await req.json(); } catch { _bodyCache = {}; }
    return _bodyCache!;
  };

  const bodyForAction = await json();
  // E45 (SL-050): o corpo passa pelo schema ANTES de virar decisão. Ação fora
  // da lista suportada (quando vem no corpo) e instância com tipo inválido saem
  // no formato único de validação — 422 + VALIDATION_ERROR, ver docs/contracts.md
  // — e nada disso chega ao provedor. Antes, `{}`/array/JSON `null` viravam
  // decisão sem validação (o `null` estourava TypeError fora do try).
  const parsedBody = parseBody(EvolutionApiRequestSchema, bodyForAction);
  if (!parsedBody.success) return validationErrorResponse(parsedBody, req);
  const action = (pathAction === 'evolution-api' && parsedBody.data.action)
    ? String(parsedBody.data.action) : pathAction;

  try {
    const body: Record<string, unknown> = parsedBody.data;
    // Mesma resolução que o schema validou (resolveEvolutionInstanceName): o
    // valor checado contra INSTANCE_NAME_PATTERN é o que vira path da URL.
    const instance = resolveEvolutionInstanceName(body);
    if (instance && !INSTANCE_NAME_PATTERN.test(instance)) {
      // Defesa em profundidade: o schema já recusa; nunca montar URL com nome fora do padrão.
      return validationErrorResponse([{
        path: 'instanceName',
        message: 'Nome de instância inválido — use apenas letras, números, "-" e "_" (até 128 caracteres).',
        code: 'custom',
      }], req);
    }

    // ─── E17 (plano multi-conexão): instância obrigatória em ação de instância ───
    // list-instances é a única ação realmente global (lista todas as instâncias
    // na GO). Toda outra ação usa `${instance}` no path traduzido — vazio hoje
    // casaria como path malformado (GO 404) ou, pior, caía silenciosamente na
    // PRINCIPAL em rotas GET sem sufixo.
    if (evolutionApiRequiresInstance(action) && !instance) {
      // E45: instância ausente é falha de payload — sai no formato único de
      // validação (422 + VALIDATION_ERROR, docs/contracts.md), não na
      // convenção de erro de negócio do proxy (200 + error:true).
      return validationErrorResponse([{
        path: 'instanceName',
        message: 'instance (instanceName) é obrigatório para esta ação.',
        code: 'custom',
      }], req);
    }

    // ─── R2-API-001 (P1): matriz de autorização por ação, aplicada ANTES de
    // qualquer fetch/RPC privilegiado (inclusive a consulta de manutenção com o
    // client service-role). Ação de CONTROLE — e toda ação DESCONHECIDA, que o
    // classificador trata como controle por padrão — exige papel
    // admin/supervisor (que, no modelo single-tenant, é também o escopo de
    // conexão global — IA-004 §5/§6.5). ENVIO direto e mutação de conversa
    // exigem esse papel OU visibilidade do contato alvo
    // (is_contact_visible_to_user). LEITURA segue exigindo só JWT válido (gate
    // global acima) — somente as ações de READ_ACTIONS.
    const callerUserId = _callerUser.id;
    const isCallerAdminOrSupervisor = async (): Promise<boolean> => {
      const { data: isAdmin } = await callerClient.rpc('is_admin_or_supervisor', { _user_id: callerUserId });
      return !!isAdmin;
    };
    // Ações de conversa podem apontar o alvo por JID (send-reaction usa
    // key.remoteJid, archive-chat usa chat, mark-read usa key) em vez de
    // `number`. JID → dígitos locais para bater em contacts.phone; algo sem
    // dígitos (status@broadcast, @g.us sem contato) resolve '' e nega.
    const jidToDigits = (value: unknown): string => {
      const raw = String(value ?? '');
      return (raw.includes('@') ? raw.split('@')[0] : raw).replace(/\D/g, '');
    };
    // mark-read / mark-unread agem SÓ sobre a conversa da `key` (é ela que vai ao
    // provedor): o alvo do gate vem só de `key.remoteJid`. Antes um `number` de
    // contato visível passava no gate e a `key` de OUTRA conversa ia ao provedor.
    const KEY_TARGET_ACTIONS = new Set(['mark-read', 'mark-unread']);
    const resolveSendTarget = (): string => {
      const keyJid = jidToDigits((body.key as Record<string, unknown> | undefined)?.remoteJid);
      if (KEY_TARGET_ACTIONS.has(action)) return keyJid;
      return jidToDigits(body.number) || jidToDigits(body.remoteJid) || jidToDigits(body.chat) || keyJid;
    };
    const resolveSendAccess = async (): Promise<EvolutionAuthzDecision> => {
      if (await isCallerAdminOrSupervisor()) return { allowed: true };
      // Falha de modo seguro: sem vínculo com a conexão, sem número ou sem
      // contato local visível, o envio direto é negado (grupo/número fora da
      // carteira do agente exige admin/supervisor).
      const { data: conn, error: connErr } = await supabase
        .from('whatsapp_connections').select('id').eq('instance_id', instance).maybeSingle();
      if (connErr || !conn) {
        return { allowed: false, status: 403, message: 'Sem permissão para enviar por esta conexão.' };
      }
      const number = resolveSendTarget();
      if (!number) {
        return { allowed: false, status: 403, message: 'Destinatário (number) é obrigatório para envio.' };
      }
      const { data: contact } = await supabase
        .from('contacts').select('id').eq('phone', number).eq('whatsapp_connection_id', conn.id).maybeSingle();
      if (!contact) {
        return { allowed: false, status: 403, message: 'Sem permissão para enviar para este contato/conexão.' };
      }
      const { data: visible } = await callerClient.rpc('is_contact_visible_to_user', { _contact_id: contact.id, _user_id: callerUserId });
      if (!visible) {
        return { allowed: false, status: 403, message: 'Sem permissão para enviar para este contato/conexão.' };
      }
      return { allowed: true };
    };
    // E023: a aba Status só entrega o que o chamador pode ver. Mesmo modelo do
    // envio (conexão da instância → contato por telefone → is_contact_visible_to_user),
    // com falha de modo seguro: sem conexão ou sem contato local, nega.
    const resolveStatusNumberAccess = async (
      number: string,
    ): Promise<{ allowed: true } | { allowed: false; reason: 'not_visible' | 'invalid' }> => {
      if (await isCallerAdminOrSupervisor()) return { allowed: true };
      const { data: conn } = await supabase
        .from('whatsapp_connections').select('id').eq('instance_id', instance).maybeSingle();
      if (!conn) return { allowed: false, reason: 'invalid' };
      const { data: contact } = await supabase
        .from('contacts').select('id').eq('phone', number).eq('whatsapp_connection_id', conn.id).maybeSingle();
      if (!contact) return { allowed: false, reason: 'invalid' };
      const { data: visible } = await callerClient.rpc('is_contact_visible_to_user', { _contact_id: contact.id, _user_id: callerUserId });
      return visible ? { allowed: true } : { allowed: false, reason: 'not_visible' };
    };

    // P1-GO-5 (decisão do dono, 2026-11-13): editar/apagar mensagem — admin/
    // supervisor sempre; atendente só a PRÓPRIA mensagem, provada no banco (service
    // role) pelo id do provedor: sender 'agent', agent_id = perfil do chamador e
    // conexão da mensagem = instância desta chamada.
    const resolveMessageAuthorAccess = async (): Promise<EvolutionAuthzDecision> => {
      const isAdmin = await isCallerAdminOrSupervisor();
      if (isAdmin) return { allowed: true };
      const externalId = extractTargetMessageExternalId(body as Record<string, unknown>);
      let callerProfileId: string | null = null;
      let message: MessageAuthorRow | null = null;
      if (externalId) {
        const { data: profile } = await supabase
          .from('profiles').select('id').eq('user_id', callerUserId).maybeSingle();
        callerProfileId = (profile as { id?: string } | null)?.id ?? null;
        const { data: row, error: rowErr } = await supabase
          .from('messages').select('sender, agent_id, whatsapp_connection_id')
          .eq('external_id', externalId).maybeSingle();
        const msg = rowErr ? null : row as { sender?: string | null; agent_id?: string | null; whatsapp_connection_id?: string | null } | null;
        if (msg) {
          let connectionInstance: string | null = null;
          if (msg.whatsapp_connection_id) {
            const { data: conn } = await supabase
              .from('whatsapp_connections').select('instance_id').eq('id', msg.whatsapp_connection_id).maybeSingle();
            connectionInstance = (conn as { instance_id?: string | null } | null)?.instance_id ?? null;
          }
          message = { sender: msg.sender ?? null, agent_id: msg.agent_id ?? null, connection_instance: connectionInstance };
        }
      }
      return decideMessageAuthorAuthz({ isAdminOrSupervisor: false, callerProfileId, instance: instance ?? '', message });
    };
    const actionKind = classifyEvolutionAction(action);
    if (actionKind === 'message') {
      const decision = await resolveMessageAuthorAccess();
      if (!decision.allowed) {
        return new Response(JSON.stringify({ error: true, message: decision.message }), { status: decision.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
    }
    if (actionKind === 'control') {
      const decision = decideControlAuthz(await isCallerAdminOrSupervisor());
      if (!decision.allowed) {
        return new Response(JSON.stringify({ error: true, message: decision.message }), { status: decision.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
    }
    if (actionKind === 'send') {
      const decision = await resolveSendAccess();
      if (!decision.allowed) {
        return new Response(JSON.stringify({ error: true, message: decision.message }), { status: decision.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
    }

    // C121/IP1: instância em pausa (manual ou automática) não envia — mesmo helper
    // (fail-open) que message-delivery, multiplix-send, talkx-scheduler e talkx-send
    // usam. `supabase` aqui é o cliente de serviço (is_instance_paused aceita service_role).
    if (PAUSE_BLOCKED_ACTIONS.has(action) && instance) {
      const paused = await isInstancePaused(supabase, instance, (code) =>
        new Logger('evolution-api').warn('is_instance_paused falhou; envio liberado', { instance, code }));
      if (paused) {
        return new Response(JSON.stringify({ error: true, paused: true, message: 'Instância pausada: envios suspensos até o fim da pausa ou retomada manual.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
    }

    // E22: chave do circuit breaker por instância — '__admin' para list-instances.
    // E16/TRA-002 (#18): toda ação de instância envia o token DELA (Vault via
    // get_instance_token, cacheado por isolate) — nunca a credencial da padrão
    // nem a key global. Sem token resolvido, o proxy falha fechado (exceto a
    // instância padrão, que ainda pode cair no fallback de transição
    // EVOLUTION_INSTANCE_TOKEN, dentro do proxy).
    const proxy = async (path: string, method = 'POST', body?: unknown) => {
      const res = await proxyToEvolution(evolutionApiUrl, evolutionApiKey, corsHeaders, path, method, body, undefined, instance || '__admin',
        instance ? (await resolveInstanceToken(supabase, instance)) ?? undefined : undefined);
      // C121/IP1: 429 do provedor num envio = limite de envio; pausa a instância sozinha
      // (30 min) para não insistir. Falha ao registrar a pausa não altera a resposta.
      // O proxy devolve HTTP 200 e carrega o status do provedor no corpo ({ error, status }).
      let providerRateLimited = false;
      if (PAUSE_BLOCKED_ACTIONS.has(action) && instance) {
        try {
          const payload = await res.clone().json();
          providerRateLimited = payload?.error === true && payload?.status === 429;
        } catch { /* corpo não-JSON: não é limite de envio */ }
      }
      if (providerRateLimited) {
        const { error: autoPauseError } = await supabase.rpc('auto_pause_instance', { p_instance: instance, p_minutes: AUTO_PAUSE_MINUTES, p_reason: AUTO_PAUSE_REASON });
        if (autoPauseError) new Logger('evolution-api').warn('auto_pause_instance falhou', { instance, code: autoPauseError.code });
      }
      return res;
    };

    // ─── 0. Janela de manutenção (proteção contra bloqueio da Meta) ───
    // Enquanto whatsapp_maintenance_until estiver no futuro, ações que fazem a
    // instância tentar logar de novo na Meta (connect/restart/disconnect) ficam
    // bloqueadas — reconectar em loop durante um bloqueio tende a estendê-lo.
    // create-instance entra na mesma trava (nasceria conectando outro número
    // durante a mesma janela de risco).
    // sync-instance-token entra junto: é o passo de reparo do mesmo fluxo de
    // reconexão (e o connect o executa por dentro no auto-reparo).
    // SL-017: leitura da janela para o banner avisar ANTES do clique. Só
    // devolve { until, active } — nenhuma outra chave de global_settings, nada
    // do provedor. Sai antes do gate e do proxy; erro de leitura = inativa
    // (o gate abaixo continua sendo quem bloqueia de fato).
    if (action === 'maintenance-status') {
      const { data: maint, error: maintError } = await supabase.from('global_settings').select('value').eq('key', 'whatsapp_maintenance_until').maybeSingle();
      const state = maintError ? { until: null, active: false } : maintenanceWindowState(maint?.value, Date.now());
      return new Response(JSON.stringify(state), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const MAINTENANCE_GATED_ACTIONS = new Set(['connect', 'restart-instance', 'disconnect', 'create-instance', 'create-connection', 'sync-instance-token', 'pairing-code']);
    if (MAINTENANCE_GATED_ACTIONS.has(action)) {
      const { data: maint } = await supabase.from('global_settings').select('value').eq('key', 'whatsapp_maintenance_until').maybeSingle();
      const janela = maintenanceWindowState(maint?.value, Date.now());
      if (janela.active && janela.until) {
        return new Response(JSON.stringify({
          error: true,
          message: `Ação bloqueada: janela de manutenção do WhatsApp até ${new Date(janela.until).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} (proteção contra bloqueio da Meta — evita tentativas de login em loop).`,
        }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
    }

    // Endpoints admin do GO usam instanceId (UUID) no path; o app guarda o NOME
    // da instância. Resolve nome→id via /instance/all antes de chamar.
    const resolveGoInstanceId = async (name: string): Promise<string | null> => {
      try {
        const res = await fetch(`${evolutionApiUrl}/instance/all`, {
          headers: { 'apikey': evolutionApiKey },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) return null;
        const json = await res.json();
        const records: Record<string, unknown>[] =
          Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
        const found = records.find((r) =>
          r?.name === name || r?.Name === name ||
          r?.instanceId === name || r?.InstanceID === name || r?.id === name || r?.ID === name);
        return (found?.instanceId ?? found?.InstanceID ?? found?.id ?? found?.ID ?? null) as string | null;
      } catch {
        return null;
      }
    };
    const isGoFlavor = (Deno.env.get('EVOLUTION_API_FLAVOR') ?? 'go') !== 'v2';

    // Valores do corpo que viram query string da URL do provedor: só passam no
    // formato esperado e sempre codificados (cru, `&`/`#` injetavam parâmetros).
    // Devolve o valor já codificado, ou null quando é inválido (→ 422, sem I/O).
    const queryParamOrNull = (value: unknown, pattern: RegExp): string | null =>
      typeof value === 'string' && pattern.test(value) ? encodeURIComponent(value) : null;
    const invalidQueryParam = (path: string, message: string): Response =>
      validationErrorResponse([{ path, message, code: 'custom' }], req);

    // ─── E10/E11 (plano multi-conexão): ambas admin-only — mesmo guard usado em
    // evolution-sync/index.ts (JWT válido + is_admin_or_supervisor via RPC).
    const requireAdmin = async (): Promise<Response | null> => {
      const { data: { user }, error: userError } = await callerClient.auth.getUser();
      if (userError || !user) {
        return new Response(JSON.stringify({ error: true, message: 'Não autenticado.' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const { data: isAdmin } = await callerClient.rpc('is_admin_or_supervisor', { _user_id: user.id });
      if (!isAdmin) {
        return new Response(JSON.stringify({ error: true, message: 'Apenas administradores podem executar esta ação.' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      return null;
    };

    // Regra do dono (docs/contexto/regras/manual/regras.md:17 e :58): SÓ o admin
    // gerencia conexões e credenciais do WhatsApp — supervisor não. Usada pela
    // sincronização de credencial (ação e auto-reparo do connect).
    const isCallerAdmin = async (): Promise<boolean> => {
      const { data } = await callerClient.rpc('has_role', { _user_id: callerUserId, _role: 'admin' });
      return data === true;
    };
    const requireAdminOnly = async (): Promise<Response | null> => {
      if (await isCallerAdmin()) return null;
      return new Response(JSON.stringify({ error: true, message: 'Apenas administradores podem sincronizar a credencial da conexão.' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    };

    // Definido aqui (escopo de módulo) para que connect/status/disconnect/delete-instance
    // possam usar sem depender de criar-connection ter rodado antes.
    const TOKEN_KEYS = ['token', 'Token', 'apikey', 'apiKey', 'hash'];
    const TOKEN_CONTAINER_KEYS = ['data', 'hash', 'instance'];
    const stripInstanceToken = (value: unknown): unknown => {
      // Listas de instância (ex.: GET /instance/fetchInstances devolve array de
      // objetos) precisam ser percorridas — sem isso o token do item escaparia.
      if (Array.isArray(value)) return value.map(stripInstanceToken);
      if (!value || typeof value !== 'object') return value;
      const clone: Record<string, unknown> = { ...(value as Record<string, unknown>) };
      for (const key of TOKEN_KEYS) delete clone[key];
      for (const key of TOKEN_CONTAINER_KEYS) {
        if (clone[key] !== undefined) clone[key] = stripInstanceToken(clone[key]);
      }
      return clone;
    };

    // R2EXT-AGENDA: higieniza o corpo de leitura de instância (instance-info /
    // list-instances) em QUALQUER variante (GO e v2). O proxy só limpa a rota
    // GO /instance/all; a variante v2 e a rota /instance/info passariam o
    // token/hash adiante (com ele + a URL pública da GO se opera a instância
    // fora do app). Resposta não-JSON é devolvida intacta.
    const sanitizeInstanceResponse = async (response: Response): Promise<Response> => {
      let body: unknown;
      try {
        body = await response.json();
      } catch {
        return response;
      }
      return new Response(JSON.stringify(stripInstanceToken(body)), {
        status: response.status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    };

    // ─── E10: backfill do token da PRINCIPAL (secret global → Vault) ───
    // Idempotente (set_instance_token faz update quando já existe secret_id).
    // Nunca ecoa o token na resposta nem em log.
    if (action === 'bootstrap-instance-token') {
      const adminError = await requireAdmin();
      if (adminError) return adminError;
      const legacyToken = Deno.env.get('EVOLUTION_INSTANCE_TOKEN');
      if (!legacyToken) {
        return new Response(JSON.stringify({ error: true, message: 'EVOLUTION_INSTANCE_TOKEN não configurado — nada para migrar.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const principalName = Deno.env.get('EVOLUTION_INSTANCE_NAME') || 'PRINCIPAL';
      const { data: conn, error: connLookupError } = await supabase.from('whatsapp_connections').select('id').eq('instance_id', principalName).maybeSingle();
      if (connLookupError || !conn) {
        return new Response(JSON.stringify({ error: true, message: `Conexão '${principalName}' não encontrada em whatsapp_connections.` }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const { error: setError } = await supabase.rpc('set_instance_token', { p_connection_id: conn.id, p_token: legacyToken });
      if (setError) {
        new Logger('evolution-api').error('bootstrap-instance-token falhou', { error: setError.message });
        return new Response(JSON.stringify({ error: true, message: 'Falha ao gravar o token no Vault.' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ ok: true, instance: principalName }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ─── 13/11: "o sistema deve buscar a chave sozinho" ───
    // Busca na GO (GET /instance/all, chave GLOBAL) o token atual da instância,
    // grava no Vault (set_instance_token) e zera o cache do resolvedor. O token
    // nunca vai para a resposta nem para log. Usado pela ação admin
    // sync-instance-token e pelo auto-reparo do connect (401 da GO).
    type TokenSyncResult =
      | { ok: true; token: string; changed: boolean }
      | { ok: false; code: string; status: number; message: string };
    const syncInstanceTokenFromGo = async (): Promise<TokenSyncResult> => {
      const { data: conn, error: connErr } = await supabase
        .from('whatsapp_connections').select('id').eq('instance_id', instance).maybeSingle();
      if (connErr || !conn?.id) {
        return { ok: false, code: 'connection_not_found', status: 404, message: `Conexão '${instance}' não encontrada no sistema.` };
      }
      const lookup = await lookupGoInstanceToken(evolutionApiUrl, evolutionApiKey, instance);
      if (!lookup.ok) {
        new Logger('evolution-api').warn('sync-instance-token: GO não devolveu a credencial', { instance, code: lookup.code, httpStatus: lookup.status });
        return { ok: false, code: lookup.code, status: lookup.status ?? 502, message: lookup.message };
      }
      const current = await resolveInstanceToken(supabase, instance);
      const { error: setError } = await supabase.rpc('set_instance_token', { p_connection_id: conn.id, p_token: lookup.token });
      if (setError) {
        new Logger('evolution-api').error('sync-instance-token: falha ao gravar no Vault', { instance, error: setError.message });
        return { ok: false, code: 'vault_write_failed', status: 500, message: 'A credencial foi encontrada no servidor WhatsApp, mas não foi possível guardá-la no cofre (Vault). Tente novamente.' };
      }
      resetInstanceTokenCache(instance);
      return { ok: true, token: lookup.token, changed: current === null || !timingSafeStringEqual(current, lookup.token) };
    };

    if (action === 'sync-instance-token') {
      const adminError = await requireAdminOnly();
      if (adminError) return adminError;
      if (!isGoFlavor) return goActionNotSupported('sync-instance-token', corsHeaders);
      const result = await syncInstanceTokenFromGo();
      if (!result.ok) {
        return new Response(JSON.stringify({ error: true, code: result.code, status: result.status, message: result.message }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      new Logger('evolution-api').info('sync-instance-token: credencial sincronizada', { instance, changed: result.changed });
      return new Response(JSON.stringify({
        ok: true, instance, changed: result.changed,
        message: result.changed
          ? 'Credencial sincronizada com o servidor WhatsApp. Gere o QR Code novamente.'
          : 'A credencial já estava em dia com o servidor WhatsApp.',
      }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // ─── 1. Instance Management ───
    // Evolution GO exige token na criação (v2 auto-gerava) — gera um default;
    // ele volta na resposta para o operador guardar (EVOLUTION_INSTANCE_TOKEN).
    if (action === 'create-instance') {
      new Logger('evolution-api').warn('create-instance está deprecado — front deve migrar para create-connection (E11)', { instance });
      const { data: multi } = await supabase.from('global_settings').select('value').eq('key', 'multi_connection_enabled').maybeSingle();
      if (multi?.value !== 'true') {
        return new Response(JSON.stringify({
          error: true,
          message: 'Múltiplas conexões de WhatsApp ainda não estão habilitadas neste sistema (ver plano multi-conexão Evolution GO).',
        }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      return await proxy('/instance/create', 'POST', { instanceName: instance, qrcode: body.qrcode ?? true, integration: body.integration || 'WHATSAPP-BAILEYS', token: body.token ?? crypto.randomUUID(), number: body.number, businessId: body.businessId, wabaId: body.wabaId, phoneNumberId: body.phoneNumberId, webhook: body.webhook, chatwoot: body.chatwoot, typebot: body.typebot, proxy: body.proxy });
    }

    // ─── E11: cria a instância na GO e persiste a conexão + token do Vault na
    // mesma operação lógica. Se falhar depois do create na GO, compensa
    // (delete best-effort na GO) em vez de deixar instância órfã com token
    // perdido — hoje (create-instance) é o front que insere depois, e se o
    // insert falhar a instância já nasceu de qualquer jeito na GO.
    if (action === 'create-connection') {
      const adminError = await requireAdmin();
      if (adminError) return adminError;
      const { data: multi } = await supabase.from('global_settings').select('value').eq('key', 'multi_connection_enabled').maybeSingle();
      if (multi?.value !== 'true') {
        return new Response(JSON.stringify({
          error: true,
          message: 'Múltiplas conexões de WhatsApp ainda não estão habilitadas neste sistema (ver plano multi-conexão Evolution GO).',
        }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      if (!/^[a-z0-9_]{3,40}$/.test(instance)) {
        return new Response(JSON.stringify({ error: true, message: 'Nome de instância inválido — use letras minúsculas, números e "_" (3 a 40 caracteres).' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const connName = String(body.name || '').trim();
      const phoneNumber = String(body.phone_number || body.number || '').trim();
      if (!connName || !phoneNumber) {
        return new Response(JSON.stringify({ error: true, message: 'name e phone_number são obrigatórios.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      // Reserva atômica do nome ANTES de tocar a GO: whatsapp_connections_instance_id_key
      // (UNIQUE em instance_id) é a trava real contra a corrida de duas
      // create-connection concorrentes com o mesmo nome. Quem perder o INSERT
      // sai aqui, sem nunca ter chamado a GO — logo sem risco de a compensação
      // dela apagar a instância de quem ganhou (bug original: o check-then-act
      // do SELECT+INSERT antigo deixava as duas requisições passarem para a
      // GO, e o "loser" resolvia a instância só pelo NOME e apagava a da
      // outra). Enquanto esta linha existir, nenhum concorrente com o mesmo
      // nome consegue passar deste ponto.
      // Risco aceito, não coberto por nenhuma limpeza automática: se o
      // processo morrer entre este INSERT e a chamada à GO mais abaixo, a
      // linha reservada fica "fantasma" (sem token, sem instância) e só sai
      // por delete manual (handleDelete no front). Impacto baixo porque o
      // nome vem com sufixo de timestamp (generateInstanceName) — bloqueia
      // só aquele nome exato, nunca reaparece por acidente.
      const { data: row, error: insertError } = await supabase.from('whatsapp_connections').insert({
        name: connName, phone_number: phoneNumber, instance_id: instance, status: 'disconnected',
        is_default: body.is_default === true,
      }).select().single();
      if (insertError || !row) {
        const isUniqueViolation = insertError?.code === '23505';
        if (!isUniqueViolation) {
          new Logger('evolution-api').error('create-connection: insert falhou antes de tocar a GO', { instance, error: insertError?.message });
        }
        // A tabela tem DOIS unique index que geram 23505: instance_id (o caso
        // comum) e o parcial whatsapp_connections_one_default (is_default
        // WHERE true) — duas criações concorrentes com is_default:true
        // colidem nesse segundo, e a mensagem não pode afirmar que foi o
        // instance_id se a constraint foi outra.
        const isDefaultCollision = isUniqueViolation && !!insertError?.message?.includes('whatsapp_connections_one_default');
        const message = isDefaultCollision
          ? 'Já existe uma conexão marcada como padrão — outra criação concorrente chegou primeiro.'
          : isUniqueViolation
            ? `Já existe uma conexão com instance_id '${instance}'.`
            : 'Falha ao registrar a conexão.';
        return new Response(JSON.stringify({ error: true, message }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      // proxyToEvolution nunca lança (timeout/erro de rede/GO viram Response
      // com error:true) — o catch abaixo não cobre o caso real de falha, por
      // isso a compensação precisa inspecionar o corpo da resposta e logar
      // explicitamente quando NÃO conseguir confirmar que a GO foi limpa.
      // Nunca afirmar "compensado"/"revertido" sem essa confirmação.
      const compensateGoCreate = async () => {
        const log = new Logger('evolution-api');
        try {
          if (isGoFlavor) {
            const goId = await resolveGoInstanceId(instance);
            if (!goId) {
              log.error('create-connection: compensação pulada — instância não encontrada na GO (pode ter ficado órfã com token válido)', { instance });
              return;
            }
            const deleteRes = await proxy(`/instance/delete/${goId}`, 'DELETE');
            const deleteData: Record<string, unknown> = await deleteRes.json().catch(() => ({}));
            if (deleteData?.error) {
              log.error('create-connection: delete de compensação respondeu erro — instância pode ter ficado órfã na GO', { instance, detalhe: deleteData?.message });
            }
          } else {
            const deleteRes = await proxy(`/instance/delete/${instance}`, 'DELETE');
            const deleteData: Record<string, unknown> = await deleteRes.json().catch(() => ({}));
            if (deleteData?.error) {
              log.error('create-connection: delete de compensação (v2) respondeu erro — instância pode ter ficado órfã', { instance, detalhe: deleteData?.message });
            }
          }
        } catch (err: unknown) {
          log.error('create-connection: compensação (delete na GO) lançou exceção — instância pode ter ficado órfã', {
            instance, error: err instanceof Error ? err.message : String(err),
          });
        }
      };

      // A GO ecoa o token da instância no corpo de /instance/create (mesmo
      // motivo por que create-instance legado o devolvia ao operador). No
      // branch de sucesso o token já está no Vault, então devolvê-lo de novo
      // só reabriria o vazamento que E08-E11 existem para fechar. No branch
      // de erro (createData?.error) nada foi persistido — mas a GO recebeu o
      // token no payload do /instance/create e pode ecoá-lo de volta mesmo
      // numa resposta de erro (ex.: nome já em uso), então remover continua
      // sendo a coisa certa nos dois branches, só por motivos diferentes.
      // Nunca confiar num shape único: além de achatado no topo, forks do
      // Evolution API costumam aninhar sob "data", "hash" (padrão do Node.js
      // v1/v2 original, de onde este projeto migrou —
      // docs/migration/GO_GAPS.md) ou "instance" — remove recursivamente em
      // qualquer um desses contêineres, nos dois branches.
      // Libera a reserva quando algo falhar depois dela. Só existe uma linha
      // com este instance_id (o INSERT acima é quem garante isso), então esta
      // requisição é a única que pode legitimamente apagá-la.
      const rollbackRow = async () => {
        const { error: deleteRowError } = await supabase.from('whatsapp_connections').delete().eq('id', row.id);
        if (deleteRowError) {
          new Logger('evolution-api').error('create-connection: falha ao remover a linha reservada após erro — pode ter sobrado linha fantasma', { instance, connectionId: row.id, error: deleteRowError.message });
        }
      };

      const instanceToken = crypto.randomUUID();
      const createRes = await proxy('/instance/create', 'POST', {
        instanceName: instance, qrcode: true, integration: body.integration || 'WHATSAPP-BAILEYS',
        token: instanceToken, number: body.number, businessId: body.businessId, wabaId: body.wabaId,
        phoneNumberId: body.phoneNumberId, webhook: body.webhook, chatwoot: body.chatwoot,
        typebot: body.typebot, proxy: body.proxy,
      });
      // proxyToEvolution sempre devolve status HTTP 200 (convenção do proxy —
      // ver normalizeGoResponse/cbRecord): falha real vem no corpo (error:true),
      // nunca em createRes.ok.
      const createData: Record<string, unknown> = await createRes.json().catch(() => ({}));
      if (createData?.error) {
        // error:true aqui não prova que a GO não criou nada: proxyToEvolution
        // devolve o mesmo formato tanto pra erro de negócio da GO quanto pra
        // timeout/erro de rede depois que a requisição JÁ pode ter chegado lá
        // (/instance/create é POST, nunca é retried/idempotente — ver
        // isIdempotent em evolution-api-proxy.ts). compensateGoCreate() só
        // age se resolveGoInstanceId achar algo com este nome — é no-op
        // seguro quando de fato nada foi criado, e fecha o caso em que foi.
        // Custo aceito: resolveGoInstanceId faz fetch cru (não passa pelo
        // circuit breaker do proxy) com até 8s de timeout — todo erro de
        // /instance/create paga essa checagem extra agora, não só o branch
        // de tokenError como antes. Mitigado pelo rate-limit da function e
        // por cada tentativa usar nome com timestamp (chave de breaker nova).
        await compensateGoCreate();
        await rollbackRow();
        return new Response(JSON.stringify(stripInstanceToken(createData)), {
          status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { error: tokenError } = await supabase.rpc('set_instance_token', { p_connection_id: row.id, p_token: instanceToken });
      if (tokenError) {
        const log = new Logger('evolution-api');
        log.error('create-connection: set_instance_token falhou — tentando reverter linha e GO', { instance, error: tokenError.message });
        // Ordem importa: compensar a GO PRIMEIRO, com a linha ainda reservada.
        // Enquanto ela existir, nenhuma outra create-connection com o mesmo
        // nome passou do INSERT — então a instância que resolveGoInstanceId
        // encontra aqui só pode ser a que ESTA requisição acabou de criar. Se
        // a ordem fosse invertida (linha removida antes), um concorrente
        // poderia reservar o nome e criar a própria instância na GO entre as
        // duas chamadas, e a compensação apagaria a instância dele, não a
        // nossa — reabrindo o mesmo bug que esta reserva existe para fechar.
        await compensateGoCreate();
        await rollbackRow();
        return new Response(JSON.stringify({ error: true, message: 'Falha ao guardar o token no Vault (tentativa de reverter — confira os logs).' }), {
          status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Webhook na criação (best-effort): falhar aqui não desfaz a conexão já
      // criada e com token guardado. Desde o TRA-002 (#18) a action 'connect'
      // resolve o token DA instância no Vault; esta chamada segue usando o
      // instanceToken recém-gerado (ainda não está no Vault neste ponto do
      // fluxo) e o reparo pela action 'connect' também funciona para uma
      // instância não-default.
      try {
        await fetch(`${evolutionApiUrl}/instance/connect`, {
          method: 'POST',
          headers: { apikey: instanceToken, 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscribe: ['ALL'], immediate: true, webhookUrl: `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/evolution-webhook` }),
          signal: AbortSignal.timeout(8000),
        });
      } catch (err: unknown) {
        new Logger('evolution-api').warn('create-connection: connect inicial falhou (conexão criada; reconectar manualmente)', {
          instance, error: err instanceof Error ? err.message : String(err),
        });
      }

      // Trilha: quem criou a conexão, qual instância e em qual flavor — sem
      // número, token ou QR. Falha de auditoria não bloqueia a criação (já
      // ocorreu no banco e no provedor) — o helper só loga.
      await writeConnectionAuditLog(supabase, {
        userId: callerUserId,
        action: 'connection_created',
        entityId: row.id,
        details: { instance_id: instance, name: connName, flavor: isGoFlavor ? 'go' : 'v2' },
        ipAddress: ip,
        userAgent,
      });

      return new Response(JSON.stringify({ connection: row, evolution: stripInstanceToken(createData) }), {
        status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'list-instances') return await sanitizeInstanceResponse(await proxy(`/instance/fetchInstances${body.instanceName ? `?instanceName=${body.instanceName}` : ''}`, 'GET'));

    if (action === 'pairing-code') {
      const number = typeof body.number === 'string' && /^[+()\d\s-]+$/.test(body.number) ? body.number.replace(/\D/g, '') : '';
      const reply = (value: unknown) => new Response(JSON.stringify(value), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      if (!/^[1-9]\d{7,14}$/.test(number)) return reply({ error: true, status: 422, message: 'Informe um número válido com DDI para parear.' });
      const flavor = resolveEvolutionFlavor(Deno.env.get('EVOLUTION_API_FLAVOR'));
      const route = resolvePairingRoute(flavor, instance, number, `${supabaseUrl}/functions/v1/evolution-webhook`);
      const key = route.auth === 'instance' ? await resolveInstanceToken(supabase, instance) : evolutionApiKey;
      if (!key) return reply({ error: true, status: 503, message: 'Credencial própria da instância não encontrada.' });
      const requestProvider = async (path: string, method: string, payload?: unknown) => {
        const response = await fetch(`${evolutionApiUrl}${path}`, {
          method, headers: { apikey: key, 'Content-Type': 'application/json' },
          ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) throw new Error('O provedor recusou o pareamento.');
        return await response.json();
      };
      try {
        let data = await requestProvider(route.path, route.method, route.body);
        let code = pairingCodeFromResponse(flavor, data);
        for (let attempt = 0; flavor === 'go' && !code && attempt < 3; attempt++) {
          if (attempt > 0) await new Promise(resolve => setTimeout(resolve, 250));
          data = await requestProvider('/instance/qr', 'GET');
          code = pairingCodeFromResponse(flavor, data);
        }
        if (!code) return reply({ error: true, status: 409, message: 'O provedor ainda não retornou código de pareamento. Tente novamente.' });
        const { error } = await supabase.from('whatsapp_connections')
          .update({ status: 'qr_pending', instance_id: instance }).eq('instance_id', instance);
        if (error) return reply({ error: true, status: 500, message: 'Não foi possível registrar o pareamento.' });
        const formatted = formatPairingCode(code);
        return reply({ status: 'qr_pending', pairingCode: formatted, code: formatted,
          ...(typeof data?.count === 'number' ? { count: data.count } : {}), ...pairingValidity(data) });
      } catch {
        return reply({ error: true, status: 502, message: 'Não foi possível obter o código de pareamento do provedor.' });
      }
    }

    if (action === 'connect') {
      // R2-API-015: o ciclo de sessão escolhe rota, método e credencial pelo
      // flavor. O bloco abaixo é o fluxo do GO (webhook reafirmado no connect,
      // poll de /instance/qr, recriação de sessão órfã) — rotas nativas do GO,
      // sem instância no path. O v2 usa /instance/connect/{instance} e devolve
      // o pareamento no PRÓPRIO corpo.
      // Trilha: no máximo UM registro de `connect` por invocação (o fluxo tem
      // vários retornos de sucesso) — sem número, token ou QR. Entidade
      // identificada por instance_id em details.
      let connectAudited = false;
      const auditConnectOnce = async (details: Record<string, unknown>): Promise<void> => {
        if (connectAudited) return;
        connectAudited = true;
        await writeConnectionAuditLog(supabase, {
          userId: callerUserId,
          action: 'connection_connect',
          details: { instance_id: instance, flavor: isGoFlavor ? 'go' : 'v2', ...details },
          ipAddress: ip,
          userAgent,
        });
      };
      // Histórico de tentativas de QR (public.qr_attempts): nunca lança; a
      // mensagem de erro é fixa por código (sem texto cru do provedor).
      const recordQr = (status: QrAttemptStatus, code?: string): Promise<void> =>
        recordQrAttemptForInstance(supabase as unknown as QrAttemptsDb, instance, status, code ? qrErrorMessage(code) : undefined);
      if (!isGoFlavor) {
        const route = resolveSessionRoute('v2', 'connect', instance);
        const v2Fetch = await safeFetch(`${evolutionApiUrl}${route.path}`, {
          method: route.method,
          headers: {
            'apikey': resolveSessionApiKey(route, Deno.env.get('EVOLUTION_INSTANCE_TOKEN'), evolutionApiKey),
            'Content-Type': 'application/json',
          },
        }, 15_000);
        if (!v2Fetch.ok) {
          await recordQr('error', 'go_unreachable');
          return new Response(JSON.stringify({ error: true, status: v2Fetch.kind === 'timeout' ? 504 : 502, code: 'go_unreachable', message: goUnreachableMessage(v2Fetch.kind, 'ao conectar').replace('(Evolution GO)', '(Evolution API v2)') }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        const response = v2Fetch.response;
        let data: { message?: unknown; [k: string]: unknown } = {};
        try { const _t = await response.text(); data = JSON.parse(_t); } catch { /* non-JSON from v2 */ }
        if (!response.ok) {
          await recordQr('error', 'provider_error');
          return new Response(JSON.stringify({ error: true, status: response.status, message: data?.message ?? 'Falha ao conectar instância na Evolution API v2.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        // v2 devolve o QR no corpo do connect ({ base64, code, pairingCode,
        // count }) e { instance: { state: 'open' } } quando a sessão já está
        // aberta (nada a parear).
        const qr = qrFromV2Connect(data);
        if (qr) {
          await supabase.from('whatsapp_connections').update({ qr_code: qr.base64, status: 'qr_pending', instance_id: instance }).eq('instance_id', instance);
          await auditConnectOnce({ status: 'qr_pending' });
          await recordQr('pending');
          // stripInstanceToken: o v2 pode ecoar hash/token da instância no corpo do connect.
          return new Response(JSON.stringify({ ...(stripInstanceToken(data) as Record<string, unknown>), status: 'qr_pending', qrcode: qr }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        if (sessionStateFromV2(data) === 'open') {
          await supabase.from('whatsapp_connections').update({ status: 'connected', qr_code: null }).eq('instance_id', instance);
          await auditConnectOnce({ status: 'connected' });
          return new Response(JSON.stringify({ ...(stripInstanceToken(data) as Record<string, unknown>), status: 'connected' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        // Mesma convenção dos outros ramos: 200 com error:true (o front lê
        // error/message; um 409 cru cairia no ramo de erro de rede).
        await recordQr('error', 'no_qr');
        return new Response(JSON.stringify({ error: true, status: 409, message: 'A Evolution API v2 respondeu ao connect sem QR Code e sem sessão aberta. Verifique a instância e tente novamente.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      // 13/11 (QR quebrado em produção): nenhum fetch deste fluxo pode LANÇAR.
      // Antes, timeout (AbortSignal.timeout → TimeoutError) e erro de rede
      // (TypeError) subiam até o catch-all e viravam HTTP 500 genérico — o
      // /instance/qr da GO dorme 3 s + StartInstance quando não há cliente
      // (instance_service.go GetQr) e estourava o limite de 5 s. Toda falha
      // agora sai como 200 + { error: true, code, status, message } em PT-BR.
      const jsonHeaders = { ...corsHeaders, 'Content-Type': 'application/json' };
      // Teto global do connect ABAIXO dos 45 s do navegador
      // (EVOLUTION_API_TIMEOUT_MS): passou disso, responde 504 amigável em vez de
      // deixar o navegador desistir sem mensagem.
      const hardDeadline = Date.now() + 40_000;
      const remaining = () => hardDeadline - Date.now();
      const within = (ms: number) => Math.max(1, Math.min(ms, remaining()));
      const deadlineMessage = 'O servidor WhatsApp (Evolution GO) está lento demais para gerar o QR Code agora. Tente "Gerar novo código" em instantes.';
      // Async: toda falha do connect GO fica no histórico de QR antes de responder.
      const fail = async (status: number, code: string, message: string, extra: Record<string, unknown> = {}): Promise<Response> => {
        await recordQr('error', code);
        return new Response(JSON.stringify({ error: true, status, code, message, ...extra }), { status: 200, headers: jsonHeaders });
      };
      const failDeadline = () => fail(504, 'go_unreachable', deadlineMessage);
      // Recriação da sessão órfã é DESTRUTIVA (DELETE + create). Só apaga se o
      // create couber inteiro: antes do DELETE precisa sobrar o teto do delete
      // (8 s) + o create completo (10 s) + folga; antes de listar /instance/all,
      // mais o teto dele (8 s). Sem esse orçamento responde go_unreachable SEM
      // apagar — instância removida e não recriada é pior que "tente de novo".
      const ORPHAN_DELETE_TIMEOUT_MS = 8_000;
      const ORPHAN_CREATE_TIMEOUT_MS = 10_000;
      const ORPHAN_ALL_TIMEOUT_MS = 8_000;
      const ORPHAN_MIN_BEFORE_DELETE_MS = ORPHAN_DELETE_TIMEOUT_MS + ORPHAN_CREATE_TIMEOUT_MS + 2_000;
      const ORPHAN_MIN_BEFORE_ALL_MS = ORPHAN_ALL_TIMEOUT_MS + ORPHAN_MIN_BEFORE_DELETE_MS;
      const QR_RETRY_SLEEP_MS = 1_500;
      // Só dorme entre leituras do QR se, ao acordar, ainda houver prazo para a
      // próxima leitura — nunca dorme além do qrDeadline (≤ hardDeadline).
      const canSleepForQr = () => qrDeadline - Date.now() > QR_RETRY_SLEEP_MS;

      // TRA-002 / #18: o token DA instância vem do Vault (get_instance_token);
      // a GO seleciona a instância pela CREDENCIAL — autenticar o connect de
      // outra conexão com a da padrão parearia a instância errada. Sem token
      // resolvido, o sistema busca a chave sozinho na GO (sync) — nunca cai na
      // key global.
      let healAttempted = false;
      let healFailure: string | null = null;
      const heal = async (): Promise<string | null> => {
        healAttempted = true;
        // Buscar/gravar credencial é gestão de conexão: só admin (regras.md:58).
        if (!(await isCallerAdmin())) {
          healFailure = 'só um administrador pode sincronizar a credencial desta conexão — avise o admin.';
          return null;
        }
        const synced = await syncInstanceTokenFromGo();
        if (!synced.ok) { healFailure = synced.message; return null; }
        new Logger('evolution-api').info('connect: credencial da instância sincronizada com a GO (auto-reparo)', { instance, changed: synced.changed });
        if (!synced.changed) {
          // A GO lista exatamente a chave que já usamos e mesmo assim recusou:
          // não é credencial desatualizada (provável reinício/recriação em curso).
          healFailure = 'o servidor WhatsApp lista a mesma chave que o sistema já usa (o serviço pode estar reiniciando). Tente novamente em instantes.';
          return null;
        }
        return synced.token;
      };
      let instToken = await resolveInstanceToken(supabase, instance);
      if (!instToken) {
        instToken = await heal();
        if (!instToken) {
          return fail(401, 'instance_token_missing', healFailure
            ? `Credencial da instância '${instance}' não encontrada e a busca automática da chave falhou: ${healFailure}`
            : instanceTokenMissingMessage(instance));
        }
      }
      // NUNCA body vazio: o GO persiste webhook/subscribe do body — {} apagaria
      // o webhook da instância e derrubaria a entrega de eventos (o guard
      // instance.Webhook != "" bloqueia até o WEBHOOK_URL global). Reafirmar a
      // configuração a cada connect torna o fluxo de QR auto-reparador.
      const connectBody = JSON.stringify({
        subscribe: ['ALL'], immediate: true,
        webhookUrl: `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/evolution-webhook`,
      });
      const goConnectRoute = resolveSessionRoute('go', 'connect', instance);
      const callConnect = (token: string) => safeFetch(`${evolutionApiUrl}${goConnectRoute.path}`, { method: goConnectRoute.method, headers: { 'apikey': resolveSessionApiKey(goConnectRoute, token, evolutionApiKey), 'Content-Type': 'application/json' }, body: connectBody }, within(15_000));
      let connectRes = await callConnect(instToken);
      // Auto-reparo: 401 = o token que temos não é mais o da instância na GO.
      // Busca o atual (chave global) UMA vez e tenta o connect UMA vez de novo.
      if (connectRes.ok && connectRes.response.status === 401 && !healAttempted) {
        await connectRes.response.body?.cancel().catch(() => {});
        const fresh = await heal();
        if (fresh) {
          instToken = fresh;
          connectRes = await callConnect(instToken);
        } else {
          return fail(401, 'instance_token_invalid', healFailure
            ? `Credencial da instância '${instance}' recusada pelo servidor WhatsApp (401) e a busca automática da chave falhou: ${healFailure}`
            : instanceTokenInvalidMessage(instance));
        }
      }
      if (!connectRes.ok) {
        new Logger('evolution-api').error('connect: /instance/connect sem resposta da GO', { instance, kind: connectRes.kind, error: connectRes.message });
        return fail(connectRes.kind === 'timeout' ? 504 : 502, 'go_unreachable', goUnreachableMessage(connectRes.kind, 'ao conectar'));
      }
      const response = connectRes.response;
      if (!response.ok) {
        const errData = await readJsonSafe(response);
        if (response.status === 401 || response.status === 403) {
          return fail(response.status, 'instance_token_invalid', instanceTokenInvalidMessage(instance));
        }
        if (response.status === 404) {
          return fail(404, 'instance_not_found', `A instância '${instance}' não foi encontrada no servidor WhatsApp (Evolution GO).`);
        }
        const detail = goErrorText(errData);
        return fail(response.status, 'go_error', `O servidor WhatsApp recusou a conexão (HTTP ${response.status})${detail ? `: ${detail}` : ''}.`);
      }
      const data: Record<string, unknown> = await readJsonSafe(response);
      // A GO emite o QR de forma ASSÍNCRONA depois do connect: ler /instance/qr
      // uma única vez logo após o connect pega o payload ainda vazio (corrida) e
      // devolvia qrcode:undefined, o que travava o front no spinner. Poll curto até
      // o payload cru "2@..." aparecer.
      // A GO devolve o PNG do QR codificando 'https://wa.me/settings/linked_devices#2@...'.
      // O leitor de "Conectar aparelho" do WhatsApp so aceita o payload cru "2@...": com a URL
      // ele recusa o QR e o pareamento pela tela do app nunca fecha. Alem disso o campo vem
      // como "<dataURI>|<url>", o que quebra o <img src>. Re-renderiza a partir do payload cru.
      // Orçamento total do poll: o navegador desiste em 45 s (EVOLUTION_API_TIMEOUT_MS).
      let qrDeadline = Math.min(Date.now() + 28_000, hardDeadline);
      let qrAuthRejected = false;
      let qrUnreachable: 'timeout' | 'network' | null = null;
      const fetchQr = async (): Promise<{ base64?: string; code?: string }> => {
        const qrLeft = qrDeadline - Date.now();
        if (qrLeft <= 0) return {};
        const qrRes = await safeFetch(`${evolutionApiUrl}/instance/qr`, { method: 'GET', headers: { 'apikey': instToken! } }, Math.min(10_000, qrLeft, within(10_000)));
        if (!qrRes.ok) { qrUnreachable = qrRes.kind; return {}; }
        if (qrRes.response.status === 401 || qrRes.response.status === 403) {
          qrAuthRejected = true;
          await qrRes.response.body?.cancel().catch(() => {});
          return {};
        }
        const qrData = await readJsonSafe(qrRes.response) as { data?: { code?: string; qrcode?: unknown } };
        const rawQrCode = String(qrData?.data?.code ?? '').split('#').pop() ?? '';
        let base64 = String(qrData?.data?.qrcode ?? '').split('|')[0] || undefined;
        if (rawQrCode.startsWith('2@')) {
          try {
            // O esm.sh serve os tipos do qrcode junto do módulo, então não precisa de `any`:
            // basta escolher entre o default (CJS) e o próprio namespace (ESM).
            const qrMod = await import('npm:qrcode@1.5.3');
            const qrRenderer = (qrMod as { default?: typeof qrMod }).default ?? qrMod;
            const svg = await qrRenderer.toString(rawQrCode, { type: 'svg', margin: 2, width: 512 });
            base64 = `data:image/svg+xml;base64,${btoa(svg)}`;
          } catch (err: unknown) {
            new Logger('evolution-api').error('Falha ao re-renderizar QR; usando o da GO', { error: err instanceof Error ? err.message : String(err) });
          }
          return { base64, code: rawQrCode };
        }
        return { base64, code: rawQrCode || qrData?.data?.code };
      };
      let qr = await fetchQr();
      for (let i = 0; i < 3 && !qr.base64 && !qrAuthRejected && canSleepForQr(); i++) {
        await new Promise((r) => setTimeout(r, QR_RETRY_SLEEP_MS));
        qr = await fetchQr();
      }
      if (qr.base64) {
        await supabase.from('whatsapp_connections').update({ qr_code: qr.base64, status: 'qr_pending', instance_id: instance }).eq('instance_id', instance);
        await auditConnectOnce({ status: 'qr_pending' });
        await recordQr('pending');
        // stripInstanceToken: a GO pode ecoar credencial no corpo do connect.
        return new Response(JSON.stringify({ ...(stripInstanceToken(data) as Record<string, unknown>), status: 'qr_pending', qrcode: { base64: qr.base64, code: qr.code } }), { status: 200, headers: jsonHeaders });
      }
      if (qrAuthRejected) {
        return fail(401, 'instance_token_invalid', instanceTokenInvalidMessage(instance));
      }
      // QR sem resposta (lento/fora do ar) NÃO é sessão órfã: nunca seguir para
      // o status → recriação. Lentidão jamais apaga/recria a instância na GO.
      if (qrUnreachable) {
        return fail(qrUnreachable === 'timeout' ? 504 : 502, 'go_unreachable', goUnreachableMessage(qrUnreachable, 'ao buscar o QR Code'));
      }
      if (remaining() <= 0) return failDeadline();
      // Sem QR após o poll: a instância ou já está logada (reconectou sozinha a
      // partir da sessão salva) ou tem uma sessão órfã na GO que não emite QR novo
      // (JID persistido + LoggedIn:false; logout/reconnect da GO respondem 400/500).
      // Distingue pelo status para NUNCA devolver qrcode:undefined silencioso — era
      // isso que deixava o front em 'loading' eterno.
      const stFetch = await safeFetch(`${evolutionApiUrl}/instance/status`, { method: 'GET', headers: { 'apikey': instToken } }, within(8_000));
      if (!stFetch.ok) {
        new Logger('evolution-api').error('connect: /instance/status sem resposta da GO', { instance, kind: stFetch.kind, qrUnreachable });
        return fail(stFetch.kind === 'timeout' ? 504 : 502, 'go_unreachable', goUnreachableMessage(stFetch.kind, 'ao consultar o status da instância'));
      }
      const stRes = stFetch.response;
      const stData = await readJsonSafe(stRes) as { data?: Record<string, unknown>; state?: string };
      // status !ok (token inválido, GO 500) NÃO é "sessão órfã": não mandar o
      // operador para logout/reset quando o problema é auth/disponibilidade.
      if (stRes.status === 401 || stRes.status === 403) {
        return fail(stRes.status, 'instance_token_invalid', instanceTokenInvalidMessage(instance));
      }
      if (!stRes.ok) {
        return fail(stRes.status, 'go_error', 'Não foi possível verificar o status da instância no servidor WhatsApp (Evolution GO). Tente novamente em instantes.');
      }
      const stInner = stData.data ?? {};
      // Exige Connected=true E LoggedIn=true para considerar aberta: {Connected:false,
      // LoggedIn:true} é estado "reconnecting" (socket indisponível) — devolver
      // connected nesse caso fecha o dialog sem QR quando o WhatsApp não chegou a parear.
      const isConnected = Boolean(stInner.Connected ?? stInner.connected);
      const isLoggedIn = Boolean(stInner.loggedIn ?? stInner.LoggedIn);
      // state==='open' é fallback para respostas da GO sem inner flags; quando os flags
      // estão presentes eles têm precedência — evita state:'open'+Connected:false = connected.
      const hasInnerFlags = 'Connected' in stInner || 'connected' in stInner ||
        'loggedIn' in stInner || 'LoggedIn' in stInner;
      // 2xx com corpo vazio/não-JSON deixa stData={} e passaria por "não logado",
      // disparando a recriação da instância lá embaixo — resposta malformada não pode
      // destruir sessão. Sem flags E sem state é falha de protocolo, não sessão órfã.
      if (!hasInnerFlags && typeof stData.state !== 'string') {
        new Logger('evolution-api').error('connect: /instance/status respondeu 2xx sem flags nem state', { instance });
        return new Response(JSON.stringify({ error: true, status: 502, message: 'A Evolution GO respondeu de forma inesperada ao consultar o status da instância. Tente novamente em instantes.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const loggedIn = (isConnected && isLoggedIn) || (!hasInnerFlags && stData.state === 'open');
      if (loggedIn) {
        await supabase.from('whatsapp_connections').update({ status: 'connected', qr_code: null }).eq('instance_id', instance);
        await auditConnectOnce({ status: 'connected' });
        return new Response(JSON.stringify({ status: 'connected' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      // Sessão órfã: a GO guarda o JID de um device que o celular já desvinculou
      // (o registro fica com disconnect_reason "Reconnecting") e entra em loop de
      // resume da sessão salva — nunca cai para o pareamento por QR. logout e
      // reconnect respondem 400/500 nesse estado ("no active session found"), então
      // a única saída é recriar a instância na GO com o MESMO token: isso zera o
      // device store e faz o connect seguinte emitir QR novo.
      // Só !LoggedIn é sessão morta. {Connected:false, LoggedIn:true} é 'connecting'
      // — socket caindo com credenciais VÁLIDAS — e apagar isso destrói uma sessão boa
      // por causa de um soluço de rede. Contrato E25 em
      // docs/audits/PLANO_MULTI_CONEXAO_EVOLUTION_GO_50_ETAPAS_2026-09-25.md:
      // LoggedIn && Connected → open; LoggedIn && !Connected → connecting; !LoggedIn → close.
      // BUG 1: quando stInner tem Connected mas não LoggedIn, Boolean(undefined)=false
      // tornaria sessionIsDead=true mesmo sem evidência de sessão morta. Diferenciar
      // "sem LoggedIn" de "LoggedIn:false" para não disparar recriação destrutiva.
      const hasLoggedInFlag = 'loggedIn' in stInner || 'LoggedIn' in stInner;
      const sessionIsDead = hasLoggedInFlag ? !isLoggedIn : hasInnerFlags ? false : stData.state === 'close';
      // GAP 1: {C:false, L:true} é "reconnecting" — socket instável com credenciais válidas.
      // Devolver um status intermediário em vez do 409 "não logada" (factualmente errado).
      if (!loggedIn && !sessionIsDead) {
        return new Response(JSON.stringify({ error: false, status: 'connecting', message: 'A instância está reconectando. Aguarde alguns segundos e tente novamente.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      let goOrphan: { id: string; jid: string } | null = null;
      // Recriar a instância (all + delete + create + connect + poll) precisa de
      // folga: sem o orçamento de all + delete + create inteiro até o teto, não
      // começa — apagar e não conseguir recriar a tempo é pior que pedir para
      // tentar de novo.
      if (isGoFlavor && sessionIsDead && remaining() < ORPHAN_MIN_BEFORE_ALL_MS) return failDeadline();
      if (isGoFlavor && sessionIsDead && !qrUnreachable) {
        // Security: verificar admin ANTES de chamar /instance/all para evitar
        // exposição de metadados de instâncias a usuários não-admin.
        const adminError = await requireAdmin();
        if (adminError) {
          new Logger('evolution-api').warn('connect: sessão morta detectada mas quem chamou não é admin', { instance });
          return new Response(JSON.stringify({ error: true, status: 409, message: 'A sessão do WhatsApp está com credenciais inconsistentes na Evolution GO e precisa ser recriada. Peça a um administrador para reconectar.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        try {
          const allFetch = await safeFetch(`${evolutionApiUrl}/instance/all`, { method: 'GET', headers: { 'apikey': evolutionApiKey } }, within(ORPHAN_ALL_TIMEOUT_MS));
          if (allFetch.ok && allFetch.response.ok) {
            const allJson = await readJsonSafe(allFetch.response);
            const records: Record<string, unknown>[] = Array.isArray(allJson?.data) ? allJson.data : [];
            const rec = records.find((r) => r?.name === instance || r?.Name === instance);
            const recId = String(rec?.id ?? rec?.ID ?? '');
            const recJid = String(rec?.jid ?? rec?.JID ?? '');
            if (recId && recJid) goOrphan = { id: recId, jid: recJid };
          }
        } catch { /* GO indisponível: cai no 409 abaixo */ }
      }
      if (goOrphan) {
        // instToken já foi resolvido acima (Vault ou fallback da padrão) — a
        // recriação usa o MESMO token da instância, preservando a credencial.
        new Logger('evolution-api').warn('connect: sessão órfã na GO — recriando instância para forçar QR novo', { instance, goId: goOrphan.id });
        // Security: sanitizar o id para evitar path traversal — só alfanumérico e hífen.
        const safeGoId = goOrphan.id.replace(/[^a-zA-Z0-9\-_]/g, '');
        // Rechecagem logo antes do DELETE: o /instance/all pode ter comido o
        // prazo. Sem orçamento para delete + create inteiro, NÃO apaga.
        if (remaining() < ORPHAN_MIN_BEFORE_DELETE_MS) {
          new Logger('evolution-api').warn('connect: sessão órfã sem prazo para recriar com segurança — não apaga', { instance, goId: goOrphan.id, remainingMs: remaining() });
          return failDeadline();
        }
        // remaining() ≥ delete + create + folga: mesmo que o DELETE use o teto
        // inteiro, o create ainda recebe os 10 s completos.
        const delFetch = await safeFetch(`${evolutionApiUrl}/instance/delete/${safeGoId}`, { method: 'DELETE', headers: { 'apikey': evolutionApiKey } }, Math.min(ORPHAN_DELETE_TIMEOUT_MS, remaining() - ORPHAN_CREATE_TIMEOUT_MS));
        const delOk = delFetch.ok && delFetch.response.ok;
        if (!delOk) {
          new Logger('evolution-api').error('connect: falha ao deletar instância órfã na GO', { instance, goId: goOrphan.id, httpStatus: delFetch.ok ? delFetch.response.status : delFetch.kind });
        }
        if (delOk) {
          const createInstance = () => safeFetch(`${evolutionApiUrl}/instance/create`, {
            method: 'POST',
            headers: { 'apikey': evolutionApiKey, 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: instance, token: instToken }),
          }, within(ORPHAN_CREATE_TIMEOUT_MS));
          let createFetch = await createInstance();
          if (!(createFetch.ok && createFetch.response.ok) && remaining() > 2_000) {
            // GO pode levar um momento para liberar o nome após o DELETE — retry único após 2s
            await new Promise((r) => setTimeout(r, 2000));
            createFetch = await createInstance();
          }
          if (!(createFetch.ok && createFetch.response.ok)) {
            new Logger('evolution-api').error('connect: instância deletada da GO mas recriação falhou após retry', { instance, goId: goOrphan.id });
            return new Response(JSON.stringify({ error: true, status: 503, message: 'A instância do WhatsApp foi removida da Evolution GO mas não pôde ser recriada automaticamente. É necessário recriar a instância manualmente no painel da Evolution GO.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
          }
          // Mesmo body do connect normal: o GO PERSISTE webhook/subscribe daqui.
          await safeFetch(`${evolutionApiUrl}/instance/connect`, {
            method: 'POST',
            headers: { 'apikey': instToken, 'Content-Type': 'application/json' },
            body: connectBody,
          }, within(8_000));
          // Novo orçamento de poll para o QR da instância recriada.
          qrDeadline = Math.min(Date.now() + 15_000, hardDeadline);
          let healed = await fetchQr();
          for (let i = 0; i < 4 && !healed.base64 && canSleepForQr(); i++) {
            await new Promise((r) => setTimeout(r, QR_RETRY_SLEEP_MS));
            healed = await fetchQr();
          }
          if (healed.base64) {
            await supabase.from('whatsapp_connections').update({ qr_code: healed.base64, status: 'qr_pending' }).eq('instance_id', instance);
            // Trilha: a recriação destrutiva da instância órfã (apagou o device
            // store no GO) é registrada à parte do `connect`, que também grava a
            // própria linha — sem QR nem token.
            await writeConnectionAuditLog(supabase, {
              userId: callerUserId,
              action: 'connection_session_recreated',
              details: { instance_id: instance, flavor: 'go', go_instance_id: goOrphan.id, reason: 'orphan_session' },
              ipAddress: ip,
              userAgent,
            });
            await auditConnectOnce({ status: 'qr_pending', recovered: true });
            await recordQr('pending');
            return new Response(JSON.stringify(stripInstanceToken({ status: 'qr_pending', qrcode: { base64: healed.base64, code: healed.code }, recovered: true })), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
          }
        }
        new Logger('evolution-api').error('connect: recriação da instância na GO não gerou QR', { instance, goId: goOrphan.id });
      }
      new Logger('evolution-api').warn('connect: nenhum QR gerado e instância não logada — sessão pendente na GO', { instance });
      await recordQr('error', 'no_qr');
      return new Response(JSON.stringify({ error: true, status: 409, message: 'A instância não gerou um QR Code novo e a recriação automática da sessão na Evolution GO não resolveu. Verifique se o serviço da Evolution GO está no ar e tente novamente.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (action === 'status') {
      // R2-API-015: rota, método e credencial pelo flavor — o GO identifica a
      // instância pela credencial (/instance/status) e o v2 pelo nome no path
      // (/instance/connectionState/{instance}), autenticado pela chave global.
      const flavor = resolveEvolutionFlavor(Deno.env.get('EVOLUTION_API_FLAVOR'));
      const route = resolveSessionRoute(flavor, 'status', instance);
      let sessionKey = evolutionApiKey;
      if (route.auth === 'instance') {
        // TRA-002 / #18: rota de instância (GO) só autentica com o token DELA;
        // sem ele, nega em vez de consultar outra conexão com a credencial da
        // padrão. O v2 (route.auth === 'global') identifica a instância pelo
        // nome no path e segue com a key global.
        const token = await resolveInstanceToken(supabase, instance);
        if (!token) {
          return new Response(JSON.stringify({ error: true, message: `Credencial da instância '${instance}' não encontrada — recrie a conexão ou grave o token no Vault.` }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        sessionKey = token;
      }
      // 13/11: o polling do diálogo de QR chama status a cada 3 s — falha de
      // rede/tempo aqui também virava 500 no catch-all.
      const statusFetch = await safeFetch(`${evolutionApiUrl}${route.path}`, { method: route.method, headers: { 'apikey': sessionKey } }, 10_000);
      if (!statusFetch.ok) {
        return new Response(JSON.stringify({ error: true, status: statusFetch.kind === 'timeout' ? 504 : 502, code: 'go_unreachable', message: goUnreachableMessage(statusFetch.kind, 'ao consultar o status') }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const response = statusFetch.response;
      // Resposta de /instance/status. A GO manda `data` aninhado e nem sempre concorda
      // entre loggedIn/connected/State; o DTO mantém o índice aberto porque o payload varia.
      let data: {
        state?: string;
        data?: {
          loggedIn?: unknown; LoggedIn?: unknown;
          connected?: unknown; Connected?: unknown;
          State?: unknown;
        };
        [k: string]: unknown;
      } = {};
      try { const _t = await response.text(); data = JSON.parse(_t); } catch { /* non-JSON from GO */ }
      // R2-API-015: o /instance/connectionState do v2 devolve { instance: { state } }
      // e não tem os flags LoggedIn/Connected do GO — normaliza para o mesmo
      // `state` que o resto da ação já lê (só 'open' é sessão aberta).
      if (flavor === 'v2') data.state = sessionStateFromV2(data);
      // Requer loggedIn E connected para mapear 'open'; '||' nao '??' porque
      // loggedIn:false nao pode curto-circuitar o fallback por State (a GO
      // manda os dois e nem sempre concordam). Estado 'Reconnecting' tem
      // loggedIn:true mas connected:false — mapear 'open' aqui era falso positivo.
      // == null captura tanto undefined quanto null; 'in' distingue campo ausente de presente-null
      // null explícito = presente mas desconectado — não deve cair no fallback State==='open'
      if (data?.data && data.state == null) {
        const _li = data.data.loggedIn ?? data.data.LoggedIn;
        const hasCo = 'connected' in data.data || 'Connected' in data.data;
        const _co = hasCo ? (data.data.connected ?? data.data.Connected) : undefined;
        data.state = (hasCo ? (_co === true && _li === true) : (data.data.State === 'open' || _li === true)) ? 'open' : 'close';
      }
      if (response.ok) {
        const status = data.state === 'open' ? 'connected' : 'disconnected';
        // So zera o QR quando conecta de fato. O polling de status roda a cada 3s
        // enquanto o dialogo de QR esta aberto; zerar aqui apagava o qr_code que o
        // connect/webhook acabou de gravar e travava o pareamento (spinner infinito).
        // O neq('status','qr_pending') protege o pareamento em curso.
        if (status === 'connected') {
          await supabase.from('whatsapp_connections').update({ status, qr_code: null }).eq('instance_id', instance);
        } else {
          await supabase.from('whatsapp_connections').update({ status }).eq('instance_id', instance).neq('status', 'qr_pending');
        }
      }
      const status = data.state === 'open' ? 'connected' : 'disconnected';
      if (!response.ok) return new Response(JSON.stringify({ error: true, status: response.status, message: data?.message ?? 'Falha ao verificar status da instância.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      // stripInstanceToken: a GO/v2 podem ecoar token/hash da instância no status.
      return new Response(JSON.stringify({ ...(stripInstanceToken(data) as Record<string, unknown>), status }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (action === 'instance-info') {
      if (isGoFlavor) {
        const goId = await resolveGoInstanceId(instance);
        if (!goId) return new Response(JSON.stringify({ error: true, status: 404, message: 'Instância não encontrada na Evolution GO.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        return await sanitizeInstanceResponse(await proxy(`/instance/info/${goId}`, 'GET'));
      }
      return await sanitizeInstanceResponse(await proxy(`/instance/info/${instance}`, 'GET'));
    }
    if (action === 'restart-instance') return await proxy(`/instance/restart/${instance}`, 'PUT');

    if (action === 'disconnect') {
      // R2-API-015: logout pelo flavor — GO em /instance/logout (instância pela
      // credencial) com o token da instância; v2 em /instance/logout/{instance}
      // com a chave global.
      const route = resolveSessionRoute(resolveEvolutionFlavor(Deno.env.get('EVOLUTION_API_FLAVOR')), 'disconnect', instance);
      let disconnectKey = evolutionApiKey;
      if (route.auth === 'instance') {
        // TRA-002 / #18: logout da instância (GO) só com o token DELA.
        const token = await resolveInstanceToken(supabase, instance);
        if (!token) {
          return new Response(JSON.stringify({ error: true, message: `Credencial da instância '${instance}' não encontrada — recrie a conexão ou grave o token no Vault.` }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        disconnectKey = token;
      }
      const disconnectFetch = await safeFetch(`${evolutionApiUrl}${route.path}`, { method: route.method, headers: { 'apikey': disconnectKey } }, 15_000);
      if (!disconnectFetch.ok) {
        return new Response(JSON.stringify({ error: true, status: disconnectFetch.kind === 'timeout' ? 504 : 502, code: 'go_unreachable', message: goUnreachableMessage(disconnectFetch.kind, 'ao desconectar') }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const response = disconnectFetch.response;
      let data: { message?: unknown; [k: string]: unknown } = {};
      try { const _t = await response.text(); data = JSON.parse(_t); } catch { /* non-JSON from GO */ }
      if (!response.ok) return new Response(JSON.stringify({ error: true, status: response.status, message: data?.message ?? 'Falha ao desconectar instância.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      // Guard: não sobrescrever qr_pending com disconnected — usuário pode ter iniciado
      // novo pareamento enquanto o logout era processado (race entre telas distintas).
      await supabase.from('whatsapp_connections').update({ status: 'disconnected' }).eq('instance_id', instance).neq('status', 'qr_pending');
      // Trilha: quem desconectou e qual instância/flavor — sem número nem token.
      // (Só no caminho de sucesso: falha do provedor já retornou acima.)
      await writeConnectionAuditLog(supabase, {
        userId: callerUserId,
        action: 'connection_disconnect',
        details: { instance_id: instance, flavor: isGoFlavor ? 'go' : 'v2' },
        ipAddress: ip,
        userAgent,
      });
      return new Response(JSON.stringify(data), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (action === 'delete-instance') {
      // Excluir conexão é destrutivo (apaga a linha e a instância no provedor):
      // a exigência é is_admin de verdade, NÃO o `requireAdmin` genérico, que
      // aceita supervisor. A policy de DELETE da tabela também passou a exigir
      // is_admin (migration 20261126011000_connections_delete_admin_only) — como
      // a Edge fala com o banco por service_role (ignora a RLS), o gate estrito
      // precisa existir também aqui.
      if (!(await isCallerAdmin())) {
        return new Response(JSON.stringify({ error: true, message: 'Apenas administradores podem excluir conexões.' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      // Lê a conexão ANTES de apagar: o id (uuid) e o nome vão para a trilha de
      // auditoria depois que a linha deixar de existir.
      const { data: connRow } = await supabase
        .from('whatsapp_connections')
        .select('id, name, instance_id')
        .eq('instance_id', instance)
        .maybeSingle();
      let deleteRes: Response;
      // B2 (12/10/2026): a instância pode não existir mais no provedor (apagada
      // lá antes, ou a linha local sobrou de uma criação incompleta). Antes isso
      // virava 404 e o front travava, deixando a conexão fantasma presa na lista;
      // agora é tratado como estado a reconciliar: apaga a linha local e devolve
      // INSTANCE_GONE para o front recarregar. A trilha registra o motivo.
      const deleteLocalAndAuditGone = async (): Promise<void> => {
        await supabase.from('whatsapp_connections').delete().eq('instance_id', instance);
        await writeConnectionAuditLog(supabase, {
          userId: callerUserId,
          action: 'connection_deleted',
          entityId: connRow?.id ?? null,
          details: {
            instance_id: instance,
            name: connRow?.name ?? null,
            flavor: isGoFlavor ? 'go' : 'v2',
            reason: 'instance_gone',
          },
          ipAddress: ip,
          userAgent,
        });
      };
      const instanceGoneResponse = (): Response => new Response(JSON.stringify({
        error: true,
        code: 'INSTANCE_GONE',
        message: 'A instância não existe mais na Evolution API. A conexão local foi removida — crie uma nova conexão.',
      }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      if (isGoFlavor) {
        const goId = await resolveGoInstanceId(instance);
        if (!goId) {
          await deleteLocalAndAuditGone();
          return instanceGoneResponse();
        }
        deleteRes = await proxy(`/instance/delete/${goId}`, 'DELETE');
      } else {
        deleteRes = await proxy(`/instance/delete/${instance}`, 'DELETE', body);
      }
      const deleteBody: { error?: unknown; status?: unknown; message?: unknown; [k: string]: unknown } = await deleteRes.json().catch(() => ({}));
      // A GO responde 404 quando o endpoint/instância não existe; o proxy converte
      // para { error: true, status: 404, message }. Também aceita a mensagem
      // textual (forks variam) — mesmos sinais que "não existe".
      if (deleteBody?.error && isInstanceGonePayload(deleteBody)) {
        await deleteLocalAndAuditGone();
        return instanceGoneResponse();
      }
      if (!deleteBody?.error) {
        await supabase.from('whatsapp_connections').delete().eq('instance_id', instance);
        // Trilha: mesmo helper/formato das demais ações de conexão. entity_id é
        // uuid — o id textual da instância e o nome seguem em details. Falha de
        // auditoria NÃO bloqueia: a conexão já foi apagada e o erro é só logado
        // (o operador não pode receber erro que sugira que a exclusão falhou).
        await writeConnectionAuditLog(supabase, {
          userId: callerUserId,
          action: 'connection_deleted',
          entityId: connRow?.id ?? null,
          details: {
            instance_id: instance,
            name: connRow?.name ?? null,
            flavor: isGoFlavor ? 'go' : 'v2',
          },
          ipAddress: ip,
          userAgent,
        });
      }
      return new Response(JSON.stringify(deleteBody), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Restaurada (#2054): presença da conta. `/instance/setPresence` é rota da v2
    // sem equivalente no GO (evolution-go-routes) → notSupported explícito.
    if (action === 'set-presence') {
      if (isGoFlavor) return goActionNotSupported('set-presence', corsHeaders);
      return await proxy(`/instance/setPresence/${instance}`, 'POST', { presence: body.presence });
    }

    // ─── 2. Settings ───
    // Rotas restauradas (saíram por engano no #2054 e ainda têm tela): a aba
    // "Configurações" do InstanceSettingsDialog lê e grava por aqui. Contrato
    // pré-#2054. `/settings/find|set` são rotas da v2 sem equivalente na
    // Evolution GO (evolution-go-routes: passthrough → 404): no GO a resposta é
    // `notSupported` explícito, e a tela marca os campos como indisponíveis.
    if (action === 'set-settings' || action === 'get-settings') {
      if (isGoFlavor) return goActionNotSupported(action, corsHeaders);
      if (action === 'get-settings') return await proxy(`/settings/find/${instance}`, 'GET');
      return await proxy(`/settings/set/${instance}`, 'POST', { rejectCall: body.rejectCall, msgCall: body.msgCall, groupsIgnore: body.groupsIgnore, alwaysOnline: body.alwaysOnline, readMessages: body.readMessages, readStatus: body.readStatus, syncFullHistory: body.syncFullHistory });
    }

    // ─── 3. Webhook ───
    if (action === 'set-webhook') {
      // Dois contratos em uso: o painel de monitoramento manda `{ instanceName,
      // webhook: { url, events, ... } }` (ANINHADO); o plano/legado manda os campos
      // PLANOS no corpo. Antes só o plano era lido (`body.url`/`body.events`), então
      // o aninhado chegava ao provedor com `url` undefined e a lista default de
      // eventos — cada "Reconfigurar" sobrescrevia o webhook com URL vazia.
      const nested = body.webhook;
      const wh: Record<string, unknown> = (nested && typeof nested === 'object' && !Array.isArray(nested))
        ? (nested as Record<string, unknown>)
        : body;
      const webhookByEvents = wh.webhookByEvents ?? true;
      const webhookBase64 = wh.webhookBase64 ?? false;
      if (isGoFlavor) {
        // A GO configura o webhook da instância por `/instance/connect` (WebhookURL
        // + subscribe); `/webhook/set/{instance}` é rota da v2 e responde 404 no GO.
        // Mesmo corpo/credencial do fluxo de connect (R2-API-015): o token DA
        // instância vem do Vault e, sem ele, NEGA — a GO seleciona a instância pela
        // credencial, então a key global ou a da padrão parearia outra conexão.
        const instToken = await resolveInstanceToken(supabase, instance);
        if (!instToken) {
          return new Response(JSON.stringify({ error: true, message: `Credencial da instância '${instance}' não encontrada — recrie a conexão ou grave o token no Vault.` }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        const route = resolveSessionRoute('go', 'connect', instance);
        const response = await fetch(`${evolutionApiUrl}${route.path}`, {
          method: route.method,
          headers: { 'apikey': resolveSessionApiKey(route, instToken, evolutionApiKey), 'Content-Type': 'application/json' },
          body: JSON.stringify({
            webhookUrl: wh.url,
            webhookByEvents,
            webhookBase64,
            subscribe: ['ALL'],
            immediate: true,
          }),
        });
        let data: Record<string, unknown> = {};
        try { data = JSON.parse(await response.text()); } catch { /* GO pode responder non-JSON */ }
        return new Response(JSON.stringify(data), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      return await proxy(`/webhook/set/${instance}`, 'POST', { webhook: { enabled: wh.enabled ?? true, url: wh.url, webhookByEvents, webhookBase64, events: wh.events || ['APPLICATION_STARTUP','QRCODE_UPDATED','CONNECTION_UPDATE','MESSAGES_SET','MESSAGES_UPSERT','MESSAGES_UPDATE','MESSAGES_DELETE','MESSAGES_EDITED','SEND_MESSAGE','SEND_MESSAGE_UPDATE','CONTACTS_SET','CONTACTS_UPSERT','CONTACTS_UPDATE','PRESENCE_UPDATE','CHATS_SET','CHATS_UPSERT','CHATS_UPDATE','CHATS_DELETE','GROUPS_UPSERT','GROUP_UPDATE','GROUP_PARTICIPANTS_UPDATE','TYPEBOT_START','TYPEBOT_CHANGE_STATUS','LABELS_EDIT','LABELS_ASSOCIATION','CALL'] } });
    }
    // Restaurada (#2054): painel de Monitoramento → "Verificar webhook" (useMonitoringActions).
    if (action === 'get-webhook') {
      // `/webhook/find` é rota da v2. No GO a leitura da configuração corrente vem do
      // registro da instância na listagem admin (`/instance/fetchInstances`, traduzida
      // para `/instance/all`) — a mesma fonte que o webhook-diagnostic usa. Assim o
      // painel lê a config real por flavor em vez de bater numa rota inexistente no GO.
      if (!isGoFlavor) return await proxy(`/webhook/find/${instance}`, 'GET');
      try {
        const allRes = await proxy('/instance/fetchInstances', 'GET');
        const allData = await allRes.json().catch(() => null);
        const records: Record<string, unknown>[] = Array.isArray(allData?.data) ? allData.data : Array.isArray(allData) ? allData : [];
        const rec = records.find((r) => r?.name === instance || r?.Name === instance) ?? {};
        const evRaw = rec.events ?? rec.Events;
        const events = Array.isArray(evRaw)
          ? evRaw
          : typeof evRaw === 'string' && evRaw ? evRaw.split(',').map((s) => s.trim()).filter(Boolean) : [];
        const url = typeof rec.webhook === 'string' ? rec.webhook : typeof rec.Webhook === 'string' ? rec.Webhook : '';
        return new Response(JSON.stringify({
          webhook: { enabled: !!url, url, events, webhookByEvents: true, webhookBase64: false },
          ...(url ? {} : { goEnvManaged: true }),
        }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      } catch (_err) {
        return new Response(JSON.stringify({ error: true, message: 'Falha ao ler a configuração de webhook da instância no GO.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
    }

    // ─── 4. Messaging ───
    if (action === 'send-text') return await proxy(`/message/sendText/${instance}`, 'POST', { number: body.number, text: body.text, delay: body.delay, quoted: body.quoted, mentionsEveryOne: body.mentionsEveryOne, mentioned: body.mentioned });
    if (action === 'send-media') {
      // whatsapp-media e bucket privado: a GO precisa de uma signed URL para baixar o arquivo.
      let mediaSource = body.mediaUrl || body.media;
      if (typeof mediaSource === 'string') {
        mediaSource = await resolvePrivateBucketUrl(callerClient, mediaSource, undefined, supabaseUrl);
      }
      return await proxy(`/message/sendMedia/${instance}`, 'POST', { number: body.number, mediatype: body.mediaType || body.mediatype, mimetype: body.mimetype, caption: body.caption, media: mediaSource, fileName: body.fileName, delay: body.delay, quoted: body.quoted });
    }

    if (action === 'send-audio') {
      const rawAudio = body.audio || body.audioUrl || body.mediaUrl;
      let audioSource = typeof rawAudio === 'string'
        ? rawAudio.trim().replace(/^"+|"+$/g, '').replace(/\.supabase\.co"\//, '.supabase.co/')
        : rawAudio;
      if (typeof audioSource === 'string') {
        audioSource = await resolvePrivateBucketUrl(callerClient, audioSource, undefined, supabaseUrl);
      }
      const audioPayload: Record<string, unknown> = { number: body.number, audio: audioSource };
      if (body.delay) audioPayload.delay = body.delay;
      if (body.quoted) audioPayload.quoted = body.quoted;
      return await proxy(`/message/sendWhatsAppAudio/${instance}`, 'POST', audioPayload);
    }

    if (action === 'send-sticker') {
      let finalStickerUrl = body.sticker || body.mediaUrl;
      if (typeof finalStickerUrl === 'string') {
        finalStickerUrl = await resolvePrivateBucketUrl(
          callerClient,
          finalStickerUrl,
          ['whatsapp-media'],
          supabaseUrl
        );
      }
      return await proxy(`/message/sendSticker/${instance}`, 'POST', { number: body.number, sticker: finalStickerUrl, quoted: body.quoted });
    }

    if (action === 'send-location') return await proxy(`/message/sendLocation/${instance}`, 'POST', { number: body.number, name: body.locationName || body.name, address: body.locationAddress || body.address, latitude: body.latitude, longitude: body.longitude });
    if (action === 'send-contact') return await proxy(`/message/sendContact/${instance}`, 'POST', { number: body.number, contact: body.contact });
    if (action === 'send-reaction') return await proxy(`/message/sendReaction/${instance}`, 'POST', { key: body.key, reaction: body.reaction });
    if (action === 'send-poll') return await proxy(`/message/sendPoll/${instance}`, 'POST', { number: body.number, name: body.name || body.question, selectableCount: body.selectableCount || 1, values: body.values || body.options });
    if (action === 'send-list') return await proxy(`/message/sendList/${instance}`, 'POST', { number: body.number, title: body.title, description: body.description, footer: body.footer, buttonText: body.buttonText, sections: body.sections });
    if (action === 'send-buttons') return await proxy(`/message/sendButtons/${instance}`, 'POST', { number: body.number, title: body.title, description: body.description, footer: body.footer, buttons: body.buttons });
    if (action === 'send-status') {
      // R2EXT-STATUS: publicar Status/Story é ação de CONTROLE (gate
      // admin/supervisor acima). O corpo deixa de ir inteiro ao provedor: passa
      // pela allowlist (tipo, texto, mídia, cor), o texto ganha teto e a lista
      // de destinatários é reduzida aos contatos da empresa. A trilha grava ator
      // e tipo, nunca o conteúdo nem telefone — e falha fechada: sem trilha, o
      // status não é publicado.
      const { data: statusConn } = await supabase
        .from('whatsapp_connections').select('id').eq('instance_id', instance).maybeSingle();
      const companyJids = new Set<string>();
      if (statusConn?.id) {
        const { data: contactRows } = await supabase
          .from('contacts').select('phone').eq('whatsapp_connection_id', statusConn.id).limit(5000);
        for (const row of (contactRows ?? []) as { phone?: string | null }[]) {
          const digits = jidToDigits(row.phone);
          if (digits) companyJids.add(digits);
        }
      }
      const sanitized = sanitizeStatusPayload(body, companyJids);
      if (sanitized.emptyTargetList) {
        return new Response(JSON.stringify({ error: true, message: 'A lista de destinatários do status não pertence a esta empresa.' }), {
          status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { error: auditError } = await supabase.from('audit_logs').insert({
        user_id: callerUserId,
        action: 'evolution_status_published',
        entity_type: 'whatsapp_connection',
        entity_id: statusConn?.id ?? null,
        details: {
          instance,
          type: typeof sanitized.payload.type === 'string' ? sanitized.payload.type : null,
          has_media: typeof sanitized.payload.media === 'string' && sanitized.payload.media.length > 0,
          recipients: Array.isArray(sanitized.payload.statusJidList) ? sanitized.payload.statusJidList.length : 0,
          dropped_fields: sanitized.droppedFields,
          dropped_jids: sanitized.droppedJids,
        },
      });
      if (auditError) {
        new Logger('evolution-api').error('send-status: falha ao registrar a auditoria', { error: auditError.message, instance });
        return new Response(JSON.stringify({ error: true, message: 'Falha ao registrar a auditoria do status.' }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      return await proxy(`/message/sendStatus/${instance}`, 'POST', sanitized.payload);
    }
    // Só a `key` validada pelo gate vai ao provedor (sem `readMessages` livre, que
    // podia levar JIDs de outras conversas sem checagem de visibilidade).
    if (action === 'mark-read') return await proxy(`/chat/markMessageAsRead/${instance}`, 'POST', { readMessages: [body.key] });
    // Restaurada (#2054): "Marcar como não lida" (MessageHoverToolbar / MessageContextActions).
    // Categoria send (alvo = a conversa da `key`). Evolution v2: `MarkChatUnreadDto`
    // em POST /chat/markChatUnread/{instância} = { chat, lastMessage: { key } }
    // (`/chat/markMessageAsUnread` não existe na v2). Só a `key` validada pelo gate
    // segue ao provedor.
    if (action === 'mark-unread') {
      if (isGoFlavor) return goActionNotSupported('mark-unread', corsHeaders);
      const key = (body.key ?? {}) as Record<string, unknown>;
      return await proxy(`/chat/markChatUnread/${instance}`, 'POST', { chat: key.remoteJid, lastMessage: { key } });
    }
    if (action === 'archive-chat') return await proxy(`/message/archiveChat/${instance}`, 'POST', { lastMessage: body.lastMessage, chat: body.chat, archive: body.archive ?? true });
    if (action === 'delete-message') return await proxy(`/message/delete/${instance}`, 'DELETE', { id: body.id, remoteJid: body.remoteJid, fromMe: body.fromMe });
    if (action === 'update-message') return await proxy(`/message/update/${instance}`, 'PUT', { number: body.number, key: body.key, text: body.text });

    // ─── 5. Chat ───
    // /chat/findMessages nao existe na Evolution GO (GO_GAPS D6): sem a guarda a
    // GO devolve 404 e o chamador engole o erro em Promise.allSettled, virando
    // "sem dados". Alem disso os 404 alimentavam o contador do circuit breaker.
    if (action === 'find-messages') {
      if (isGoFlavor) return goHistoryNotSupported('find-messages', corsHeaders);
      return await proxy(`/chat/findMessages/${instance}`, 'POST', { where: body.where || {}, page: body.page, offset: body.offset });
    }

    // Restaurada (#2054, decisão do dono): lista de conversas do aparelho na v2
    // (diagnóstico da conexão). `/chat/findChats` não existe no GO → notSupported.
    if (action === 'find-chats') {
      if (isGoFlavor) return goActionNotSupported('find-chats', corsHeaders);
      return await proxy(`/chat/findChats/${instance}`, 'POST', { where: body.where || {} });
    }

    // Status/Stories do contato (aba Status do ContactDetails, `useWhatsAppStatus`).
    // Saiu por engano no #2054 junto com rotas legadas sem chamador — esta TEM
    // chamador, e a Edge passou a responder 404 "Unknown action" a cada abertura
    // do painel. Mesmo contrato de antes: array de registros (`[]` quando não há),
    // `{ error: true }` do provedor repassado com 200, e GO sem histórico.
    //
    // E023: a rota devolvia TODOS os status@broadcast da instância e o filtro por
    // contato acontecia no navegador (casando sufixo de 8 dígitos e pushName) —
    // qualquer usuário autenticado lia o status de contato fora da carteira dele.
    // Agora `number` é obrigatório, o contato precisa ser visível para quem chama
    // e o recorte é feito aqui, pelo número completo normalizado (DDI+DDD+número).
    if (action === 'find-status-messages') {
      if (isGoFlavor) return goHistoryNotSupported('find-status-messages', corsHeaders);
      const statusNumber = normalizeStatusNumber(body.number);
      if (!statusNumber) {
        return validationErrorResponse([{
          path: 'number',
          message: 'number é obrigatório para esta ação — esperado número completo (DDI+DDD+número).',
          code: 'custom',
        }], req);
      }
      const statusAccess = await resolveStatusNumberAccess(statusNumber);
      if (!statusAccess.allowed) {
        if (statusAccess.reason === 'not_visible') return forbiddenResponse('Sem permissão para ler o status deste contato.', req);
        return validationErrorResponse([{
          path: 'number',
          message: 'Número de WhatsApp inválido — use apenas dígitos.',
          code: 'custom',
        }], req);
      }
      const response = await proxy(`/chat/findMessages/${instance}`, 'POST', { where: { key: { remoteJid: 'status@broadcast' } }, page: body.page ?? 1, offset: body.offset ?? 200 });
      const data = await response.json();
      if (data?.error === true) return new Response(JSON.stringify(data), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      const records = Array.isArray(data?.messages?.records) ? data.messages.records : [];
      const doContato = records.filter((registro) => statusRecordMatchesNumber(registro, statusNumber));
      return new Response(JSON.stringify(doContato), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (action === 'find-contacts') return await proxy(`/chat/findContacts/${instance}`, 'POST', { where: body.where || {} });
    // E023: `body.numbers` ia cru para o provedor — lista sem teto (uma chamada
    // autenticada varria milhares de números) e sem limite por usuário. Agora
    // exige 1..20 números, consome cota por `user.id` e só repassa depois disso.
    if (action === 'check-numbers') {
      const numbers = Array.isArray(body.numbers) ? body.numbers : [];
      if (numbers.length === 0 || numbers.length > CHECK_NUMBERS_MAX) {
        return validationErrorResponse([{
          path: 'numbers',
          message: `Envie de 1 a ${CHECK_NUMBERS_MAX} números por consulta.`,
          code: 'custom',
        }], req);
      }
      const cota = checkRateLimit(`evolution-check-numbers:${callerUserId}`, CHECK_NUMBERS_LIMIT, CHECK_NUMBERS_WINDOW_MS);
      if (!cota.allowed) {
        return new Response(JSON.stringify({ error: true, message: 'Muitas consultas de números. Aguarde um pouco.' }), {
          status: 429,
          headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': String(Math.ceil((cota.resetIn ?? CHECK_NUMBERS_WINDOW_MS) / 1000)) },
        });
      }
      return await proxy(`/chat/whatsappNumbers/${instance}`, 'POST', { numbers });
    }
    if (action === 'get-media-base64') return await proxy(`/chat/getBase64FromMediaMessage/${instance}`, 'POST', { message: body.message, convertToMp4: body.convertToMp4 ?? false });
    if (action === 'delete-for-everyone') return await proxy(`/chat/deleteMessageForEveryone/${instance}`, 'DELETE', body);
    if (action === 'edit-message') {
      // A tela manda { number, messageId, text }; a v2 espera { number, key, text }.
      // Monta a `key` quando ela não vem — o tradutor GO aceita os dois formatos.
      // remoteJid da v2 precisa ser JID: número puro vira '<dígitos>@s.whatsapp.net'.
      const editNumber = typeof body.number === 'string' ? body.number : undefined;
      const editJid = editNumber && !editNumber.includes('@') ? `${editNumber.replace(/\D/g, '')}@s.whatsapp.net` : editNumber;
      const editKey = body.key ?? (body.messageId ? { remoteJid: editJid, fromMe: true, id: body.messageId } : undefined);
      return await proxy(`/chat/updateMessage/${instance}`, 'PUT', { ...body, ...(editKey ? { key: editKey } : {}) });
    }

    // ─── 6. Groups ───
    if (action === 'create-group') return await proxy(`/group/create/${instance}`, 'POST', { subject: body.subject, description: body.description, participants: body.participants });
    if (action === 'list-groups') return await proxy(`/group/fetchAllGroups/${instance}?getParticipants=${body.getParticipants ?? 'false'}`, 'GET');
    if (action === 'group-info' || action === 'group-participants') {
      const groupJid = queryParamOrNull(body.groupJid, GROUP_JID_PATTERN);
      if (groupJid === null) return invalidQueryParam('groupJid', 'groupJid inválido — esperado JID de grupo (ex.: 120363000000000000@g.us).');
      return await proxy(`/group/${action === 'group-info' ? 'findGroupInfos' : 'participants'}/${instance}?groupJid=${groupJid}`, 'GET');
    }
    if (action === 'update-group-name') return await proxy(`/group/updateGroupSubject/${instance}`, 'PUT', { groupJid: body.groupJid, subject: body.subject });
    if (action === 'update-group-description') return await proxy(`/group/updateGroupDescription/${instance}`, 'PUT', { groupJid: body.groupJid, description: body.description });
    if (action === 'update-participants') return await proxy(`/group/updateParticipant/${instance}`, 'PUT', { groupJid: body.groupJid, action: body.action, participants: body.participants });
    if (action === 'update-group-setting') return await proxy(`/group/updateSetting/${instance}`, 'PUT', { groupJid: body.groupJid, action: body.action });
    if (action === 'group-invite-code') {
      const groupJid = queryParamOrNull(body.groupJid, GROUP_JID_PATTERN);
      if (groupJid === null) return invalidQueryParam('groupJid', 'groupJid inválido — esperado JID de grupo (ex.: 120363000000000000@g.us).');
      return await proxy(`/group/inviteCode/${instance}?groupJid=${groupJid}`, 'GET');
    }
    if (action === 'revoke-invite-code') return await proxy(`/group/revokeInviteCode/${instance}`, 'PUT', { groupJid: body.groupJid });
    // Restauradas (#2054). `inviteInfo`/`toggleEphemeral` são rotas da v2 sem
    // equivalente no GO → notSupported explícito. O código do convite vai
    // codificado na query (antes ia cru: `&`/`#` no código quebravam a URL).
    if (action === 'invite-info') {
      if (isGoFlavor) return goActionNotSupported('invite-info', corsHeaders);
      return await proxy(`/group/inviteInfo/${instance}?inviteCode=${encodeURIComponent(String(body.inviteCode ?? ''))}`, 'GET');
    }
    if (action === 'toggle-ephemeral') {
      if (isGoFlavor) return goActionNotSupported('toggle-ephemeral', corsHeaders);
      return await proxy(`/group/toggleEphemeral/${instance}`, 'POST', { groupJid: body.groupJid, expiration: body.expiration });
    }
    if (action === 'accept-invite') return await proxy(`/group/acceptInviteCode/${instance}`, 'POST', { inviteCode: body.inviteCode });
    if (action === 'leave-group') return await proxy(`/group/leaveGroup/${instance}`, 'DELETE', { groupJid: body.groupJid });
    if (action === 'update-group-picture') return await proxy(`/group/updateGroupPicture/${instance}`, 'PUT', { groupJid: body.groupJid, image: body.image });

    // ─── 7. Profile ───
    // Com number → /chat/fetchProfile (traduzido p/ GO /user/info); sem number, própria conta.
    if (action === 'fetch-profile') {
      if (body.number) return await proxy(`/chat/fetchProfile/${instance}`, 'POST', { number: body.number });
      return await proxy(`/profile/fetchProfile/${instance}`, 'GET');
    }
    if (action === 'update-profile-name') return await proxy(`/profile/updateProfileName/${instance}`, 'PUT', { name: body.name });
    if (action === 'update-profile-status') return await proxy(`/profile/updateProfileStatus/${instance}`, 'PUT', { status: body.status });
    if (action === 'update-profile-picture') return await proxy(`/profile/updateProfilePicture/${instance}`, 'PUT', { picture: body.picture });
    if (action === 'remove-profile-picture') return await proxy(`/profile/removeProfilePicture/${instance}`, 'DELETE');
    if (action === 'fetch-profile-picture') {
      const number = queryParamOrNull(body.number, WHATSAPP_NUMBER_OR_JID_PATTERN);
      if (number === null) return invalidQueryParam('number', 'number inválido — esperado número (só dígitos) ou JID do WhatsApp.');
      return await proxy(`/profile/fetchProfilePicture/${instance}?number=${number}`, 'GET');
    }
    if (action === 'fetch-business-profile') return await proxy(`/profile/fetchBusinessProfile/${instance}`, 'POST', { number: body.number });
    if (action === 'update-privacy') {
      // O GO exige os 7 campos no POST /user/privacy (parcial → 400). Faz GET
      // + merge para atualizar só o que veio, sem resetar o resto para 'all'.
      // R2-API-014: na dúvida ou na falha, NEGAR — leitura que falha (rede,
      // HTTP não-ok, corpo sem objeto `data`) ou snapshot sem algum campo
      // negam a atualização e NENHUMA escrita sai ao provedor. O antigo
      // fallback inventava 'all', o valor MAIS permissivo, e a atualização
      // parcial abria campos que o operador não alterou.
      // Convenção do proxy (_shared/evolution-api-proxy.ts): falha de provedor
      // sai como HTTP 200 com { error: true, status, message } — é esse o corpo
      // que useEvolutionApiCore lê para mostrar o toast; um status cru não-2xx
      // perderia a mensagem e o operador veria só "non-2xx status code".
      if (isGoFlavor) {
        // TRA-002 / #18: a leitura e a escrita da privacidade são da conexão
        // alvo — token DELA; sem token, nega antes de qualquer I/O.
        const instToken = await resolveInstanceToken(supabase, instance);
        if (!instToken) {
          return new Response(JSON.stringify({ error: true, message: `Credencial da instância '${instance}' não encontrada — recrie a conexão ou grave o token no Vault.` }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        const denyPrivacy = () => new Response(JSON.stringify({
          error: true,
          status: 502,
          message: 'Não foi possível confirmar a privacidade atual da instância; a atualização foi negada para não alterar outros campos.',
        }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        let current: Record<string, unknown>;
        try {
          const curRes = await fetch(`${evolutionApiUrl}/user/privacy`, {
            headers: { 'apikey': instToken },
            signal: AbortSignal.timeout(8000),
          });
          if (!curRes.ok) return denyPrivacy();
          const curJson = await curRes.json();
          if (!curJson?.data || typeof curJson.data !== 'object' || Array.isArray(curJson.data)) return denyPrivacy();
          current = curJson.data as Record<string, unknown>;
        } catch {
          return denyPrivacy();
        }
        const pick = (v2Val: unknown, goCurrent: unknown): string | null =>
          (typeof v2Val === 'string' && v2Val) ? v2Val : ((typeof goCurrent === 'string' && goCurrent) ? goCurrent : null);
        const merged = {
          readreceipts: pick(body.readreceipts, current.ReadReceipts),
          profile: pick(body.profile, current.Profile),
          status: pick(body.status, current.Status),
          online: pick(body.online, current.Online),
          last: pick(body.last, current.LastSeen),
          groupadd: pick(body.groupadd, current.GroupAdd),
          calladd: pick(body.calladd, current.CallAdd),
        };
        if (Object.values(merged).some((v) => v === null)) return denyPrivacy();
        return await proxy(`/profile/updatePrivacySettings/${instance}`, 'PUT', merged);
      }
      return await proxy(`/profile/updatePrivacySettings/${instance}`, 'PUT', { readreceipts: body.readreceipts, profile: body.profile, status: body.status, online: body.online, last: body.last, groupadd: body.groupadd });
    }

    // ─── 8. Labels ───
    if (action === 'find-labels') return await proxy(`/label/findLabels/${instance}`, 'GET');
    if (action === 'handle-label') return await proxy(`/label/handleLabel/${instance}`, 'POST', { number: body.number, labelId: body.labelId, action: body.action });

    if (action === 'update-block-status') return await proxy(`/chat/updateBlockStatus/${instance}`, 'POST', { number: body.number, status: body.status });
    // Restaurada (#2054): template aprovado do WhatsApp Business (só instâncias
    // Cloud API na v2). Categoria send: o gate valida o `number` como contato.
    if (action === 'send-template') {
      if (isGoFlavor) return goActionNotSupported('send-template', corsHeaders);
      // Evolution v2 (`templateMessageSchema`): campos no TOPO — number, name,
      // language, components e webhookUrl opcional. Aceita também o formato antigo
      // `{ template: { name, language, components } }` por compatibilidade.
      const tpl = (body.template && typeof body.template === 'object' ? body.template : {}) as Record<string, unknown>;
      const webhookUrl = body.webhookUrl ?? tpl.webhookUrl;
      return await proxy(`/message/sendTemplate/${instance}`, 'POST', {
        number: body.number,
        name: body.name ?? tpl.name,
        language: body.language ?? tpl.language,
        components: body.components ?? tpl.components ?? [],
        ...(webhookUrl ? { webhookUrl } : {}),
      });
    }
    // Restauradas (#2054, decisão do dono): templates da Meta (WhatsApp Business
    // Cloud API) e catálogo/coleções de um número business, e a oferta de chamada.
    // Rotas só da v2 (`/template/*`, `/business/*`, `/call/offer`) → notSupported no GO.
    if (action === 'create-template' || action === 'find-templates' || action === 'delete-template') {
      if (isGoFlavor) return goActionNotSupported(action, corsHeaders);
      if (action === 'find-templates') return await proxy(`/template/find/${instance}`, 'GET');
      // Só o template vai ao provedor: `action`/`instanceName`/`instance` são do roteador.
      const { action: _a, instanceName: _i, instance: _n, ...templateBody } = body as Record<string, unknown>;
      return await proxy(`/template/${action === 'create-template' ? 'create' : 'delete'}/${instance}`, action === 'create-template' ? 'POST' : 'DELETE', templateBody);
    }
    if (action === 'get-catalog' || action === 'get-collections') {
      if (isGoFlavor) return goActionNotSupported(action, corsHeaders);
      return await proxy(`/business/${action === 'get-catalog' ? 'getCatalog' : 'getCollections'}/${instance}`, 'POST', { number: body.number, limit: body.limit, cursor: body.cursor });
    }
    // Evolution v2: POST /call/offer/{instância} (OfferCallDto). `callDuration` já
    // chega validado pelo schema (inteiro de 1 a 15 s, padrão 5).
    if (action === 'offer-call') {
      if (isGoFlavor) return goActionNotSupported('offer-call', corsHeaders);
      return await proxy(`/call/offer/${instance}`, 'POST', { number: body.number, isVideo: body.isVideo === true, callDuration: body.callDuration ?? 5 });
    }
    if (action === 'send-ptv') {
      let videoSource = body.video || body.mediaUrl;
      if (typeof videoSource === 'string') {
        videoSource = await resolvePrivateBucketUrl(callerClient, videoSource, undefined, supabaseUrl);
      }
      return await proxy(`/message/sendPtv/${instance}`, 'POST', { number: body.number, video: videoSource, delay: body.delay });
    }
    if (action === 'send-chat-presence') return await proxy(`/chat/sendPresence/${instance}`, 'POST', { number: body.number, presence: body.presence, delay: body.delay ?? 1200 });

    return new Response(JSON.stringify({ error: 'Unknown action', action }), {
      status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error: unknown) {
    const log = new Logger('evolution-api');
    log.error('Unhandled error', { error: error instanceof Error ? error.message : 'Unknown error' });
    // Mensagem crua da exceção fica só no log do servidor: ao cliente vai o 500
    // padrão (sem detalhe interno, stack ou dado do provedor).
    return internalErrorResponse(error, req);
  }
}

if (import.meta.main) {
  serve((req) => handleEvolutionApi(req));
}
