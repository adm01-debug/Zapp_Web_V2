import { useCallback, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';

/**
 * Reparo dos áudios recebidos (edge `recover-corrupted-audios`).
 *
 * A função existe no repositório, está deployada e exige JWT de admin/supervisor
 * (`is_admin_or_supervisor`, 403 para o resto) — e NENHUMA tela a chamava:
 * `grep -rn "recover-corrupted-audios" src/` não achava nada, então nenhum admin
 * tinha como acionar o reparo. Universo da ferramenta em produção (06/12/2026):
 * 4.654 áudios recebidos de contato já no bucket `audio-messages`.
 *
 * Ela varre o lote, baixa os bytes que já estão no Storage e checa a assinatura
 * do arquivo (Ogg/MP3/WebM/WAV). Áudio válido é contado em `skipped` e não é
 * tocado; só o inválido é rebaixado da Evolution e regravado.
 *
 * Dois modos, e a diferença importa para quem clica:
 *   `dry_run: true`  → confere o lote sem alterar NADA: quantas mensagens ele
 *                      pega, de quais instâncias e 3 ids de amostra.
 *   `dry_run: false` → repara de verdade: regrava no bucket e atualiza
 *                      `messages.media_url` das que estavam corrompidas.
 *
 * Resposta `{ done: true }` quando aquele ponto da fila não tem mais áudio.
 */
export interface ReparoAudiosConferencia {
  modo: 'conferencia';
  /** Mensagens que o lote pegou (pode ser menor que o pedido no fim da fila). */
  lote: number;
  offset: number;
  /** Instâncias da Evolution que o lote tocaria (sem repetir). */
  instancias: string[];
  /** Até 3 ids externos de amostra. */
  amostra: string[];
}

export interface ReparoAudiosExecucao {
  modo: 'execucao';
  /** Áudios corrompidos que voltaram. */
  recuperados: number;
  /** Áudios que já estavam bons e não foram tocados. */
  intactos: number;
  /** Não foi possível recuperar (sem base64, bytes inválidos, upload falhou). */
  falhas: number;
  /** Até 10 motivos, como a edge devolve. */
  erros: string[];
  lote: number;
  offset: number;
  /** Onde começa o lote seguinte. */
  proximoOffset: number;
}

export interface ReparoAudiosFim {
  modo: 'fim';
  offset: number;
}

export type ReparoAudiosResultado = ReparoAudiosConferencia | ReparoAudiosExecucao | ReparoAudiosFim;

interface RespostaCrua {
  done?: unknown;
  dry_run?: unknown;
  batch_size?: unknown;
  offset?: unknown;
  next_offset?: unknown;
  instance?: unknown;
  instances?: unknown;
  sample_ids?: unknown;
  recovered?: unknown;
  failed?: unknown;
  skipped?: unknown;
  errors?: unknown;
}

function inteiro(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
}

function textos(valor: unknown): string[] {
  return Array.isArray(valor) ? valor.filter((v): v is string => typeof v === 'string' && v.length > 0) : [];
}

/** Instâncias do lote: `instances` manda; `instance` cobre o lote de uma só conexão. */
function instanciasDoLote(raw: RespostaCrua): string[] {
  const daLista = Array.isArray(raw.instances)
    ? raw.instances
        .map((i) => (i && typeof i === 'object' ? (i as { instance?: unknown }).instance : null))
        .filter((v): v is string => typeof v === 'string' && v.length > 0)
    : [];
  const unica = typeof raw.instance === 'string' && raw.instance.length > 0 ? [raw.instance] : [];
  return [...new Set([...daLista, ...unica])];
}

/** Traduz a resposta da edge; `null` para corpo fora do contrato (não inventa sucesso). */
export function mapReparoAudios(bruto: unknown): ReparoAudiosResultado | null {
  if (!bruto || typeof bruto !== 'object') return null;
  const raw = bruto as RespostaCrua;

  if (raw.done === true) return { modo: 'fim', offset: inteiro(raw.offset) };

  if (raw.dry_run === true) {
    return {
      modo: 'conferencia',
      lote: inteiro(raw.batch_size),
      offset: inteiro(raw.offset),
      instancias: instanciasDoLote(raw),
      amostra: textos(raw.sample_ids),
    };
  }

  const temContagem = [raw.recovered, raw.failed, raw.skipped].some((v) => Number.isFinite(Number(v)));
  if (!temContagem) return null;

  return {
    modo: 'execucao',
    recuperados: inteiro(raw.recovered),
    intactos: inteiro(raw.skipped),
    falhas: inteiro(raw.failed),
    erros: textos(raw.errors),
    lote: inteiro(raw.batch_size),
    offset: inteiro(raw.offset),
    proximoOffset: inteiro(raw.next_offset),
  };
}

/** Recusa da edge virando frase de tela (a edge responde 401/403 em texto cru). */
export function mensagemDeRecusa(status: number | undefined): string {
  if (status === 403) return 'Só administrador ou supervisor pode rodar o reparo de áudios.';
  if (status === 401) return 'Sua sessão expirou. Entre de novo para rodar o reparo.';
  return 'O reparo de áudios falhou no servidor. Tente de novo em instantes.';
}

function statusHttpDaFalha(causa: unknown): number | undefined {
  const contexto = (causa as { context?: { status?: unknown } } | null)?.context;
  return typeof contexto?.status === 'number' ? contexto.status : undefined;
}

export const LOTE_PADRAO = 20;

export function useReparoAudios() {
  const [rodando, setRodando] = useState(false);
  const [resultado, setResultado] = useState<ReparoAudiosResultado | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const chamar = useCallback(async (offset: number, lote: number, dryRun: boolean) => {
    setRodando(true);
    setErro(null);
    try {
      const { data, error } = await supabase.functions.invoke('recover-corrupted-audios', {
        body: { batch_size: lote, offset, dry_run: dryRun },
      });
      if (error) {
        const status = statusHttpDaFalha(error);
        log.warn('Reparo de audios recusado', { status, dryRun });
        setResultado(null);
        setErro(mensagemDeRecusa(status));
        return;
      }
      const traduzido = mapReparoAudios(data);
      if (!traduzido) {
        setResultado(null);
        setErro('O servidor respondeu fora do formato esperado. Nada foi alterado por esta tela.');
        return;
      }
      setResultado(traduzido);
    } catch (causa) {
      log.error('Falha ao chamar o reparo de audios', causa);
      setResultado(null);
      setErro('Não foi possível falar com o servidor. Tente de novo em instantes.');
    } finally {
      setRodando(false);
    }
  }, []);

  const conferir = useCallback(
    (offset: number, lote: number = LOTE_PADRAO) => chamar(offset, lote, true),
    [chamar],
  );
  const reparar = useCallback(
    (offset: number, lote: number = LOTE_PADRAO) => chamar(offset, lote, false),
    [chamar],
  );

  return { conferir, reparar, rodando, resultado, erro };
}
