import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';

import {
  classificarCard,
  extrairReferencias,
  normalizarEstado,
  parseCard,
  renderRelatorio,
} from './reconciliar-ledger.mjs';

const CARD_EXEMPLO = [
  '# C-09 — "Histórico de envio" de mensagem',
  '',
  '- **Estado**: PARCIAL',
  '',
  '- **Existe hoje** (evidência da auditoria): MessageSendHistorySheet.tsx só em teste',
  '- **Falta**: ligar no menu da mensagem',
  '',
  '## Critério de aceite',
  '',
  '- Histórico visível (src/components/inbox/chat/MessageSendHistorySheet.tsx:1-20)',
].join('\n');

test('normalizarEstado separa entregue, parcial e nao implementado', () => {
  assert.equal(normalizarEstado('? ENTREGUE (reverificado em 02/12/2026)'), 'ENTREGUE');
  assert.equal(normalizarEstado('PARCIAL'), 'PARCIAL');
  assert.equal(normalizarEstado('?? N?O IMPLEMENTADO'), 'NAO_IMPLEMENTADO');
  assert.equal(normalizarEstado('BLOQUEADO (dono)'), 'BLOQUEADO');
  assert.equal(normalizarEstado(''), 'DESCONHECIDO');
});

test('extrairReferencias tira o sufixo de linha e aceita nome solto', () => {
  const refs = extrairReferencias(CARD_EXEMPLO);
  assert.ok(refs.includes('src/components/inbox/chat/MessageSendHistorySheet.tsx'));
  assert.ok(refs.includes('MessageSendHistorySheet.tsx'));
  assert.ok(!refs.some((r) => r.includes(':1-20')));
});

test('parseCard guarda estado, lacuna declarada e referencias', () => {
  const card = parseCard(CARD_EXEMPLO, 'hista-rico-de-envio-de-mensagem-c09');
  assert.equal(card.estado, 'PARCIAL');
  assert.equal(card.falta, 'ligar no menu da mensagem');
  assert.ok(card.refs.length >= 2);
});

test('classificarCard: arquivo com consumidor e LIGADO, sem consumidor e ORFAO', () => {
  const alvo = path.join(process.cwd(), 'src', 'components', 'X.tsx');
  const contexto = (consumidores) => ({
    consumidores,
    porNome: new Map([['X.tsx', [alvo]]]),
  });

  const ligado = classificarCard({ arquivo: 'a', estado: 'PARCIAL', refs: ['X.tsx'] }, contexto(new Map([[alvo, new Set(['src/App.tsx'])]])));
  assert.equal(ligado.veredito, 'LIGADO');
  assert.equal(ligado.analisados[0].consumidores, 1);

  const orfao = classificarCard({ arquivo: 'b', estado: 'PARCIAL', refs: ['X.tsx'] }, contexto(new Map()));
  assert.equal(orfao.veredito, 'ORFAO');
});

test('classificarCard: arquivo citado dentro de __tests__ nao vira orfao', () => {
  const alvo = path.join(process.cwd(), 'src', 'components', '__tests__', 'X.test.tsx');
  const card = classificarCard(
    { arquivo: 'c', estado: 'NAO_IMPLEMENTADO', refs: ['X.test.tsx'] },
    { consumidores: new Map(), porNome: new Map([['X.test.tsx', [alvo]]]) },
  );
  assert.equal(card.analisados[0].motivo, 'teste');
  assert.equal(card.veredito, 'SEM_REFERENCIA');
});

test('classificarCard: card sem arquivo citado pede leitura humana', () => {
  const card = classificarCard({ arquivo: 'd', estado: 'PARCIAL', refs: [] }, { consumidores: new Map(), porNome: new Map() });
  assert.equal(card.veredito, 'SEM_REFERENCIA');
});

test('renderRelatorio conta por veredito e lista os orfaos', () => {
  const alvo = path.join(process.cwd(), 'src', 'components', 'Y.tsx');
  const cards = [
    classificarCard({ arquivo: 'orfao', estado: 'PARCIAL', refs: ['Y.tsx'] }, { consumidores: new Map(), porNome: new Map([['Y.tsx', [alvo]]]) }),
    classificarCard({ arquivo: 'ligado', estado: 'NAO_IMPLEMENTADO', refs: [] }, { consumidores: new Map(), porNome: new Map() }),
    { arquivo: 'entregue', estado: 'ENTREGUE', refs: [], analisados: [], veredito: 'SEM_REFERENCIA' },
  ];
  const relatorio = renderRelatorio(cards);
  assert.match(relatorio, /Cards abertos[^\n]*\*\*2\*\*/);
  assert.match(relatorio, /`ORFAO`[^\n]*\*\*1\*\*/);
  assert.match(relatorio, /\[orfao\]\(\.\/orfao\.md\)/);
  assert.match(relatorio, /`SEM_REFERENCIA` \(1 cards\)/);
  assert.ok(!relatorio.includes('[entregue](./entregue.md)'));
});
