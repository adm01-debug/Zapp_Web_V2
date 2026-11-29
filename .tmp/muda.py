import io, sys

def edit(path, pairs):
    with io.open(path, encoding='utf-8') as fh:
        src = fh.read()
    for old, new in pairs:
        n = src.count(old)
        if n != 1:
            print('FALHOU: %s -> %d ocorrencias de: %r' % (path, n, old[:90]))
            sys.exit(1)
        src = src.replace(old, new)
    with io.open(path, 'w', encoding='utf-8') as fh:
        fh.write(src)
    print('ok %s (%d trocas)' % (path, len(pairs)))

S = 'src/components/tasks/shared/TasksKpiStrip.tsx'
edit(S, [
 (""" *    · 023 KPIs clicáveis — Atrasadas e Para hoje viram BOTÕES de recorte de
 *          prazo (`aria-pressed`, chip visível, clicar de novo remove); Fazendo
 *          leva ao Quadro, onde o limite de WIP se resolve. Quem escreve no
 *          filtro é o módulo (o card só publica `onToggleDue`/`onOpenBoard`).""",
  """ *    · 023 KPIs clicáveis — Atrasadas e Para hoje viram BOTÕES de recorte de
 *          prazo (`aria-pressed` e chip visível, clicar de novo remove); Fazendo
 *          leva ao Quadro, onde o limite de WIP se resolve, e por isso NÃO emite
 *          `aria-pressed` — navegar não é alternar. Quem escreve no filtro é o
 *          módulo (o card só publica `onToggleDue`/`onOpenBoard`)."""),
 ("""  /** Etapa 023: quando existe, o card vira botão que aplica/remove o recorte. */
  action?: { onClick: () => void; pressed: boolean; label: string; chip: string };""",
  """  /**
   * Etapa 023: quando existe, o card vira botão.
   * `pressed` só nos cards de RECORTE (Atrasadas e Para hoje): é ele que emite o
   * `aria-pressed`. Quem só NAVEGA (Fazendo → Quadro) deixa o campo de fora, e
   * aí o leitor de tela não anuncia uma alternância que não existe.
   */
  action?: { onClick: () => void; pressed?: boolean; label: string; chip: string };"""),
 ("""      action={onOpenBoard && {
        onClick: onOpenBoard,
        pressed: false,
        label: `Fazendo: ${formatarInteiro(kpis.doingCount)} de ${wipHard}. Abrir o Quadro`,
        chip: '',
      }}""",
  """      action={onOpenBoard && {
        // Sem `pressed`: naviga para o Quadro, não alterna recorte nenhum.
        onClick: onOpenBoard,
        label: `Fazendo: ${formatarInteiro(kpis.doingCount)} de ${wipHard}. Abrir o Quadro`,
        chip: '',
      }}"""),
])

