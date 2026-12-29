// Transporte de erros do front para Sentry / GlitchTip — itens sl031, sl037 e sl056
// (docs/pendencias/sentry-front-edges-*.md), que mediam "0 @sentry" e apontavam
// `SentryIntegrationView.tsx:33` ("não existe integração real") como a lacuna.
//
// Por que não o SDK: `@sentry/react` é dependência nova de ~30 KB no bundle de um
// projeto que ainda não tem DSN. O protocolo de envelope é HTTP puro, então aqui é
// só `fetch` nativo. No dia em que `VITE_SENTRY_DSN` existir, o envio liga sem
// reescrever nada — e o `errorReporter` continua sendo a fonte de verdade
// (`audit_logs` via RPC `log_audit_event`), este módulo é o espelho externo.
//
// Contrato:
//   - `VITE_SENTRY_DSN` ausente/inválida → no-op (`false`), nenhuma requisição.
//   - Nunca lança e nunca bloqueia quem chamou: é `void`-and-forget.
//   - Texto sai redigido por `redactPII`/`redactPIIValue` antes de qualquer envio.
//   - DSN em `VITE_*` vai para o bundle e é PÚBLICO por definição: a chave do Sentry
//     é publicável (é write-only, sem read scope). Segredo de servidor não entra aqui.

import { redactPII, redactPIIValue } from '@/lib/redactPII';
import { limparEvento } from '@/lib/sentryMascara';

declare const __ZAPP_BUILD_ID__: string | undefined;
const BUILD_ID = typeof __ZAPP_BUILD_ID__ === 'string' ? __ZAPP_BUILD_ID__ : 'unknown';

const TIMEOUT_MS = 3_000;
const MAX_MSG = 2_000;

export type NivelSentry = 'fatal' | 'error' | 'warning' | 'info';

export interface EventoSentry {
  level: NivelSentry;
  message: string;
  stack?: string;
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
}

export interface DsnSentry {
  envelopeUrl: string;
  chavePublica: string;
  dsn: string;
}

/** DSN canônico `https://<chave>@<host>/<projectId>`; qualquer variação → `null`. */
export function parseDsn(dsn: string | null | undefined): DsnSentry | null {
  if (!dsn) return null;
  const bruto = dsn.trim();
  if (!bruto.startsWith('https://')) return null;
  const m = /^https:\/\/([^@/\s]+)@([^/\s]+)\/(\d+)$/.exec(bruto);
  if (!m) return null;
  const [, chavePublica, host, projectId] = m;
  return { envelopeUrl: `https://${host}/api/${projectId}/envelope`, chavePublica, dsn: bruto };
}

export interface DepsEnvioSentry {
  /** Injetado no teste: evita rede e leitura de env. */
  fetchImpl?: typeof fetch;
  dsn?: string | null;
}

function dsnConfigurada(): string | null {
  const v = (import.meta.env as Record<string, unknown>)['VITE_SENTRY_DSN'];
  return typeof v === 'string' ? v : null;
}

// Só linhas de pilha com endereço: a primeira linha é a mensagem, que pode ter dado de pessoa.
const LINHA_DE_PILHA = /^\s*(?:at\s+)?(.*?)(?:\s+\(|@)?((?:https?|file|blob):[^\s()]+):(\d+):(\d+)\)?\s*$/;

/** Quadros da pilha, do mais antigo ao mais novo (ordem que o Sentry espera). */
function quadrosDaPilha(pilha: string) {
  return pilha
    .split('\n')
    .flatMap((linha) => {
      const m = LINHA_DE_PILHA.exec(linha);
      if (!m) return [];
      const [, funcao, endereco, linhaNum, coluna] = m;
      return [{
        function: funcao || '?',
        filename: endereco.replace(/[?#].*$/, ''),
        lineno: Number(linhaNum),
        colno: Number(coluna),
      }];
    })
    .reverse();
}

function eventId(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

/**
 * Envia UM evento. `true` só quando o endpoint respondeu 2xx.
 * Nunca lança: DSN ausente, rede caída, timeout e 5xx do Sentry são `false`.
 */
export async function enviarEventoSentry(
  evento: EventoSentry,
  deps: DepsEnvioSentry = {},
): Promise<boolean> {
  const dsn = parseDsn(deps.dsn !== undefined ? deps.dsn : dsnConfigurada());
  if (!dsn) return false;

  const fetchImpl = deps.fetchImpl ?? fetch;
  const mensagem = redactPII(String(evento.message ?? '')).slice(0, MAX_MSG);
  if (mensagem === '') return false;

  const quadros = evento.stack ? quadrosDaPilha(evento.stack) : [];
  const tags = redactPIIValue(evento.tags ?? {}) as Record<string, string>;
  const extra = redactPIIValue(evento.extra ?? {}) as Record<string, unknown>;

  const payload = {
    event_id: eventId(),
    timestamp: new Date().toISOString(),
    platform: 'javascript',
    level: evento.level,
    release: BUILD_ID,
    environment: import.meta.env.PROD ? 'production' : 'development',
    message: { formatted: mensagem },
    tags,
    extra,
    ...(evento.stack
      ? { exception: { values: [{ type: 'Error', value: mensagem, stacktrace: { frames: quadros } }] } }
      : {}),
  };

  const cabecalho = JSON.stringify({ event_id: payload.event_id, dsn: dsn.dsn, sent_at: payload.timestamp });
  const item = JSON.stringify({ type: 'event', content_type: 'application/json' });
  // GUARD: nenhuma informação de pessoa sai do sistema; todo envio passa por `limparEvento`.
  const corpo = `${cabecalho}\n${item}\n${JSON.stringify(limparEvento(payload))}\n`;

  try {
    const res = await fetchImpl(dsn.envelopeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': ['Sentry sentry_version=7', 'sentry_client=zapp-web/1.0', `sentry_key=${dsn.chavePublica}`].join(', '),
      },
      body: corpo,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return res.ok;
  } catch {
    return false;
  }
}