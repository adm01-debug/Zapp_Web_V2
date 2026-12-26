import { supabase } from '@/integrations/supabase/client';

/**
 * Contrato da edge `file-security-scanner` (E019). O arquivo vai como corpo
 * binario e a edge o repassa em fluxo ao antivirus -- nada identifica o anexo no
 * caminho (sem nome, sem contato, sem caminho de bucket).
 */
export const FILE_SECURITY_CONTRACT = 'file-security-scanner@v2' as const;

export type FileSecurityVerdict = 'limpo' | 'malicioso' | 'suspeito' | 'indisponivel' | 'liberado_com_aviso';

export interface FileSecurityResult {
  veredito: FileSecurityVerdict;
  liberado: boolean;
  motivo: string | null;
  analise_id: string | null;
}

/** Erro de veredito: carrega `liberado` para quem chama decidir seguir ou nao. */
export class FileSecurityError extends Error {
  readonly veredito: FileSecurityVerdict | 'erro_tecnico';
  readonly liberado: boolean;
  constructor(message: string, veredito: FileSecurityVerdict | 'erro_tecnico', liberado = false) {
    super(message);
    this.name = 'FileSecurityError';
    this.veredito = veredito;
    this.liberado = liberado;
  }
}

const MENSAGEM_TECNICA = 'Nao foi possivel verificar o arquivo agora. Tente enviar novamente em alguns instantes.';

/**
 * Pede o veredito antes de gravar no bucket. Falha FECHADA: erro de rede, HTTP
 * fora do contrato ou corpo invalido viram `FileSecurityError` (bloqueia). So o
 * veredito explicito `liberado_com_aviso` (segredo ausente/recusado ou arquivo
 * acima de 100 MiB) segue com aviso.
 */
export const scanFileForSecurity = async (file: Blob, contactId?: string): Promise<FileSecurityResult> => {
  // Um Blob no corpo sai como application/octet-stream.
  // A conversa vai so para o registro de um eventual bloqueio. O nome da funcao fica
  // escrito por extenso: a guarda do ESTADO.md procura o chamador por ele.
  const { data, error } = contactId
    ? await supabase.functions.invoke(`file-security-scanner?contact_id=${encodeURIComponent(contactId)}`, { body: file })
    : await supabase.functions.invoke('file-security-scanner', { body: file });

  if (error) {
    // 422 vem com veredito no corpo; o SDK embrulha o erro e nem sempre expoe o
    // payload, entao a mensagem de bloqueio e generica de proposito.
    const contexto = (error as { context?: { status?: number } }).context;
    const status = contexto?.status;
    if (status === 422) throw new FileSecurityError('O arquivo foi bloqueado pela verificacao antivirus.', 'malicioso');
    if (status === 401 || status === 403) throw new FileSecurityError('Sessao expirada: entre novamente para enviar arquivos.', 'erro_tecnico');
    if (status === 429) throw new FileSecurityError('Muitas verificacoes em pouco tempo. Aguarde um minuto e tente de novo.', 'erro_tecnico');
    throw new FileSecurityError(MENSAGEM_TECNICA, 'erro_tecnico');
  }

  const resposta = data as Partial<FileSecurityResult> | null;
  if (!resposta || typeof resposta.veredito !== 'string' || typeof resposta.liberado !== 'boolean') {
    throw new FileSecurityError(MENSAGEM_TECNICA, 'erro_tecnico');
  }
  if (!resposta.liberado) {
    throw new FileSecurityError(resposta.motivo || MENSAGEM_TECNICA, resposta.veredito);
  }
  return {
    veredito: resposta.veredito,
    liberado: true,
    motivo: resposta.motivo ?? null,
    analise_id: resposta.analise_id ?? null,
  };
};
