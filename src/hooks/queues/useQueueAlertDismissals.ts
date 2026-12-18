import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';
import type { QueueAlert } from '@/hooks/business/useQueueGoals';

/**
 * FILA-PER: a dispensa do alerta de fila vira registro no banco.
 *
 * Antes a dispensa morava em `useState<Set<string>>` dentro de `QueuesView`: recarregar a tela
 * devolvia o alerta e não existia histórico de quem dispensou, quando, nem qual valor foi medido.
 * A tabela `public.queue_alert_dismissals` é append-only — cada dispensa e cada reexibição é uma
 * linha —, então o histórico inteiro do alerta fica guardado.
 */
export type QueueAlertKind = 'dismiss' | 'restore';

/** Registro mais recente de uma fila/tipo para o usuário logado. */
export interface QueueAlertDismissalState {
  kind: QueueAlertKind;
  severity: QueueAlert['severity'];
  createdAt: string;
}

export interface QueueAlertDismissalRow {
  id: string;
  queue_id: string;
  alert_type: QueueAlert['type'];
  kind: QueueAlertKind;
  severity: QueueAlert['severity'];
  metric_value: number | null;
  created_at: string;
}

const PESO_SEVERIDADE: Record<QueueAlert['severity'], number> = { warning: 1, critical: 2 };

/** Chave estável do alerta — mesma usada em `QueueAlertsDisplay` como `key`. */
export function chaveDoAlerta(queueId: string, alertType: QueueAlert['type']): string {
  return `${queueId}-${alertType}`;
}

/**
 * O alerta escondido só continua escondido enquanto o porte atual não passar o porte dispensado:
 * um alerta que era "atenção" e virou "crítico" reaparece sozinho. `restore` sempre mostra.
 */
export function alertaDispensado(
  registro: QueueAlertDismissalState | undefined,
  severityAtual: QueueAlert['severity'],
): boolean {
  if (!registro) return false;
  if (registro.kind === 'restore') return false;
  return PESO_SEVERIDADE[severityAtual] <= PESO_SEVERIDADE[registro.severity];
}

export function useQueueAlertDismissals() {
  const [registros, setRegistros] = useState<QueueAlertDismissalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      // RLS já limita ao usuário logado; o `order desc` garante que o primeiro de cada chave seja
      // o registro mais recente.
      const { data, error } = await supabase
        .from('queue_alert_dismissals')
        .select('id, queue_id, alert_type, kind, severity, metric_value, created_at')
        .order('created_at', { ascending: false })
        .limit(500);

      if (error) {
        log.error('Error fetching queue alert dismissals:', error);
        setErro(error.message);
        setRegistros([]);
      } else {
        setErro(null);
        setRegistros((data ?? []) as QueueAlertDismissalRow[]);
      }
    } catch (e) {
      // Tabela ainda não existe no ambiente (migration não aplicada) ou cliente indisponível:
      // a tela de filas não pode quebrar por causa da dispensa, então segue sem histórico.
      log.error('Error fetching queue alert dismissals:', e);
      setErro(e instanceof Error ? e.message : 'Falha ao carregar as dispensas');
      setRegistros([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount padrão do repo (mesmo de useQueueGoals/useInboxWaitSummary), sem estado derivado de props para sincronizar.
    void carregar();
  }, [carregar]);

  /** Primeiro registro de cada chave = o mais recente (a lista vem ordenada desc). */
  const maisRecente = useMemo(() => {
    const mapa = new Map<string, QueueAlertDismissalState>();
    registros.forEach((r) => {
      const chave = chaveDoAlerta(r.queue_id, r.alert_type);
      if (!mapa.has(chave)) {
        mapa.set(chave, { kind: r.kind, severity: r.severity, createdAt: r.created_at });
      }
    });
    return mapa;
  }, [registros]);

  const registrar = useCallback(
    async (alert: QueueAlert, kind: QueueAlertKind) => {
      try {
        const { data: sessao } = await supabase.auth.getUser();
        const profileId = sessao?.user?.id;
        if (!profileId) {
          setErro('Sessão expirada: entre novamente para registrar a dispensa.');
          return false;
        }

        const resposta = await supabase.from('queue_alert_dismissals').insert({
          queue_id: alert.queueId,
          alert_type: alert.type,
          kind,
          severity: alert.severity,
          metric_value: alert.currentValue,
          threshold_value: alert.threshold,
          profile_id: profileId,
        });

        if (resposta?.error) {
          log.error('Error saving queue alert dismissal:', resposta.error);
          setErro(resposta.error.message);
          return false;
        }
      } catch (e) {
        log.error('Error saving queue alert dismissal:', e);
        setErro(e instanceof Error ? e.message : 'Falha ao registrar a dispensa');
        return false;
      }
      await carregar();
      return true;
    },
    [carregar],
  );

  const dismiss = useCallback((alert: QueueAlert) => registrar(alert, 'dismiss'), [registrar]);
  const restore = useCallback((alert: QueueAlert) => registrar(alert, 'restore'), [registrar]);

  return { maisRecente, loading, erro, dismiss, restore, recarregar: carregar };
}
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';
import { describeAccessError } from '@/lib/rlsError';
import type { QueueAlert } from '@/hooks/business/useQueueGoals';

