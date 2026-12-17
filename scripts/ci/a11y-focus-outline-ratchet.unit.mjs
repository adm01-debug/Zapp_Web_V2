#!/usr/bin/env node
// Unit tests for a11y-focus-outline-ratchet.mjs (L11 — guard de outline).

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { detectFocusOutlineViolations, isOutOfScope, runRatchet } from "./a11y-focus-outline-ratchet.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));

function fixture(files = {}, baseline = 0) {
  const root = mkdtempSync(path.join(tmpdir(), "a11y-focus-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content, "utf8");
  }
  const baselinePath = path.join(root, "baseline.json");
  writeFileSync(baselinePath, `${JSON.stringify({ baseline, schemaVersion: 1 })}\n`, "utf8");
  return { root, baselinePath };
}

test("marca <button> com outline-none sem foco visivel", () => {
  const v = detectFocusOutlineViolations(
    '<button className="flex items-center outline-none">x</button>',
    "src/a.tsx",
  );
  assert.equal(v.length, 1);
  assert.equal(v[0].type, "outline-none-sem-foco-visivel");
});

test("focus-visible: na mesma classe isenta o elemento", () => {
  const v = detectFocusOutlineViolations(
    '<button className="focus-visible:outline-none focus-visible:ring-2 outline-none">x</button>',
    "src/a.tsx",
  );
  assert.equal(v.length, 0);
});

test("focus: (sem -visible) tambem conta como indicador", () => {
  const v = detectFocusOutlineViolations('<input className="outline-none focus:ring-1" />', "src/a.tsx");
  assert.equal(v.length, 0);
});

test("tag nao interativa nao e violacao", () => {
  const v = detectFocusOutlineViolations('<div role="listbox" className="outline-none" />', "src/a.tsx");
  assert.equal(v.length, 0);
});

test("className em cn() multilinha com foco na segunda string passa", () => {
  const v = detectFocusOutlineViolations(
    '<textarea\n  className={cn(\n    "w-full outline-none",\n    "focus-visible:ring-1",\n  )}\n/>',
    "src/a.tsx",
  );
  assert.equal(v.length, 0);
});

test("escopo: ui/ shadcn e testes ficam fora", () => {
  assert.equal(isOutOfScope("src/components/ui/command.tsx"), true);
  assert.equal(isOutOfScope("src/components/x/__tests__/a.test.tsx"), true);
  assert.equal(isOutOfScope("src/components/x/a.tsx"), false);
});

test("ratchet vermelho quando viola acima do baseline", () => {
  const { root, baselinePath } = fixture(
    { "src/a.tsx": '<button className="outline-none">x</button>' },
    0,
  );
  try {
    assert.equal(runRatchet({ root, baselinePath }), 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("ratchet verde quando baseline cobre", () => {
  const { root, baselinePath } = fixture(
    { "src/a.tsx": '<button className="outline-none">x</button>' },
    1,
  );
  try {
    assert.equal(runRatchet({ root, baselinePath }), 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("baseline do repositorio cobre as violacoes atuais", () => {
  const root = path.join(AQUI, "..", "..");
  const baselinePath = path.join(AQUI, "a11y-focus-outline-baseline.json");
  assert.equal(runRatchet({ root, baselinePath }), 0);
});