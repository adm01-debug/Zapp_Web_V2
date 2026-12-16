/**
 * Prazo e alerta em horas úteis (RB-002, peça 2).
 *
 * Origem: `Promo_Supply_V2/src/lib/kanbanSla.ts` (`statusSlaKanban`: vencida =
 * crítico, vence na janela = atenção, sem prazo cai na idade do cartão),
 * adaptado para contar em HORAS ÚTEIS (`horasUteis.ts`) e para a régua da Parte
 * 5.11 do manual ("Toda tarefa com prazo"). Puro; "agora" entra por parâmetro.
 *
 * Constantes do SU em horas corridas (48 h atenção / 72 h crítico) viram
 * "2 dias / 3 dias de expediente" — a mesma proporção, medida em horas úteis.
 */
import {
  diaNoFuso,
  EXPEDIENTE_PADRAO,
  horasDoDiaUtil,
  horasUteisEntre,
  somarHorasUteis,
  type OpcoesHorasUteis,
} from './horasUteis';

export type SlaStatus = 'ok' | 'warning' | 'critical';

/** Janela de aviso e idade-limite, em dias de expediente (SU: 48 h e 72 h). */
export const DIAS_JANELA_DE_AVISO = 2;
export const DIAS_ATENCAO_POR_IDADE = 2;
export const DIAS_CRITICO_POR_IDADE = 3;

export interface EntradaSla extends OpcoesHorasUteis {
  /** Estado do cartão; `done` e `cancelled` nunca alertam. */
  status: string;
  /** ISO de criação (usado quando não há prazo). */
  criadaEm: string;
  /** ISO do prazo (`due_date` / `prazo`). */
  prazo?: string | null;
  agora?: Date;
}

/** Prazo = início + SLA em horas úteis (a regra guarda `sla_horas_uteis`). */
export function prazoDoSla(inicio: Date | string, slaHorasUteis: number, opcoes: OpcoesHorasUteis = {}): Date {
  return somarHorasUteis(inicio, slaHorasUteis, opcoes);
}

export function statusSla(entrada: EntradaSla): SlaStatus {
  const { status, criadaEm, prazo, agora = new Date() } = entrada;
  if (status === 'done' || status === 'cancelled') return 'ok';
  const dia = horasDoDiaUtil(entrada.expediente ?? EXPEDIENTE_PADRAO);

  if (prazo) {
    const t = new Date(prazo);
    if (!Number.isNaN(t.getTime())) {
      // Vencido é comparado no relógio: prazo de sábado, visto no sábado depois, já passou
      // mesmo com 0 h úteis entre os dois.
      if (t.getTime() < agora.getTime()) return 'critical';
      return horasUteisEntre(agora, t, entrada) <= DIAS_JANELA_DE_AVISO * dia ? 'warning' : 'ok';
    }
  }
  const idade = horasUteisEntre(criadaEm, agora, entrada);
  if (idade > DIAS_CRITICO_POR_IDADE * dia) return 'critical';
  if (idade > DIAS_ATENCAO_POR_IDADE * dia) return 'warning';
  return 'ok';
}

/** "faltam 6h úteis" · "atrasada há 3h úteis" · "venceu fora do expediente". */
export function rotuloPrazoUtil(prazo: string | null | undefined, agora: Date, opcoes: OpcoesHorasUteis = {}): string {
  if (!prazo || Number.isNaN(new Date(prazo).getTime())) return 'Sem prazo';
  const h = horasUteisEntre(agora, prazo, opcoes);
  const fmt = (n: number) => `${Math.round(Math.abs(n) * 10) / 10}`.replace('.', ',');
  if (h > 0) return `faltam ${fmt(h)}h úteis`;
  if (h < 0) return `atrasada há ${fmt(h)}h úteis`;
  return new Date(prazo).getTime() < agora.getTime() ? 'venceu fora do expediente' : 'vence fora do expediente';
}

