/**
 * Exportação CSV dos relatórios (L-03).
 *
 * `useReportsData().getExportData()` já montava título, colunas, linhas e resumo —
 * mas nenhuma tela consumia, então o usuário não tinha como tirar o relatório.
 * Aqui a montagem é separada da descarga: `montarCsv` é pura (testável) e
 * `baixarCsv` só dispara o download no browser.
 *
 * Separador `;` + BOM: é o que o Excel em pt-BR abre com uma coluna por campo.
 */

export interface CsvColumn {
  header: string;
  key: string;
}

export interface CsvResumoItem {
  label: string;
  value: string | number;
}

export interface CsvRelatorioData {
  title?: string;
  subtitle?: string;
  generatedAt?: Date;
  columns: CsvColumn[];
  rows: Record<string, unknown>[];
  summary?: CsvResumoItem[];
}

const SEPARADOR = ';';
export const BOM_UTF8 = '\uFEFF';

/** Escapa um campo: aspas duplicadas e cercado quando tem separador, aspas ou quebra. */
function escaparCampo(valor: unknown): string {
  const texto = valor === null || valor === undefined ? '' : String(valor);
  if (texto === '') return '';
  return /[;"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** Monta o CSV completo (cabeçalho, linhas, resumo). Função pura — sem DOM. */
export function montarCsv(dados: CsvRelatorioData): string {
  const linhas: string[] = [];

  if (dados.title) linhas.push(escaparCampo(dados.title));
  if (dados.subtitle) linhas.push(escaparCampo(dados.subtitle));
  if (dados.generatedAt) {
    linhas.push(escaparCampo(`Gerado em ${dados.generatedAt.toISOString()}`));
  }
  if (linhas.length > 0) linhas.push('');

  linhas.push(dados.columns.map((c) => escaparCampo(c.header)).join(SEPARADOR));
  for (const linha of dados.rows) {
    linhas.push(dados.columns.map((c) => escaparCampo(linha[c.key])).join(SEPARADOR));
  }

  if (dados.summary && dados.summary.length > 0) {
    linhas.push('');
    linhas.push('Resumo');
    for (const item of dados.summary) {
      linhas.push([escaparCampo(item.label), escaparCampo(item.value)].join(SEPARADOR));
    }
  }

  return linhas.join('\r\n');
}

/** Nome do arquivo: título em slug + data do relatório (AAAA-MM-DD). */
export function nomeArquivoCsv(dados: CsvRelatorioData): string {
  const slug = (dados.title ?? 'relatorio')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'relatorio';
  const data = (dados.generatedAt ?? new Date()).toISOString().slice(0, 10);
  return `${slug}-${data}.csv`;
}

// Audit ZAPP-24: `baixarCsv` saiu -- relat?rio n?o sai do sistema. `montarCsv` e
// `nomeArquivoCsv` ficam porque formatam o texto exibido/copiado na tela.
