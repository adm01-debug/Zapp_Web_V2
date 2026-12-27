/**
 * E53 — planilha da lista de supressão.
 *
 * O que o inventário cobrava: a importação em massa só existia um contato por
 * vez, e não havia como tirar a lista da tela. Aqui fica travado o contrato do
 * arquivo: cabeçalho em português ou inglês, separador do Excel pt-BR (`;`) e
 * do americano (`,`), telefone com formatação, e a linha ruim marcada em vez de
 * importada em silêncio.
 */
import { describe, expect, it } from 'vitest';
import {
  chaveDoTelefone,
  parseSuppressionFile,
  parseSuppressionTxt,
  serializeSuppressionCsv,
  telefoneValido,
} from '../talkxSuppressionFile';

describe('parseSuppressionFile', () => {
  it('lê o cabeçalho em português e normaliza o telefone formatado', () => {
    const rows = parseSuppressionFile(
      'telefone;motivo;observacao\r\n+55 (11) 91234-5678;Opt-out;pediu para sair\r\n',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].telefone).toBe('+55 (11) 91234-5678');
    expect(rows[0].motivo).toBe('Opt-out');
    expect(rows[0].observacao).toBe('pediu para sair');
    expect(rows[0].problema).toBeUndefined();
  });

  it('aceita cabeçalho em inglês e planilha separada por vírgula', () => {
    const rows = parseSuppressionFile('phone,reason\n11988887777,manual\n');
    expect(rows).toHaveLength(1);
    expect(rows[0].motivo).toBe('manual');
    expect(rows[0].problema).toBeUndefined();
  });

  it('aceita lista crua, uma linha por número, sem cabeçalho', () => {
    const rows = parseSuppressionFile('11988887777\n11977776666\n');
    expect(rows.map((r) => r.telefone)).toEqual(['11988887777', '11977776666']);
  });

  it('marca telefone curto como inválido em vez de importar', () => {
    const rows = parseSuppressionFile('telefone\n1234\n');
    expect(rows[0].problema).toMatch(/inválido/i);
  });

  it('marca o número repetido no próprio arquivo', () => {
    const rows = parseSuppressionFile('telefone\n+55 11 91234-5678\n11912345678\n');
    expect(rows[0].problema).toBeUndefined();
    expect(rows[1].problema).toMatch(/repetido/i);
  });

  it('ignora linha em branco e devolve lista vazia para arquivo vazio', () => {
    expect(parseSuppressionFile('telefone\n\n11988887777\n')).toHaveLength(1);
    expect(parseSuppressionFile('')).toEqual([]);
  });
});

describe('serializeSuppressionCsv', () => {
  it('exporta com cabeçalho, `;` e data brasileira', () => {
    const csv = serializeSuppressionCsv([
      {
        telefone: '5511998877665',
        nome: 'Ana Souza',
        email: 'ana@exemplo.com',
        motivo: 'Opt-out',
        origem: 'Opt-out solicitado',
        expiraEm: '2026-12-31T12:00:00Z',
        adicionadoEm: '2026-12-01T09:30:00Z',
      },
    ]);
    const [cabecalho, linha] = csv.replace('\uFEFF', '').trim().split('\r\n');
    expect(cabecalho).toBe('telefone;nome;email;motivo;origem;expira_em;adicionado_em');
    expect(linha).toContain('Ana Souza');
    expect(linha).toMatch(/\d{2}\/\d{2}\/2026 \d{2}:\d{2}/);
  });

  it('protege célula com ponto e vírgula e achata quebra de linha', () => {
    const csv = serializeSuppressionCsv([
      { telefone: '11988887777', motivo: 'opt-out; pedido direto', nome: 'A\nB' },
    ]);
    expect(csv).toContain('"opt-out; pedido direto"');
    expect(csv).toContain('A B');
  });
});

describe('telefoneValido / chaveDoTelefone', () => {
  it('exige 10 a 15 dígitos', () => {
    expect(telefoneValido('(11) 9123-4567')).toBe(true);
    expect(telefoneValido('123')).toBe(false);
  });

  it('compara pelo DDD + número, com ou sem o 55 na frente', () => {
    expect(chaveDoTelefone('+55 11 91234-5678')).toBe(chaveDoTelefone('11912345678'));
    expect(chaveDoTelefone('123')).toBeNull();
  });
});

describe('parseSuppressionTxt (X183)', () => {
  it('lê um telefone por linha e ignora cabeçalho/comentário', () => {
    const rows = parseSuppressionTxt(
      'telefone\n+55 11 91234-5678\n11987654321\n\n# lote de outubro\n',
    );

    expect(rows.map((r) => r.telefone)).toEqual(['+55 11 91234-5678', '11987654321']);
    expect(rows.every((r) => r.problema === undefined)).toBe(true);
    expect(rows[0].linha).toBe(2);
  });

  it('aceita tab e `;`, usa a primeira célula com dígitos e lê o motivo da segunda', () => {
    const rows = parseSuppressionTxt('5511911112222\topt_out\n5511933334444;manual\n');

    expect(rows.map((r) => r.telefone)).toEqual(['5511911112222', '5511933334444']);
    expect(rows.map((r) => r.motivo)).toEqual(['opt_out', 'manual']);
  });

  it('marca telefone inválido e repetido em vez de importar em silêncio', () => {
    const rows = parseSuppressionTxt('123\n11987654321\n+55 11 98765-4321\n');

    expect(rows).toHaveLength(3);
    expect(rows[0].problema).toMatch(/inválido/i);
    expect(rows[1].problema).toBeUndefined();
    expect(rows[2].problema).toBe('Repetido no arquivo');
  });
});
