import io, sys

def edit(path, pairs):
    with io.open(path, encoding='utf-8') as fh:
        src = fh.read()
    for old, new in pairs:
        n = src.count(old)
        if n != 1:
            print('FALHOU: %s -> %d ocorrencias de: %r' % (path, n, old[:70]))
            sys.exit(1)
        src = src.replace(old, new)
    with io.open(path, 'w', encoding='utf-8') as fh:
        fh.write(src)
    print('ok %s (%d trocas)' % (path, len(pairs)))

F = 'src/hooks/tasks/workItemFilters.ts'
edit(F, [
 ("import type { Priority, WorkItemStatus } from './workItem.types';",
  "import type { Priority } from './workItem.types';"),
 (""" * Etapa 45: estado da barra de filtros do módulo de Tarefas.
 * Etapa 024/037: recorte por estado (coluna) e por prazo, ao lado dos filtros
 * que já existiam.
 *
 * Vive fora do componente de propósito: o parse/serialize da URL e as regras de
 * "tem filtro ativo" são puros e testáveis sem React. O nome dos parâmetros é o
 * do plano (`q`, `prio`, `contact`, `alarm`, `status`, `due`); só o `done` fica
 * invertido — ver `searchWithFilters`.""",
  """ * Etapa 45: estado da barra de filtros do módulo de Tarefas.
 * Etapa 024: recorte por prazo, ao lado dos filtros que já existiam.
 *
 * Vive fora do componente de propósito: o parse/serialize da URL e as regras de
 * "tem filtro ativo" são puros e testáveis sem React. O nome dos parâmetros é o
 * do plano (`q`, `prio`, `contact`, `alarm`, `due`); só o `done` fica
 * invertido — ver `searchWithFilters`."""),
 ("""  /**
   * Etapa 037: recorte por estado/coluna. `all` = sem recorte.
   * Opcional para os consumidores antigos que montam o objeto à mão (ex.: o
   * filtro literal do teste do Quadro); ausente é lido como `all`.
   */
  status?: WorkItemStatus | 'all';
  /** Etapa 024/037: recorte por prazo. Ausente é lido como `all`. */""",
  """  /** Etapa 024: recorte por prazo. Ausente é lido como `all`. */"""),
 ("""  done: true,
  status: 'all',
  due: 'all',""",
  """  done: true,
  due: 'all',"""),
 ("""    !f.done ||
    (f.status ?? 'all') !== 'all' ||
    (f.due ?? 'all') !== 'all'""",
  """    !f.done ||
    (f.due ?? 'all') !== 'all'"""),
 ("""  const contact = params.get('contact');
  const status = params.get('status');
  const due = params.get('due');""",
  """  const contact = params.get('contact');
  const due = params.get('due');"""),
 ("""    done: params.get('done') !== '0',
    // Um valor fora da lista cai no padrão (`all`), como a prioridade.
    status: statusesValidos.includes(status as WorkItemStatus) ? (status as WorkItemStatus) : 'all',
    due: prazosValidos.includes(due as DueFilter) ? (due as DueFilter) : 'all',""",
  """    done: params.get('done') !== '0',
    // Um valor fora da lista cai no padrão (`all`), como a prioridade.
    due: prazosValidos.includes(due as DueFilter) ? (due as DueFilter) : 'all',"""),
 ("""const statusesValidos: WorkItemStatus[] = ['backlog', 'todo', 'doing', 'waiting', 'done', 'cancelled'];

""", ""),
 (""" * `status`/`due`: `all` é o padrão, então só o valor escolhido é escrito.""",
  """ * `due`: `all` é o padrão, então só o valor escolhido é escrito."""),
 ("""  if (f.done) params.delete('done'); else params.set('done', '0');
  const status = f.status ?? 'all';
  if (status !== 'all') params.set('status', status); else params.delete('status');
  const due = f.due ?? 'all';""",
  """  if (f.done) params.delete('done'); else params.set('done', '0');
  const due = f.due ?? 'all';"""),
])

