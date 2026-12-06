import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError } from '@/lib/rlsError';

/**
 * Saúde da fila de sincronização com o CRM, medida pelo banco.
 *
 * A RPC `get_crm_sync_health` existe no banco oficial e NENHUMA tela a chamava: a fila
 * `crm_sync_outbox` só era visível por consulta manual. Reconhecimento de 06/12/2026 em
 * produção (somente leitura): 474 pendentes, 6 falhas, 1 em carta morta, 0 concluídos nas
 * últimas 24h e o item pronto mais antigo esperando 6.101.544s (~70 dias) — ou seja, a
 * fila está parada e ninguém no sistema tinha como perceber.
 *
 * A função é `SECURITY DEFINER` e recusa quem não é admin/supervisor (`42501`), por isso a
 * recusa tem de aparecer como recusa: zero pendente é um dado, não um erro escondido.
 *
 * Em 06/12/2026 a RPC passou a devolver `motor` (migration 20261204170000), que é a CAUSA da
 * fila parada: o job `crm-sync-outbox` roda a cada 2 min e grava `succeeded`, mas sai no
 * primeiro `IF` porque `crm_sync_outbox_cron_enabled()` é `false` — a flag `crm.integration`
 * está ligada e os dois segredos do cofre (`crm_sync_outbox_url`,
 * `crm_sync_outbox_cron_secret`) não existem. Sem isso a tela só sabia dizer "está parada".
 */
export interface CrmSyncHealth {
  /** Esperando a vez na fila. */
  pending: number;
  /** Em processamento neste instante. */
  processing: number;
  /** Falharam e serão retentadas. */
  failed: number;
  /** Desistiram depois das retentativas (carta morta). */
  deadLetter: number;
  /** Concluídas nas últimas 24h. */
  succeeded24h: number;
  /** Concluídas sem vínculo gravado em `crm_contact_links` — sucesso só na aparência. */
  succeededWithoutLink: number;
  /** Segundos de espera do item pronto mais antigo (`0` quando não há nenhum pronto). */
  oldestReadyAgeSeconds: number;
  /** Pendentes liberados que nunca foram tentados (`attempt_count = 0`) — dreno não passou. */
  neverAttempted: number;
  /** Por que a fila drena (ou não). */
  motor: CrmSyncMotor;
  /** Instante ISO em que o banco mediu. */
  generatedAt: string | null;
}

/** Estado do que precisa estar de pé para a fila drenar. Nenhum valor de segredo trafega. */
export interface CrmSyncMotor {
  /** `crm_sync_outbox_cron_enabled()`: `false` faz o cron sair sem fazer nada. */
  canDrain: boolean;
  /** Flag `crm.integration` em `feature_flags`. */
  flagEnabled: boolean;
  /** Existe segredo `crm_sync_outbox_url` no cofre (só a presença, nunca o valor). */
  hasUrlSecret: boolean;
  /** Existe segredo `crm_sync_outbox_cron_secret` no cofre (só a presença). */
  hasCronSecret: boolean;
  /** Job `crm-sync-outbox` do pg_cron está ativo. */
  cronJobActive: boolean;
  /** Última execução do job nas últimas 24h (ISO) ou `null`. */
  cronLastRunAt: string | null;
  /** Status dessa última execução (`succeeded`, `failed`, …) ou `null`. */
  cronLastStatus: string | null;
}

/** Linha crua da RPC: `jsonb` com contagens que podem chegar como número ou texto. */
interface CrmSyncHealthRaw {
  pending?: unknown;
  processing?: unknown;
  failed?: unknown;
  dead_letter?: unknown;
  succeeded_24h?: unknown;
  succeeded_without_link?: unknown;
  oldest_ready_age_seconds?: unknown;
  never_attempted?: unknown;
  motor?: unknown;
  generated_at?: unknown;
}

/** Bloco `motor` cru da RPC. */
interface CrmSyncMotorRaw {
  can_drain?: unknown;
  flag_enabled?: unknown;
  has_url_secret?: unknown;
  has_cron_secret?: unknown;
  cron_job_active?: unknown;
  cron_last_run_at?: unknown;
  cron_last_status?: unknown;
}

