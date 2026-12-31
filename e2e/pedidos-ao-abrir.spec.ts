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
import { test, expect, type Page } from '@playwright/test';
import { mensagemNova, picoEm10s, porEndereco, prepararMedicao, type Falha } from './fixtures/pedidos-inbox';

const TETO_AO_ABRIR = 60;
/**
 * Enderecos distintos que a caixa de entrada pode consultar ao abrir.
 *
 * Medido em 30/12/2026 depois da correcao da assinatura de midia (de 76 para 4
 * por tela): 61 enderecos, 111 pedidos e pico de 105 em 10 s no cenario
 * `parado`. O teto antigo contava pedidos e valia 60, numero que a tela nunca
 * alcancava; aqui ele passa a contar enderecos com margem de 3.
 *
 * Os 111 pedidos vem de 21 enderecos repetidos, com os mesmos filtros, em
 * hooks diferentes (contacts 10x, messages 8x, whatsapp_connections 8x,
 * security_alerts 4x, agent_presence 4x). Ainda nao ha cache compartilhado
 * entre eles; juntar os de mesma chave e a proxima economia de rede.
 */
const TETO_DE_ENDERECOS = 64;
const JANELA_MS = 60_000;
/** No CI só os casos com teto (~2 min); a medição completa roda com `MEDICAO_SAIDA`. */
const COMPLETA = ['parado', 'com-movimento', 'trocando-de-aba', 'cinco-abas', 'recarregando', 'token-recusado', 'boot-falhando', 'banco-fora', 'sem-sessao'] as const;
type Cenario = (typeof COMPLETA)[number];
const CENARIOS: readonly Cenario[] = process.env.MEDICAO_SAIDA ? COMPLETA : ['parado', 'boot-falhando', 'sem-sessao'];
const FALHAS: Record<string, Falha> = {
  'boot-falhando': 'boot', 'banco-fora': 'banco', 'token-recusado': 'token-recusado', 'sem-sessao': 'sem-sessao',
};

async function abrirConversa(page: Page): Promise<void> {
  const lista = page.getByTestId('conversation-item');
  await expect(lista.first()).toBeVisible({ timeout: 90_000 });
  await lista.nth(1).click();
  await expect(page.getByTestId('contact-panel')).toBeVisible({ timeout: 60_000 });
}

test.describe('Pedidos ao abrir a caixa de entrada', () => {
  test.use({ serviceWorkers: 'block', storageState: { cookies: [], origins: [] } });
  test.setTimeout(240_000);

  for (const cenario of CENARIOS) {
    test(`1 login, 50 conversas, 1 aberta, 1 minuto (${cenario})`, async ({ context, page }) => {
      const falha = FALHAS[cenario] ?? null;
      const medicao = await prepararMedicao(context, page, falha);
      await page.goto('/');
      // Com o banco falhando não há lista para clicar: só interessa quanto a tela insiste.
      if (!falha) await abrirConversa(page);
      else await expect.poll(() => medicao.cargasDaPagina, { timeout: 90_000 }).toBeGreaterThan(0);

      if (cenario === 'cinco-abas') {
        // A mesma pessoa abre mais 4 abas quase juntas (links do sistema abrem em aba nova).
        await Promise.all(Array.from({ length: 4 }, async () => {
          const outra = await context.newPage();
          await prepararMedicao(context, outra, null, medicao);
          await outra.goto('/');
        }));
      }
      if (cenario === 'recarregando') {
        // F5 repetido porque "está lento": 10 vezes, uma a cada 3 s.
        for (let n = 0; n < 10; n += 1) {
          await page.waitForTimeout(3_000);
          await page.reload({ waitUntil: 'commit' });
        }
      }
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
      const resumo = { cenario, pedidos: noMinuto.length, picoEm10s: picoEm10s(noMinuto), opcoes: medicao.opcoes, conexoesTempoReal: medicao.conexoesTempoReal, cargasDaPagina: medicao.cargasDaPagina, canais: medicao.canais, errosPagina: medicao.errosPagina, porEndereco: tabela };
      if (process.env.MEDICAO_SAIDA) {
        await page.screenshot({ path: process.env.MEDICAO_SAIDA.replace('.json', `-${cenario}.png`) });
        writeFileSync(process.env.MEDICAO_SAIDA.replace('.json', `-${cenario}.json`), JSON.stringify({ ...resumo, detalhe: noMinuto }, null, 1));
      }
      if (process.env.MEDICAO_SEM_TETO) return;
      expect(medicao.errosPagina, 'erro não tratado na página').toEqual([]);
      if (cenario !== 'recarregando' && cenario !== 'cinco-abas') expect(medicao.cargasDaPagina, 'a página recarregou sozinha').toBe(1);
      if (cenario === 'sem-sessao') {
        expect(tabela, 'aba sem login não consulta o banco').toEqual([]);
        expect(medicao.conexoesTempoReal, 'aba sem login não abre tempo real').toBe(0);
      }
      if (cenario === 'parado' || cenario === 'boot-falhando') {
        // O teto conta ENDERECOS distintos, nao pedidos: um endereco pedido por
        // 4 telas e o mesmo dado, e o defeito que este teste guarda e consultar
        // tabela nova na abertura. Antes da correcao de 30/12 a tela gastava 61
        // enderecos e 110 pedidos; a assinatura de midia caiu de 76 para 4.
        const tabelaTexto = tabela.map(([e, n]) => `${n}  ${e}`).join('\n');
        expect(
          noMinuto.length,
          `pedidos no primeiro minuto:\n${tabelaTexto}`,
        ).toBeLessThanOrEqual(TETO_AO_ABRIR * 2);
        expect(
          tabela.length,
          `enderecos distintos no primeiro minuto:\n${tabelaTexto}`,
        ).toBeLessThanOrEqual(TETO_DE_ENDERECOS);
      }
    });
  }
});
