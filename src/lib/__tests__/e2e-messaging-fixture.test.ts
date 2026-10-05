import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// R2-INF-007 (item 97) — "E2E de mensagens envia para o primeiro contato sem
// validar a fixture".
//
// O spec abria `locator('[data-testid="conversation-item"]').first()` e digitava +
// Enter: com qualquer conversa alheia no topo da lista, o enqueue real ia para um
// contato nao selecionado para QA. Este teste cobre (a) a regra de escolha — o
// modulo REAL, rodado em processo bun, porque o vitest so coleta/transforma
// src/** — e (b) o proprio spec, que nao pode voltar a escolher por posicao.
const MODULO = resolve(process.cwd(), 'e2e/fixtures/fixture-conversation.ts');
const SPEC = resolve(process.cwd(), 'e2e/messaging.spec.ts');
const FIXTURE_DISPLAY_NAME = '[E2E]';

interface Escolha {
  index?: number;
  erro?: string;
  tipo?: string;
  codigo?: string;
}

/** Chama `pickFixtureConversationIndex` do modulo real, em processo bun limpo. */
function escolher(nomes: string[], displayName: string = FIXTURE_DISPLAY_NAME): Escolha {
  const script = `
    const m = await import(${JSON.stringify(MODULO)});
    try {
      const index = m.pickFixtureConversationIndex(${JSON.stringify(nomes)}, ${JSON.stringify(displayName)});
      console.log(JSON.stringify({ index }));
    } catch (e) {
      console.log(JSON.stringify({ erro: e.message, tipo: e.name, codigo: e.code }));
    }
  `;
  const proc = spawnSync('bun', ['-e', script], { encoding: 'utf8', cwd: process.cwd() });
  if (proc.status !== 0) {
    throw new Error(`processo filho falhou: ${proc.stderr || proc.stdout}`);
  }
  return JSON.parse(proc.stdout.trim()) as Escolha;
}

describe('e2e/messaging.spec — escolha do contato fixture (R2-INF-007)', () => {
  it('com conversa alheia em PRIMEIRO lugar escolhe a fixture, nunca o indice 0', () => {
    const nomes = ['Maria Souza', '[E2E]', 'Joao da Silva'];
    // A regra antiga (indice 0 fixo) apontaria para "Maria Souza", um contato real.
    expect(nomes[0]).not.toBe(FIXTURE_DISPLAY_NAME);
    expect(escolher(nomes).index).toBe(1);
  });

  it('com a fixture no topo mantem o caminho feliz', () => {
    expect(escolher(['[E2E]', 'Maria Souza']).index).toBe(0);
  });

  it('aborta quando o contato fixture nao esta visivel', () => {
    const r = escolher(['Maria Souza', 'Joao da Silva']);
    expect(r.index).toBeUndefined();
    expect(r.tipo).toBe('FixtureConversationError');
    expect(r.codigo).toBe('not-visible');
    expect(r.erro).toContain('nao esta visivel');
  });

  it('aborta quando mais de um item casa (ambiguidade)', () => {
    const r = escolher(['[E2E]', 'Maria Souza', '[E2E]']);
    expect(r.index).toBeUndefined();
    expect(r.tipo).toBe('FixtureConversationError');
    expect(r.codigo).toBe('ambiguous');
    expect(r.erro).toContain('ambiguo');
  });

  it('normaliza espaco e caixa do nome renderizado', () => {
    expect(escolher(['Maria Souza', '  [e2e]  ']).index).toBe(1);
  });

  it('aborta em lista vazia (inbox sem nenhuma conversa renderizada)', () => {
    expect(escolher([]).codigo).toBe('not-visible');
  });
});

describe('e2e/messaging.spec.ts — nao envia para o primeiro item por posicao', () => {
  // O comentario de documentacao do spec cita o padrao antigo de proposito; a
  // checagem vale para o CODIGO, entao as linhas de comentario saem antes.
  const codigo = readFileSync(SPEC, 'utf8').replace(/^\s*\/\/.*$/gm, '');

  it('nao seleciona mais o primeiro conversation-item', () => {
    expect(codigo).not.toMatch(/conversation-item"\]'\)\s*\.first\(\)/);
  });

  it('abre a conversa pela identidade do contato fixture', () => {
    expect(codigo).toMatch(/openFixtureConversation\(page\)/);
  });

  it('continua provando o caminho real de envio (digita e pressiona Enter)', () => {
    expect(codigo).toMatch(/keyboard\.press\('Enter'\)/);
  });
});
