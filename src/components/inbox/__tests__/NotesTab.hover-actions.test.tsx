import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HOVER_REVEAL_TAP } from '../hoverActions';

/**
 * IA-094 — os botões da promessa (criar tarefa / definir condição) entraram no
 * NotesTab reusando `HOVER_REVEAL_TAP`, então o ponto que o contrato do U1
 * contava com 3 camadas passou a ter 5. O contrato do U1 continua valendo:
 * toda camada de ação da tela passa pela constante (nada de
 * `opacity-0 group-hover:opacity-100` solto) e o total não regride.
 */

const CAMADAS = 5;

describe('tabs/NotesTab.tsx — camadas de ação', () => {
  const corpo = readFileSync(resolve(__dirname, '../tabs/NotesTab.tsx'), 'utf8')
    .replace(/^import .*HOVER_REVEAL.*$/gm, '');

  it(`usa hoverActions nas ${CAMADAS} camadas`, () => {
    expect(corpo.match(/HOVER_REVEAL(_TAP)?/g) ?? []).toHaveLength(CAMADAS);
  });

  it(`toda camada leva o padrão inteiro de ${HOVER_REVEAL_TAP ? 'toque e teclado' : 'hover'}`, () => {
    expect(corpo).not.toContain('opacity-0 group-hover:opacity-100');
    // Cada uso é a constante TAP (o padrão que também atende o toque).
    expect(corpo.match(/HOVER_REVEAL_TAP/g) ?? []).toHaveLength(CAMADAS);
  });
});