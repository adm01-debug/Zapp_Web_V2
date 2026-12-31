/**
 * E53 — planilha da lista de supressão (importar e exportar).
 *
 * O inventário apontava a importação em massa da tela 06 como parcial: só existia
 * "Adicionar contato" um por vez. Quem chega com uma lista de opt-outs (evento,
 * outro sistema, planilha do comercial) precisa colar centenas de linhas; e
 * ninguém conseguia tirar a lista da tela para auditar ou migrar.
 *
 * Aqui ficam só o LER e o ESCREVER o arquivo. O que entra no banco é decidido em
 * `TalkXSuppression.tsx` (que usa o mesmo formulário do "Adicionar": motivo,
 * origem e autor), então a importação não abre um segundo caminho de gravação.
 *
 * Formato: CSV com `;` (o Excel pt-BR) ou `,`, cabeçalho opcional. Reconhece
 * `telefone`, `phone`, `celular` ou `whatsapp` como a coluna do número; `motivo`
 * e `observacao` são opcionais. Também aceita uma linha por número, sem cabeçalho.
 */
import {
  parseCsvRecords,
  downloadTemplateFile as baixarArquivo,
} from '../talkxTemplateFile';

/** Mesmo teto do arquivo de templates: planilha maior que isso não é lista de opt-out. */
export const SUPPRESSION_FILE_MAX_BYTES = 2 * 1024 * 1024;
/** Mesmo teto do import de templates — acima disso a tela viraria uma fila de inserts. */
export const SUPPRESSION_FILE_MAX_ROWS = 500;
const SUPPRESSION_PHONE_MIN_DIGITS = 10;
const SUPPRESSION_PHONE_MAX_DIGITS = 15;

const COLUNAS_TELEFONE = ['telefone', 'phone', 'celular', 'whatsapp', 'numero'];
const COLUNAS_MOTIVO = ['motivo', 'reason'];
const COLUNAS_OBSERVACAO = ['observacao', 'observação', 'obs', 'note', 'notes'];

export interface SuppressionImportRow {
  /** Telefone como veio na planilha (a tela aplica a máscara e valida). */
  telefone: string;
  /** Motivo escrito na planilha, quando houver. */
  motivo?: string;
  /** Observação escrita na planilha, quando houver. */
  observacao?: string;
  /** Linha do arquivo (1 = primeira linha de dados depois do cabeçalho). */
  linha: number;
  /** Por que a linha não entra (vazio = entra). */
  problema?: string;
}

/** Telefone válido de verdade: só dígitos, entre 10 e 15 após descartar a formatação. */
export function telefoneValido(valor: string): boolean {
  const d = valor.replace(/\D/g, '');
  return d.length >= SUPPRESSION_PHONE_MIN_DIGITS && d.length <= SUPPRESSION_PHONE_MAX_DIGITS;
}

/** Chave de comparação — os últimos 11 dígitos (DDD + número), como na tela. */
export function chaveDoTelefone(valor: string): string | null {
  const d = valor.replace(/\D/g, '');
  if (d.length < SUPPRESSION_PHONE_MIN_DIGITS) return null;
  return d.length >= 11 ? d.slice(-11) : d;
}

/**
 * Lê o CSV e devolve uma linha por telefone encontrado, já marcada com o
 * problema quando não dá para importar (número inválido, linha repetida no
 * próprio arquivo). Quem já está suprimido é marcado pela tela, que conhece a
 * lista carregada.
 */
export function parseSuppressionFile(texto: string): SuppressionImportRow[] {
  const limpo = texto.replace(/^\uFEFF/, '');
  // O Excel pt-BR exporta `;`. Um arquivo com vírgula e sem `;` é o formato
  // americano — usar o separador errado deixaria a planilha inteira numa coluna só.
  const sep = limpo.includes(';') || !limpo.includes(',') ? ';' : ',';
  return parseSuppressionRecords(parseCsvRecords(limpo, sep).records);
}

