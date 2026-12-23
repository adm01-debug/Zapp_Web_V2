// Coerencia entre os checks obrigatorios da `main` e os workflows que os publicam.
//
// Incidente que este teste previne (13/12/2026): o check obrigatorio
// `Replay local das migrations` e publicado pelo job de mesmo nome em
// `.github/workflows/db-guard.yml` — nao pelo workflow chamado "Replay ...".
// Como o nome do workflow (`DB Guard (offline)`) nao aparece na lista de checks
// obrigatorios, uma limpeza de fila tratou esses runs como descartaveis e os
// cancelou em massa; o resultado foi 14 PRs classificadas como `bloqueada` pelo
// `fila-merge.mjs` (check CANCELLED = `encerrado`) e presas fora da fila de merge
// ate o rerun manual.
//
// Regra que este arquivo trava: todo check obrigatorio da branch protection tem
// que ser o `name:` de um JOB em algum workflow do repositorio. Se algum dia um
// job for renomeado (ou removido) sem atualizar `github-settings-baseline.json`,
// a branch protection passa a exigir um check que ninguem publica e nenhuma PR
// mergeia — falha silenciosa que so aparece como fila parada.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("../../", import.meta.url));
const DIR_WORKFLOWS = join(RAIZ, ".github", "workflows");
const BASELINE = join(RAIZ, "scripts", "ci", "github-settings-baseline.json");

// `name:` de job no GitHub Actions fica com indentacao de 2 ou 4 espacos dentro de
// `jobs:` — nunca com o hifen de step (`      - name:`). `name:` de workflow e
// top-level (coluna 0) e nao conta como check publicavel.
const RE_NAME_JOB = /^ {2,6}name:\s*(.+?)\s*$/u;

export function nomesDeJob(yaml) {
  const nomes = new Set();
  for (const linha of String(yaml).split(/\r?\n/u)) {
    if (/^\s*-\s/u.test(linha)) continue;
    const m = RE_NAME_JOB.exec(linha);
    if (m) nomes.add(m[1].replace(/^["']|["']$/gu, ""));
  }
  return nomes;
}

// Mapa check -> arquivos de workflow que publicam esse check.
export function publicadores(dir, ler = (p) => readFileSync(p, "utf8")) {
  const mapa = new Map();
  let arquivos = [];
  try {
    arquivos = readdirSync(dir).filter((f) => /\.ya?ml$/u.test(f));
  } catch {
    return mapa;
  }
  for (const arquivo of arquivos.sort()) {
    let yaml = "";
    try {
      yaml = ler(join(dir, arquivo));
    } catch {
      continue;
    }
    for (const nome of nomesDeJob(yaml)) {
      if (!mapa.has(nome)) mapa.set(nome, []);
      mapa.get(nome).push(arquivo);
    }
  }
  return mapa;
}

export function checksObrigatorios(baseline) {
  const lista = baseline?.branch_protection_main?.required_status_checks;
  if (!Array.isArray(lista)) throw new Error("baseline sem branch_protection_main.required_status_checks");
  return lista.map((c) => (typeof c === "string" ? c : c?.context)).filter((c) => typeof c === "string" && c.trim() !== "");
}

export function auditar(dir, obrigatorios, ler) {
  const mapa = publicadores(dir, ler);
  const ok = [];
  const faltando = [];
  for (const check of obrigatorios) {
    const arquivos = mapa.get(check);
    if (arquivos?.length) ok.push({ check, arquivos });
    else faltando.push(check);
  }
  return { ok, faltando };
}

test("baseline declara os checks obrigatorios da main", () => {
  const obrigatorios = checksObrigatorios(JSON.parse(readFileSync(BASELINE, "utf8")));
  assert.ok(obrigatorios.length >= 4, `esperado ao menos 4 checks obrigatorios, veio ${obrigatorios.length}`);
});

test("todo check obrigatorio e publicado por um job de workflow", () => {
  const obrigatorios = checksObrigatorios(JSON.parse(readFileSync(BASELINE, "utf8")));
  const { ok, faltando } = auditar(DIR_WORKFLOWS, obrigatorios);
  assert.deepEqual(
    faltando,
    [],
    `checks obrigatorios sem job que os publique: ${faltando.join(", ")} — a branch protection exigiria um check que nunca aparece e nenhuma PR mergeia`,
  );
  assert.equal(ok.length, obrigatorios.length);
});

test("Replay local das migrations e publicado pelo db-guard, nao por um workflow de nome parecido", () => {
  // Anti-regressao do incidente de 13/12/2026: cancelar runs do workflow
  // `DB Guard (offline)` derruba um CHECK OBRIGATORIO. Quem for limpar fila
  // precisa consultar este mapa antes.
  const obrigatorios = checksObrigatorios(JSON.parse(readFileSync(BASELINE, "utf8")));
  const { ok } = auditar(DIR_WORKFLOWS, obrigatorios);
  const entrada = ok.find((e) => e.check === "Replay local das migrations");
  assert.ok(entrada, "check obrigatorio 'Replay local das migrations' nao encontrado");
  assert.ok(
    entrada.arquivos.some((a) => a.startsWith("db-guard")),
    `esperado publicacao em db-guard*.yml, veio: ${entrada.arquivos.join(", ")}`,
  );
});

test("parser ignora name de workflow e de step, so conta name de job", () => {
  const yaml = [
    "name: Pipeline",
    "on: [pull_request]",
    "jobs:",
    "  build:",
    "    name: Build job",
    "    runs-on: ubuntu-24.04",
    "    steps:",
    "      - name: Checkout",
    "      - name: Build for production",
    "  gate:",
    "    name: 'Gate job'",
    "    runs-on: ubuntu-24.04",
  ].join("\n");
  assert.deepEqual([...nomesDeJob(yaml)].sort(), ["Build job", "Gate job"]);
});

test("check obrigatorio sem publicador e detectado como faltando", () => {
  const dir = mkdtempSync(join(tmpdir(), "coerencia-"));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "ci.yml"), "jobs:\n  build:\n    name: Build\n    runs-on: ubuntu-24.04\n");
  writeFileSync(join(dir, "notas.txt"), "name: Ignorado\n");
  const { faltando, ok } = auditar(dir, ["Build", "Check Inexistente"]);
  assert.deepEqual(ok.map((e) => e.check), ["Build"]);
  assert.deepEqual(faltando, ["Check Inexistente"]);
});

test("diretorio de workflows ausente nao vira falso verde", () => {
  const { ok, faltando } = auditar(join(tmpdir(), "nao-existe-workflows-xyz"), ["Build"]);
  assert.deepEqual(ok, []);
  assert.deepEqual(faltando, ["Build"]);
});

test("baseline sem lista de checks obrigatorios falha alto", () => {
  assert.throws(() => checksObrigatorios({}), /required_status_checks/u);
  assert.throws(() => checksObrigatorios(null), /required_status_checks/u);
});