// ---------------------------------------------------------------------------
// Régua "Toda tarefa com prazo" (Parte 5.11)
// ---------------------------------------------------------------------------

export type NivelDaRegua =
  | 'sem_prazo' | 'este_mes' | 'em_2_semanas' | 'proxima_semana' | 'esta_semana'
  | 'prestes_a_vencer' | 'amanha' | 'hoje'
  | 'vencido' | 'atrasado' | 'risco_iminente' | 'mais_10_dias' | 'mais_15_dias' | 'mais_30_dias';

export type Destinatario = 'coordenador' | 'direcao';

export interface PassoDaRegua {
  nivel: NivelDaRegua;
  rotulo: string;
  /** Dias de calendário até o prazo (negativo = já passou). */
  diasParaOPrazo: number;
  /** Quem recebe o alerta neste nível (manual 5.11). */
  alertar: Destinatario[];
}

const ROTULOS: Record<NivelDaRegua, string> = {
  sem_prazo: 'Sem prazo', este_mes: 'Este mês', em_2_semanas: 'Em 2 semanas', proxima_semana: 'Próxima semana',
  esta_semana: 'Esta semana', prestes_a_vencer: 'Prestes a vencer', amanha: 'Amanhã', hoje: 'Hoje',
  vencido: 'Vencido', atrasado: 'Atrasado', risco_iminente: 'Risco iminente',
  mais_10_dias: '+10 dias', mais_15_dias: '+15 dias', mais_30_dias: '+30 dias',
};

function passo(nivel: NivelDaRegua, dias: number, alertar: Destinatario[] = []): PassoDaRegua {
  return { nivel, rotulo: ROTULOS[nivel], diasParaOPrazo: dias, alertar };
}

/**
 * Nível da régua do manual 5.11 para um cartão aberto. Os "dias" da régua são
 * dias de calendário no fuso do expediente (o manual só diz "horas úteis" nos
 * SLAs de 1 h/2 h/8 h; a escada de dias não fala em úteis) — NÃO VERIFICADO com
 * o dono se o "+1 dia" deve pular fim de semana.
 */
export function reguaDoPrazo(prazo: string | null | undefined, agora: Date, fuso: string = EXPEDIENTE_PADRAO.fuso): PassoDaRegua {
  if (!prazo || Number.isNaN(new Date(prazo).getTime())) return passo('sem_prazo', Number.NaN);
  const diasParaOPrazo = Math.round(
    (new Date(`${diaNoFuso(prazo, fuso)}T00:00:00Z`).getTime() - new Date(`${diaNoFuso(agora, fuso)}T00:00:00Z`).getTime()) / 86_400_000,
  );
  const atraso = -diasParaOPrazo;
  if (atraso >= 30) return passo('mais_30_dias', diasParaOPrazo, ['coordenador', 'direcao']);
  if (atraso >= 15) return passo('mais_15_dias', diasParaOPrazo, ['coordenador', 'direcao']);
  if (atraso >= 10) return passo('mais_10_dias', diasParaOPrazo, ['coordenador', 'direcao']);
  if (atraso >= 3) return passo('risco_iminente', diasParaOPrazo, ['coordenador', 'direcao']);
  if (atraso === 2) return passo('atrasado', diasParaOPrazo, ['coordenador', 'direcao']);
  if (atraso === 1) return passo('vencido', diasParaOPrazo, ['coordenador']);
  if (diasParaOPrazo === 0) return passo('hoje', 0, ['coordenador']);
  if (diasParaOPrazo === 1) return passo('amanha', 1);
  if (diasParaOPrazo === 2) return passo('prestes_a_vencer', 2);
  if (diasParaOPrazo <= 7) return passo('esta_semana', diasParaOPrazo);
  if (diasParaOPrazo <= 14) return passo('proxima_semana', diasParaOPrazo);
  if (diasParaOPrazo <= 21) return passo('em_2_semanas', diasParaOPrazo);
  return passo('este_mes', diasParaOPrazo);
}
