/**
 * X064/X130 — envio da mensagem interativa (botões/enquete) com fallback de texto.
 *
 * O provedor (Evolution GO) recusa botão/enquete quando o aparelho do cliente ou
 * a versão da instância não suportam. Nesse caso a campanha NÃO pode falhar em
 * silêncio: `talkxInteractiveReserveText` monta o texto equivalente (links e
 * opções escritos) e a Edge manda esse texto na sequência. O formato do texto é
 * idêntico ao do banco (`talkx_interactive_reserve_text`) e ao do editor
 * (`talkxInteractiveReserveText` em src/components/talkx/talkxInteractive.ts) —
 * três cópias da mesma regra é como nasce o dado que o cliente não entende.
 */

export interface TalkxInteractiveButton {
  type: 'reply' | 'link';
  label: string;
  url?: string;
}

export interface TalkxInteractivePoll {
  question: string;
  options: string[];
}

/** Forma gravada em `talkx_campaigns.interactive`: OU botões, OU enquete. */
export interface TalkxInteractive {
  buttons?: TalkxInteractiveButton[];
  poll?: TalkxInteractivePoll;
}

export const MAX_INTERACTIVE_BUTTONS = 3;
export const MAX_BUTTON_LABEL = 20;
export const MAX_POLL_QUESTION = 255;
export const MIN_POLL_OPTIONS = 2;
export const MAX_POLL_OPTIONS = 12;

/**
 * O valor gravado no banco é confiável, mas a Edge já recebeu campanha de versão
 * anterior e campanha editada à mão no SQL editor. Só entra no caminho
 * interativo o que tem forma completa; o resto cai no texto puro.
 */
export function isTalkxInteractive(value: unknown): value is TalkxInteractive {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as TalkxInteractive;
  // Botao sem rotulo e enquete sem opcao chegariam ao provedor como CTA vazio
  // (400 e fallback). Aqui eles ja viram texto puro, que sempre entrega.
  const hasButtons = Array.isArray(candidate.buttons)
    && candidate.buttons.some((button) => typeof button?.label === 'string' && button.label.trim().length > 0);
  const hasPoll = !!candidate.poll
    && typeof candidate.poll === 'object'
    && Array.isArray(candidate.poll.options)
    && candidate.poll.options.some((option) => typeof option === 'string' && option.trim().length > 0);
  return hasButtons !== hasPoll;
}

/** Mesmo formato de `talkxInteractiveReserveText` (front) e do banco. */
export function talkxInteractiveReserveText(value: TalkxInteractive | null | undefined, body = ''): string {
  const lines: string[] = [];
  const trimmedBody = body.trim();
  if (trimmedBody) lines.push(trimmedBody);
  if (!value) return lines.join('\n');

  if (Array.isArray(value.buttons) && value.buttons.length > 0) {
    let linkNumber = 0;
    value.buttons.forEach((button) => {
      const url = button?.type === 'link' ? (button.url ?? '').trim() : '';
      if (!url) return;
      linkNumber += 1;
      lines.push(`${linkNumber}. ${(button.label ?? '').trim()}: ${url}`);
    });
  } else if (value.poll) {
    lines.push(`Enquete: ${(value.poll.question ?? '').trim()}`);
    (value.poll.options ?? []).forEach((option, index) => {
      const trimmed = (option ?? '').trim();
      if (trimmed) lines.push(`${index + 1}. ${trimmed}`);
    });
  }

  return lines.join('\n');
}

/**
 * Rota do provedor para mensagem interativa. A Evolution GO monta botões por
 * `/message/sendButtons` e enquete por `/message/sendPoll`; manter as duas
 * separadas evita mandar `poll` para a rota de botões (que responde 400 e
 * acionaria o fallback sem necessidade).
 */
export function talkxInteractiveEndpoint(value: TalkxInteractive): string {
  return value.poll ? '/message/sendPoll' : '/message/sendButtons';
}

/** Corpo do POST do provedor, por modo. */
export function talkxInteractivePayload(
  value: TalkxInteractive,
  params: { number: string; text: string },
): Record<string, unknown> {
  const base = { number: params.number, delay: 0 };
  if (value.poll) {
    return {
      ...base,
      question: (value.poll.question ?? '').trim(),
      options: (value.poll.options ?? []).map((option) => (option ?? '').trim()).filter(Boolean),
      // Máximo de escolhas: 1, como o WhatsApp oferece por padrão.
      maxAnswer: 1,
    };
  }
  return {
    ...base,
    // O corpo do botão continua sendo a mensagem personalizada; os botões vão
    // em `buttons`, na ordem em que o operador montou o CTA.
    title: params.text,
    description: '',
    footer: '',
    buttons: (value.buttons ?? []).map((button) => ({
      type: button.type === 'link' ? 'URL' : 'REPLY',
      displayText: (button.label ?? '').trim(),
      ...(button.type === 'link' ? { url: (button.url ?? '').trim() } : {}),
    })),
  };
}

/**
 * Status do provedor que significam "não sei mandar interativo" — e não
 * "mensagem recusada por outro motivo". 4xx (menos 429, que é fila/cota) cai
 * no fallback de texto; 5xx continua sendo outcome_unknown, porque repetir um
 * 5xx é o que causa envio duplicado.
 */
export function isInteractiveRejection(status: number): boolean {
  return status >= 400 && status < 500 && status !== 429;
}

/** Status de sucesso quando o interativo foi aceito ou caiu para texto. */
export type TalkxInteractiveSendOutcome = 'interactive' | 'fallback_text' | 'simple_text';

export function talkxInteractiveOutcome(
  interactive: TalkxInteractive | null,
  fellBack: boolean,
): TalkxInteractiveSendOutcome {
  if (!interactive) return 'simple_text';
  return fellBack ? 'fallback_text' : 'interactive';
}