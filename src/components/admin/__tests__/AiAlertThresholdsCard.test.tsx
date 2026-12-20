import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { mapLimiares, textoDoLimiar } from '@/hooks/admin/useAiAlertThresholds';

/**
 * `ai_alert_thresholds` decide quando um incidente de consumo de IA nasce, tem policy de
 * leitura para admin/supervisor e não tinha tela: o painel de anomalias mostrava o incidente
 * sem mostrar a régua.
 *
 * O que o teste protege é o achado que só aparece cruzando a tabela com a função: medido no
 * banco oficial em 20/12/2026, `ai_alert_tick` lê a tabela apenas para `(usuario, gasto)` e
 * `(capacidade, erros)`; a regra `(departamento, gasto)` está `habilitado = true` e nunca é
 * avaliada. A tela tem de dizer isso, senão repete a mentira da tabela.
 */

const estado = vi.hoisted(() => ({
  limiares: [] as unknown[],
  ligadasSemEfeito: 0,
  loading: false,
  isError: false,
  erro: null as string | null,
}));

vi.mock('@/hooks/admin/useAiAlertThresholds', async (importActual) => {
  const real = await importActual<typeof import('@/hooks/admin/useAiAlertThresholds')>();
  return {
    ...real,
    useAiAlertThresholds: () => ({ ...estado, refetch: vi.fn(), isRefetching: false }),
  };
});

const { AiAlertThresholdsCard } = await import('../AiAlertThresholdsCard');

function card() {
  return document.querySelector('[data-ai-limiares]');
}

beforeEach(() => {
  estado.limiares = [];
  estado.ligadasSemEfeito = 0;
  estado.loading = false;
  estado.isError = false;
  estado.erro = null;
});

describe('AiAlertThresholdsCard', () => {
  it('mostra carregamento', () => {
    estado.loading = true;
    render(<AiAlertThresholdsCard />);
    expect(card()?.getAttribute('data-ai-limiares')).toBe('carregando');
  });

  it('recusa de leitura não vira "nenhum limiar cadastrado"', () => {
    estado.isError = true;
    estado.erro = 'Sem permissão para ler os limiares.';
    render(<AiAlertThresholdsCard />);
    expect(card()?.getAttribute('data-ai-limiares')).toBe('falha');
    expect(screen.getByText('Sem permissão para ler os limiares.')).toBeInTheDocument();
    expect(
      screen.queryByText('Nenhum limiar cadastrado: nenhum alerta de consumo vai nascer.'),
    ).not.toBeInTheDocument();
  });

  it('avisa que tabela vazia significa nenhum alerta', () => {
    render(<AiAlertThresholdsCard />);
    expect(card()?.getAttribute('data-ai-limiares')).toBe('vazio');
    expect(
      screen.getByText('Nenhum limiar cadastrado: nenhum alerta de consumo vai nascer.'),
    ).toBeInTheDocument();
  });

  it('marca a regra ligada que o robô não avalia', () => {
    estado.limiares = [
      {
        escopo: 'departamento',
        sinal: 'gasto',
        alvoId: '*',
        limiar: 5000000,
        minSamples: 50,
        habilitado: true,
        atualizadoEm: '2026-12-08T15:29:26.398975+00:00',
        avaliadoPeloTick: false,
        motivoSemEfeito:
          'O resumo de consumo não separa gasto por departamento e não há nenhum departamento cadastrado: não existe o que medir.',
        unidade: 'tokens',
      },
      {
        escopo: 'usuario',
        sinal: 'gasto',
        alvoId: '*',
        limiar: 500000,
        minSamples: 10,
        habilitado: true,
        atualizadoEm: '2026-12-08T15:29:26.398975+00:00',
        avaliadoPeloTick: true,
        motivoSemEfeito: null,
        unidade: 'tokens',
      },
    ];
    estado.ligadasSemEfeito = 1;
    render(<AiAlertThresholdsCard />);

    expect(card()?.getAttribute('data-ai-limiares')).toBe('dados');
    expect(document.querySelector('[data-ligadas-sem-efeito="1"]')).not.toBeNull();
    expect(
      screen.getByText('1 regra está ligada mas o robô não a avalia: ela nunca vai gerar alerta.'),
    ).toBeInTheDocument();
    expect(document.querySelectorAll('[data-sem-efeito="sim"]')).toHaveLength(1);
    expect(screen.getByText('sem efeito')).toBeInTheDocument();
    expect(screen.getByText('valendo')).toBeInTheDocument();
    // "Sem efeito" sozinho nao diz o que fazer: a tela tem de dar o motivo.
    expect(
      screen.getByText(
        'O resumo de consumo não separa gasto por departamento e não há nenhum departamento cadastrado: não existe o que medir.',
      ),
    ).toBeInTheDocument();
    expect(document.querySelectorAll('[data-motivo-sem-efeito]')).toHaveLength(1);
  });
});

