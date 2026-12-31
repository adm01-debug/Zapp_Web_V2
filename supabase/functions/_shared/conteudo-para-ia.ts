/**
 * IA-139 (servidor) — anexo no contexto da análise, no recorte por período.
 *
 * O enriquecimento nasceu no cliente (`src/components/inbox/ai-tools/conteudoParaIA.ts`)
 * e só valia quando a TELA mandava as mensagens. `loadPeriodMessages` lê direto
 * do banco e recebia `content` cru: áudio entrava como `[Áudio]` e documento
 * como o nome do arquivo. Esta é a mesma regra, com os tetos do contrato do
 * servidor (`CONTEXT_LIMITS`). A máscara continua sendo aplicada depois, por
 * `redactDocumentos`.
 *
 * O texto do PDF entra depois, na análise, por `texto-de-pdf.ts`.
 */

/** Teto por mensagem do contrato (`CONTEXT_LIMITS.maxSingleMessageChars`). */
export const MAX_CONTEUDO_MENSAGEM = 5000;
/** Teto da transcrição incluída por áudio (mesmo teto do cliente). */
export const MAX_TRANSCRICAO = 1000;

const PLACEHOLDERS = new Set(['[Áudio]', '[Imagem]', '[Vídeo]', '[Documento]', '[Arquivo]']);

/** Campos de `messages` que interessam ao enriquecimento. */
export interface MensagemComAnexo {
  content?: string | null;
  message_type?: string | null;
  transcription?: string | null;
  caption?: string | null;
  media_filename?: string | null;
}

function limpo(valor: string | null | undefined): string {
  return typeof valor === 'string' ? valor.trim() : '';
}

function truncar(texto: string, max: number): string {
  return texto.length > max ? `${texto.slice(0, max - 1)}…` : texto;
}

/** Conteúdo enriquecido da mensagem (ainda SEM máscara). */
export function conteudoParaIA(msg: MensagemComAnexo): string {
  const tipo = msg.message_type ?? 'text';
  const content = msg.content ?? '';
  const placeholder = PLACEHOLDERS.has(content.trim());

  if (tipo === 'audio' || tipo === 'ptt') {
    const transcricao = limpo(msg.transcription);
    if (!transcricao) return content;
    return `Áudio transcrito: ${truncar(transcricao, MAX_TRANSCRICAO)}`;
  }

  if (tipo === 'document' || tipo === 'file') {
    const nome = limpo(msg.media_filename);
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