/**
 * Dispensa de alerta de fila que SOBREVIVE ao recarregar (FILA-PER).
 *
 * A tela de Filas guardava a dispensa em `useState<Set<string>>`: bastava recarregar para o
 * alerta voltar, e não havia histórico de quem dispensou o quê. A tabela
 * `public.queue_alert_dismissals` existe em produção e nenhuma tela a usava.
 *
 * A tabela é append-only: cada linha é um evento (`kind` = `dismiss` ou `restore`) e vale o
 * evento MAIS RECENTE de cada par (fila, tipo de alerta). Regra de negócio: dispensar um alerta
 * de "Atenção" NÃO cobre o mesmo alerta quando ele vira "Crítico" — se a situação piora de
 * faixa, o alerta reaparece sozinho.
 */

/** Tipo de alerta aceito pelo CHECK de `queue_alert_dismissals.alert_type`. */

export type QueueAlertType = QueueAlert['type'];

export type QueueAlertSeverity = QueueAlert['severity'];

/** Último evento conhecido de um par (fila, tipo). */
export interface EstadoDaDispensa {
  queueId: string;
  alertType: QueueAlertType;
  kind: 'dismiss' | 'restore';
  severity: QueueAlertSeverity;
}

/** Linha crua da tabela (a tabela ainda não está no `types.ts` gerado). */
interface LinhaDeDispensa {
  queue_id: string | null;
  alert_type: string | null;
  kind: string | null;
  severity: string | null;
  created_at: string | null;
}

interface RespostaCrua { data: Record<string, unknown>[] | null; error: { message: string; code?: string } | null }
interface ConsultaCrua extends PromiseLike<RespostaCrua> {
  select(colunas: string): ConsultaCrua;
  order(coluna: string, opcoes?: { ascending?: boolean }): ConsultaCrua;
  insert(valores: Record<string, unknown>[]): PromiseLike<{ error: { message: string; code?: string } | null }>;
}
/** Uma porta só para `queue_alert_dismissals`, ainda ausente do tipo gerado. */
const bancoDasDispensas = supabase as unknown as { from(tabela: string): ConsultaCrua };

export function chaveDaDispensa(queueId: string, alertType: QueueAlertType): string {
  return `${queueId}-${alertType}`;
}

const TIPOS_VALIDOS: readonly string[] = ['waiting_contacts', 'wait_time', 'messages_pending', 'assignment_rate'];

/**
 * Reduz o histórico ao último evento de cada par. As linhas chegam da mais nova para a mais
 * velha (`created_at desc`), então a PRIMEIRA ocorrência de cada chave é a que vale.
 */
export function mapDismissalRows(rows: LinhaDeDispensa[] | null): Record<string, EstadoDaDispensa> {
  const porChave: Record<string, EstadoDaDispensa> = {};
  for (const row of rows ?? []) {
    const queueId = row.queue_id;
    const alertType = row.alert_type;
    if (!queueId || !alertType || !TIPOS_VALIDOS.includes(alertType)) continue;
    const chave = chaveDaDispensa(queueId, alertType as QueueAlertType);
    if (porChave[chave]) continue;
    porChave[chave] = {
      queueId,
      alertType: alertType as QueueAlertType,
      kind: row.kind === 'restore' ? 'restore' : 'dismiss',
      severity: row.severity === 'critical' ? 'critical' : 'warning',
    };
  }
  return porChave;
}

/**
 * O alerta está silenciado? Só quando o último evento é `dismiss` E a dispensa cobre a
 * severidade atual: dispensa de `critical` cobre tudo; dispensa de `warning` NÃO cobre
 * `critical`.
 */
export function silenciaAlerta(estado: EstadoDaDispensa | undefined, severity: QueueAlertSeverity): boolean {
  if (!estado || estado.kind !== 'dismiss') return false;
  if (estado.severity === 'critical') return true;
  return severity !== 'critical';
}

