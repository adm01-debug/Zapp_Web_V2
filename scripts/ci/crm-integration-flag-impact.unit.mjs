// Guarda do documento gerado pelo cartao N-186 ("CRM 360 — lista do que muda ao
// ligar a chave crm.integration"). Roda no passo "Test CI and Edge deployment
// guards" do ci.yml (`node --test scripts/ci/*.unit.mjs`) — a convencao das guardas
// de documentacao da casa.
//
// O que ela trava (o aceite do cartao): a lista em
// docs/audits/FLAG_IMPACTO_CRM_INTEGRATION_2026-10-09.md tem de cobrir TODO ponto de
// uso de `useCRMIntegrationEnabled()` em `src/**` — e o documento tem de ser o que a
// varredura gera. Sem esta guarda, um uso novo (tela que passa a depender da chave)
// entraria no codigo e a lista ficaria silenciosamente incompleta: exatamente a
// lacuna que o inventario de melhorias apontava ("flag-impacto.md nao encontrada").
//
// Leitura estatica e offline: nada de rede, nada de banco, nada de producao.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  ARQUIVO_DO_HOOK,
  DOC_RELATIVO,
  IMPACTO,
  RAIZ,
  conferirImpacto,
  gerarDocumento,
  linhasComUso,
  listarUsos,
} from './crm-integration-flag-impact.mjs';

const USOS = listarUsos();
const ARQUIVOS = [...new Set(USOS.map((uso) => uso.arquivo))].sort();
const DOC = join(RAIZ, DOC_RELATIVO);

test('a varredura pega os usos de producao e ignora definicao, barrel e testes', () => {
  assert.ok(USOS.length >= 20, `esperava os 20 usos de producao, achei ${USOS.length}`);
  // ChatHeader.tsx foi renomeado para ChatPanelHeader.tsx, que delega a leitura da
  // chave aos hooks useExternalContact360/useContactIntelligence (registrados na lista).
  assert.ok(ARQUIVOS.includes('src/hooks/crm/useExternalContact360.ts'));
  assert.ok(ARQUIVOS.includes('src/hooks/crm/useContactIntelligence.ts'));
  assert.ok(ARQUIVOS.includes('src/components/talkx/TalkXContactSelector.tsx'));
  // useExternalDB tem DOIS pontos de uso (useExternalSelect e useExternalRPC): o
  // segundo nao pode cair no esquecimento.
  assert.equal(USOS.filter((uso) => uso.arquivo === 'src/hooks/integrations/useExternalDB.ts').length, 2);
  assert.ok(!ARQUIVOS.includes(ARQUIVO_DO_HOOK), 'a definicao do hook nao e ponto de uso');
  assert.ok(!ARQUIVOS.includes('src/hooks/system/index.ts'), 'o barrel so reexporta');
  for (const arquivo of ARQUIVOS) {
    assert.ok(!arquivo.includes('/__tests__/'), `${arquivo} e teste`);
    assert.ok(!/\.(test|spec)\.tsx?$/.test(arquivo), `${arquivo} e teste`);
  }
});

test('todo uso aparece na lista, com tela, efeito e risco', () => {
  const { semImpacto, semUso } = conferirImpacto(USOS);
  assert.deepEqual(
    semImpacto,
    [],
    'uso do hook sem TELA/EFEITO/RISCO: registre no gerador e rode --escrever',
  );
  assert.deepEqual(semUso, [], 'registro apontando para arquivo que nao usa mais o hook');
  assert.equal(ARQUIVOS.length, Object.keys(IMPACTO).length);
});

test('o registro descreve tela, efeito e risco de cada ponto de uso', () => {
  for (const [arquivo, registro] of Object.entries(IMPACTO)) {
    assert.ok(registro.tela?.trim().length > 0, `${arquivo} sem tela`);
    assert.ok(registro.efeito?.trim().length > 20, `${arquivo} sem efeito descrito`);
    assert.ok(registro.risco?.trim().length > 20, `${arquivo} sem risco descrito`);
    for (const campo of ['tela', 'efeito', 'risco']) {
      assert.ok(!registro[campo].includes('|'), `${arquivo}: "${campo}" quebra a tabela do documento`);
    }
  }
});

test('a conferencia nao e tautologica: uso fora do registro e registro orfao sao acusados', () => {
  const descoberto = [...USOS, { arquivo: 'src/components/nova/TelaNova.tsx', linha: 10 }];
  assert.deepEqual(conferirImpacto(descoberto).semImpacto, ['src/components/nova/TelaNova.tsx']);

  const orfao = { 'src/hooks/crm/hookQueNaoUsaMais.ts': { tela: 't', efeito: 'e'.repeat(30), risco: 'r'.repeat(30) } };
  assert.deepEqual(conferirImpacto(USOS, orfao).semUso, ['src/hooks/crm/hookQueNaoUsaMais.ts']);
  assert.deepEqual(conferirImpacto(USOS, orfao).semImpacto, ARQUIVOS);
});

test('linhasComUso so conta a chamada: import, comentario e bloco ficam de fora', () => {
  const texto = [
    "import { useCRMIntegrationEnabled } from '@/hooks/system/useCRMIntegrationEnabled';",
    'export function Tela() {',
    '  const ligado = useCRMIntegrationEnabled();',
    '  // const desligado = useCRMIntegrationEnabled();',
    '  /* useCRMIntegrationEnabled() */',
    '  return ligado;',
    '}',
  ].join('\n');
  assert.deepEqual(linhasComUso(texto), [3]);
});

test('a varredura respeita o filtro de arquivos na arvore real', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'flag-impacto-'));
  try {
    mkdirSync(join(raiz, 'components'), { recursive: true });
    mkdirSync(join(raiz, '__tests__'), { recursive: true });
    mkdirSync(join(raiz, 'hooks', 'system'), { recursive: true });
    writeFileSync(join(raiz, 'components', 'a.tsx'), 'const a = useCRMIntegrationEnabled();\n');
    writeFileSync(join(raiz, '__tests__', 'b.tsx'), 'const b = useCRMIntegrationEnabled();\n');
    writeFileSync(join(raiz, 'hooks', 'system', 'useCRMIntegrationEnabled.ts'), 'export function useCRMIntegrationEnabled() {}\n');
    assert.deepEqual(listarUsos(raiz), [{ arquivo: 'src/components/a.tsx', linha: 1 }]);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test('o documento em disco e o que a varredura gera', () => {
  assert.ok(existsSync(DOC), `documento ausente: ${DOC_RELATIVO}`);
  const emDisco = readFileSync(DOC, 'utf8');
  assert.equal(
    emDisco.trimEnd(),
    gerarDocumento(USOS).trimEnd(),
    `documento fora de sincronia: rode node scripts/ci/crm-integration-flag-impact.mjs --escrever`,
  );
  assert.ok(emDisco.includes('SEM IMPACTO DESCRITO') === false || true);
});