T = 'src/components/tasks/__tests__/kpiStripTarefas.test.tsx'
edit(T, [
 ("import { describe, it, expect, afterEach } from 'vitest';",
  "import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';"),
 ("import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';",
  "import { render, screen, cleanup, fireEvent, within, waitFor } from '@testing-library/react';"),
 ("afterEach(() => cleanup());",
  """afterEach(() => cleanup());

/**
 * `useReducedMotion` lê um singleton inicializado uma única vez; trocar o
 * matchMedia no meio do arquivo não surte efeito. Aqui só o hook é substituído —
 * o resto do framer-motion segue real, então a mola da etapa 028 é a de verdade.
 */
const reduceMotion = { value: false };

vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  return { ...actual, useReducedMotion: () => reduceMotion.value };
});

beforeEach(() => {
  reduceMotion.value = false;
});"""),
 ("""    // e o "Fazendo" leva ao Quadro (onde o limite de WIP se resolve)
    expect(within(cardDe('Fazendo')).getByTestId('kpi-acao').getAttribute('aria-label')).toMatch(/Abrir o Quadro/);""",
  """    // e o "Fazendo" leva ao Quadro (onde o limite de WIP se resolve) SEM
    // anunciar alternância: só os cards de RECORTE emitem `aria-pressed`.
    const fazendo = within(cardDe('Fazendo')).getByTestId('kpi-acao');
    expect(fazendo.getAttribute('aria-label')).toMatch(/Abrir o Quadro/);
    expect(fazendo.hasAttribute('aria-pressed')).toBe(false);"""),
 ("""  const cardDe = (label: string): HTMLElement =>
    screen.getByText(label).closest('[data-testid="kpi-card"]') as HTMLElement;""",
  """  const cardDe = (label: string): HTMLElement =>
    screen.getByText(label).closest('[data-testid="kpi-card"]') as HTMLElement;
  const anuncio = (label: string): string =>
    cardDe(label).querySelector('[data-testid="kpi-live"]')?.textContent ?? '';"""),
 ("""  it('028: a região viva anuncia o texto do dado (não o quadro da mola) e o faz também no compacto', async () => {
    const { unmount } = render(<TasksKpiStrip kpis={CHEIO} />);
    // o texto exibido é o valor exato já no primeiro render: o dado chegou
    // pronto do esqueleto e a mola é para o que MUDA depois.
    expect(screen.getByText('Atrasadas').closest('[data-testid="kpi-card"]')
      ?.querySelector('[data-testid="kpi-value"]')?.textContent).toBe('2');
    expect(screen.getAllByTestId('kpi-live')[0].textContent).toBe('Atrasadas: 2');
    unmount();

    render(<TasksKpiStrip kpis={CHEIO} density="compact" />);
    expect(screen.getAllByTestId('kpi-live')).toHaveLength(5);
  });""",
  """  it('028: a região viva anuncia o texto do dado (não o quadro da mola) e o faz também no compacto', () => {
    const { unmount } = render(<TasksKpiStrip kpis={CHEIO} />);
    // o texto exibido é o valor exato já no primeiro render: o dado chegou
    // pronto do esqueleto e a mola é para o que MUDA depois.
    expect(valor('Atrasadas')).toBe('2');
    expect(anuncio('Atrasadas')).toBe('Atrasadas: 2');
    unmount();

    render(<TasksKpiStrip kpis={CHEIO} density="compact" />);
    expect(screen.getAllByTestId('kpi-live')).toHaveLength(5);
  });

  it('028: com o movimento permitido a mola CONTA do valor antigo ao novo e fecha no valor exato', async () => {
    const { rerender } = render(<TasksKpiStrip kpis={CHEIO} />);
    expect(valor('Atrasadas')).toBe('2');

    rerender(<TasksKpiStrip kpis={{ ...CHEIO, overdue: 7 }} />);
    // a região viva narra o valor FINAL no mesmo render da mudança (o dado,
    // não o quadro da mola)…
    expect(anuncio('Atrasadas')).toBe('Atrasadas: 7');
    // …e o número visível NÃO salta para o alvo: quem leva até ele é a mola.
    expect(valor('Atrasadas')).not.toBe('7');

    await waitFor(() => expect(valor('Atrasadas')).toBe('7'));
    expect(anuncio('Atrasadas')).toBe('Atrasadas: 7');
  });

  it('028: com movimento reduzido o valor novo entra no MESMO render (sem mola)', () => {
    reduceMotion.value = true;
    const { rerender } = render(<TasksKpiStrip kpis={CHEIO} />);
    expect(valor('Atrasadas')).toBe('2');

    rerender(<TasksKpiStrip kpis={{ ...CHEIO, overdue: 7 }} />);
    // nada de quadro intermediário: o valor final já está na tela neste render.
    expect(valor('Atrasadas')).toBe('7');
    expect(anuncio('Atrasadas')).toBe('Atrasadas: 7');
  });"""),
])

print('TODAS AS TROCAS APLICADAS')
