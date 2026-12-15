/**
 * Guard — classe de token que o Tailwind NÃO gera (Y17-04).
 *
 * `src/styles/tokens.css` declara pares de TEXTO de estado (`--warning-text`,
 * `--destructive-text`, `--primary-text`, `--violeta-text`, `--teal-text`,
 * `--rosa-text`), mas `tailwind.config.ts` **não** expõe nenhum deles como
 * utilitário — o próprio comentário do config manda usar
 * `text-[hsl(var(--warning-text))]`.
 *
 * Escrever `text-warning-text` compila sem erro, passa no lint e não gera CSS
 * nenhum: o selo fica com a cor herdada e o contraste medido no documento do
 * item não existe na tela. Foi exatamente o que aconteceu no Y17-04, declarado
 * PRONTO em 29/11/2026 com `text-warning-text`/`text-destructive-text` em
 * `QueuesComparisonDashboard.tsx`, `SLAEscalationPanel.tsx` e
 * `AgentReassignmentPanel.tsx`.
 *
 * Este guard varre `src/` e reprova qualquer uso do token de texto como
 * utilitário direto. A forma aceita é sempre o arbitrary value.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const RAIZ = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const TOKENS_CSS = join(RAIZ, 'src/styles/tokens.css');
const CONFIG = join(RAIZ, 'tailwind.config.ts');
const SRC = join(RAIZ, 'src');

/** Prefixos de utilitário que aceitam uma cor. */
const PREFIXOS = [
  'text', 'bg', 'border', 'ring', 'ring-offset', 'from', 'to', 'via', 'fill',
  'stroke', 'decoration', 'outline', 'caret', 'accent', 'shadow', 'divide',
  'placeholder',
].join('|');

/** Nomes dos pares de texto declarados em tokens.css (`--warning-text` → `warning-text`). */
function tokensDeTexto() {
  const css = readFileSync(TOKENS_CSS, 'utf8');
  const nomes = new Set();
  for (const m of css.matchAll(/--([a-z0-9-]+-text)\s*:/g)) nomes.add(m[1]);
  return [...nomes].sort();
}

/** `true` se `tailwind.config.ts` expõe uma chave `text:` dentro de alguma cor. */
function configExpoeChaveText() {
  const ts = readFileSync(CONFIG, 'utf8');
  return /^\s*(["']?)text\1\s*:\s*["']hsl\(var\(/m.test(ts);
}

function arquivosFonte(dir) {
  const saida = [];
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    const st = statSync(caminho);
    if (st.isDirectory()) {
      if (nome === 'node_modules' || nome === '__tests__') continue;
      saida.push(...arquivosFonte(caminho));
    } else if (/\.(tsx?|css)$/.test(nome)) {
      saida.push(caminho);
    }
  }
  return saida;
}

/** Linha de comentário (`// …`, `* …`, `/* …`) não é classe aplicada. */
const ehComentario = (linha) => /^\s*(\/\/|\*|\/\*)/.test(linha);

test('nenhum token de texto é usado como utilitário direto do Tailwind', () => {
  const tokens = tokensDeTexto();
  assert.ok(tokens.length > 0, 'nenhum token --*-text encontrado em src/styles/tokens.css');

  const padrao = new RegExp(`\\b(${PREFIXOS})-(${tokens.join('|')})\\b`, 'g');
  const culpados = [];

  for (const caminho of arquivosFonte(SRC)) {
    const linhas = readFileSync(caminho, 'utf8').split('\n');
    linhas.forEach((linha, i) => {
      if (ehComentario(linha)) return;
      // `text-[hsl(var(--warning-text))]` é a forma CORRETA: tira os arbitrary
      // values antes de procurar o uso direto.
      const limpa = linha.replace(/\[[^\]]*\]/g, '[]');
      for (const m of limpa.matchAll(padrao)) {
        culpados.push(`${relative(RAIZ, caminho)}:${i + 1}  ${m[0]}`);
      }
    });
  }

  assert.deepEqual(
    culpados,
    [],
    'O Tailwind não gera utilitário para os pares --*-text (tailwind.config.ts não tem chave `text:`).\n'
      + 'Use text-[hsl(var(--<token>))]. Usos diretos encontrados:\n  '
      + culpados.join('\n  '),
  );
});

test('se o config passar a expor `text:`, este guard precisa ser revisto', () => {
  assert.equal(
    configExpoeChaveText(),
    false,
    'tailwind.config.ts passou a expor uma chave `text:` numa cor: '
      + 'revise este guard (os utilitários text-<cor>-text passariam a existir).',
  );
});