/** As mesmas regras para linhas já separadas em células (CSV ou primeira aba do .xlsx). */
export function parseSuppressionRecords(records: readonly string[][]): SuppressionImportRow[] {
  if (records.length === 0) return [];

  const cabecalho = records[0].map((c) => c.toLowerCase().trim());
  const idxTelefone = cabecalho.findIndex((c) => COLUNAS_TELEFONE.includes(c));
  const temCabecalho = idxTelefone !== -1;
  const idxMotivo = temCabecalho ? cabecalho.findIndex((c) => COLUNAS_MOTIVO.includes(c)) : -1;
  const idxObservacao = temCabecalho ? cabecalho.findIndex((c) => COLUNAS_OBSERVACAO.includes(c)) : -1;

  const linhas = temCabecalho ? records.slice(1) : records;
  const vistos = new Set<string>();
  const resultado: SuppressionImportRow[] = [];

  linhas.forEach((celulas, i) => {
    const bruto = (temCabecalho ? celulas[idxTelefone] ?? '' : celulas[0] ?? '').trim();
    if (!bruto) return;
    const motivo = (idxMotivo >= 0 ? celulas[idxMotivo] ?? '' : '').trim();
    const observacao = (idxObservacao >= 0 ? celulas[idxObservacao] ?? '' : '').trim();
    const row: SuppressionImportRow = {
      telefone: bruto,
      motivo: motivo || undefined,
      observacao: observacao || undefined,
      linha: i + 1,
    };
    const chave = chaveDoTelefone(bruto);
    if (!telefoneValido(bruto)) row.problema = 'Telefone inválido (use DDD + número)';
    else if (chave && vistos.has(chave)) row.problema = 'Repetido no arquivo';
    if (chave && !row.problema) vistos.add(chave);
    resultado.push(row);
  });

  return resultado;
}

/**
 * X183 — o mesmo import em texto puro: um telefone por linha (o formato que
 * sai de listas de opt-out de outros sistemas e de um "área de transferência"
 * do Excel). Cada linha pode vir com `;`, `,` ou tab e o parser usa a primeira
 * célula que tenha dígitos; linha sem número (cabeçalho, comentário) é ignorada
 * em vez de virar erro na tela.
 */
export function parseSuppressionTxt(texto: string): SuppressionImportRow[] {
  const linhas = texto.replace(/^\uFEFF/, '').split(/\r?\n/);
  const vistos = new Set<string>();
  const resultado: SuppressionImportRow[] = [];

  linhas.forEach((linha, i) => {
    const celulas = linha.split(/[;,\t]/).map((c) => c.trim());
    const bruto = celulas.find((c) => /\d/.test(c)) ?? '';
    if (!bruto) return;
    const motivo = (celulas[1] ?? '').trim();
    const row: SuppressionImportRow = {
      telefone: bruto,
      motivo: motivo && /[a-zA-Z]/.test(motivo) ? motivo : undefined,
      linha: i + 1,
    };
    const chave = chaveDoTelefone(bruto);
    if (!telefoneValido(bruto)) row.problema = 'Telefone inválido (use DDD + número)';
    else if (chave && vistos.has(chave)) row.problema = 'Repetido no arquivo';
    if (chave && !row.problema) vistos.add(chave);
    resultado.push(row);
  });

  return resultado;
}

/** Uma linha por contato suprimido ativo — é o que a tela mostra. */
export interface SuppressionExportRow {
  telefone: string;
  nome?: string | null;
  email?: string | null;
  motivo?: string | null;
  origem?: string | null;
  expiraEm?: string | null;
  adicionadoEm?: string | null;
}

const CABECALHO_EXPORT = ['telefone', 'nome', 'email', 'motivo', 'origem', 'expira_em', 'adicionado_em'];

/** Escapa célula para o formato do Excel pt-BR (`;`). */
function celula(valor: string | null | undefined): string {
  const v = (valor ?? '').replace(/\r?\n/g, ' ');
  return /[;"\n]/.test(v) ? `"${v.split('"').join('""')}"` : v;
}

export function serializeSuppressionCsv(rows: readonly SuppressionExportRow[]): string {
  const corpo = rows.map((r) =>
    [
      r.telefone,
      r.nome,
      r.email,
      r.motivo,
      r.origem,
      r.expiraEm ? formatarData(r.expiraEm) : '',
      r.adicionadoEm ? formatarData(r.adicionadoEm) : '',
    ].map(celula).join(';'),
  );
  // BOM para o Excel abrir acentos certos; `\r\n` é o que ele espera.
  return `\uFEFF${[CABECALHO_EXPORT.join(';'), ...corpo].join('\r\n')}\r\n`;
}

/** Data no padrão brasileiro, para a planilha não virar serial do Excel. */
function formatarData(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function baixarListaDeSupressao(rows: readonly SuppressionExportRow[], quando = new Date()): void {
  const p = (n: number) => String(n).padStart(2, '0');
  const nome = `talkx-lista-de-supressao-${quando.getFullYear()}-${p(quando.getMonth() + 1)}-${p(quando.getDate())}.csv`;
  baixarArquivo(nome, serializeSuppressionCsv(rows), 'text/csv');
}

/** Modelo de uma linha para quem vai montar a planilha do zero. */
export function baixarModeloDeSupressao(): void {
  baixarArquivo(
    'talkx-modelo-supressao.csv',
    '\uFEFFtelefone;motivo;observacao\r\n+55 11 91234-5678;Opt-out solicitado;pediu para sair na conversa\r\n',
    'text/csv',
  );
}
