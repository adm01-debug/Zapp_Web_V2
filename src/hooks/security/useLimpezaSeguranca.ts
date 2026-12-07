import { useCallback, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';

/**
 * Limpeza dos registros de segurança (edge `cleanup-rate-limit-logs`).
 *
 * A edge existia deployada, com gate de autorização próprio (R2-API-022) e SEM
 * NENHUMA TELA: `grep -rn "cleanup-rate-limit-logs" src/` não achava nada, então o
 * único jeito de rodar era um cron externo com `x-cron-secret`. Nenhum admin
 * conseguia disparar nem ver o que a rotina apagou.
 *
 * O que ela apaga (predicados fixos na própria edge, a tela não escolhe nada):
 *  - `rate_limit_logs` com mais de 7 dias;
 *  - `blocked_ips` TEMPORÁRIOS (`is_permanent = false`) já vencidos — bloqueio
 *    permanente NUNCA é tocado;
 *  - `security_alerts` já resolvidos com mais de 30 dias.
 *
 * Resposta: `{success:true, deleted_logs, unblocked_ips, deleted_alerts, timestamp}`.
 * Sem JWT de admin/supervisor: 401/403 (`is_admin_or_supervisor`).
 */
export interface ResultadoLimpeza {
  logsApagados: number;
  bloqueiosLiberados: number;
  alertasApagados: number;
  quando: string | null;
}

export function mensagemDeRecusa(status: number | undefined): string {
  if (status === 403) return 'Só administrador ou supervisor pode rodar a limpeza.';
  if (status === 401) return 'Sua sessão expirou. Entre de novo para rodar a limpeza.';
  return 'A limpeza falhou no servidor e nada foi apagado por esta tela. Tente de novo em instantes.';
}

function statusHttp(causa: unknown): number | undefined {
  const ctx = (causa as { context?: { status?: unknown } } | null)?.context;
  return typeof ctx?.status === 'number' ? ctx.status : undefined;
}

function inteiro(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
}

/** `null` para corpo fora do contrato: a tela não afirma sucesso sem prova. */
export function mapResultadoLimpeza(bruto: unknown): ResultadoLimpeza | null {
  if (!bruto || typeof bruto !== 'object') return null;
  const raw = bruto as Record<string, unknown>;
  if (raw.success !== true) return null;
  return {
    logsApagados: inteiro(raw.deleted_logs),
    bloqueiosLiberados: inteiro(raw.unblocked_ips),
    alertasApagados: inteiro(raw.deleted_alerts),
    quando: typeof raw.timestamp === 'string' ? raw.timestamp : null,
  };
}

export function useLimpezaSeguranca() {
  const [rodando, setRodando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoLimpeza | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const limpar = useCallback(async () => {
    setRodando(true);
    setErro(null);
    try {
      const { data, error } = await supabase.functions.invoke('cleanup-rate-limit-logs', { body: {} });
      if (error) {
        const status = statusHttp(error);
        log.warn('Limpeza de seguranca recusada', { status });
        setResultado(null);
        setErro(mensagemDeRecusa(status));
        return;
      }
      const traduzido = mapResultadoLimpeza(data);
      if (!traduzido) {
        setResultado(null);
        setErro('O servidor respondeu fora do formato esperado. Confira os registros antes de rodar de novo.');
        return;
      }
      setResultado(traduzido);
    } catch (causa) {
      log.error('Falha ao chamar a limpeza de seguranca', causa);
      setResultado(null);
      setErro('Não foi possível falar com o servidor. Tente de novo em instantes.');
    } finally {
      setRodando(false);
    }
  }, []);

  return { limpar, rodando, resultado, erro };
}
