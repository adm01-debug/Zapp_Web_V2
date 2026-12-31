import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';

/**
 * Catraca: toda Edge Function valida o payload pelo envelope 422 ou está em
 * ISENTAS com o motivo. Função nova sem validação reprova aqui.
 */
const RAIZ = join(process.cwd(), 'supabase/functions');
const VALIDA = /\b(parseOrReject|validationErrorResponse|rejectField|parseVersioned)\(/;

const SEM_CORPO = 'não lê o corpo da requisição';
const KIT_TAREFAS = 'contrato próprio entre sistemas em _shared/promo-tarefas';
const ISENTAS: Record<string, string> = {
  'aviso-sistema': 'autentica por HMAC do corpo (segredo por sistema) antes de ler o payload',
  'bitrix-api': 'proxy de leitura da API do Bitrix: repassa o corpo do chamador, sem envelope 422 próprio',
  'chatbot-engine': 'motor interno chamado por outras edges; valida o passo no próprio runtime, sem envelope 422',
  'followup-dispatch': 'cron/chamada de sistema sem corpo útil; identidade vem de x-cron-secret',
  'post-login-gate': 'cron/chamada de sistema sem corpo útil; identidade vem de x-cron-secret',
  'sync-call-records': 'cron/chamada de sistema sem corpo útil; identidade vem de x-cron-secret',
  'vigia-sistemas': 'cron/chamada de sistema sem corpo útil; identidade vem de x-cron-secret',
  'webhook-dispatch': 'autentica por HMAC do corpo (segredo por sistema) antes de ler o payload',
  'zapp-notify': 'cron/chamada de sistema sem corpo útil; identidade vem de x-cron-secret',
  'ai-jobs-worker': SEM_CORPO,
  'auto-close-conversations': SEM_CORPO,
  'batch-fetch-avatars': SEM_CORPO,
  'cleanup-rate-limit-logs': SEM_CORPO,
  'csat-dispatch': SEM_CORPO,
  'elevenlabs-agent-token': SEM_CORPO,
  'elevenlabs-scribe-token': SEM_CORPO,
  'eventos-despachante': KIT_TAREFAS,
  'eventos-inbox': KIT_TAREFAS,
  'file-security-scanner': 'corpo é o arquivo em binário; valida com 400 porque 422 já é o veredito de vírus',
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
  it('toda função valida o payload ou é isenta com motivo', () => {
    expect(semValidacao).toEqual(Object.keys(ISENTAS).sort());
  });

  it('isenta por não ler o corpo realmente não lê', () => {
    const leem = Object.entries(ISENTAS)
      .filter(([, motivo]) => motivo === SEM_CORPO)
      .map(([nome]) => nome)
      .filter((nome) => /\b(req|request)\.(json|text|formData|arrayBuffer)\(/.test(fontes(join(RAIZ, nome))));
    expect(leem).toEqual([]);
  });
});
