/**
 * Talk X Data Jobs — executor dos jobs de DADOS do módulo (X038).
 *
 * Defeito que esta função fecha (conferido no banco de produção em 2026-12-04):
 *   `talkx_data_jobs` tinha `sync_contact_attributes` (360 min, `enabled = true`) com
 *   `last_started_at`/`last_finished_at` NULOS — o job estava registrado, habilitado e
 *   nunca executou, porque não existia quem o executasse. As colunas de CRM da projeção
 *   `talkx_contact_attributes` (relationship_stage, relationship_score, crm_sentiment,
 *   lead_source) ficavam NULL e o filtro "estágio" do Talk X devolvia zero. O painel
 *   "Jobs de dados" (`TalkXDataJobsCard`) mostrava "nunca executou" corretamente.
 *
 * O que faz: varre em LOTES os contatos vinculados ao CRM (`crm_contact_links`), lê do
 * CRM externo os atributos comerciais e grava na projeção pela MESMA RPC que a action
 * `attributesBatch` da `crm-integration` usa (`talkx_apply_contact_attributes_batch`),
 * que faz merge por campo (ausente não sobrescreve) e ignora vínculo quebrado sem
 * abortar o lote. Respeita `enabled` e `interval_minutes` da linha do job: chamado com
 * frequência maior que o intervalo, devolve `skipped: 'not_due'` sem tocar o banco.
 *
 * Contrato de falha: cada lote é independente (try/catch por lote). Erro de infra não
 * deixa o job "em execução" para sempre — `last_finished_at` é gravado no fim, com o
 * resumo. Nunca lança: falha vira 200 com `{ processed, updated, batches, failed }`,
 * porque quem chama é o cron e um 5xx só repetiria a mesma varredura.
 *
 * Autorização (mesmo padrão do talkx-storage-purge): `x-cron-secret` conferido em tempo
 * constante contra `get_talkx_cron_secret()` (leitura do Vault que falha nunca autoriza —
 * fail-closed) OU `Authorization: Bearer <service key>`. Senão → 401.
 *
 * `handleTalkxDataJobs` é exportado e o `Deno.serve` só sobe quando este módulo é o
 * entrypoint, para os testes importarem o handler sem rede, sem banco e sem env.
 */
import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { getCorsHeaders, handleCors } from "../_shared/validation.ts";
import { timingSafeStringEqual } from "../_shared/cron-secret-auth.ts";

/** Contatos por lote (mesmo teto da action `attributesBatch` da crm-integration). */
export const SYNC_BATCH_SIZE = 100;
/** Tetos de segurança de uma invocação: varredura enorme para no prazo do cron. */
export const MAX_BATCHES = 200;
/** Nome do job em `public.talkx_data_jobs`. */
export const SYNC_JOB = "sync_contact_attributes";
const CRON_SECRET_RPC = "get_talkx_cron_secret";

/** Seam de teste: tudo que o handler precisa do mundo externo pode ser injetado. */
export interface TalkxDataJobsInjected {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase?: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  external?: any;
  credential?: string;
  env?: (key: string) => string | undefined;
  now?: () => Date;
  batchSize?: number;
  maxBatches?: number;
}

interface LinkRow {
  zapp_contact_id: string;
  external_contact_id: string;
  /** Cursor da paginação. `crm_contact_links` não tem `created_at`; a data do vínculo é `linked_at`. */
  linked_at: string;
}

export interface SyncSummary {
  job: string;
  processed: number;
  updated: number;
  batches: number;
  failed: number;
  skipped?: 'disabled' | 'not_due';
  /** `null` quando o job rodou inteiro; senão o código do primeiro erro de lote. */
  error?: string | null;
}

/** Traduz o sentimento do CRM externo para o vocabulário da projeção. */
export function sentimentForExternalCrm(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const v = raw.trim().toLowerCase();
  if (['positivo', 'positive', 'promotor', 'happy'].includes(v)) return 'positivo';
  if (['negativo', 'negative', 'detrator', 'unhappy'].includes(v)) return 'negativo';
  if (['neutro', 'neutral', 'passivo'].includes(v)) return 'neutro';
  return v === '' ? null : v;
}

function nonEmptyText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const v = raw.trim();
  return v === '' ? null : v;
}

