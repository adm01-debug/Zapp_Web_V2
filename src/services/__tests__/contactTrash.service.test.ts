import { describe, expect, it } from 'vitest';
import { classificarPrazo, mensagemDeErro } from '@/services/contactTrash.service';

/**
 * CT-086 — regra de retenção na tela. O número de dias vem do servidor
 * (`contacts_trash.days_left`); aqui só se decide o que a lixeira libera.
 */
describe('CT-086 lixeira de contatos', () => {
  it('mantém "Aguardando" enquanto houver dia restante', () => {
    expect(classificarPrazo(30)).toBe('Aguardando');
    expect(classificarPrazo(1)).toBe('Aguardando');
  });

  it('libera o expurgo definitivo no último dia (0 ou vencido)', () => {
    expect(classificarPrazo(0)).toBe('Expurgavel');
    expect(classificarPrazo(-3)).toBe('Expurgavel');
  });

  it('traduz a recusa do servidor em mensagem de negócio', () => {
    expect(mensagemDeErro({ message: 'Expurgo definitivo exige admin ou supervisor.' }))
      .toBe('Só admin ou supervisor pode apagar de vez.');
    expect(mensagemDeErro({ message: 'Nenhum contato elegivel: o expurgo definitivo so libera depois de 30 dias na lixeira.' }))
      .toBe('Ainda não dá para apagar de vez: o contato não cumpriu os 30 dias na lixeira.');
    expect(mensagemDeErro({ message: 'Nenhum contato restaurado: sem permissao ou o contato nao esta na lixeira.' }))
      .toBe('Nada foi restaurado: o contato saiu da lixeira ou está fora do seu alcance.');
  });

  it('nunca esconde a falha: mensagem desconhecida sobe como veio', () => {
    expect(mensagemDeErro({ message: 'timeout' })).toBe('timeout');
    expect(mensagemDeErro(null)).toBe('Não foi possível concluir a ação na lixeira.');
  });
});