#!/usr/bin/env node
// Testes do a11y-focus-outline-ratchet.mjs com fixtures em diretorio temporario.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(AQUI, "a11y-focus-outline-ratchet.mjs");

function preparar({ files = {}, excecoes = [] } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "a11y-focus-outline-"));
  mkdirSync(path.join(root, "src"), { recursive: true });
  mkdirSync(path.join(root, "scripts", "ci"), { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, "src", rel);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content, "utf8");
  }
  if (excecoes.length) {
    writeFileSync(
      path.join(root, "scripts", "ci", "a11y-focus-outline-baseline.json"),
      JSON.stringify({ schemaVersion: 1, excecoes }, null, 2) + "\n",
      "utf8",
    );
  }
  return root;
}

function rodar(root) {
  return spawnSync(process.execPath, [SCRIPT, "--root", root], { encoding: "utf8" });
}

test("campo que apaga o outline sem ring acusa violacao", () => {
  const root = preparar({ files: { "Campo.tsx": '<input className="focus:outline-none" />' } });
  const r = rodar(root);
  rmSync(root, { recursive: true, force: true });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Campo\.tsx:1 interactive-outline-suppressed-without-focus-ring/);
});

test("outline-none com focus-visible:ring-1 passa", () => {
  const root = preparar({ files: { "Campo.tsx": '<input className="outline-none focus-visible:ring-1" />' } });
  const r = rodar(root);
  rmSync(root, { recursive: true, force: true });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /0 violacao/);
});

test("focus:outline-none com focus:ring-2 passa", () => {
  const root = preparar({ files: { "Campo.tsx": '<textarea className="focus:outline-none focus:ring-2" />' } });
  const r = rodar(root);
  rmSync(root, { recursive: true, force: true });
  assert.equal(r.status, 0);
});

test("ring-0 continua sendo outline apagado (sem sinal visivel)", () => {
  const root = preparar({
    files: { "Editor.tsx": '<textarea className="outline-none focus-visible:ring-0" />' },
  });
  const r = rodar(root);
  rmSync(root, { recursive: true, force: true });
  assert.equal(r.status, 1);
});

test("tag multifuncao com chaves e string continua sendo lida", () => {
  const root = preparar({
    files: { "Botao.tsx": '<button onClick={() => a > b} className={cn("outline-none", ativo && "x")}>ok</button>' },
  });
  const r = rodar(root);
  rmSync(root, { recursive: true, force: true });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Botao\.tsx:1/);
});

test("excecao no baseline com motivo cobre o arquivo", () => {
  const root = preparar({
    files: { "Editor.tsx": '<textarea className="outline-none focus-visible:ring-0" />' },
    excecoes: [{ arquivo: "src/Editor.tsx", motivo: "overlay transparente" }],
  });
  const r = rodar(root);
  rmSync(root, { recursive: true, force: true });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /excecoes: 1/);
});

test("excecao stale (arquivo ja nao viola) derruba o check", () => {
  const root = preparar({
    files: { "Campo.tsx": '<input className="outline-none focus-visible:ring-1" />' },
    excecoes: [{ arquivo: "src/Campo.tsx", motivo: "antigo" }],
  });
  const r = rodar(root);
  rmSync(root, { recursive: true, force: true });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /excecao stale/);
});

test("testes e __tests__ sao ignorados", () => {
  const root = preparar({
    files: {
      "__tests__/Campo.test.tsx": '<input className="outline-none" />',
      "Campo.spec.tsx": '<input className="outline-none" />',
    },
  });
  const r = rodar(root);
  rmSync(root, { recursive: true, force: true });
  assert.equal(r.status, 0);
});

test("componente React (<Button>) e div nao sao varridos", () => {
  const root = preparar({
    files: { "Tela.tsx": '<Button className="outline-none">x</Button><div className="outline-none" />' },
  });
  const r = rodar(root);
  rmSync(root, { recursive: true, force: true });
  assert.equal(r.status, 0);
});

test("ancora sem href nao e elemento focavel", () => {
  const root = preparar({ files: { "Tela.tsx": '<a className="outline-none">x</a>' } });
  const r = rodar(root);
  rmSync(root, { recursive: true, force: true });
  assert.equal(r.status, 0);
});