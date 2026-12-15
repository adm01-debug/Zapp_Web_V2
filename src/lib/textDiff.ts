/**
 * Diff por palavras entre dois textos (IA-072: comparar original × reescrita).
 *
 * Tokeniza preservando espaços e quebras de linha, alinha os tokens por LCS e
 * junta trechos vizinhos do mesmo tipo. Sem dependência externa.
 *
 * Garantias: juntar os trechos `equal` + `del` reconstrói `a`; juntar `equal` +
 * `add` reconstrói `b`. Acima de `LIMITE_CELULAS` a matriz do LCS não é montada
 * (texto longo travaria a aba) e o resultado é a troca inteira: `del a` + `add b`.
 */

export type DiffPart = { type: 'equal' | 'add' | 'del'; text: string };

export const LIMITE_CELULAS = 250_000;

function tokenizar(texto: string): string[] {
  return texto.split(/(\s+)/).filter((t) => t !== '');
}

function empurrar(saida: DiffPart[], type: DiffPart['type'], text: string) {
  const ultimo = saida[saida.length - 1];
  if (ultimo && ultimo.type === type) ultimo.text += text;
  else saida.push({ type, text });
}

export function diffWords(a: string, b: string): DiffPart[] {
  if (a === b) return a === '' ? [] : [{ type: 'equal', text: a }];
  if (a === '') return [{ type: 'add', text: b }];
  if (b === '') return [{ type: 'del', text: a }];

  const ta = tokenizar(a);
  const tb = tokenizar(b);
  const n = ta.length;
  const m = tb.length;

  if (n * m > LIMITE_CELULAS) {
    return [
      { type: 'del', text: a },
      { type: 'add', text: b },
    ];
  }

  // lcs[i][j] = tamanho da maior subsequência comum entre ta[i..] e tb[j..].
  const lcs: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = ta[i] === tb[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  const saida: DiffPart[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (ta[i] === tb[j]) {
      empurrar(saida, 'equal', ta[i]);
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      empurrar(saida, 'del', ta[i]);
      i++;
    } else {
      empurrar(saida, 'add', tb[j]);
      j++;
    }
  }
  while (i < n) empurrar(saida, 'del', ta[i++]);
  while (j < m) empurrar(saida, 'add', tb[j++]);
  return saida;
}
