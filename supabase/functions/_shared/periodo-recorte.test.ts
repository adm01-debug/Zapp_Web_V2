/**
 * IA-062 (fechamento) — recorte resolvido no SERVIDOR.
 *
 * `resolveMessageWindow` traduz o modo escolhido na tela em janela de leitura;
 * `loadWindowMessages` lê essa janela com os mesmos tetos e máscara do
 * `loadPeriodMessages`. Regras fixadas: "qualquer data" não corta, "personalizado"
 * respeita as duas pontas, "última interação" para no gap de sessão (4h) e data
 * inválida nunca vira silenciosamente "sem corte" no modo personalizado.
 */
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
<<<<<<< HEAD
import { loadWindowMessages, resolveMessageWindow } from './ai-conversation-pipeline.ts';
import { conteudoParaIA } from './conteudo-para-ia.ts';
=======
import { enrichTurnContent, loadWindowMessages, resolveMessageWindow } from './ai-conversation-pipeline.ts';
>>>>>>> 72e754eafc4 (feat: entrega o codigo real das 6 PRs em conflito (nao-doc))

const AGORA = new Date('2026-12-12T15:00:00.000Z');

Deno.test('modo all não impõe corte nenhum', () => {
  assertEquals(resolveMessageWindow({ periodMode: 'all', periodDays: 7 }, AGORA), {});
});

Deno.test('modo last_interaction pede a leitura até o início da sessão', () => {
  assertEquals(resolveMessageWindow({ periodMode: 'last_interaction' }, AGORA), { lastInteraction: true });
});

Deno.test('modo custom usa as duas pontas informadas', () => {
  const janela = resolveMessageWindow({
    periodMode: 'custom',
    periodStart: '2026-10-01T03:00:00.000Z',
    periodEnd: '2026-10-06T02:59:59.999Z',
  }, AGORA);
  assertEquals(janela.since, '2026-10-01T03:00:00.000Z');
  assertEquals(janela.until, '2026-10-06T02:59:59.999Z');
});

Deno.test('modo custom sem pontas válidas mantém a janela aberta', () => {
  assertEquals(resolveMessageWindow({ periodMode: 'custom', periodStart: 'nao-e-data' }, AGORA), {
    since: null,
    until: null,
  });
});

Deno.test('periodMode ausente continua sendo o modo de dias (compatibilidade)', () => {
  const janela = resolveMessageWindow({ periodDays: 7, periodStart: '2026-12-10T03:00:00.000Z' }, AGORA);
  assertEquals(janela.since, '2026-12-10T03:00:00.000Z');
  assertEquals(janela.until, undefined);
});

type Linha = { id: string; sender: string; content: string; created_at: string };

function fakeClient(linhas: Linha[], filtros: { gte?: string; lte?: string } = {}) {
  return {
    from() {
      const q = {
        select: () => q,
        eq: () => q,
        or: () => q,
        in: () => q,
        gte: (campo: string, valor: string) => { filtros.gte = valor; return q; },
        lte: (campo: string, valor: string) => { filtros.lte = valor; return q; },
        order: () => q,
        range: (de: number, ate: number) => {
          let filtradas = linhas;
          if (filtros.gte) filtradas = filtradas.filter((l) => l.created_at >= filtros.gte!);
          if (filtros.lte) filtradas = filtradas.filter((l) => l.created_at <= filtros.lte!);
          const desc = [...filtradas].sort((a, b) => b.created_at.localeCompare(a.created_at));
          return Promise.resolve({ data: desc.slice(de, ate + 1), error: null });
        },
      };
      return q;
    },
  } as never;
}

const h = (hora: number, dia = 12) => `2026-12-${String(dia).padStart(2, '0')}T${String(hora).padStart(2, '0')}:00:00.000Z`;

