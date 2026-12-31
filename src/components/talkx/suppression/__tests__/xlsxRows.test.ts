import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { readXlsxRows } from '../xlsxRows';
import { parseSuppressionRecords } from '../talkxSuppressionFile';

function arquivo(caminho: string): ArrayBuffer {
  const b = readFileSync(caminho);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}

const planilha = () => arquivo(process.env.XLSX_FIXTURE ?? resolve(__dirname, 'fixtures/opt-outs.xlsx'));

/** Zip sem compressão, para montar casos que o Excel gera e a planilha de exemplo não tem. */
function zip(arquivos: Record<string, string>): ArrayBuffer {
  const enc = new TextEncoder();
  const locais: number[] = [];
  const indice: number[] = [];
  const u16 = (n: number) => [n & 255, (n >> 8) & 255];
  const u32 = (n: number) => [...u16(n & 0xffff), ...u16(n >>> 16)];
  for (const [nome, texto] of Object.entries(arquivos)) {
    const n = [...enc.encode(nome)];
    const d = [...enc.encode(texto)];
    const offset = locais.length;
    locais.push(...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(0), ...u32(0), ...u32(0), ...u32(d.length), ...u32(d.length), ...u16(n.length), ...u16(0), ...n, ...d);
    indice.push(...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u32(0), ...u32(0), ...u32(d.length), ...u32(d.length), ...u16(n.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...n);
  }
  const total = Object.keys(arquivos).length;
  return new Uint8Array([...locais, ...indice, ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(total), ...u16(total), ...u32(indice.length), ...u32(locais.length), ...u16(0)]).buffer;
}

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const base = (aba: string, textos = '') => ({
  'xl/workbook.xml': `<workbook ${NS} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="A" sheetId="7" r:id="rId9"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId9" Target="worksheets/sheet3.xml"/></Relationships>',
  'xl/worksheets/sheet3.xml': `<worksheet ${NS}><sheetData>${aba}</sheetData></worksheet>`,
  ...(textos ? { 'xl/sharedStrings.xml': `<sst ${NS}>${textos}</sst>` } : {}),
});

describe('readXlsxRows (X183)', () => {
  it('lê a primeira aba da planilha real e alimenta as mesmas regras do CSV', async () => {
    const linhas = parseSuppressionRecords(await readXlsxRows(planilha()));
    expect(linhas.map((l) => [l.telefone, l.problema])).toEqual([
      ['+55 11 91234-5678', undefined],
      ['5521987654321', undefined],
      ['123', 'Telefone inválido (use DDD + número)'],
      ['(11) 91234-5678', 'Repetido no arquivo'],
    ]);
    expect(linhas[0]).toMatchObject({ motivo: 'Opt-out solicitado', observacao: 'pediu para sair & não volta' });
  });

  it('entende telefone em notação científica, célula pulada, fórmula e texto com formatação', async () => {
    const linhas = await readXlsxRows(zip(base(
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>obs</t></is></c></row>'
      + '<row r="2"><c r="A2"><v>5.511987654321E12</v></c><c r="C2" t="str"><f>A2</f><v>ok</v></c></row>',
      '<si><r><t>tele</t></r><r><t>fone</t></r><rPh sb="0" eb="1"><t>ruído</t></rPh></si>',
    )));
    expect(linhas).toEqual([['telefone', '', 'obs'], ['5511987654321', '', 'ok']]);
  });

  it('recusa com mensagem clara o que não é planilha ou está cortado', async () => {
    const texto = new TextEncoder().encode('telefone;motivo\n5511987654321;x').buffer as ArrayBuffer;
    await expect(readXlsxRows(texto)).rejects.toThrow('Não foi possível ler a planilha');
    await expect(readXlsxRows(new ArrayBuffer(0))).rejects.toThrow('Não foi possível ler a planilha');
    await expect(readXlsxRows(planilha().slice(0, 900))).rejects.toThrow('Não foi possível ler a planilha');
    await expect(readXlsxRows(zip({ 'word/document.xml': '<a/>' }))).rejects.toThrow('Não foi possível ler a planilha');
    await expect(readXlsxRows(zip(base('<row><c')))).rejects.toThrow('Não foi possível ler a planilha');
  });
});
