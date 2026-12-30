import type { Message } from '@/types/chat';
import { SUPABASE_URL } from '@/config/supabase';

/** Histórico do WhaTicket (migration 20261230200000): só leitura, em tabela própria. */
export const HISTORICO_BUCKET = 'whaticket-historico';
export const HISTORICO_PAGINA = 100;
export const urlDoHistorico = (caminho: string) => `${SUPABASE_URL}/storage/v1/object/public/${HISTORICO_BUCKET}/${caminho}`;
/** Mensagem da equipe que o WhaTicket entregou sem dizer quem enviou. */
export const EQUIPE_SEM_NOME = 'Equipe Promo';

export interface HistoricoRow {
  id: string;
  criada_em: string;
  ordem: number;
  autor: 'cliente' | 'atendente';
  atendente_nome: string | null;
  tipo: 'text' | 'image' | 'audio' | 'video' | 'document' | 'sticker' | 'location' | 'contact' | 'indisponivel';
  conteudo: string;
  arquivo_caminho: string | null;
  arquivo_mimetype: string | null;
  arquivo_bytes: number | null;
  aviso: string | null;
  nota_interna: boolean;
  apagada: boolean;
  possivel_repetida: boolean;
  dados: Record<string, unknown> | null;
}

export interface HistoricoInfo {
  atendente: string | null;
  nota: boolean;
  apagada: boolean;
  possivelRepetida: boolean;
  /** Por que não há arquivo, quando deveria haver. */
  aviso: string | null;
  /** Texto digitado de verdade; `null` quando o conteúdo é só o marcador da mídia ("[Imagem]"). */
  texto: string | null;
  nomeArquivo: string | null;
  bytes: number | null;
}

const TIPO: Record<HistoricoRow['tipo'], Message['type']> = {
  text: 'text', image: 'image', audio: 'audio', video: 'video', document: 'document', sticker: 'sticker',
  location: 'location', contact: 'text', indisponivel: 'text',
};
const MARCADOR = /^\[[^\]\n]+\]$/;

/** O WhaTicket não informa o nome original do documento; a data é o que o identifica. */
export function nomeDoDocumento(criadaEm: string, caminho: string): string {
  const extensao = /\.[a-z0-9]{1,8}$/.exec(caminho)?.[0] ?? '';
  const dia = new Date(criadaEm).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }).replace(/\//g, '-');
  return `Documento de ${dia}${extensao}`;
}

/** Contatos compartilhados vêm em `dados.contatos`: nome e telefone de cada um. */
function contatosCompartilhados(dados: HistoricoRow['dados']): string | null {
  if (!Array.isArray(dados?.contatos)) return null;
  const linhas = (dados.contatos as Array<{ nome?: unknown; telefone?: unknown }>)
    .map((c) => [c.nome, c.telefone].filter((v) => typeof v === 'string' && v).join(' · '))
    .filter(Boolean);
  return linhas.length > 0 ? linhas.join('\n') : null;
}

export function mapHistoricoRow(row: HistoricoRow, contactId: string): Message {
  const { latitude, longitude } = (row.dados ?? {}) as { latitude?: unknown; longitude?: unknown };
  const local = row.tipo === 'location' && typeof latitude === 'number' && typeof longitude === 'number' ? { latitude, longitude } : null;
  const faltaEnviar = !!row.arquivo_mimetype && !row.arquivo_caminho;
  return {
    id: row.id,
    contact_id: contactId,
    content: row.conteudo,
    created_at: row.criada_em,
    timestamp: new Date(row.criada_em),
    sender: row.autor === 'cliente' ? 'contact' : 'agent',
    type: TIPO[row.tipo],
    is_read: true,
    ...(local ? { location: local } : {}),
    ...(row.arquivo_caminho ? { mediaUrl: urlDoHistorico(row.arquivo_caminho) } : {}),
    historico: {
      atendente: row.autor === 'cliente' ? null : row.atendente_nome ?? EQUIPE_SEM_NOME,
      nota: row.nota_interna,
      apagada: row.apagada,
      possivelRepetida: row.possivel_repetida,
      aviso: row.aviso ?? (faltaEnviar ? 'Arquivo ainda em transferência do WhaTicket' : null),
      texto: contatosCompartilhados(row.dados) ?? (MARCADOR.test(row.conteudo) ? null : row.conteudo),
      nomeArquivo: row.tipo === 'document' && row.arquivo_caminho ? nomeDoDocumento(row.criada_em, row.arquivo_caminho) : null,
      bytes: row.arquivo_bytes,
    },
  };
}

const instante = (m: Message) => m.timestamp.getTime();

/**
 * Junta as duas fontes em ordem cronológica. `historico` chega da mais antiga para a mais nova.
 * Enquanto o Zapp tiver página mais antiga por carregar, o histórico anterior à mensagem mais antiga
 * carregada fica guardado: mostrá-lo agora deixaria um buraco no meio da conversa.
 */
export function intercalar(zapp: Message[], historico: Message[], zappTemMais: boolean): Message[] {
  if (historico.length === 0) return zapp;
  const corte = zappTemMais && zapp.length > 0 ? instante(zapp[0]) : -Infinity;
  const saida: Message[] = [];
  let i = 0;
  for (const h of historico) {
    if (instante(h) < corte) continue;
    while (i < zapp.length && instante(zapp[i]) < instante(h)) saida.push(zapp[i++]);
    saida.push(h);
  }
  while (i < zapp.length) saida.push(zapp[i++]);
  return saida;
}

/** O trecho que o Zapp já mostra ainda não foi coberto pelo histórico carregado? */
export function faltaCobrir(zapp: Message[], historico: Message[], historicoTemMais: boolean): boolean {
  return historicoTemMais && historico.length > 0 && zapp.length > 0 && instante(historico[0]) > instante(zapp[0]);
}
