/**
 * Ratchet (A11Y-CRM-03 / N-091): todo <SelectTrigger> precisa de nome acessível.
 *
 * O <SelectTrigger> do shadcn é um <button role="combobox">. Um <Label> ao lado
 * sem htmlFor/id não o nomeia — leitor de tela anuncia só "combobox". A regra
 * aceita aria-label, aria-labelledby ou id (este último só vale quando existe um
 * <Label>/<label> htmlFor correspondente no mesmo arquivo; sem isso o id não nomeia nada).
 *
 * Arquivo com gatilho sem nome deve falhar aqui. Se precisar de exceção, ela vai
 * em EXCECOES com o motivo escrito — não basta adicionar o arquivo à lista.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = process.cwd();
const DIRS = ["src/components", "src/pages"];

/** Arquivos com gatilho sem nome que ainda não foram corrigidos, com motivo. */
const EXCECOES: Record<string, string> = {};

function varrer(dir: string, acc: string[] = []): string[] {
  for (const entrada of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entrada.name);
    if (entrada.isDirectory()) {
      if (entrada.name === "__tests__" || entrada.name === "node_modules") continue;
      varrer(p, acc);
    } else if (entrada.name.endsWith(".tsx") && !entrada.name.includes(".test.")) {
      acc.push(p);
    }
  }
  return acc;
}

/** Lê a tag de abertura a partir do `<SelectTrigger`, respeitando `{...}` aninhado. */
function tagsDe(src: string): string[] {
  const tags: string[] = [];
  let i = 0;
  while ((i = src.indexOf("<SelectTrigger", i)) !== -1) {
    let depth = 0;
    let j = i + "<SelectTrigger".length;
    for (; j < src.length; j++) {
      const c = src[j];
      if (c === "{") depth++;
      else if (c === "}") depth--;
      else if (c === ">" && depth === 0) break;
    }
    tags.push(src.slice(i, j + 1));
    i = j + 1;
  }
  return tags;
}

describe("A11Y-CRM-03 — nenhum <SelectTrigger> sem nome acessível", () => {
  const arquivos = DIRS.flatMap((d) => varrer(path.join(RAIZ, d)));

  it("a varredura encontra os gatilhos (o teste não passa por não achar nada)", () => {
    const total = arquivos.reduce((n, f) => n + tagsDe(fs.readFileSync(f, "utf8")).length, 0);
    expect(total).toBeGreaterThan(50);
  });

  it("todo gatilho tem aria-label, aria-labelledby ou <Label>/<label> htmlFor correspondente", () => {
    const semNome: string[] = [];
    for (const arquivo of arquivos) {
      const src = fs.readFileSync(arquivo, "utf8");
      const rel = path.relative(RAIZ, arquivo).replace(/\\/g, "/");
      if (EXCECOES[rel]) continue;
      const htmlFors = new Set(
        [...src.matchAll(/<(?:Label|label)[^>]*\bhtmlFor=["'{]?([^"'}]+)/g)].map((m) => m[1]),
      );
      for (const tag of tagsDe(src)) {
        if (/\baria-label\s*=/.test(tag) || /\baria-labelledby\s*=/.test(tag)) continue;
        const id = tag.match(/\bid=["']([^"']+)["']/)?.[1];
        if (id && htmlFors.has(id)) continue;
        semNome.push(`${rel}|${tag.replace(/\s+/g, " ")}`);
      }
    }
    expect(semNome, `Gatilhos sem nome acessível:\n${semNome.join("\n")}`).toEqual([]);
  });

  it("as exceções declaradas continuam existindo no código (evita exceção morta)", () => {
    for (const rel of Object.keys(EXCECOES)) {
      expect(fs.existsSync(path.join(RAIZ, rel)), `exceção aponta arquivo inexistente: ${rel}`).toBe(true);
    }
  });
});
