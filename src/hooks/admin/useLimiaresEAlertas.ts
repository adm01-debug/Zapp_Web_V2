/**
 * Limiares de alerta (IA e operação) e preço de modelo — leitura e ajuste pelo app.
 *
 * Três tabelas de configuração decidem quando o sistema alarma e quanto a IA custa, e
 * nenhuma tinha tela (banco oficial, 17/12/2026):
 *
 *  - `ops_alert_thresholds` (disco, conexões, backup, conexão WhatsApp): RLS habilitada
 *    SEM policy e sem grant para `authenticated` — só `service_role` lia. `ops_alert_check()`
 *    usa esses limiares para abrir e fechar alerta na Sala de Crise (`warroom_alerts`).
 *  - `ai_alert_thresholds` (gasto por usuário, gasto por departamento, erros por capacidade):
 *    `authenticated` só tinha SELECT. É o que `ai_alert_tick()` usa para abrir incidente.
 *  - `ai_model_prices`: SELECT liberado, INSERT/UPDATE barrados pela RLS. É o preço que
 *    `ai_usage_cost_summary()` usa para somar custo; modelo sem preço custava zero no relatório.
 *
 * Quem barra é o banco: cada RPC chama `limiares_painel_guarda()` — leitura exige admin ou
 * supervisor, escrita exige admin (senão 42501). O hook não acrescenta nem contorna papel.
 *
 * As RPCs são novas e ainda não estão em `integrations/supabase/types.ts` (regenerado pelo
 * `types-sync` depois do apply): a chamada passa por cast explícito, em vez de `any`.
 */
import { useCallback, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError, isAccessDeniedError } from '@/lib/rlsError';

export interface LimiarDeIA {
  escopo: string;
  alvo_id: string;
  sinal: string;
  limiar: number;
  min_samples: number;
  habilitado: boolean;
  atualizado_em: string | null;
  atualizado_por: string | null;
}

export interface LimiarDeOperacao {
  sinal: string;
  limiar: number;
  unidade: string | null;
  habilitado: boolean;
  descricao: string | null;
  atualizado_em: string | null;
}

export interface PrecoDeModelo {
  id: string;
  modelo: string;
  unidade: string;
  moeda: string;
  preco: number;
  fonte: string;
  vigencia_de: string | null;
  vigencia_ate: string | null;
  provedor: string | null;
  notas: string | null;
}

export interface SaudeDoBanco {
  discoBytes: number;
  discoLimite: number;
  conexoes: number | null;
  maxConexoes: number | null;
  minutosSemWal: number | null;
  whatsappCaido: number;
}

export const CHAVE_LIMIARES = ['admin-limiares-alertas'] as const;

type ChamadaRpc = (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: Error | null }>;

/** Uma porta só para as RPCs ainda ausentes do tipo gerado. */
function chamarRpc(fn: string, args?: Record<string, unknown>) {
  return (supabase.rpc as unknown as ChamadaRpc)(fn, args);
}

