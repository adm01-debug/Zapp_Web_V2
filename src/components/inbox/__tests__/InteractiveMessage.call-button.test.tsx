/**
 * R2-INB-003 (t_4f478510) — o construtor passou a emitir botões com o tipo
 * canônico da Evolution ('reply' | 'url' | 'call'). O renderizador de mensagens
 * interativas só conhecia 'phone' para o link de ligação: um botão 'call' saía
 * sem ícone e o clique não abria o discador.
 *
 * Prova (vermelho antes / verde depois): clicar num botão type='call' abre a
 * chamada pela central (Hello) com o número, e o alias legado 'phone' continua
 * funcionando. `tel:` só sobra como fallback quando o número não é discável —
 * ligar direto pelo aparelho sai sem gravação e sem histórico.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { InteractiveMessageDisplay } from '@/components/inbox/InteractiveMessage';

function mensagem(tipo: 'call' | 'phone') {
  return {
    type: 'buttons' as const,
    body: 'Fale com o time',
    buttons: [{ id: 'btn_1', title: 'Ligar agora', type: tipo, phoneNumber: '5511999990001' }],
  };
}

describe('InteractiveMessageDisplay — botão de ligação (R2-INB-003)', () => {
  const openSpy = vi.fn();

  beforeEach(() => {
    openSpy.mockReset();
    vi.stubGlobal('open', openSpy);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("abre o discador para o tipo canônico 'call'", () => {
    render(<InteractiveMessageDisplay interactive={mensagem('call')} isSent={false} />);
    screen.getByRole('button', { name: /ligar agora/i }).click();

    expect(openSpy).toHaveBeenCalledTimes(1);
    const [url, alvo] = openSpy.mock.calls[0] as [string, string];
    expect(url).toContain('/calls?');
    expect(url).toContain('tel=5511999990001');
    expect(url).toContain('origem=zapp');
    expect(alvo).toBe('_blank');
  });

  it("mantém o alias legado 'phone' funcionando", () => {
    render(<InteractiveMessageDisplay interactive={mensagem('phone')} isSent={false} />);
    screen.getByRole('button', { name: /ligar agora/i }).click();

    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(openSpy.mock.calls[0][0]).toContain('tel=5511999990001');
  });

  it('número não discável cai no discador do aparelho em vez de link quebrado', () => {
    const semNumero = {
      type: 'buttons' as const,
      body: 'Fale com o time',
      buttons: [{ id: 'btn_1', title: 'Ligar agora', type: 'call' as const, phoneNumber: 'abc' }],
    };
    render(<InteractiveMessageDisplay interactive={semNumero} isSent={false} />);
    screen.getByRole('button', { name: /ligar agora/i }).click();

    expect(openSpy).toHaveBeenCalledWith('tel:abc', '_self');
  });
});
