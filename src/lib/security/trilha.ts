import { toast } from 'sonner';
import { logAudit } from '@/lib/audit';
import { reportClientError } from '@/lib/errorReporter';

/**
 * Trilha de auditoria que não pode falhar calada: se o registro não for gravado, a pessoa é
 * avisada e o alerta de erro é acionado. Nunca lança e nunca segura a ação de quem atende.
 * O alerta leva só o nome da ação: telefone e e-mail do cliente ficam fora dele.
 */
export async function registrarTrilha(...args: Parameters<typeof logAudit>): Promise<boolean> {
  const { action } = args[0];
  let erro: string | null = null;
  try {
    // `logAudit` não devolve resultado, então a falha chega por exceção do RPC.
    await logAudit(...args);
  } catch (err: unknown) {
    erro = err instanceof Error ? err.message : 'unknown';
  }
  if (!erro) return true;
  reportClientError(new Error(`trilha_nao_gravada: ${action}`), { source: 'trilha-de-auditoria', action, erro });
  toast.warning('Esta ação não ficou registrada. Pode continuar o atendimento e avise o administrador.', {
    id: 'trilha-nao-gravada',
  });
  return false;
}