/**
 * Monta as linhas da projeção a partir dos vínculos e dos registros do CRM externo.
 * Extraída para o teste cobrir o merge sem rede.
 */
export function buildAttributeRows(
  links: { zapp_contact_id?: string | null; external_contact_id?: string | null }[],
  externalRows: Record<string, unknown>[],
): Record<string, unknown>[] {
  const byExternal = new Map<string, Record<string, unknown>>();
  for (const row of externalRows) byExternal.set(String(row.id), row);
  return links.flatMap((link) => {
    const origem = byExternal.get(String(link.external_contact_id));
    if (!origem || !link.zapp_contact_id) return [];
    return [{
      contact_id: link.zapp_contact_id,
      relationship_stage: nonEmptyText(origem.relationship_stage),
      relationship_score: typeof origem.relationship_score === 'number' ? origem.relationship_score : null,
      crm_sentiment: sentimentForExternalCrm(origem.sentiment),
      lead_source: nonEmptyText(origem.source),
      city: nonEmptyText(origem.city),
      state: nonEmptyText(origem.state),
    }];
  });
}

/** `true` quando já passou do intervalo configurado; job nunca executado sempre roda. */
export function isJobDue(
  intervalMinutes: number,
  lastFinishedAt: string | null,
  now: Date,
): boolean {
  if (!lastFinishedAt) return true;
  const finished = new Date(lastFinishedAt).getTime();
  if (!Number.isFinite(finished)) return true;
  const ciclo = Math.max(Number(intervalMinutes) || 0, 1) * 60_000;
  return now.getTime() - finished >= ciclo;
}

function jsonResponse(body: unknown, status: number, req: Request): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
  });
}

async function resolveServiceKey(inj: TalkxDataJobsInjected, req: Request): Promise<string> {
  if (inj.credential !== undefined) return inj.credential;
  const env = inj.env ?? ((key: string) => Deno.env.get(key));
  const bearer = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  return env('SUPABASE_SERVICE_ROLE_KEY')
    || env('SUPABASE_SECRET_KEY')
    || env('SB_SECRET_KEY')
    || bearer;
}

