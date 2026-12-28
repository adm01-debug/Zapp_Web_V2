import { toast } from 'sonner';
import { logAudit } from '@/lib/audit';
import { reportClientError } from '@/lib/errorReporter';

/**
 * Trilha de auditoria que não pode falhar calada: se o registro não for gravado, a pessoa é
 * avisada e o alerta de erro é acionado. Nunca lança e nunca segura a ação de quem atende.
 * O alerta leva só o nome da ação: telefone e e-mail do cliente ficam fora dele.
 */
export async function registrarTrilha(...args: Parameters<typeof logAudit>): Promise<boolean> {
  const gravou = await logAudit(...args);
  if (gravou) return true;
  const { action } = args[0];
  reportClientError(new Error(`trilha_nao_gravada: ${action}`), { source: 'trilha-de-auditoria', action });
  toast.warning('Esta ação não ficou registrada. Pode continuar o atendimento e avise o administrador.', {
    id: 'trilha-nao-gravada',
  });
  return false;
}