Deno.test('last_interaction devolve só a sessão contínua mais recente', async () => {
  // 3 mensagens de hoje em sequência e 2 de ontem, com gap > 4h entre os grupos.
  const linhas: Linha[] = [
    { id: '1', sender: 'contact', content: 'anteontem', created_at: h(9, 10) },
    { id: '2', sender: 'agent', content: 'anteontem resposta', created_at: h(10, 10) },
    { id: '3', sender: 'contact', content: 'hoje 1', created_at: h(8) },
    { id: '4', sender: 'agent', content: 'hoje 2', created_at: h(9) },
    { id: '5', sender: 'contact', content: 'hoje 3', created_at: h(10) },
  ];
  const conversa = await loadWindowMessages(fakeClient(linhas), 'contato', { lastInteraction: true });
  assertEquals(conversa.map((m) => m.content), ['hoje 1', 'hoje 2', 'hoje 3']);
});

Deno.test('last_interaction sem gap devolve tudo em ordem cronológica', async () => {
  const linhas: Linha[] = [
    { id: '1', sender: 'contact', content: 'a', created_at: h(8) },
    { id: '2', sender: 'agent', content: 'b', created_at: h(9) },
  ];
  const conversa = await loadWindowMessages(fakeClient(linhas), 'contato', { lastInteraction: true });
  assertEquals(conversa.map((m) => m.content), ['a', 'b']);
});

Deno.test('janela com since e until corta as pontas', async () => {
  const linhas: Linha[] = [
    { id: '1', sender: 'contact', content: 'antes', created_at: h(1) },
    { id: '2', sender: 'contact', content: 'dentro', created_at: h(12) },
    { id: '3', sender: 'agent', content: 'depois', created_at: h(20, 13) },
  ];
  const conversa = await loadWindowMessages(fakeClient(linhas), 'contato', {
    since: h(6),
    until: h(18),
  });
  assertEquals(conversa.map((m) => m.content), ['dentro']);
});

Deno.test('sem janela (qualquer data) lê o histórico inteiro disponível', async () => {
  const linhas: Linha[] = [
    { id: '1', sender: 'contact', content: 'a', created_at: h(1, 1) },
    { id: '2', sender: 'agent', content: 'b', created_at: h(2, 2) },
  ];
  const conversa = await loadWindowMessages(fakeClient(linhas), 'contato', {});
  assertEquals(conversa.map((m) => m.content), ['a', 'b']);
});


Deno.test('IA-139 no servidor: áudio entra pela transcrição, mascarada', async () => {
  const linhas = [
    {
      id: 'a1',
      sender: 'contact',
      content: '[Áudio]',
      message_type: 'audio',
      transcription: 'meu cpf é 123.456.789-09, pode mandar a proposta',
      created_at: h(10),
    },
  ];
  const conversa = await loadWindowMessages(fakeClient(linhas as never), 'contato', {});
  assertEquals(conversa.length, 1);
  const conteudo = conversa[0].content ?? '';
  assertEquals(conteudo.startsWith('Áudio transcrito: '), true);
  assertEquals(conteudo.includes('pode mandar a proposta'), true);
  assertEquals(conteudo.includes('123.456.789'), false);
});

Deno.test('IA-139 no servidor: documento usa o nome do arquivo', () => {
  assertEquals(
<<<<<<< HEAD
    conteudoParaIA({ content: '[Documento]', message_type: 'document', media_filename: 'proposta.pdf' }),
    'Documento proposta.pdf',
  );
  assertEquals(
    conteudoParaIA({ content: '[Imagem]', message_type: 'image', caption: 'foto do produto' }),
    'Imagem com legenda: foto do produto',
  );
  assertEquals(conteudoParaIA({ content: 'texto puro' }), 'texto puro');
=======
    enrichTurnContent({ content: '[Documento]', message_type: 'document', media_filename: 'proposta.pdf' }),
    'Documento proposta.pdf',
  );
  assertEquals(
    enrichTurnContent({ content: '[Imagem]', message_type: 'image', caption: 'foto do produto' }),
    'Imagem com legenda: foto do produto',
  );
  assertEquals(enrichTurnContent({ content: 'texto puro' }), 'texto puro');
>>>>>>> 72e754eafc4 (feat: entrega o codigo real das 6 PRs em conflito (nao-doc))
});
