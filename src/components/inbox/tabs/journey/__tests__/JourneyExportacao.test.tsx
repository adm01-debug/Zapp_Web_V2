/**
 * S095 ? guarda da regra do dono "nada sai do sistema" na aba Journey.
 *
 * A aba mostra o hist?rico completo do contato, e a regra permanente (D11) manda NAO
 * oferecer exportar/baixar/compartilhar essa jornada ? ela substitui o "exportar" que a
 * V3 tinha. Este teste le a arvore real da aba em `src/` e falha se alguem reintroduzir
 * uma saida de dados pela UI.
 *
 * O que ele NAO acusa: `navigator.clipboard` de copiar uma mensagem ? so leitura na
 * propria tela, nao envio para fora.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const RAIZ_DA_ABA = 'src/components/inbox/tabs/JourneyTab.tsx';
const DIRETORIO_JOURNEY = 'src/components/inbox/tabs/journey';

/** Saidas de dado proibidas na aba: exportacao, download, compartilhamento externo. */
const SAIDAS_PROIBIDAS: { rotulo: string; re: RegExp }[] = [
  { rotulo: 'geracao de Blob para download', re: /\bURL\.createObjectURL\b/ },
  { rotulo: 'link de download', re: /<a\b[^>]*\bdownload\b|download=\{/ },
  { rotulo: 'exportacao de arquivo', re: /\b(toCSV|toXLSX|toPDF|exportToCsv|xlsx\.write|jsPDF)\b/ },
  { rotulo: 'Web Share API', re: /\bnavigator\.share\b/ },
  { rotulo: 'envio para host externo', re: /\bfetch\(\s*['"`]https?:\/\// },
];

function arquivosDaAba(dir: string, acc: string[] = []): string[] {
  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    const caminho = `${dir}/${entrada.name}`;
    if (entrada.isDirectory()) {
      if (entrada.name === '__tests__') continue;
      arquivosDaAba(caminho, acc);
    } else if (/\.[jt]sx?$/.test(entrada.name)) acc.push(caminho);
  }
  return acc;
}

/** Comentario nao e codigo: tira antes de procurar para o teste nao acusar a propria documentacao. */
function semComentarios(fonte: string): string {
  return fonte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

function linhasInfrratoras(arquivos: string[], re: RegExp): string[] {
  const infratores: string[] = [];
  for (const arquivo of arquivos) {
    semComentarios(readFileSync(arquivo, 'utf8')).split('\n').forEach((linha, i) => {
      re.lastIndex = 0;
      if (re.test(linha)) infratores.push(`${arquivo}:${i + 1} ${linha.trim()}`);
    });
  }
  return infratores;
}

describe('S095 ? a aba Journey nao oferece saida de dados', () => {
  const arquivos = [RAIZ_DA_ABA, ...arquivosDaAba(DIRETORIO_JOURNEY)];

  it('le a aba real, e nao uma lista vazia', () => {
    expect(arquivos.length).toBeGreaterThan(3);
  });

  for (const { rotulo, re } of SAIDAS_PROIBIDAS) {
    it(`nenhuma ${rotulo}`, () => {
      expect(linhasInfrratoras(arquivos, re)).toEqual([]);
    });
  }

  it('a aba nao traz botao de exportar/baixar/compartilhar', () => {
    const rotulos = /(Exportar|Baixar|Compartilhar|Salvar em PDF|Salvar como)/i;
    expect(linhasInfrratoras(arquivos, rotulos)).toEqual([]);
  });
});