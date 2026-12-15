import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import {
  ComparisonSummaryChart,
  PeriodAreaChart,
  DistributionPieChart,
  DailyMessagesChart,
  AgentsChart,
  ContactsCharts,
} from '@/components/reports/ReportCharts';

// N-092 (refazer 1) — o jsdom não faz layout nem dispara ResizeObserver, e o
// ResponsiveContainer do recharts só pinta o <svg> com dimensão positiva. O
// container mede de DUAS formas, conforme a versão do recharts:
//   - até 3.11.2: lê o `contentRect` da entrada do ResizeObserver;
//   - de 3.11.3 em diante (`useElementSize` com `measureWithoutResizeObserver:
//     false`): lê o próprio elemento por `clientWidth`/`clientHeight` e usa o
//     observer só como gatilho para medir de novo.
// No jsdom `clientWidth`/`clientHeight` são 0, então um shim que só entrega
// `contentRect` deixa de funcionar no 3.11.3 e todos os <svg> desaparecem (foi o
// que reprovou o bump recharts 3.11.2 -> 3.11.3). O shim abaixo cobre as duas
// formas: ResizeObserver funcional (configurable: true no setup global permite a
// troca) e o elemento declarando 800x600, igual ao que o navegador entregaria.
// Sem isso nenhum <svg> de gráfico existe e o teste afirmaria sobre o vazio.
const LARGURA_SHIM = 800;
const ALTURA_SHIM = 600;

class ResizeObserverFuncional {
  cb: ResizeObserverCallback;

  constructor(cb: ResizeObserverCallback) {
    this.cb = cb;
  }

  observe = vi.fn(() => {
    this.cb(
      [
        {
          contentRect: { width: LARGURA_SHIM, height: ALTURA_SHIM },
        } as unknown as ResizeObserverEntry,
      ],
      this as unknown as ResizeObserver,
    );
  });

  unobserve = vi.fn();

  disconnect = vi.fn();
}

// Medidas do elemento (o que o recharts >= 3.11.3 lê). Guarda o descritor
// original de cada propriedade para devolver o jsdom ao estado dele no afterEach.
const MEDIDAS_SHIM: ReadonlyArray<readonly [keyof HTMLElement, number]> = [
  ['clientWidth', LARGURA_SHIM],
  ['clientHeight', ALTURA_SHIM],
];
const descritoresOriginais: Array<[keyof HTMLElement, PropertyDescriptor | undefined]> = [];

function instalarMedidas() {
  for (const [prop, valor] of MEDIDAS_SHIM) {
    descritoresOriginais.push([prop, Object.getOwnPropertyDescriptor(HTMLElement.prototype, prop)]);
    Object.defineProperty(HTMLElement.prototype, prop, {
      configurable: true,
      get: () => valor,
    });
  }
}

function restaurarMedidas() {
  while (descritoresOriginais.length > 0) {
    const [prop, descritor] = descritoresOriginais.pop()!;
    if (descritor) {
      Object.defineProperty(HTMLElement.prototype, prop, descritor);
    } else {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>)[prop as string];
    }
  }
}

function instalarRO() {
  Object.defineProperty(window, 'ResizeObserver', {
    writable: true,
    configurable: true,
    value: ResizeObserverFuncional,
  });
  Object.defineProperty(globalThis, 'ResizeObserver', {
    writable: true,
    configurable: true,
    value: ResizeObserverFuncional,
  });
  instalarMedidas();
}

afterEach(() => {
  cleanup();
  restaurarMedidas();
});

const mockDaily = [
  { date: '01/01', enviadas: 10, recebidas: 5, novos: 3, total: 15 },
  { date: '02/01', enviadas: 20, recebidas: 8, novos: 5, total: 28 },
];

const mockBySender = [
  { name: 'Agente', value: 60 },
  { name: 'Contato', value: 40 },
];

const mockByAgent = [
  { name: 'Agente A', mensagens: 100 },
  { name: 'Agente B', mensagens: 50 },
];

const mockByType = [
  { name: 'WhatsApp', value: 80 },
  { name: 'SMS', value: 20 },
];

// O <svg> principal do recharts carrega class="recharts-surface" mais role;
// os ícones de legenda também são <svg>, mas sem role — o seletor abaixo
// pega só a superfície do gráfico, nunca o ícone do lucide nem da legenda.
function superficie(container: HTMLElement): SVGSVGElement {
  const svg = container.querySelector('svg.recharts-surface[role]');
  expect(svg).not.toBeNull();
  return svg as unknown as SVGSVGElement;
}

