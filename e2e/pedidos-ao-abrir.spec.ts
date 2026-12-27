/**
 * Teto de pedidos ao abrir a caixa de entrada (1 login, 50 conversas, 1 aberta, 1º minuto).
 *
 * Em 22/12/2026 um único login levou o banco de 316 para 1.564 pedidos por minuto e ele
 * caiu por 55 minutos. Este teste conta, com a rede simulada, o que a tela pede no primeiro
 * minuto e falha acima do teto — quem somar um pedido por foto, por conversa ou por
 * componente descobre aqui, não em produção.
 *
 * `MEDICAO_SAIDA=<arquivo.json>` grava os pedidos um a um; `MEDICAO_SEM_TETO=1` só mede.
 */
import { writeFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { mensagemNova, porEndereco, prepararMedicao } from './fixtures/pedidos-inbox';

const TETO_AO_ABRIR = 60;
const JANELA_MS = 60_000;

test.describe('Pedidos ao abrir a caixa de entrada', () => {
  test.use({ serviceWorkers: 'block', storageState: { cookies: [], origins: [] } });
  test.setTimeout(240_000);

  for (const cenario of ['parado', 'com-movimento', 'trocando-de-aba'] as const) {
    test(`1 login, 50 conversas, 1 aberta, 1 minuto (${cenario})`, async ({ context, page }) => {
      const medicao = await prepararMedicao(context, page);
      await page.goto('/');
      const lista = page.getByTestId('conversation-item');
      await expect(lista.first()).toBeVisible({ timeout: 90_000 });
      await lista.nth(1).click();
      await expect(page.getByTestId('contact-panel')).toBeVisible({ timeout: 60_000 });

      if (cenario === 'com-movimento') {
        // 20 mensagens de cliente e 40 recibos em ~40 s: o movimento normal de uma equipe.
        for (let n = 0; n < 20; n += 1) {
          const nova = mensagemNova(n);
          medicao.emitir('messages', 'INSERT', nova);
          await page.waitForTimeout(700);
          for (const status of ['delivered', 'read']) {
            medicao.emitir('messages', 'UPDATE', { ...nova, id: nova.id, sender: 'agent', status }, { id: nova.id });
            await page.waitForTimeout(650);
          }
        }
      }
      if (cenario === 'trocando-de-aba') {
        // 10 idas e vindas em ~40 s (WhatsApp, planilha, Zapp): cada volta não pode refazer a abertura.
        const visibilidade = (estado: 'hidden' | 'visible') => page.evaluate((valor) => {
          Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => valor });
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => valor === 'hidden' });
          document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
        }, estado);
        for (let n = 0; n < 10; n += 1) {
          await visibilidade('hidden');
          await page.waitForTimeout(2_000);
          await visibilidade('visible');
          await page.waitForTimeout(2_000);
        }
      }
      // O minuto conta a partir do primeiro pedido, não do tempo de carga do servidor de teste.
      const primeiro = medicao.pedidos[0]?.t ?? 0;
      await page.waitForTimeout(Math.max(0, primeiro + JANELA_MS - (Date.now() - medicao.inicio)));

      const noMinuto = medicao.pedidos.filter((p) => p.t - primeiro <= JANELA_MS);
      const tabela = porEndereco(noMinuto);
      const resumo = { cenario, pedidos: noMinuto.length, opcoes: medicao.opcoes, conexoesTempoReal: medicao.conexoesTempoReal, canais: medicao.canais, errosPagina: medicao.errosPagina, porEndereco: tabela };
      if (process.env.MEDICAO_SAIDA) {
        writeFileSync(process.env.MEDICAO_SAIDA.replace('.json', `-${cenario}.json`), JSON.stringify({ ...resumo, detalhe: noMinuto }, null, 1));
      }
      expect(medicao.errosPagina, 'erro não tratado na página').toEqual([]);
      if (cenario === 'parado' && !process.env.MEDICAO_SEM_TETO) {
        expect(noMinuto.length, `pedidos no primeiro minuto:\n${tabela.map(([e, n]) => `${n}  ${e}`).join('\n')}`).toBeLessThanOrEqual(TETO_AO_ABRIR);
      }
    });
  }
});
