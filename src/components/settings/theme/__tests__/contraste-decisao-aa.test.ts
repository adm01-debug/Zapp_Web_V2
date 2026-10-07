/**
 * SK04 (BACKLOG_VERIFICADO, item 499) — contraste: as duas metades da decisão.
 *
 * O cartão manda conferir se o defeito do SK04 ainda existe. Ele não é um defeito vivo: é um
 * par de decisões já registradas e já cumpridas pela base. Este arquivo prende a metade que
 * estava SEM guarda de execução — a outra metade já tem duas.
 *
 *   1. PRECEDÊNCIA (`#1416`, viva) — o alto contraste vence o preset: com a classe
 *      `.high-contrast` no `<html>`, `applyThemePreset` não pode deixar cor INLINE (estilo
 *      inline venceria a classe). Prendido por
 *      `src/components/theme/__tests__/HighContrastTokens.test.tsx` e, em navegador real,
 *      por `e2e/theme-alto-contraste.spec.ts` (projeto `chromium-theme`, roda no CI).
 *
 *   2. AJUSTE GLOBAL AA REVERTIDO (`#1435` → `#1458`) — o `#1435` punha um ajustador
 *      (`coresComContrasteAA`) entre o preset e o `<html>`: a primária da skin corporativa
 *      ia de `221 83% 53%` para `34%` no claro e `93%` no escuro, para fechar AA nos pares
 *      COMPOSTOS. O `#1458` desfez isso por decisão explícita do dono do produto —
 *      "a cor da skin aprovada vale mais que o AA daqueles 6 pares" — e a exigência de
 *      ≥3:1 dos pares sólidos (§68 de `presets.test.ts`) continua valendo. Este teste é a
 *      trava dessa decisão: **o preset tem de chegar ao `<html>` como ele é**.
 *
 * Por que ele existe: `tokens-sync.test.ts` compara ARQUIVO com ARQUIVO (`corporate` ×
 * `tokens.css`). Um ajustador que rode só em tempo de execução — exatamente a forma do
 * `#1435` — passa por ele sem acender nada (medido: 150 testes verdes com o ajustador de
 * volta no caminho) e a skin aprovada mudaria de cor em silêncio. Aqui a leitura é do
 * `<html>` depois da função real, e o azul aprovado está preso como valor: reaplicar o
 * ajuste global sem decisão nova volta a deixar isto VERMELHO.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { applyThemePreset, getPresetById, CSS_VARS_TO_APPLY } from '../presets';

/** Azul corporativo aprovado — catálogo em `presets.ts` e `tokens.css:119` / `tokens.css:415`. */
const APROVADO = '221 83% 53%';
/** Valores que o ajuste global AA do `#1435` escrevia no lugar do aprovado. */
const AJUSTE_AA_DO_1435 = { light: '221 83% 34%', dark: '221 83% 93%' } as const;

const corporate = getPresetById('corporate')!;

describe('SK04 — a skin aprovada vale mais que o ajuste global AA (decisão do #1458)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('style');
    document.documentElement.className = '';
  });

  it.each(['light', 'dark'] as const)(
    'no tema %s a primária chega ao <html> com o azul aprovado, não com o do ajuste AA',
    (mode) => {
      const aprovado = corporate[mode].primary;
      // A origem do valor está no código (catálogo do preset); o literal abaixo é a decisão:
      // mudar o azul aprovado é decisão de produto, não efeito colateral de um ajustador.
      expect(aprovado).toBe(APROVADO);

      applyThemePreset('corporate', mode, { persistCache: false });

      const inline = document.documentElement.style.getPropertyValue('--primary');
      expect(inline).toBe(aprovado);
      expect(inline).not.toBe(AJUSTE_AA_DO_1435[mode]);
    },
  );

  it.each(['light', 'dark'] as const)(
    'no tema %s nenhuma variável sai do preset: não há ajustador no caminho',
    (mode) => {
      applyThemePreset('corporate', mode, { persistCache: false });

      const divergentes = CSS_VARS_TO_APPLY.filter(
        (chave) =>
          document.documentElement.style.getPropertyValue(`--${chave}`) !== corporate[mode][chave],
      );
      expect(
        divergentes,
        'o DOM tem de receber o preset como ele é; ajuste de contraste global exige decisão nova',
      ).toEqual([]);
    },
  );

  it('a decisão não desmancha o alto contraste: com `.high-contrast` a cor não fica inline', () => {
    document.documentElement.classList.add('high-contrast');
    applyThemePreset('corporate', 'light', { persistCache: false });

    expect(document.documentElement.style.getPropertyValue('--primary')).toBe('');
  });
});