describe('ReportCharts — descrição textual acessível no SVG', () => {
  it('ComparisonSummaryChart: svg tem aria-label e filhos <title> e <desc>', () => {
    instalarRO();
    const { container } = render(
      <ComparisonSummaryChart
        data={[{ name: 'M1', atual: 10, anterior: 5 }]}
        isLoading={false}
      />,
    );
    const svg = superficie(container);
    expect(svg.getAttribute('aria-label')).toBe(
      'Gráfico de comparação de métricas: período atual versus anterior. Maior valor atual: 10 em M1.',
    );
    expect(svg.querySelector(':scope > title')?.textContent).toBe(
      'Gráfico de comparação de métricas',
    );
    expect((svg.querySelector(':scope > desc')?.textContent ?? '').length).toBeGreaterThan(0);
  });

  it('PeriodAreaChart: svg tem aria-label, <title> e <desc> com o label', () => {
    instalarRO();
    const { container } = render(
      <PeriodAreaChart
        data={mockDaily}
        label="Período Atual"
        dateLabel="01/01 - 02/01"
        gradientId="g-probe"
        color="hsl(var(--primary))"
        total={43}
        isLoading={false}
      />,
    );
    const svg = superficie(container);
    expect(svg.getAttribute('aria-label')).toBe(
      'Gráfico de área Período Atual. Total 43, máximo 28 em 02/01.',
    );
    expect(svg.querySelector(':scope > title')?.textContent).toContain('Período Atual');
    expect((svg.querySelector(':scope > desc')?.textContent ?? '').length).toBeGreaterThan(0);
  });

  it('DistributionPieChart: svg de pizza tem <title> e <desc>', () => {
    instalarRO();
    const { container } = render(
      <DistributionPieChart data={mockBySender} label="Distribuição Atual" isLoading={false} />,
    );
    const svg = superficie(container);
    expect(svg.getAttribute('aria-label')).toBe(
      'Gráfico de pizza Distribuição Atual. Maior fatia: Agente com 60.',
    );
    expect(svg.querySelector(':scope > title')?.textContent).toContain('Distribuição Atual');
    expect((svg.querySelector(':scope > desc')?.textContent ?? '').length).toBeGreaterThan(0);
  });

  it('DailyMessagesChart: área e pizza têm <title> e <desc> próprios', () => {
    instalarRO();
    const { container } = render(
      <DailyMessagesChart
        data={{ daily: mockDaily, bySender: mockBySender, byAgent: mockByAgent }}
        isLoading={false}
      />,
    );
    const svgs = [...container.querySelectorAll('svg.recharts-surface[role]')];
    expect(svgs.length).toBe(2);
    const area = svgs.find((svg) => svg.querySelector(':scope > title')?.textContent === 'Mensagens por dia');
    expect(area?.getAttribute('aria-label')).toBe(
      'Gráfico de mensagens enviadas e recebidas por dia. Máximo de enviadas: 20 em 02/01, de recebidas: 8 em 02/01.',
    );
    const pizza = svgs.find((svg) => svg.querySelector(':scope > title')?.textContent === 'Distribuição por remetente');
    expect(pizza?.getAttribute('aria-label')).toBe(
      'Gráfico de distribuição de remetentes. Maior remetente: Agente com 60.',
    );
    for (const svg of svgs) {
      expect(svg.getAttribute('aria-label')).toBeTruthy();
      expect((svg.querySelector(':scope > title')?.textContent ?? '').length).toBeGreaterThan(0);
      expect((svg.querySelector(':scope > desc')?.textContent ?? '').length).toBeGreaterThan(0);
    }
    const titulos = svgs.map((s) => s.querySelector(':scope > title')?.textContent);
    expect(titulos).toContain('Mensagens por dia');
    expect(titulos).toContain('Distribuição por remetente');
  });

  it('AgentsChart: svg tem <title> e <desc>', () => {
    instalarRO();
    const { container } = render(<AgentsChart data={mockByAgent} isLoading={false} />);
    const svg = superficie(container);
    expect(svg.getAttribute('aria-label')).toBe(
      'Gráfico de mensagens por agente. Maior volume: Agente A com 100 mensagens.',
    );
    expect(svg.querySelector(':scope > title')?.textContent).toBe('Mensagens por agente');
    expect((svg.querySelector(':scope > desc')?.textContent ?? '').length).toBeGreaterThan(0);
  });

  it('ContactsCharts: linha e pizza têm <title> e <desc> próprios; não há gráfico por tag', () => {
    instalarRO();
    const { container } = render(
      <ContactsCharts
        data={{ daily: mockDaily, byType: mockByType }}
        isLoading={false}
      />,
    );
    const svgs = [...container.querySelectorAll('svg.recharts-surface[role]')];
    expect(svgs.length).toBe(2);
    const porTitulo = (t: string) => svgs.find((svg) => svg.querySelector(':scope > title')?.textContent === t);
    expect(porTitulo('Novos contatos por dia')?.getAttribute('aria-label')).toBe(
      'Gráfico de novos contatos por dia. Máximo de novos contatos: 5 em 02/01.',
    );
    expect(porTitulo('Contatos por tipo')?.getAttribute('aria-label')).toBe(
      'Gráfico de contatos por tipo. Maior tipo: WhatsApp com 80.',
    );
    // A série/etiqueta saiu dos relatórios: nenhum gráfico nem texto por tag.
    expect(porTitulo('Contatos por tag')).toBeUndefined();
    expect(container.textContent).not.toMatch(/tag/i);
    for (const svg of svgs) {
      expect((svg.querySelector(':scope > desc')?.textContent ?? '').length).toBeGreaterThan(0);
    }
  });

  it('dados vazios: rótulo estático sem máximo (sem quebrar)', () => {
    instalarRO();
    const { container } = render(
      <ComparisonSummaryChart data={[]} isLoading={false} />,
    );
    const svg = superficie(container);
    expect(svg.getAttribute('aria-label')).toBe(
      'Gráfico de comparação de métricas: período atual versus anterior.',
    );
    const vazio = render(<AgentsChart data={[]} isLoading={false} />);
    expect(vazio.container.textContent).toContain('Nenhum dado disponível');
  });
});