export async function handleTalkxDataJobs(
  req: Request,
  inj: TalkxDataJobsInjected = {},
): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405, req);

  const env = inj.env ?? ((key: string) => Deno.env.get(key));
  const credential = await resolveServiceKey(inj, req);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db: any = inj.supabase ?? createClient(
    env('SUPABASE_URL') ?? '',
    credential,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  // Autorização: service key OU x-cron-secret do Vault (fail-closed).
  const bearer = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  let authorized = credential !== '' && timingSafeStringEqual(bearer, credential);
  if (!authorized) {
    const provided = req.headers.get('x-cron-secret');
    if (provided) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const reader: any = db;
      const { data } = await reader.rpc(CRON_SECRET_RPC);
      authorized = typeof data === 'string' && data !== '' && timingSafeStringEqual(provided, data);
    }
  }
  if (!authorized) return jsonResponse({ error: 'Unauthorized' }, 401, req);

  const now = (inj.now ?? (() => new Date()))();
  const batchSize = Math.max(1, inj.batchSize ?? SYNC_BATCH_SIZE);
  const maxBatches = Math.max(1, inj.maxBatches ?? MAX_BATCHES);

  // 1) Linha do job: respeita enabled/interval_minutes. Sem linha, roda (fail-open para
  //    não deixar a projeção vazia) mas registra o job ao final.
  const { data: jobRow } = await db.from('talkx_data_jobs').select('job,interval_minutes,enabled,last_finished_at')
    .eq('job', SYNC_JOB).maybeSingle();

  if (jobRow && jobRow.enabled === false) {
    return jsonResponse({ data: { job: SYNC_JOB, processed: 0, updated: 0, batches: 0, failed: 0, skipped: 'disabled' } }, 200, req);
  }
  if (jobRow && !isJobDue(jobRow.interval_minutes, jobRow.last_finished_at ?? null, now)) {
    return jsonResponse({ data: { job: SYNC_JOB, processed: 0, updated: 0, batches: 0, failed: 0, skipped: 'not_due' } }, 200, req);
  }

  // 2) Marca o início ANTES de varrer: o painel mostra "em execução" enquanto roda.
  await db.from('talkx_data_jobs').upsert({
    job: SYNC_JOB,
    last_started_at: now.toISOString(),
  }, { onConflict: 'job' });

  // 3) CRM externo (opcional: sem configuração, a varredura só não grava atributos).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let external: any = inj.external;
  if (!external) {
    const externalUrl = env('EXTERNAL_SUPABASE_URL');
    const externalKey = env('EXTERNAL_SUPABASE_SERVICE_ROLE_KEY');
    if (externalUrl && externalKey) {
      external = createClient(externalUrl, externalKey, { auth: { persistSession: false } });
    }
  }

  const summary: SyncSummary = { job: SYNC_JOB, processed: 0, updated: 0, batches: 0, failed: 0, error: null };
  // Cursor composto (linked_at, zapp_contact_id): o `linkBatch` do CRM grava até 100 vínculos na mesma
  // transação, todos com o mesmo `linked_at` (now()). Só por data o empate seria perdido; `zapp_contact_id`
  // é UNIQUE e desempata de forma determinística.
  let cursor: { at: string; id: string } | null = null;

  for (let batch = 0; batch < maxBatches; batch++) {
    // `crm_contact_links` não tem `created_at` — a data do vínculo é `linked_at`.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let base: any = db.from('crm_contact_links')
      .select('zapp_contact_id,external_contact_id,linked_at')
      .order('linked_at', { ascending: true })
      .order('zapp_contact_id', { ascending: true })
      .not('zapp_contact_id', 'is', null)
      .not('external_contact_id', 'is', null);
    // Keyset: (linked_at > c) OU (linked_at = c E zapp_contact_id > id). Entra ANTES do `limit`, que fecha a promise.
    if (cursor !== null) {
      base = base.or(`linked_at.gt."${cursor.at}",and(linked_at.eq."${cursor.at}",zapp_contact_id.gt.${cursor.id})`);
    }
    const { data: links, error: linksError } = await base.limit(batchSize);
    if (linksError) {
      summary.error = `CRM_ATTR_LINKS:${linksError.code ?? 'unknown'}`;
      break;
    }
    const fresh = (links ?? []) as LinkRow[];
    if (fresh.length === 0) break;

    try {
      if (!external) {
        // Sem CRM configurado nada e gravado: contar o lote como sucesso faria o job
        // registrar "em dia" e a projecao continuar vazia sem ninguem saber.
        throw new Error('CRM_ATTR_NO_EXTERNAL:external crm not configured');
      }
      if (external) {
        const externalIds = [...new Set(fresh.map((row: LinkRow) => row.external_contact_id))];
        const { data: origem, error: origemError } = await external.from('contacts')
          .select('id,relationship_stage,relationship_score,sentiment,source,city,state')
          .in('id', externalIds);
        if (origemError) throw new Error(`CRM_ATTR_READ:${origemError.code ?? 'unknown'}`);
        const rows = buildAttributeRows(fresh, (origem ?? []) as Record<string, unknown>[]);
        if (rows.length > 0) {
          const { data: updated, error: writeError } = await db.rpc('talkx_apply_contact_attributes_batch', { p_rows: rows });
          if (writeError) throw new Error(`CRM_ATTR_WRITE:${writeError.code ?? 'unknown'}`);
          summary.updated += Number(updated ?? 0);
        }
      }
    } catch (error) {
      summary.failed += 1;
      summary.error = summary.error ?? (error instanceof Error ? error.message.split(':')[0] : 'CRM_ATTR_UNKNOWN');
    }

    summary.processed += fresh.length;
    summary.batches += 1;
    const last = fresh[fresh.length - 1];
    cursor = { at: last.linked_at, id: last.zapp_contact_id };
    if (fresh.length < batchSize) break;
  }

  // 4) Fim: grava o término mesmo com falha parcial, senão o job fica "em execução".
  await db.from('talkx_data_jobs').upsert({
    job: SYNC_JOB,
    last_finished_at: new Date().toISOString(),
  }, { onConflict: 'job' });

  return jsonResponse({ data: summary }, 200, req);
}

if (import.meta.main) Deno.serve((req) => handleTalkxDataJobs(req));