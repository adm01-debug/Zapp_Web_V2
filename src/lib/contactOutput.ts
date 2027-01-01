/**
 * E191 — dado de contato não sai do sistema sem permissão e trilha.
 *
 * A política de proteção de contatos (`contact_protection_policy`, CT-091) existe no banco e é
 * resolvida por `get_my_protection_policy()` (papel > global > padrão). Este módulo é a única
 * porta para COPIAR dado de contato na tela: consulta a política efetiva antes de qualquer
 * escrita na área de transferência (falha na leitura = negado, nunca aberto) e registra a
 * saída em `audit_logs` via `log_audit_event` (ação `contact_data_copied`).
 */
import { toast } from 'sonner';
import { copiarTexto } from '@/lib/clipboard';
import { logAudit } from '@/lib/audit';
import { fetchMyContactProtectionPolicy } from '@/hooks/security/useContactProtectionPolicy';

export const CONTATO_COPIA_BLOQUEADA =
  'Cópia de dado de contato bloqueada pela política de proteção.';

export type ContactOutputKind = 'telefone' | 'email' | 'empresa' | 'departamento' | 'cargo' | 'contato';

export interface ContactOutputOptions {
  /** Que dado está saindo (para a trilha e a mensagem). */
  kind: ContactOutputKind;
  /** Id do contato, quando a tela tem o contato em mãos (coluna `contacts.id`). */
  contatoId?: string | null;
}

/**
 * Copia um dado de contato se a política permitir (`bloquear_copia = false`).
 * - Política negada ou ilegível → NÃO copia e avisa.
 * - Política liberada → copia e grava a trilha (autor via auth.uid no banco, ação, data).
 * Resolve `true` somente quando a cópia foi confirmada.
 */
export async function copiarDadoDeContato(
  texto: string,
  { kind, contatoId }: ContactOutputOptions,
): Promise<boolean> {
  let podeCopiar = false;
  try {
    const politica = await fetchMyContactProtectionPolicy();
    podeCopiar = !politica.bloquearCopia;
  } catch {
    podeCopiar = false;
  }

  if (!podeCopiar) {
    toast.error(CONTATO_COPIA_BLOQUEADA);
    return false;
  }

  const ok = await copiarTexto(texto);
  if (!ok) {
    toast.error('Não foi possível copiar. Selecione o texto e copie manualmente.');
    return false;
  }

  void logAudit({
    action: 'contact_data_copied',
    entityType: 'contact',
    entityId: contatoId ?? undefined,
    details: { kind },
  });
  toast.success('Copiado!');
  return true;
}
