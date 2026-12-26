import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';

/**
 * Catraca: toda Edge Function está em UM destes grupos — valida pelo envelope
 * 422, não recebe payload (ISENTAS) ou ainda deve a validação (PENDENTES).
 * Função nova sem validação reprova aqui. PENDENTES só pode diminuir.
 */
const RAIZ = join(process.cwd(), 'supabase/functions');
const VALIDA = /\b(parseOrReject|validationErrorResponse|rejectField|parseVersioned)\(/;

const SEM_CORPO = 'não lê o corpo da requisição';
const KIT_TAREFAS = 'contrato próprio entre sistemas em _shared/promo-tarefas';
const ISENTAS: Record<string, string> = {
  'ai-jobs-worker': SEM_CORPO,
  'ai-usage-outbox-drain': 'cron: o único campo é um limite opcional com padrão',
  'auto-close-conversations': SEM_CORPO,
  'batch-fetch-avatars': SEM_CORPO,
  'cleanup-rate-limit-logs': SEM_CORPO,
  'csat-dispatch': SEM_CORPO,
  'elevenlabs-agent-token': SEM_CORPO,
  'elevenlabs-scribe-token': SEM_CORPO,
  'eventos-despachante': KIT_TAREFAS,
  'eventos-inbox': KIT_TAREFAS,
  'get-mapbox-token': SEM_CORPO,
  'get-sip-password': SEM_CORPO,
  'gmail-cron-sync': SEM_CORPO,
  health: SEM_CORPO,
  metrics: SEM_CORPO,
  'migrate-media-storage': SEM_CORPO,
  'public-api': 'desativada: responde sempre 410',
  'searchbox-budget-alert': SEM_CORPO,
  status: SEM_CORPO,
  'talkx-data-jobs': SEM_CORPO,
  'talkx-scheduler': SEM_CORPO,
  'talkx-storage-purge': SEM_CORPO,
  'tarefas-api': KIT_TAREFAS,
  'tarefas-inbox': KIT_TAREFAS,
};

const PENDENTES = [
  'connection-health-check',
  'create-user',
  'evolution-sync',
  'external-db-proxy',
  'gmail-webhook',
  'integration-messages',
  'invite-user',
  'recover-corrupted-audios',
  'recover-message-media',
  'talkx-link',
  'talkx-send',
  'voice-agent',
  'voice-changer',
  'webhook-diagnostic',
  'webhook-replay',
];

function fontes(dir: string): string {
  return readdirSync(dir, { withFileTypes: true }).map((e) => {
    const caminho = join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' ? '' : fontes(caminho);
    return /\.ts$/.test(e.name) && !/\.test\.ts$/.test(e.name) ? readFileSync(caminho, 'utf8') : '';
  }).join('\n');
}

const funcoes = readdirSync(RAIZ).filter((n) => !n.startsWith('_') && existsSync(join(RAIZ, n, 'index.ts')));
const semValidacao = funcoes.filter((n) => !VALIDA.test(fontes(join(RAIZ, n)))).sort();

describe('cobertura de validação das Edge Functions', () => {
  it('toda função valida o payload, é isenta com motivo ou está pendente', () => {
    expect(semValidacao).toEqual([...Object.keys(ISENTAS), ...PENDENTES].sort());
  });

  it('isenta por não ler o corpo realmente não lê', () => {
    const leem = Object.entries(ISENTAS)
      .filter(([, motivo]) => motivo === SEM_CORPO)
      .map(([nome]) => nome)
      .filter((nome) => /\b(req|request)\.(json|text|formData|arrayBuffer)\(/.test(fontes(join(RAIZ, nome))));
    expect(leem).toEqual([]);
  });
});