describe('textoDoLimiar — unidade vem do que a função compara', () => {
  it('gasto é confrontado com tokens da janela', () => {
    expect(
      textoDoLimiar({
        escopo: 'usuario',
        sinal: 'gasto',
        alvoId: '*',
        limiar: 500000,
        minSamples: 10,
        habilitado: true,
        atualizadoEm: null,
        avaliadoPeloTick: true,
        motivoSemEfeito: null,
        unidade: 'tokens',
      }),
    ).toBe('500.000 tokens na janela');
  });

  it('erros é fração, exibida como porcentagem', () => {
    expect(
      textoDoLimiar({
        escopo: 'capacidade',
        sinal: 'erros',
        alvoId: '*',
        limiar: 0.5,
        minSamples: 20,
        habilitado: true,
        atualizadoEm: null,
        avaliadoPeloTick: true,
        motivoSemEfeito: null,
        unidade: 'fracao',
      }),
    ).toBe('50% das chamadas');
  });
});

describe('mapLimiares', () => {
  it('marca avaliadoPeloTick só para os dois pares que ai_alert_tick lê', () => {
    const limiares = mapLimiares([
      { escopo: 'usuario', sinal: 'gasto', alvo_id: '*', limiar: '500000', min_samples: 10, habilitado: true },
      { escopo: 'capacidade', sinal: 'erros', alvo_id: '*', limiar: '0.5', min_samples: 20, habilitado: true },
      { escopo: 'departamento', sinal: 'gasto', alvo_id: '*', limiar: '5000000', min_samples: 50, habilitado: true },
    ]);

    // A regra ligada e não avaliada vem primeiro: é a que engana quem lê a tabela.
    expect(limiares[0].escopo).toBe('departamento');
    expect(limiares[0].avaliadoPeloTick).toBe(false);
    expect(limiares.filter((l) => l.avaliadoPeloTick)).toHaveLength(2);
  });

  it('explica por escopo por que a regra nao tem efeito', () => {
    const limiares = mapLimiares([
      { escopo: 'departamento', sinal: 'gasto', alvo_id: '*', limiar: '5000000', min_samples: 50, habilitado: true },
      { escopo: 'usuario', sinal: 'gasto', alvo_id: '*', limiar: '500000', min_samples: 10, habilitado: true },
      { escopo: 'capacidade', sinal: 'concorrencia', alvo_id: '*', limiar: '3', min_samples: 5, habilitado: true },
    ]);
    const porEscopo = new Map(limiares.map((l) => [`${l.escopo}|${l.sinal}`, l.motivoSemEfeito]));

    // Departamento tem motivo proprio: nao adianta mexer no tick, falta o dado.
    expect(porEscopo.get('departamento|gasto')).toBe(
      'O resumo de consumo não separa gasto por departamento e não há nenhum departamento cadastrado: não existe o que medir.',
    );
    expect(porEscopo.get('capacidade|concorrencia')).toBe(
      'O robô que cria os alertas não lê esta combinação de escopo e sinal.',
    );
    // Regra avaliada nao ganha motivo nenhum.
    expect(porEscopo.get('usuario|gasto')).toBeNull();
  });

  it('converte numeric que chega como texto', () => {
    const [limiar] = mapLimiares([
      { escopo: 'capacidade', sinal: 'erros', alvo_id: '*', limiar: '0.5', min_samples: '20', habilitado: true },
    ]);
    expect(limiar.limiar).toBe(0.5);
    expect(limiar.minSamples).toBe(20);
    expect(limiar.unidade).toBe('fracao');
  });

  it('aguenta payload não-array e linha nula', () => {
    expect(mapLimiares(null)).toHaveLength(0);
    expect(mapLimiares([null, 'x'])).toHaveLength(0);
  });
});
