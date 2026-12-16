import { navigateToView } from '@/hooks/system/useNavigationHistory';
import { guardarRascunhoExterno } from './rascunhoExterno';

/**
 * Timer da cadeia de retry de `openContactChat` que ainda está agendado.
 *
 * `openContactChat` não é um hook: não existe cleanup de componente para
 * pendurar a limpeza, então o handle vive no módulo. Sem ele o `clearTimeout`
 * não tinha onde ser chamado e a cadeia seguia disparando o evento até 15
 * vezes depois de a inbox já ter aberto o contato — o último timer ficava
 * pendente atravessando o teardown do jsdom (falha latente da suíte).
 */
let retryTimer: ReturnType<typeof setTimeout> | null = null;

function clearRetryTimer(): void {
  if (retryTimer !== null) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

/**
 * CT-06 — abre a conversa do contato no inbox a partir do toast de sucesso.
 *
 * Não existe rota `?view=inbox&contact=<id>`: o inbox recebe a conversa por
 * evento (`open-contact-chat`, escutado em useRealtimeInbox) e o parâmetro de
 * URL só troca a view. É o mesmo mecanismo já usado por useContactsCRUD
 * .openContactChat — repetir a tentativa cobre a view do inbox ainda montando.
 *
 * `rascunho` é o texto que vem junto do link externo (`?telefone=&texto=`): em
 * vez de abrir o compositor vazio, a mensagem já escrita espera o atendente
 * revisar e enviar. Fica guardado por contato (lib/rascunhoExterno) para não
 * aparecer no compositor de outra conversa.
 */
<<<<<<< HEAD
export function openContactChat(contactId: string, opcoes: { rascunho?: string | null } = {}): void {
=======
export function openContactChat(contactId: string, rascunho?: string | null): void {
>>>>>>> 3d4e0bdd5de (feat(inbox): deep link aceita o texto pronto do sistema de origem)
  // O retry abaixo agenda timers que podem disparar depois de o ambiente de
  // execução sair de cena (jsdom desmontado no fim da suíte, ou SSR onde
  // `window` nunca existiu). Sem esta guarda o callback estoura
  // `ReferenceError: window is not defined` fora de qualquer try/catch e
  // derruba o processo — era isso que reprovava o `test:coverage` do CI.
  if (typeof window === 'undefined') return;
  const appWindow = window as Window & {
    __pendingOpenContactId?: string;
    __pendingOpenContactDraft?: { contactId: string; texto: string };
  };
  // Uma chamada nova cancela a cadeia anterior: duas cadeias concorrentes
  // disputariam o mesmo `__pendingOpenContactId`.
  clearRetryTimer();
  guardarRascunhoExterno(contactId, opcoes.rascunho);
  appWindow.__pendingOpenContactId = contactId;
  // Rascunho opcional (deep link `?texto=`): a inbox pode ja estar montada
  // quando o evento sai, por isso o texto viaja no detail E na janela — quem
  // monta depois do dispatch le daqui. Fica amarrado ao contactId para nao
  // cair no input de outra conversa.
  appWindow.__pendingOpenContactDraft = rascunho
    ? { contactId, texto: rascunho }
    : undefined;
  if (new URLSearchParams(window.location.search).get('view') !== 'inbox') {
    navigateToView('inbox');
  }
  let attempts = 0;
  const tryDispatch = () => {
    retryTimer = null;
    attempts++;
    // O timer sobrevive ao ambiente (teardown do jsdom): reavaliar antes de
    // tocar o DOM evita o ReferenceError e encerra a cadeia de retry.
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent('open-contact-chat', { detail: { contactId, texto: rascunho ?? null } }),
    );
    // A inbox limpa `__pendingOpenContactId` ao consumir o evento
    // (useRealtimeInbox): isso é a confirmação de entrega. Confirmada, a
    // cadeia para aqui — não há por que redisparar o evento nem deixar timer
    // pendente para o teardown do jsdom.
    if (appWindow.__pendingOpenContactId !== contactId) return;
    if (attempts < 15) retryTimer = setTimeout(tryDispatch, 200);
  };
  retryTimer = setTimeout(tryDispatch, 150);
}