export function useQueueAlertDismissals() {
  const [persistidas, setPersistidas] = useState<Record<string, EstadoDaDispensa>>({});
  const [locais, setLocais] = useState<Record<string, EstadoDaDispensa>>({});
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const montadoRef = useRef(true);

  useEffect(() => {
    montadoRef.current = true;
    return () => { montadoRef.current = false; };
  }, []);

  const aplicar = useCallback((data: unknown, error: unknown) => {
    if (error) {
      // Recusa ou tabela ausente não pode fazer o alerta dispensado voltar na mesma sessão:
      // o estado local (abaixo) segue valendo, e a tela diz que o histórico não carregou.
      log.error('Failed to load queue alert dismissals:', error);
      setErro(describeAccessError(error));
      setPersistidas({});
      setCarregando(false);
      return;
    }
    setErro(null);
    setPersistidas(mapDismissalRows((data ?? null) as LinhaDeDispensa[] | null));
    setCarregando(false);
  }, []);

  // A tabela pode não existir num ambiente ainda sem a migration: a falha vira erro de leitura,
  // nunca exceção solta (a tela segue de pé com a dispensa desta sessão).
  const ler = useCallback(async (): Promise<RespostaCrua> => {
    try {
      return await bancoDasDispensas
        .from('queue_alert_dismissals')
        .select('queue_id, alert_type, kind, severity, created_at')
        .order('created_at', { ascending: false });
    } catch (e) {
      return { data: null, error: { message: e instanceof Error ? e.message : String(e) } };
    }
  }, []);

  const recarregar = useCallback(async () => {
    const { data, error } = await ler();
    if (!montadoRef.current) return;
    aplicar(data, error);
  }, [aplicar, ler]);

  useEffect(() => {
    let ativo = true;
    void (async () => {
      const { data, error } = await ler();
      if (!ativo || !montadoRef.current) return;
      aplicar(data, error);
    })();
    return () => { ativo = false; };
  }, [aplicar, ler]);

  /** Estado que vale na tela: o do banco com os eventos desta sessão por cima. */
  const estados = useMemo<Record<string, EstadoDaDispensa>>(
    () => ({ ...persistidas, ...locais }),
    [persistidas, locais],
  );

  const estaSilenciado = useCallback(
    (queueId: string, alertType: QueueAlertType, severity: QueueAlertSeverity) =>
      silenciaAlerta(estados[chaveDaDispensa(queueId, alertType)], severity),
    [estados],
  );

  /** Pares silenciados agora — o que o botão "Reexibir" vai desfazer. */
  const silenciados = useMemo(
    () => Object.values(estados).filter(estado => estado.kind === 'dismiss'),
    [estados],
  );

  const gravar = useCallback(async (linhas: Record<string, unknown>[]) => {
    let error: { message: string; code?: string } | null = null;
    try {
      ({ error } = await bancoDasDispensas.from('queue_alert_dismissals').insert(linhas));
    } catch (e) {
      error = { message: e instanceof Error ? e.message : String(e) };
    }
    if (error) {
      // O evento já vale nesta sessão (estado local); o aviso diz que ele não foi guardado.
      log.error('Failed to write queue alert dismissal:', error);
      if (montadoRef.current) setErro(describeAccessError(error));
      return;
    }
    if (montadoRef.current) setErro(null);
    await recarregar();
  }, [recarregar]);

  const dispensar = useCallback(async (alerta: QueueAlert) => {
    const chave = chaveDaDispensa(alerta.queueId, alerta.type);
    setLocais(prev => ({
      ...prev,
      [chave]: { queueId: alerta.queueId, alertType: alerta.type, kind: 'dismiss', severity: alerta.severity },
    }));
    await gravar([{
      queue_id: alerta.queueId,
      alert_type: alerta.type,
      kind: 'dismiss',
      severity: alerta.severity,
      metric_value: alerta.currentValue,
      threshold_value: alerta.threshold,
    }]);
  }, [gravar]);

  /** Reexibe tudo que está dispensado: um evento `restore` por par. */
  const reexibirTudo = useCallback(async () => {
    const alvos = silenciados;
    if (alvos.length === 0) return;
    const restaurados: Record<string, EstadoDaDispensa> = {};
    const linhas: Record<string, unknown>[] = [];
    for (const estado of alvos) {
      restaurados[chaveDaDispensa(estado.queueId, estado.alertType)] = { ...estado, kind: 'restore' };
      linhas.push({
        queue_id: estado.queueId,
        alert_type: estado.alertType,
        kind: 'restore',
        severity: estado.severity,
      });
    }
    if (linhas.length === 0) return;
    setLocais(prev => ({ ...prev, ...restaurados }));
    await gravar(linhas);
  }, [gravar, silenciados]);

  return {
    estaSilenciado,
    dispensar,
    reexibirTudo,
    totalSilenciado: silenciados.length,
    carregando,
    erro,
    recarregar,
  };
}
