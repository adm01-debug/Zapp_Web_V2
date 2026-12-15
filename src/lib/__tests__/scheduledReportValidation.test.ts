import { describe, expect, it } from 'vitest';
import {
  MAX_RECIPIENTS_PER_REPORT,
  parseRecipientList,
  recipientError,
  validateScheduledReportForm,
} from '@/lib/scheduledReportValidation';

const base = {
  name: 'Performance semanal',
  report_type: 'performance',
  frequency: 'weekly',
  recipients: 'ana@promobrindes.com.br',
};

describe('parseRecipientList', () => {
  it('aceita vírgula, ponto e vírgula e quebra de linha, normalizando caixa', () => {
    expect(parseRecipientList(' Ana@PromoBrindes.com.br ,\nbia@promobrindes.com.br;')).toEqual([
      'ana@promobrindes.com.br',
      'bia@promobrindes.com.br',
    ]);
  });

  it('remove repetições (o mesmo endereço não conta duas vezes no limite)', () => {
    expect(parseRecipientList('a@promobrindes.com.br, A@promobrindes.com.br')).toEqual(['a@promobrindes.com.br']);
  });
});

describe('recipientError', () => {
  it('aceita email do domínio da empresa', () => {
    expect(recipientError('ana@promobrindes.com.br')).toBeNull();
  });

  it('recusa domínio externo com mensagem que diz o domínio permitido', () => {
    expect(recipientError('ana@gmail.com')).toContain('@promobrindes.com.br');
  });

  it('recusa endereço sem formato de email', () => {
    expect(recipientError('ana@promobrindes')).toContain('email válido');
  });

  it('recusa subdomínio (match é exato, igual à edge)', () => {
    expect(recipientError('ana@mail.promobrindes.com.br')).not.toBeNull();
  });
});

describe('validateScheduledReportForm', () => {
  it('formulário válido não tem erro', () => {
    expect(validateScheduledReportForm(base)).toEqual({});
  });

  it('exige nome', () => {
    expect(validateScheduledReportForm({ ...base, name: '   ' }).name).toBeDefined();
  });

  it('recusa tipo e frequência fora do vocabulário do banco', () => {
    const erros = validateScheduledReportForm({ ...base, report_type: 'x', frequency: 'hourly' });
    expect(erros.report_type).toBeDefined();
    expect(erros.frequency).toBeDefined();
  });

  it('exige ao menos um destinatário', () => {
    expect(validateScheduledReportForm({ ...base, recipients: ' , ' }).recipients).toBe(
      'Informe ao menos um destinatário',
    );
  });

  it('aponta o primeiro destinatário inválido', () => {
    expect(
      validateScheduledReportForm({ ...base, recipients: 'ana@promobrindes.com.br, bia@gmail.com' }).recipients,
    ).toContain('bia@gmail.com');
  });

  it(`bloqueia acima de ${MAX_RECIPIENTS_PER_REPORT} destinatários`, () => {
    const muitos = Array.from({ length: MAX_RECIPIENTS_PER_REPORT + 1 }, (_, i) => `p${i}@promobrindes.com.br`).join(',');
    expect(validateScheduledReportForm({ ...base, recipients: muitos }).recipients).toContain('Máximo de 20');
  });

  it(`aceita exatamente ${MAX_RECIPIENTS_PER_REPORT} destinatários`, () => {
    const limite = Array.from({ length: MAX_RECIPIENTS_PER_REPORT }, (_, i) => `p${i}@promobrindes.com.br`).join(',');
    expect(validateScheduledReportForm({ ...base, recipients: limite })).toEqual({});
  });
});
