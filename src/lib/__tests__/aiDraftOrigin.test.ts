import { describe, it, expect, beforeEach } from 'vitest';
import {
  markAiDraftOrigin,
  takeAiDraftOrigin,
  restoreAiDraftOrigin,
  clearAiDraftOrigin,
  discardAiDraftOriginUnlessText,
  __resetAiDraftOriginsForTests,
} from '../aiDraftOrigin';

describe('aiDraftOrigin (IA-080)', () => {
  beforeEach(() => __resetAiDraftOriginsForTests());

  it('take devolve a origem uma vez e apaga', () => {
    markAiDraftOrigin('c1', 'Olá', 'aba_ia');
    expect(takeAiDraftOrigin('c1')).toMatchObject({ text: 'Olá', source: 'aba_ia' });
    expect(takeAiDraftOrigin('c1')).toBeNull();
  });

  it('contato diferente não vê a origem', () => {
    markAiDraftOrigin('c1', 'Olá', 'radar');
    expect(takeAiDraftOrigin('c2')).toBeNull();
    expect(takeAiDraftOrigin('c1')?.text).toBe('Olá');
  });

  it('restore não sobrescreve origem mais nova', () => {
    markAiDraftOrigin('c1', 'antiga', 'aba_ia');
    const antiga = takeAiDraftOrigin('c1')!;
    markAiDraftOrigin('c1', 'nova', 'aba_ia');
    restoreAiDraftOrigin('c1', antiga);
    expect(takeAiDraftOrigin('c1')?.text).toBe('nova');

    restoreAiDraftOrigin('c1', antiga);
    expect(takeAiDraftOrigin('c1')?.text).toBe('antiga');
  });

  it('ignora contato vazio e texto em branco; clear descarta', () => {
    markAiDraftOrigin('', 'Olá', 'aba_ia');
    markAiDraftOrigin(null, 'Olá', 'aba_ia');
    markAiDraftOrigin('c1', '   ', 'aba_ia');
    expect(takeAiDraftOrigin('c1')).toBeNull();
    expect(takeAiDraftOrigin('')).toBeNull();

    markAiDraftOrigin('c1', 'Olá', 'aba_ia');
    clearAiDraftOrigin('c1');
    expect(takeAiDraftOrigin('c1')).toBeNull();
  });

  it('substituir o rascunho por outro texto (template, resposta rápida) descarta a marca', () => {
    markAiDraftOrigin('c1', 'Sugestão da IA', 'sugestao_ia');
    discardAiDraftOriginUnlessText('c1', 'Texto do template');
    expect(takeAiDraftOrigin('c1')).toBeNull();
  });

  it('substituir pelo próprio texto marcado (aba IA) mantém a marca', () => {
    markAiDraftOrigin('c1', 'Sugestão da aba IA', 'aba_ia');
    discardAiDraftOriginUnlessText('c1', 'Sugestão da aba IA');
    expect(takeAiDraftOrigin('c1')?.source).toBe('aba_ia');
  });
});
