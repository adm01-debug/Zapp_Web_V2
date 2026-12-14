import { describe, expect, it } from 'vitest';
import { montarCsv, nomeArquivoCsv, type CsvRelatorioData } from '@/utils/csvExport';

// L-03: `getExportData()` existia desde antes e nenhuma tela usava — o relatório
// não saía do app. Estes testes fixam o formato e o escape do CSV.
const dados: CsvRelatorioData = {
  title: 'Relatório de Atendimento',
  subtitle: 'Período: 01/12/2026 - 10/12/2026',
  generatedAt: new Date('2026-12-10T12:00:00.000Z'),
  columns: [
    { header: 'Data', key: 'date' },
    { header: 'Enviadas', key: 'enviadas' },
    { header: 'Recebidas', key: 'recebidas' },
    { header: 'Total', key: 'total' },
  ],
  rows: [
    { date: '01/12', enviadas: 3, recebidas: 2, total: 5 },
    { date: '02/12', enviadas: 0, recebidas: 0, total: 0 },
  ],
  summary: [{ label: 'Total de Mensagens', value: 5 }],
};

describe('montarCsv', () => {
  it('escreve cabeçalho na ordem das colunas e uma linha por registro', () => {
    const linhas = montarCsv(dados).split('\r\n');
    expect(linhas[0]).toBe('Relatório de Atendimento');
    expect(linhas[1]).toBe('Período: 01/12/2026 - 10/12/2026');
    expect(linhas[2]).toBe('Gerado em 2026-12-10T12:00:00.000Z');
    expect(linhas[3]).toBe('');
    expect(linhas[4]).toBe('Data;Enviadas;Recebidas;Total');
    expect(linhas[5]).toBe('01/12;3;2;5');
    expect(linhas[6]).toBe('02/12;0;0;0');
  });

  it('inclui o resumo depois das linhas', () => {
    const linhas = montarCsv(dados).split('\r\n');
    expect(linhas).toContain('Resumo');
    expect(linhas).toContain('Total de Mensagens;5');
  });

  it('escapa separador, aspas e quebra de linha', () => {
    const csv = montarCsv({
      columns: [{ header: 'Nota', key: 'nota' }],
      rows: [{ nota: 'tem; ponto e vírgula' }, { nota: 'diz "oi"' }, { nota: 'duas\nlinhas' }],
    });
    expect(csv).toContain('"tem; ponto e vírgula"');
    expect(csv).toContain('"diz ""oi"""');
    expect(csv).toContain('"duas\nlinhas"');
  });

  it('campo vazio não vira aspas', () => {
    const csv = montarCsv({ columns: [{ header: 'A', key: 'a' }], rows: [{ a: null }, { a: undefined }] });
    expect(csv.split('\r\n')).toEqual(['A', '', '']);
  });
});

describe('nomeArquivoCsv', () => {
  it('gera slug sem acento com a data do relatório', () => {
    expect(nomeArquivoCsv(dados)).toBe('relatorio-de-atendimento-2026-12-10.csv');
  });
});
