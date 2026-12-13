import { describe, expect, it } from 'vitest';
import { catalogSummary, featureState, sections, totalFeatures } from '@/components/docs/featuresSectionsData';

// C-17 — o catálogo "Funcionalidades do Sistema" anunciava como ativos um carrinho de
// compras e um hook de carrinho que não existem no app (nenhum useCart/carrinho em
// src/). Os dois saíram da lista. O registro de CSAT 1-5 (useCSAT) e o agendamento de
// mensagens (cron dispatch-scheduled-messages ativo em produção) existem e continuam.
const todos = sections.flatMap((section) => section.items);

describe('featuresSectionsData — só anuncia o que existe (C-17)', () => {
  it('não lista carrinho de compras nem hook do carrinho', () => {
    expect(todos).not.toContain('Carrinho de compras');
    expect(todos).not.toContain('Hook do carrinho');
  });

  // L-21/L-22: mesma regra, outros dois itens que o catálogo anunciava sem existir
  // no app — "Mensagem de pagamento (PIX)" (nenhum PaymentMessage envia cobrança) e
  // "Gerador de avatar por IA" (AIAvatarGenerator foi removido, sem equivalente).
  it('não lista mensagem de pagamento nem gerador de avatar por IA', () => {
    expect(todos).not.toContain('Mensagem de pagamento');
    expect(todos).not.toContain('Mensagem de pagamento (PIX, status)');
    expect(todos).not.toContain('Gerador de avatar por IA');
  });

  it('mantém os itens que existem de verdade', () => {
    for (const item of [
      'Pesquisa de satisfação (1-5 estrelas)',
      'Agendar mensagem para envio futuro',
      'Catálogo de produtos',
      'Gerenciador de templates WhatsApp',
    ]) {
      expect(todos).toContain(item);
      expect(featureState(item)).toBe('active');
    }
  });

  it('o resumo conta exatamente os itens listados', () => {
    const resumo = catalogSummary();
    expect(resumo.total).toBe(todos.length);
    expect(resumo.total).toBe(totalFeatures);
    expect(resumo.active + resumo.disabled).toBe(resumo.total);
  });
});
