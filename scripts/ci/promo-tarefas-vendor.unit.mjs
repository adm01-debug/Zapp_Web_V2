// RB-007 — o módulo Tarefas do Zapp é a cópia versionada `src/vendor/promo-tarefas/`
// (fonte: adm01-debug/promo-tarefas). Este guard roda no passo "Run Node CI scripts
// tests" do ci.yml (glob scripts/ci/*.unit.mjs), sem workflow novo.
//
// 1. A cópia bate com `.promo-tarefas.lock` (nenhum arquivo editado, criado ou apagado):
//    mudança no módulo só por PR no promo-tarefas + `vendor-sync --pastas=src`.
// 2. Telas do Zapp importam o módulo só por `src/integrations/promo-tarefas` (que registra
//    o adaptador do Zapp); import direto da pasta vendor deixaria a tela sem adaptador.
//    `vi.mock`/`vi.importActual` de caminho vendor em teste é permitido (granularidade do mock).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { conferir } from '../check-promo-tarefas.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('cópia vendor do promo-tarefas igual ao lock (sem edição local)', () => {
  assert.deepEqual(conferir(RAIZ), []);
});

test('telas importam o promo-tarefas só pela ponte src/integrations/promo-tarefas', () => {
  const saida = execFileSync('git', ['grep', '-nE', "['\"]@/vendor/promo-tarefas", '--', 'src'], {
    cwd: RAIZ, encoding: 'utf8',
  });
  const indevidos = saida.split('\n').filter(Boolean).filter((linha) => {
    const arquivo = linha.split(':')[0];
    if (arquivo.startsWith('src/vendor/promo-tarefas/') || arquivo.startsWith('src/integrations/promo-tarefas/')) return false;
    // lazyViews aponta o componente real (o layout-guard audita o arquivo), com a ponte
    // importada no topo do mesmo arquivo — conferido no teste abaixo.
    if (arquivo === 'src/pages/lazyViews.ts') return false;
    return !/vi\.(mock|importActual|doMock)\(/.test(linha);
  });
  assert.deepEqual(indevidos, []);
});

test('lazyViews registra a ponte antes de carregar a tela de Tarefas', async () => {
  const { readFileSync } = await import('node:fs');
  const lazy = readFileSync(path.join(RAIZ, 'src/pages/lazyViews.ts'), 'utf8');
  assert.match(lazy, /^import '@\/integrations\/promo-tarefas';$/m);
});

// 3. `@radix-ui/react-dialog` FIXO em 1.3.4 (package.json não aceita comentário: o motivo
//    mora aqui). Com 1.3.2, dois testes do painel da tarefa quebravam — no celular o painel
//    deixava de proteger o rascunho ao clicar fora e o "Descartar" sumia:
//    src/vendor/promo-tarefas/components/tasks/__tests__/WorkItemSheet.naoModal.test.tsx (145) e
//    WorkItemSheet.rodape.test.tsx (143). Os dois estão verdes em 1.3.4 (23/23 no par de
//    arquivos), então a versão segue fixa no patch que a suíte cobre.
test('@radix-ui/react-dialog continua fixo em 1.3.4 (painel da tarefa no celular)', async () => {
  const { readFileSync } = await import('node:fs');
  const pkg = JSON.parse(readFileSync(path.join(RAIZ, 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies?.['@radix-ui/react-dialog'] ?? pkg.devDependencies?.['@radix-ui/react-dialog'], '1.3.4');
});
