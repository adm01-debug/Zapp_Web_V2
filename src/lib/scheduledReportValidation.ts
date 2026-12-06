/**
 * DASH-081 — validação da configuração de relatório agendado **antes** de salvar.
 *
 * A edge `send-scheduled-report` recusa destinatário fora do domínio confiável e
 * relatório com mais de 20 endereços, mas só na hora do envio: a config ficava
 * salva, o cron disparava e o dono descobria pelo email que não chegou. Esta é a
 * MESMA regra, espelhada do front (edge e front não compartilham módulo):
 * `DEFAULT_TRUSTED_EMAIL_DOMAINS`, `EMAIL_PATTERN` e `MAX_RECIPIENTS_PER_REPORT`
 * em `supabase/functions/send-scheduled-report/index.ts:73-130`.
 */
export const DEFAULT_TRUSTED_EMAIL_DOMAINS = 'promobrindes.com.br';

/** Limite de destinatários por relatório (mesmo valor da edge). */
export const MAX_RECIPIENTS_PER_REPORT = 20;

/**
 * Tipos aceitos por `scheduled_report_configs.report_type` (CHECK no banco).
 * `dashboard` é o default antigo da coluna; a edge o resolve para o resumo
 * executivo (`CONFIG_TO_REPORT_TYPE` em `send-scheduled-report/index.ts:84`).
 */
export const REPORT_TYPES = ['performance', 'satisfaction', 'sla', 'conversations', 'agents', 'full', 'dashboard'] as const;

/** Frequências aceitas por `scheduled_report_configs.frequency` (CHECK no banco). */
export const REPORT_FREQUENCIES = ['daily', 'weekly', 'biweekly', 'monthly', 'custom'] as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Separa o texto do campo por vírgula ou quebra de linha, sem repetir endereço. */
export function parseRecipientList(raw: string): string[] {
  const vistos = new Set<string>();
  return raw
    .split(/[,\n;]/)
    .map((item) => item.trim().toLowerCase())
    .filter((item) => {
      if (!item || vistos.has(item)) return false;
      vistos.add(item);
      return true;
    });
}

function trustedDomains(): string[] {
  return DEFAULT_TRUSTED_EMAIL_DOMAINS.split(',')
    .map((domain) => domain.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);
}

/** `null` quando o destinatário é aceito; a mensagem de erro quando não é. */
export function recipientError(email: string): string | null {
  if (!EMAIL_PATTERN.test(email)) return `"${email}" não é um email válido`;
  const dominio = email.split('@')[1] ?? '';
  const permitidos = trustedDomains();
  if (!permitidos.includes(dominio)) {
    return `"${email}" é de um domínio não permitido (use ${permitidos.map((d) => `@${d}`).join(', ')})`;
  }
  return null;
}

export interface ScheduledReportFormValues {
  name: string;
  report_type: string;
  frequency: string;
  recipients: string;
}

export interface ScheduledReportFormErrors {
  name?: string;
  report_type?: string;
  frequency?: string;
  recipients?: string;
}

/**
 * Valida o formulário inteiro. Devolve `{}` quando pode salvar; caso contrário,
 * o primeiro erro concreto de cada campo para exibir ao lado dele.
 */
export function validateScheduledReportForm(form: ScheduledReportFormValues): ScheduledReportFormErrors {
  const errors: ScheduledReportFormErrors = {};

  if (!form.name.trim()) errors.name = 'Informe um nome para o relatório';
  if (!(REPORT_TYPES as readonly string[]).includes(form.report_type)) errors.report_type = 'Tipo de relatório inválido';
  if (!(REPORT_FREQUENCIES as readonly string[]).includes(form.frequency)) errors.frequency = 'Frequência inválida';

  const recipients = parseRecipientList(form.recipients);
  if (recipients.length === 0) {
    errors.recipients = 'Informe ao menos um destinatário';
  } else if (recipients.length > MAX_RECIPIENTS_PER_REPORT) {
    errors.recipients = `Máximo de ${MAX_RECIPIENTS_PER_REPORT} destinatários por relatório (informados: ${recipients.length})`;
  } else {
    const invalido = recipients.map(recipientError).find((erro) => erro !== null);
    if (invalido) errors.recipients = invalido;
  }

  return errors;
}
