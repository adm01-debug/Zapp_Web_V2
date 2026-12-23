import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { countExplicitAny, runRatchet, scan, stripComments } from "./explicit-any-ratchet.mjs";

// E-08 (ratchet de any explicito): antes deste gate, `: any`/`as any` escrito a
// mao nao tinha teto - o noImplicitAny so pega tipo OMITIDO. Os testes cobrem a
// classificacao (comentario nao e divida), o contrato de operacao (varredura
// vazia = falha, nunca zero) e o teto (acima do baseline reprova).

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(AQUI, "explicit-any-ratchet.mjs");
const RAIZ_DO_REPO = path.resolve(AQUI, "..", "..");

function fixture() {
  return mkdtempSync(path.join(tmpdir(), "explicit-any-ratchet-"));
}

function preparar({ arquivos = {}, baseline = 0 } = {}) {
  const root = fixture();
  mkdirSync(path.join(root, "scripts", "ci"), { recursive: true });
  cpSync(SCRIPT, path.join(root, "scripts", "ci", "explicit-any-ratchet.mjs"));
  writeFileSync(
    path.join(root, "scripts", "ci", "explicit-any-baseline.json"),
    `${JSON.stringify({ baseline }, null, 2)}\n`,
    "utf8",
  );
  for (const [relativo, conteudo] of Object.entries(arquivos)) {
    const destino = path.join(root, relativo);
    mkdirSync(path.dirname(destino), { recursive: true });
    writeFileSync(destino, conteudo, "utf8");
  }
  return root;
}

// Executa a copia do script DENTRO da fixture: o root e derivado do __dirname do
// proprio arquivo, entao rodar o caminho do repositorio mediria o repositorio.
function executar(root) {
  const resultado = spawnSync(process.execPath, [path.join(root, "scripts", "ci", "explicit-any-ratchet.mjs")], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
  return { status: resultado.status, saida: `${resultado.stdout ?? ""}${resultado.stderr ?? ""}` };
}

test("conta : any, as any, <any> e any[]", () => {
  const fonte = [
    "const a: any = 1;",
    "const b = valor as any;",
    "const c = <any>valor;",
    "const d: any[] = [];",
    "const e: string = 'ok';",
  ].join("\n");
  assert.equal(countExplicitAny(fonte), 4);
});

test("comentario e literal de texto nao entram na divida", () => {
  const fonte = ["// aqui era `: any` e virou tipo real", "/* as any */", "const x: string = 'texto';"].join("\n");
  assert.equal(countExplicitAny(fonte), 0);
  assert.equal(stripComments("/**/").trim(), "");
});

test("varredura ignora testes, mocks e tipos de vendor", () => {
  const root = preparar({
    arquivos: {
      "src/hooks/useCoisa.ts": "export const x: any = 1;\n",
      "src/hooks/__tests__/useCoisa.test.ts": "const y: any = 1;\n",
      "src/vendor/kit/test/mocks/supabase.ts": "const z: any = 1;\n",
      "src/test/mocks/auth.tsx": "const w: any = 1;\n",
    },
    baseline: 1,
  });
  try {
    const resultado = scan({ root });
    assert.equal(resultado.count, 1);
    assert.deepEqual(resultado.files, ["src/hooks/useCoisa.ts"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("acima do baseline reprova e nomeia os arquivos", () => {
  const root = preparar({
    arquivos: { "src/a.ts": "const a: any = 1;\nconst b = c as any;\n" },
    baseline: 1,
  });
  try {
    assert.equal(runRatchet({ root }), 1);
    assert.equal(executar(root).status, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("igual ou abaixo do baseline passa", () => {
  const root = preparar({ arquivos: { "src/a.ts": "const a: any = 1;\n" }, baseline: 1 });
  try {
    assert.equal(runRatchet({ root }), 0);
    assert.equal(executar(root).status, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("src/ ausente ou vazio e falha explicita, nunca zero ocorrencias", () => {
  const vazio = preparar({ arquivos: {}, baseline: 0 });
  try {
    assert.equal(runRatchet({ root: vazio }), 2);
    const resultado = executar(vazio);
    assert.equal(resultado.status, 2);
    assert.match(resultado.saida, /diretorio de origem ausente/u);
  } finally {
    rmSync(vazio, { recursive: true, force: true });
  }

  const semFontes = preparar({ arquivos: { "src/leiame.md": "# nada\n" }, baseline: 0 });
  try {
    assert.match(executar(semFontes).saida, /varredura vazia nao e aprovacao/u);
  } finally {
    rmSync(semFontes, { recursive: true, force: true });
  }
});

test("baseline ilegivel e falha explicita", () => {
  const root = preparar({ arquivos: { "src/a.ts": "const a: any = 1;\n" } });
  try {
    writeFileSync(path.join(root, "scripts", "ci", "explicit-any-baseline.json"), "{ nao json", "utf8");
    assert.equal(runRatchet({ root }), 2);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Gate de verdade: a arvore real do repositorio nao pode passar do baseline.
// Este teste e o que roda dentro do job "Node CI Scripts" (node --test
// scripts/ci/*.unit.mjs), sem precisar de step novo no workflow.
test("arvore real do repositorio respeita o baseline", () => {
  const resultado = runRatchet({ root: RAIZ_DO_REPO });
  assert.equal(resultado, 0, "any explicito acima do baseline em src/");
});