A = 'src/hooks/tasks/workItemAggregates.ts'
edit(A, [
 ("import { isBefore, startOfDay, addDays, format, formatDistanceToNowStrict } from 'date-fns';",
  "import { isBefore, startOfDay, addDays, formatDistanceToNowStrict } from 'date-fns';"),
 (""" * `done` é um dos filtros que olham o estado terminal do item; `status`
 * (etapa 037) recorta a coluna e, quando escolhido, manda no lugar do toggle
 * `done` — pedir `status=done` traz só as concluídas mesmo com o toggle
 * desligado. `q` casa só o título (o mesmo recorte que a busca sempre fez,
 * agora sem acento).""",
  """ * `done` é o filtro que olha o estado terminal do item. `q` casa só o título
 * (o mesmo recorte que a busca sempre fez, agora sem acento)."""),
 ("""  const base  = items ?? [];
  const statusFiltro = f.status ?? 'all';
  const dueFiltro    = f.due ?? 'all';

  return base.filter(item => {
    // Um estado escolhido é o recorte — o toggle "mostrar concluídas" só vale
    // quando nenhum estado foi pedido (`all`), senão `status=done&done=0`
    // devolveria vazio, contrariando o próprio filtro.
    if (statusFiltro !== 'all') {
      if (item.status !== statusFiltro) return false;
    } else if (!f.done && item.status === 'done') {
      return false;
    }
    if (dueFiltro !== 'all' && !casaPrazo(item, dueFiltro, now)) return false;""",
  """  const base  = items ?? [];
  const dueFiltro = f.due ?? 'all';

  return base.filter(item => {
    if (!f.done && item.status === 'done') return false;
    if (dueFiltro !== 'all' && !casaPrazo(item, dueFiltro, now)) return false;"""),
 ("""export interface AgendaDayCounts {
  /** Prazos do dia (`due_date` no dia) — com hora marcada e de dia inteiro. */
  prazos: number;
  /** Lembretes do dia (`remind_at` no dia). */
  lembretes: number;
  /** Atrasadas anteriores ao dia — o bloco vermelho do topo. */
  atrasadas: number;
  /** Prazos de dia inteiro: a seção "Sem hora". */
  semHora: number;
  /** Linhas do dia: a tarefa com prazo E alarme conta UMA vez. */
  total: number;
}

/**
 * Etapa 112: as CONTAGENS do dia, por tipo. A faixa só desenha até 3 pontos
 * (`agendaDayDots`), então o `aria-label` e o resumo do dia ("N tarefas com
 * prazo · M lembretes") não podem sair do número de pontos — saem daqui.
 */
export function agendaDayCounts(
  day: { reminders: WorkItem[]; dueTasks: WorkItem[] },
  atrasadas = 0,
): AgendaDayCounts {
  const grupos = groupAgendaDay(day);
  const total = new Set([...grupos.alarmes, ...grupos.prazos, ...grupos.semHora].map(i => i.id)).size;
  return {
    prazos: day.dueTasks.length,
    lembretes: day.reminders.length,
    atrasadas,
    semHora: grupos.semHora.length,
    total,
  };
}

/**
 * Etapa 112: `aria-label` do cartão do dia com as contagens por tipo —
 * "2 lembretes, 1 prazo" (a ordem e o texto da etapa 111). Sem nada no dia,
 * "Nenhum compromisso".
 */
export function agendaDayAriaLabel(
  day: { reminders: WorkItem[]; dueTasks: WorkItem[] },
  atrasadas = 0,
): string {
  const { prazos, lembretes, atrasadas: atras } = agendaDayCounts(day, atrasadas);
  const partes: string[] = [];
  if (atras > 0) partes.push(`${atras} atrasada${atras === 1 ? '' : 's'}`);
  if (lembretes > 0) partes.push(`${lembretes} lembrete${lembretes === 1 ? '' : 's'}`);
  if (prazos > 0) partes.push(`${prazos} prazo${prazos === 1 ? '' : 's'}`);
  return partes.length > 0 ? partes.join(', ') : 'Nenhum compromisso';
}

export function bucketByStatus""",
  """export function bucketByStatus"""),
 ("""  /** Etapa 52: o dia do grupo em pt-BR — "Domingo, 11 de outubro". */
  subtitle: string;
  /** `localDayKey` do dia do grupo (`yyyy-MM-dd`) — chave estável para seleção/URL. */
  dateKey: string | null;
}""",
  "}"),
 ("""/**
 * Etapa 52: subtítulo de data do grupo, em pt-BR e hora LOCAL —
 * "Domingo, 11 de outubro". Data inválida devolve '' (o grupo fica só com o
 * rótulo curto, sem derrubar a tela).
 */
export function daySubtitle(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '';
  const texto = format(d, "EEEE, d 'de' MMMM", { locale: ptBR });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

""", ""),
 ("""/** Etapa 49: agrupa as "Proximas" por dia, na ordem prazo → prioridade.
 *  Etapa 52: cada grupo leva o subtítulo do dia (`subtitle`) e a chave local
 *  (`dateKey`). Um grupo "Semana que vem" reúne mais de um dia no MESMO rótulo
 *  (comportamento da etapa 49, mantido): nesse caso os dois campos apontam para
 *  o dia mais cedo do grupo — a lista só separa por dia dentro dos 7 dias. */""",
  """/** Etapa 49: agrupa as "Proximas" por dia, na ordem prazo → prioridade. */"""),
 ("""    else groups.push({
      label,
      items: [item],
      subtitle: daySubtitle(item.due_date!),
      dateKey: localDayKey(item.due_date!),
    });""",
  """    else groups.push({ label, items: [item] });"""),
])

print('TODAS AS TROCAS APLICADAS')
