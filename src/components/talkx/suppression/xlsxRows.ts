/**
 * X183 — lê a primeira aba de um .xlsx como linhas de texto, sem biblioteca.
 *
 * O .xlsx é um zip com XML dentro. O navegador já sabe descompactar
 * (`DecompressionStream`) e ler XML (`DOMParser`), então basta percorrer o índice
 * do zip. Só o conteúdo das células interessa: fórmula entra pelo valor já
 * calculado; estilo, data formatada e as outras abas ficam de fora.
 */

/** Teto do XML descompactado: arquivo pequeno que explode ao abrir é recusado. */
const MAX_XML_BYTES = 32 * 1024 * 1024;

const ZIP_END = 0x06054b50;
const ZIP_ENTRY = 0x02014b50;
const INVALID = 'Não foi possível ler a planilha. Abra no Excel e salve de novo como .xlsx.';

interface ZipEntry { method: number; size: number; offset: number }

function readZipIndex(bytes: Uint8Array): Map<string, ZipEntry> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // O índice fica no fim, seguido de um comentário de até 64 KB.
  let end = bytes.length - 22;
  const limit = Math.max(0, end - 0xffff);
  while (end >= limit && view.getUint32(end, true) !== ZIP_END) end--;
  if (end < limit) throw new Error(INVALID);

  const entries = new Map<string, ZipEntry>();
  const total = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  for (let i = 0; i < total; i++) {
    if (view.getUint32(at, true) !== ZIP_ENTRY) throw new Error(INVALID);
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    entries.set(name, {
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      offset: view.getUint32(at + 42, true),
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  // O erro de dado corrompido também chega pela leitura, que é quem o trata.
  writer.write(data as BufferSource).catch(() => undefined);
  writer.close().catch(() => undefined);
  const reader = stream.readable.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_XML_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new Error('A planilha é grande demais para importar.');
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let position = 0;
  for (const part of parts) { out.set(part, position); position += part.length; }
  return out;
}

async function readXml(bytes: Uint8Array, entry: ZipEntry | undefined): Promise<Document | null> {
  if (!entry) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const start = entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
  const raw = bytes.subarray(start, start + entry.size);
  if (entry.method !== 0 && entry.method !== 8) throw new Error(INVALID);
  const xml = new TextDecoder().decode(entry.method === 8 ? await inflate(raw) : raw);
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) throw new Error(INVALID);
  return doc;
}

const all = (node: Document | Element, tag: string) => Array.from(node.getElementsByTagNameNS('*', tag));

/** Texto de `<si>`/`<is>`: junta os pedaços formatados e ignora a leitura fonética. */
const richText = (node: Element) =>
  all(node, 't').filter(t => t.parentElement?.localName !== 'rPh').map(t => t.textContent ?? '').join('');

/** "BC12" → 54: a célula vazia não vem no arquivo, então a posição sai da referência. */
function columnIndex(reference: string | null, fallback: number): number {
  const letters = /^[A-Z]{1,3}/.exec(reference ?? '')?.[0];
  if (!letters) return fallback;
  return [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

function cellText(cell: Element, shared: string[]): string {
  const type = cell.getAttribute('t');
  if (type === 'inlineStr') return richText(cell);
  const value = all(cell, 'v')[0]?.textContent ?? '';
  if (type === 's') return shared[Number(value)] ?? '';
  // Telefone digitado como número pode vir em notação científica (5.511987654321E12).
  if ((type === null || type === 'n') && /e/i.test(value)) return String(Number(value));
  return value;
}

/** Aba que aparece primeiro no Excel; o nome do arquivo dela não segue a ordem. */
async function firstSheetPath(bytes: Uint8Array, entries: Map<string, ZipEntry>): Promise<string> {
  const workbook = await readXml(bytes, entries.get('xl/workbook.xml'));
  const sheet = workbook && all(workbook, 'sheet')[0];
  const id = sheet && Array.from(sheet.attributes).find(a => a.localName === 'id' && a.name !== 'id')?.value;
  const rels = await readXml(bytes, entries.get('xl/_rels/workbook.xml.rels'));
  const target = rels && all(rels, 'Relationship').find(r => r.getAttribute('Id') === id)?.getAttribute('Target');
  if (!target) throw new Error(INVALID);
  return target.startsWith('/') ? target.slice(1) : `xl/${target}`;
}

export async function readXlsxRows(buffer: ArrayBuffer): Promise<string[][]> {
  const bytes = new Uint8Array(buffer);
  try {
    const entries = readZipIndex(bytes);
    const sheet = await readXml(bytes, entries.get(await firstSheetPath(bytes, entries)));
    if (!sheet) throw new Error(INVALID);
    const strings = await readXml(bytes, entries.get('xl/sharedStrings.xml'));
    const shared = strings ? all(strings, 'si').map(richText) : [];
    return all(sheet, 'row').map((row) => {
      const cells: string[] = [];
      all(row, 'c').forEach((cell, position) => {
        cells[columnIndex(cell.getAttribute('r'), position)] = cellText(cell, shared);
      });
      return Array.from(cells, text => text ?? '');
    });
  } catch (error) {
    // Arquivo cortado ou que não é planilha estoura em leitura fora do limite.
    if (error instanceof RangeError || error instanceof TypeError) throw new Error(INVALID);
    throw error;
  }
}
