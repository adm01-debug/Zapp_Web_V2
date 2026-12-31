import { mascararParaIA } from '@/hooks/copilot/useDataMasking';
import type { AnalysisMessage } from './analysisConfigs';

/**
 * IA-139 — anexos no contexto da análise. Áudio transcrito e documento entravam
 * na análise só como o texto do `content` ('[Áudio]', nome do arquivo). Este
 * helper troca o placeholder pelo que já existe na mensagem (transcrição,
 * legenda, nome do arquivo), sem duplicar o que o webhook já gravou no `content`
 * (legenda de imagem/vídeo e nome do documento). Texto puro passa inalterado.
 *
 * Prefixos sem colchetes: o pipeline converte colchetes em ⟦…⟧ ao neutralizar o
 * turno. O texto do PDF entra no servidor, na análise (`_shared/texto-de-pdf.ts`).
 */

/** Teto por mensagem do contrato (`MessageSchema.content`, schemas.ts). */
export const MAX_CONTEUDO_MENSAGEM = 5000;
/** Teto da transcrição incluída por áudio. */
export const MAX_TRANSCRICAO = 1000;
/** Margem sob o teto agregado de 120000 caracteres (`CONTEXT_LIMITS.maxTotalChars`). */
export const ORCAMENTO_CONTEXTO = 110000;

const PLACEHOLDERS = new Set(['[Áudio]', '[Imagem]', '[Vídeo]', '[Documento]', '[Arquivo]']);

function limpo(valor: string | null | undefined): string {
  return typeof valor === 'string' ? valor.trim() : '';
}

function truncar(texto: string, max: number): string {
  return texto.length > max ? `${texto.slice(0, max - 1)}…` : texto;
}

/** Conteúdo enriquecido da mensagem (ainda SEM máscara). */
export function conteudoParaIA(msg: AnalysisMessage): string {
  const tipo = msg.type ?? 'text';
  const content = msg.content ?? '';
  const placeholder = PLACEHOLDERS.has(content.trim());

  if (tipo === 'audio' || tipo === 'ptt') {
    const transcricao = limpo(msg.transcription);
    if (!transcricao) return content;
    return `Áudio transcrito: ${truncar(transcricao, MAX_TRANSCRICAO)}`;
  }

  if (tipo === 'document' || tipo === 'file') {
    const nome = limpo(msg.mediaFilename);
    if (!nome) return content;
    const legenda = limpo(msg.caption);
    const texto = legenda && legenda !== nome
      ? legenda
      : !placeholder && content.trim() !== nome ? content.trim() : '';
    return truncar(texto ? `Documento ${nome}: ${texto}` : `Documento ${nome}`, MAX_CONTEUDO_MENSAGEM);
  }

  if ((tipo === 'image' || tipo === 'video') && placeholder) {
    const legenda = limpo(msg.caption);
    if (!legenda) return content;
    return truncar(`${tipo === 'image' ? 'Imagem' : 'Vídeo'} com legenda: ${legenda}`, MAX_CONTEUDO_MENSAGEM);
  }

  return content;
}

/**
 * Conteúdos MASCARADOS na ordem das mensagens. O enriquecimento nunca pode fazer
 * uma conversa que hoje analisa passar a receber 422 pelo teto agregado: acima
 * do orçamento, as mensagens enriquecidas voltam ao `content` original, da mais
 * antiga para a mais nova, até caber.
 */
export function conteudosParaIA(messages: AnalysisMessage[]): string[] {
  const originais = messages.map((m) => mascararParaIA(m.content));
  const saida = messages.map((m, i) => {
    const enriquecido = conteudoParaIA(m);
    if (enriquecido === m.content) return originais[i];
    return mascararParaIA(enriquecido).slice(0, MAX_CONTEUDO_MENSAGEM);
  });

  let total = saida.reduce((soma, c) => soma + c.length, 0);
  for (let i = 0; i < saida.length && total > ORCAMENTO_CONTEXTO; i++) {
    if (saida[i] === originais[i]) continue;
    total -= saida[i].length - originais[i].length;
    saida[i] = originais[i];
  }
  return saida;
}
