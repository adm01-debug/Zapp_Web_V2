/**
 * Transporte de erros das edges para Sentry / GlitchTip — itens sl031, sl037 e sl056
 * (docs/pendencias/sentry-front-edges-*.md), que registravam "0 @sentry" e
 * "erro do front vai para audit_logs" como lacuna de observabilidade.
 *
 * Por que NÃO é o SDK do Sentry: `@sentry/deno` puxaria dependência nova para 20+ edges
 * e o projeto ainda não tem DSN configurado. O protocolo de envelope do Sentry é HTTP
 * puro, então o transporte aqui usa só `fetch` nativo — zero dependência, zero
 * mudança no bundle, e o dia em que o DSN existir nada precisa ser reescrito.
 *
 * Contrato:
 *   - `SENTRY_DSN` ausente/inválida → `enviarEventoSentry` devolve `false` e não faz
 *     nenhuma requisição. Fail-closed: sem DSN não há para onde mandar.
 *   - A função NUNCA lança. Reportar erro não pode virar erro (mesma regra do
 *     `src/lib/errorReporter.ts`, que já é silent-fail).
 *   - Todo texto passa por `redactSegredos`/`redactDocumentosValue` antes de sair:
 *     o Sentry não é lugar para segredo nem para CPF/CNPJ.
 *   - `release` sai de `SENTRY_RELEASE` ou do `DENO_DEPLOYMENT_ID` (id imutável da
 *     versão publicada), para o evento casar com a versão que o produziu.
 */
import { redactDocumentosValue, redactSegredos } from './redact-pii.ts';

export type NivelSentry = 'fatal' | 'error' | 'warning' | 'info';

export interface EventoSentry {
  level: NivelSentry;
  /** Mensagem curta do erro (redigida antes de sair). */
  message: string;
  stack?: string;
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
  /** Correlation id da requisição — `observability.ts` já gera um por request. */
  requestId?: string;
}

export interface DsnSentry {
  /** `https://<host>/api/<projectId>/envelope` */
  envelopeUrl: string;
  chavePublica: string;
  /** O DSN normalizado, ecoado no cabeçalho do envelope (exigido pela Sentry). */
  dsn: string;
}

const TIMEOUT_MS = 3_000;
const MAX_MSG = 2_000;

/**
 * Breadcrumbs são um catálogo FECHADO de propósito: um nome livre viraria dado
 * arbitrário no Sentry (e lugar fácil para vazar conteúdo de mensagem de cliente).
 * Chave fora do catálogo é descartada, não enviada.
 */
export const BREADCRUMBS_CATALOGO = {
  edge_invoke: 'Início de invocação de uma edge',
  edge_reject: 'Requisição rejeitada por auth/validação',
  ai_call: 'Chamada a provedor de IA',
  ai_fallback: 'Fallback/degraded de provedor de IA',
  evolution_send: 'Envio pela Evolution API',
  evolution_webhook: 'Webhook recebido da Evolution',
  db_rpc: 'Chamada a RPC do Postgres',
} as const;

export type BreadcrumbChave = keyof typeof BREADCRUMBS_CATALOGO;

export interface BreadcrumbSentry {
  chave: BreadcrumbChave;
  /** Só escalares: nenhum corpo de mensagem entra em breadcrumb. */
  dados?: Record<string, string | number | boolean>;
}

/** `null` quando a chave não está no catálogo. */
export function criarBreadcrumb(
  chave: string,
  dados?: Record<string, string | number | boolean>,
): BreadcrumbSentry | null {
  if (!(chave in BREADCRUMBS_CATALOGO)) return null;
  return { chave: chave as BreadcrumbChave, dados };
}

/**
 * DSN no formato canônico `https://<chave>@<host>/<projectId>`.
 * Qualquer variação (sem chave, sem projectId, protocolo não-https) → `null`.
 */
export function parseDsn(dsn: string | null | undefined): DsnSentry | null {
  if (!dsn) return null;
  const bruto = dsn.trim();
  if (!bruto.startsWith('https://')) return null;
  const m = /^https:\/\/([^@\/\s]+)@([^\/\s]+)\/(\d+)$/.exec(bruto);
  if (!m) return null;
  const [, chavePublica, host, projectId] = m;
  return {
    envelopeUrl: `https://${host}/api/${projectId}/envelope`,
    chavePublica,
    dsn: bruto,
  };
}

/** Versão que produziu o evento: `SENTRY_RELEASE` > `DENO_DEPLOYMENT_ID` > `unknown`. */
export function releaseTag(env: Record<string, string | undefined>): string {
  const explicito = env['SENTRY_RELEASE'];
  if (explicito && explicito.trim() !== '') return explicito.trim();
  const deploy = env['DENO_DEPLOYMENT_ID'];
  if (deploy && deploy.trim() !== '') return deploy.trim();
  return 'unknown';
}

function eventId(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

// ─── Transporte ───────────────────────────────────────────────────────────────

export interface DepsEnvioSentry {
  /** Injetado no teste: evita rede e env do processo. */
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
}

/**
 * Envia UM evento. Devolve `true` só quando o endpoint aceitou (2xx).
 * Nunca lança: DSN ausente, DNS quebrado, timeout e 5xx do Sentry são `false`.
 */
export async function enviarEventoSentry(
  evento: EventoSentry,
  deps: DepsEnvioSentry = {},
): Promise<boolean> {
  const env = deps.env ?? (globalThis as { Deno?: { env: { toObject(): Record<string, string> } } }).Deno?.env.toObject() ?? {};
  const dsn = parseDsn(env['SENTRY_DSN']);
  if (!dsn) return false;

  const fetchImpl = deps.fetchImpl ?? fetch;
  const mensagem = redactSegredos(String(evento.message ?? '')).slice(0, MAX_MSG);
  if (mensagem === '') return false;

  const stack = evento.stack ? redactSegredos(evento.stack).slice(0, MAX_MSG) : undefined;
  const tags = redactDocumentosValue(evento.tags ?? {}) as Record<string, string>;
  const extra = redactDocumentosValue(evento.extra ?? {}) as Record<string, unknown>;

  const payload = {
    event_id: eventId(),
    timestamp: new Date().toISOString(),
    platform: 'javascript',
    level: evento.level,
    release: releaseTag(env),
    environment: env['SENTRY_ENVIRONMENT'] ?? env['DENO_ENV'] ?? 'production',
    message: { formatted: mensagem },
    tags: { ...tags, ...(evento.requestId ? { request_id: evento.requestId } : {}) },
    extra,
    ...(stack ? { exception: { values: [{ type: 'Error', value: mensagem, stacktrace: { frames: [] } }] } } : {}),
  };

  const cabecalho = JSON.stringify({
    event_id: payload.event_id,
    dsn: dsn.dsn,
    sent_at: payload.timestamp,
  });
  const item = JSON.stringify({ type: 'event', content_type: 'application/json' });
  const corpo = `${cabecalho}\n${item}\n${JSON.stringify(payload)}\n`;

  try {
    const res = await fetchImpl(dsn.envelopeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': [
          'Sentry sentry_version=7',
          `sentry_client=zapp-edge/1.0`,
          `sentry_key=${dsn.chavePublica}`,
        ].join(', '),
      },
      body: corpo,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return res.ok;
  } catch {
    return false;
  }
}