/** Contagem finita e não negativa; o que não é número vira 0 (a RPC sempre conta). */
function contagem(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** `true` só para o booleano verdadeiro: ausente ou lixo vira `false` (falha segura). */
function bandeira(valor: unknown): boolean {
  return valor === true;
}

/** Texto ISO ou `null`; qualquer outra coisa vira `null`. */
function instante(valor: unknown): string | null {
  return typeof valor === 'string' && valor.length > 0 ? valor : null;
}

/**
 * Motor da RPC. Versão de banco anterior à 20261204170000 não manda `motor`: nesse caso tudo
 * vira `false`/`null` e `motorDesconhecido` segura o diagnóstico (ver `diagnosticoCrmSync`).
 */
export function mapCrmSyncMotor(raw: unknown): CrmSyncMotor {
  const m = (raw ?? {}) as CrmSyncMotorRaw;
  return {
    canDrain: bandeira(m.can_drain),
    flagEnabled: bandeira(m.flag_enabled),
    hasUrlSecret: bandeira(m.has_url_secret),
    hasCronSecret: bandeira(m.has_cron_secret),
    cronJobActive: bandeira(m.cron_job_active),
    cronLastRunAt: instante(m.cron_last_run_at),
    cronLastStatus: typeof m.cron_last_status === 'string' && m.cron_last_status.length > 0
      ? m.cron_last_status
      : null,
  };
}

export function mapCrmSyncHealth(raw: unknown): CrmSyncHealth {
  const r = (raw ?? {}) as CrmSyncHealthRaw;
  return {
    pending: contagem(r.pending),
    processing: contagem(r.processing),
    failed: contagem(r.failed),
    deadLetter: contagem(r.dead_letter),
    succeeded24h: contagem(r.succeeded_24h),
    succeededWithoutLink: contagem(r.succeeded_without_link),
    oldestReadyAgeSeconds: contagem(r.oldest_ready_age_seconds),
    neverAttempted: contagem(r.never_attempted),
    motor: mapCrmSyncMotor(r.motor),
    generatedAt: typeof r.generated_at === 'string' ? r.generated_at : null,
  };
}

/** `true` quando a RPC não mandou o bloco `motor` (banco antes da 20261204170000). */
export function motorDesconhecido(raw: unknown): boolean {
  const r = (raw ?? {}) as CrmSyncHealthRaw;
  return r.motor === undefined || r.motor === null;
}

/** Severidade do diagnóstico: o que a tela precisa gritar primeiro. */
export type CrmSyncGravidade = 'parado' | 'desligado' | 'atencao' | 'ok';

export interface CrmSyncDiagnostico {
  gravidade: CrmSyncGravidade;
  /** Frase para quem não é dev: o que está acontecendo. */
  titulo: string;
  /** O que fazer a respeito, ou string vazia quando não há ação. */
  acao: string;
}

/**
 * Diagnóstico honesto a partir do motor e da fila. A ordem importa: credencial faltando é a
 * causa raiz e vem antes de qualquer leitura da fila, senão a tela repete o sintoma
 * ("parada há 70 dias") e esconde o motivo.
 */
export function diagnosticoCrmSync(saude: CrmSyncHealth): CrmSyncDiagnostico {
  const { motor } = saude;
  const faltando: string[] = [];
  if (!motor.hasUrlSecret) faltando.push('o endereço do CRM');
  if (!motor.hasCronSecret) faltando.push('a senha do envio automático');

  if (motor.flagEnabled && faltando.length > 0) {
    return {
      gravidade: 'parado',
      titulo: `A integração com o CRM está ligada, mas falta ${faltando.join(' e ')} no cofre: nada sai da fila.`,
      acao: 'Cadastre os dois segredos no cofre do Supabase ou desligue a integração — hoje ela aparece ligada e não envia nada.',
    };
  }

  if (!motor.flagEnabled) {
    return {
      gravidade: 'desligado',
      titulo: 'A integração com o CRM está desligada: a fila fica guardada e nada é enviado.',
      acao: saude.pending > 0 ? `${saude.pending} item(ns) esperando para quando ela for ligada.` : '',
    };
  }

  if (!motor.cronJobActive) {
    return {
      gravidade: 'parado',
      titulo: 'A tarefa automática que envia ao CRM está desativada no banco: a fila não anda.',
      acao: 'Reative o job crm-sync-outbox.',
    };
  }

  if (!motor.canDrain) {
    return {
      gravidade: 'parado',
      titulo: 'O envio automático ao CRM está bloqueado no servidor: a fila não anda.',
      acao: 'Confira a integração do CRM nas configurações do servidor.',
    };
  }

  if (crmSyncPrecisaDeAtencao(saude)) {
    return {
      gravidade: 'atencao',
      titulo: 'O envio está ligado, mas há item preso na fila.',
      acao: '',
    };
  }

  return { gravidade: 'ok', titulo: 'Fila em dia: nada falhando e nada esperando há mais de uma hora.', acao: '' };
}

/** `true` quando a fila exige ação: item travado, falha, carta morta ou sucesso sem vínculo. */
export function crmSyncPrecisaDeAtencao(saude: CrmSyncHealth): boolean {
  return (
    saude.failed > 0 ||
    saude.deadLetter > 0 ||
    saude.succeededWithoutLink > 0 ||
    saude.oldestReadyAgeSeconds >= 3600
  );
}

async function fetchCrmSyncHealth(): Promise<CrmSyncHealth> {
  const { data, error } = await supabase.rpc('get_crm_sync_health');
  // A recusa não pode virar "fila vazia": vira erro com o texto único de acesso negado.
  if (error) throw new Error(describeAccessError(error));
  return mapCrmSyncHealth(data);
}

export function useCrmSyncHealth() {
  const query = useQuery({
    queryKey: ['crm-sync-health'],
    queryFn: fetchCrmSyncHealth,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  return {
    saude: query.data ?? null,
    loading: query.isLoading,
    isError: query.isError,
    erro: query.error instanceof Error ? query.error.message : null,
    refetch: query.refetch,
    isRefetching: query.isRefetching,
  };
}
