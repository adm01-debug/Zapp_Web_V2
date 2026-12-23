/**
 * T75 / parte de baixo ? o resto do modulo de Telefonia sob `prefers-reduced-motion`.
 *
 * O `telefoniaMotion.test.tsx` cobre o aceite literal do plano (KPI em 150 ms,
 * troca de painel em 120 ms, `whileTap` de 0,98). Esta parte cobre os
 * componentes que ficaram sem guarda na primeira passada e continuavam se
 * mexendo para quem desliga animacoes:
 *
 *  - `Keypad` (T58): cada tecla respondia ao toque (`whileTap` 0,92);
 *  - `DialPad`: o bloco da chamada entrava/saia com escala.
 *
 * O que se mede e o DOM que o framer-motion realmente pinta: `motion` embrulhado
 * para expor `data-motion-duracao` e `data-while-tap` (mesma tecnica do teste
 * irmao), com o hook `useReducedMotion` substituido -- ele le um singleton que
 * so inicializa uma vez, entao trocar o `matchMedia` no meio do arquivo nao pega.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ComponentType } from 'react';
import { cleanup, render, screen } from '@testing-library/react';

const reduzirMovimento = vi.hoisted(() => ({ value: false }));

type Componente = ComponentType<Record<string, unknown>>;

vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  const mapa = new Map<string, Componente>();
  const embrulhar = (Real: Componente): Componente => (props) => {
    const tap = props.whileTap as { scale?: number } | undefined;
    const duracao = (props.transition as { duration?: number } | undefined)?.duration;
    return (
      <Real
        {...props}
        data-while-tap={tap ? `scale:${String(tap.scale)}` : 'nenhum'}
        data-motion-duracao={duracao === undefined ? 'nenhuma' : String(duracao)}
      />
    );
  };
  const motion = new Proxy(actual.motion as unknown as Record<string, Componente>, {
    get(alvo, tag) {
      if (typeof tag !== 'string') return Reflect.get(alvo, tag) as Componente;
      if (!mapa.has(tag)) mapa.set(tag, embrulhar(alvo[tag]));
      return mapa.get(tag) as Componente;
    },
  });
  return {
    ...actual,
    motion: motion as unknown as typeof actual.motion,
    useReducedMotion: () => reduzirMovimento.value,
  };
});

import { Keypad } from '../Keypad';
import { DialPad } from '../DialPad';

/** O `<motion.div>` que anima o bloco da chamada (o pai do conteudo do Card). */
const blocoDaChamada = (container: HTMLElement) =>
  container.querySelector('[data-motion-duracao]') as HTMLElement;

beforeEach(() => {
  reduzirMovimento.value = false;
});
afterEach(cleanup);

describe('T75 ? Keypad responde ao toque so quando ha movimento', () => {
  it('com movimento, cada tecla tem whileTap de 0,92', () => {
    render(<Keypad mode="dtmf" onKey={vi.fn()} />);

    const teclas = document.querySelectorAll('[aria-label="1"]');
    expect(teclas.length).toBe(1);
    expect(teclas[0].getAttribute('data-while-tap')).toBe('scale:0.92');
  });

  it('com movimento reduzido, nenhuma tecla reage ao toque', () => {
    reduzirMovimento.value = true;
    render(<Keypad mode="dtmf" onKey={vi.fn()} />);

    for (const digito of ['0', '5', '9', '#', '*']) {
      expect(document.querySelector(`[aria-label="${digito}"]`)?.getAttribute('data-while-tap'), digito).toBe('nenhum');
    }
  });
});

describe('T75 ? bloco da chamada do DialPad: 120 ms e entrada', () => {
  const props = {
    sipStatus: 'registered' as const,
    isMuted: false,
    currentNumber: '+55119999****',
    callDirection: 'outbound' as const,
    onConnect: vi.fn(),
    onDisconnect: vi.fn(),
    onCall: vi.fn(),
    onHangUp: vi.fn(),
    onAcceptIncoming: vi.fn(),
    onToggleMute: vi.fn(),
    onDTMF: vi.fn(),
  };

  it('a chamada ativa entra em 0,12 s', () => {
    const { container } = render(<DialPad {...props} callStatus="active" callDuration={12} />);

    const bloco = blocoDaChamada(container);
    expect(bloco).not.toBeNull();
    expect(bloco.getAttribute('data-motion-duracao')).toBe('0.12');
  });

  it('com movimento reduzido o bloco nasce no lugar, com transicao de duracao 0', () => {
    reduzirMovimento.value = true;
    const { container } = render(<DialPad {...props} callStatus="active" callDuration={12} />);

    const bloco = blocoDaChamada(container);
    expect(bloco.getAttribute('data-motion-duracao')).toBe('0');
  });
});
