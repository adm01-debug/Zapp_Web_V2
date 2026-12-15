import { describe, expect, it } from 'vitest';
import { hydrateTalkxInteractive, validateTalkxInteractive } from '../talkxInteractive';

describe('hydrateTalkxInteractive (X123)', () => {
  it('restaura botoes e enquete gravados', () => {
    const botoes = { buttons: [{ type: 'reply' as const, label: 'Quero' }] };
    expect(hydrateTalkxInteractive(botoes)).toEqual(botoes);
    const enquete = { poll: { question: 'Como foi?', options: ['Bom', 'Ruim'] } };
    expect(hydrateTalkxInteractive(enquete)).toEqual(enquete);
  });

  it('trata o vazio da coluna como sem CTA', () => {
    expect(hydrateTalkxInteractive(null)).toBeNull();
    expect(hydrateTalkxInteractive(undefined)).toBeNull();
    expect(hydrateTalkxInteractive({})).toBeNull();
    expect(hydrateTalkxInteractive({ buttons: [] })).toBeNull();
  });

  it('descarta valor que nao tem forma de CTA', () => {
    expect(
      hydrateTalkxInteractive({
        buttons: [{ type: 'reply', label: 'Quero' }],
        poll: { question: 'Como foi?', options: ['Bom', 'Ruim'] },
      }),
    ).toBeNull();
    expect(hydrateTalkxInteractive('{"buttons":[]}')).toBeNull();
  });

  it('o que sai da hidratacao passa no validador do passo 2', () => {
    const restaurado = hydrateTalkxInteractive({ poll: { question: 'Como foi?', options: ['Bom', 'Ruim'] } });
    expect(validateTalkxInteractive(restaurado).ok).toBe(true);
  });
});