function numero(valor: unknown): number {
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
  if (typeof valor === 'string') {
    const n = Number(valor);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function texto(valor: unknown): string | null {
  return typeof valor === 'string' && valor.length > 0 ? valor : null;
}

function linhas(raw: unknown): Record<string, unknown>[] {
  return Array.isArray(raw) ? raw.filter((r): r is Record<string, unknown> => typeof r === 'object' && r !== null) : [];
}

export function mapLimiaresIA(raw: unknown): LimiarDeIA[] {
  return linhas(raw).flatMap((r) => {
    const escopo = texto(r.escopo);
    const sinal = texto(r.sinal);
    if (!escopo || !sinal) return [];
    return [{
      escopo,
      sinal,
      alvo_id: texto(r.alvo_id) ?? '*',
      limiar: numero(r.limiar),
      min_samples: Math.trunc(numero(r.min_samples)),
      habilitado: r.habilitado !== false,
      atualizado_em: texto(r.atualizado_em),
      atualizado_por: texto(r.atualizado_por),
    }];
  });
}

export function mapLimiaresOps(raw: unknown): LimiarDeOperacao[] {
  return linhas(raw).flatMap((r) => {
    const sinal = texto(r.sinal);
    if (!sinal) return [];
    return [{
      sinal,
      limiar: numero(r.limiar),
      unidade: texto(r.unidade),
      habilitado: r.habilitado !== false,
      descricao: texto(r.descricao),
      atualizado_em: texto(r.atualizado_em),
    }];
  });
}

export function mapPrecos(raw: unknown): PrecoDeModelo[] {
  return linhas(raw).flatMap((r) => {
    const id = texto(r.id);
    const modelo = texto(r.modelo);
    const unidade = texto(r.unidade);
    if (!id || !modelo || !unidade) return [];
    return [{
      id,
      modelo,
      unidade,
      moeda: texto(r.moeda) ?? 'USD',
      preco: numero(r.preco),
      fonte: texto(r.fonte) ?? 'internal',
      vigencia_de: texto(r.vigencia_de),
      vigencia_ate: texto(r.vigencia_ate),
      provedor: texto(r.provedor),
      notas: texto(r.notas),
    }];
  });
}

export function mapSaude(raw: unknown): SaudeDoBanco | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const s = raw as Record<string, unknown>;
  return {
    discoBytes: numero(s.disco_bytes),
    discoLimite: numero(s.disco_limite),
    conexoes: s.conexoes === null || s.conexoes === undefined ? null : Math.trunc(numero(s.conexoes)),
    maxConexoes: s.max_conexoes === null || s.max_conexoes === undefined ? null : Math.trunc(numero(s.max_conexoes)),
    minutosSemWal: s.minutos_sem_wal === null || s.minutos_sem_wal === undefined ? null : Math.trunc(numero(s.minutos_sem_wal)),
    whatsappCaido: Math.trunc(numero(s.whatsapp_caido)),
  };
}

/** Erro cru (nome de função/policy) nunca chega à tela. */
export function mensagemDeErro(error: unknown): string {
  if (isAccessDeniedError(error)) return describeAccessError(error);
  const codigo = typeof error === 'object' && error !== null ? String((error as { message?: unknown }).message ?? '') : '';
  if (codigo.includes('sinal_desconhecido')) return 'Esse sinal não existe na lista que o monitor conhece.';
  if (codigo.includes('limiar_invalido')) return 'Limiar inválido: use um número maior que zero.';
  if (codigo.includes('amostras_invalidas')) return 'Mínimo de amostras inválido: use um número inteiro maior que zero.';
  if (codigo.includes('preco_invalido')) return 'Preço inválido: use um número igual ou maior que zero.';
  if (codigo.includes('unidade_invalida')) return 'Unidade inválida para preço de modelo.';
  if (codigo.includes('modelo_invalido')) return 'Informe o nome do modelo.';
  if (codigo.includes('moeda_invalida')) return 'Moeda inválida: use três letras, como USD.';
  return 'Não foi possível falar com o banco. Tente novamente.';
}

/** Percentual de uso do disco como `ops_alert_check` calcula (2 casas). */
export function percentualDeDisco(saude: SaudeDoBanco | null): number | null {
  if (!saude || saude.discoLimite <= 0) return null;
  return Math.round((saude.discoBytes * 100 * 100) / saude.discoLimite) / 100;
}

/** Percentual de conexões em uso como `ops_alert_check` calcula (2 casas). */
export function percentualDeConexoes(saude: SaudeDoBanco | null): number | null {
  if (!saude || !saude.conexoes || !saude.maxConexoes || saude.maxConexoes <= 0) return null;
  return Math.round((saude.conexoes * 100 * 100) / saude.maxConexoes) / 100;
}

/** Sinal cujo valor medido já passou do limiar: é o que vira alerta na próxima checagem. */
export function sinaisEstourados(limiares: LimiarDeOperacao[], saude: SaudeDoBanco | null): string[] {
  if (!saude) return [];
  const medido: Record<string, number | null> = {
    disco: percentualDeDisco(saude),
    conexoes: percentualDeConexoes(saude),
    backup: saude.minutosSemWal,
    conexao_whatsapp: saude.whatsappCaido,
  };
  return limiares
    .filter((l) => {
      const valor = medido[l.sinal];
      return l.habilitado && typeof valor === 'number' && valor >= l.limiar;
    })
    .map((l) => l.sinal);
}

export function useLimiaresEAlertas(habilitado: boolean) {
  const queryClient = useQueryClient();
  const [executando, setExecutando] = useState<string | null>(null);
  // Trava de reentrada: dois cliques não disparam duas vezes a mesma operação.
  const emAndamento = useRef(false);

  const consulta = useQuery({
    queryKey: CHAVE_LIMIARES,
    queryFn: async () => {
      const [ia, ops, precos, saude] = await Promise.all([
        chamarRpc('limiares_ia_listar'),
        chamarRpc('limiares_ops_listar'),
        chamarRpc('precos_modelo_ia_listar', { p_limite: 100 }),
        chamarRpc('ops_saude_painel'),
      ]);
      const primeiroErro = [ia, ops, precos, saude].find((r) => r.error)?.error;
      if (primeiroErro) throw primeiroErro;
      return {
        limiaresIA: mapLimiaresIA(ia.data),
        limiaresOps: mapLimiaresOps(ops.data),
        precos: mapPrecos(precos.data),
        saude: mapSaude(saude.data),
      };
    },
    enabled: habilitado,
    staleTime: 30_000,
  });

  const recarregar = useCallback(async () => {
    if (!habilitado) return;
    await consulta.refetch();
  }, [consulta, habilitado]);

  const executar = useCallback(
    async (chave: string, fn: string, args: Record<string, unknown>, sucesso: (resultado: unknown) => string) => {
      if (emAndamento.current) return false;
      emAndamento.current = true;
      setExecutando(chave);

      const { data, error } = await chamarRpc(fn, args);

      emAndamento.current = false;
      setExecutando(null);

      if (error) {
        toast.error(mensagemDeErro(error));
        return false;
      }

      toast.success(sucesso(data));
      await queryClient.invalidateQueries({ queryKey: CHAVE_LIMIARES });
      return true;
    },
    [queryClient],
  );

  const salvarLimiarOps = useCallback(
    (sinal: string, limiar: number, habilitadoSinal: boolean) =>
      executar(
        `ops:${sinal}`,
        'limiar_ops_salvar',
        { p_sinal: sinal, p_limiar: limiar, p_habilitado: habilitadoSinal },
        () => `Limiar de ${sinal} salvo.`,
      ),
    [executar],
  );

  const salvarLimiarIA = useCallback(
    (escopo: string, sinal: string, limiar: number, minSamples: number, habilitadoSinal: boolean, alvoId: string | null) =>
      executar(
        `ia:${escopo}:${sinal}:${alvoId ?? '*'}`,
        'limiar_ia_salvar',
        {
          p_escopo: escopo,
          p_sinal: sinal,
          p_limiar: limiar,
          p_min_samples: minSamples,
          p_habilitado: habilitadoSinal,
          p_alvo_id: alvoId,
        },
        () => 'Limiar de IA salvo.',
      ),
    [executar],
  );

  const registrarPreco = useCallback(
    (modelo: string, unidade: string, preco: number, moeda: string, fonte: string, notas: string | null) =>
      executar(
        `preco:${modelo}:${unidade}`,
        'preco_modelo_ia_registrar',
        {
          p_modelo: modelo,
          p_unidade: unidade,
          p_preco: preco,
          p_moeda: moeda,
          p_fonte: fonte,
          p_notas: notas,
        },
        () => `Preço de ${modelo} (${unidade}) registrado e vigente a partir de agora.`,
      ),
    [executar],
  );

  const checarAlertasAgora = useCallback(
    () =>
      executar('ops:checar', 'ops_alertas_checar_agora', {}, (resultado) => {
        const r = (typeof resultado === 'object' && resultado !== null ? resultado : {}) as Record<string, unknown>;
        const criados = Array.isArray(r.criados) ? r.criados.length : 0;
        const resolvidos = Array.isArray(r.resolvidos) ? r.resolvidos.length : 0;
        if (criados === 0 && resolvidos === 0) return 'Checagem feita: nada fora do limiar.';
        return `Checagem feita: ${criados} alerta(s) aberto(s) e ${resolvidos} fechado(s) na Sala de Crise.`;
      }),
    [executar],
  );

  return {
    limiaresIA: consulta.data?.limiaresIA ?? [],
    limiaresOps: consulta.data?.limiaresOps ?? [],
    precos: consulta.data?.precos ?? [],
    saude: consulta.data?.saude ?? null,
    carregando: consulta.isLoading,
    erro: consulta.error ? mensagemDeErro(consulta.error) : null,
    atualizando: consulta.isFetching,
    executando,
    recarregar,
    salvarLimiarOps,
    salvarLimiarIA,
    registrarPreco,
    checarAlertasAgora,
  };
}
