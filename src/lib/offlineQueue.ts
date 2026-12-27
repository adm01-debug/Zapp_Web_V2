/**
 * Fila offline de envio (SL-070 · item 025 do inventário de paridade V1/V3).
 *
 * O que este módulo existe para impedir: mensagem composta com a rede caída
 * simplesmente se perder. Quem envia offline vai para esta fila (IndexedDB, para
 * sobreviver ao reload) e a fila é drenada quando o `online` volta — NA ORDEM de
 * composição, e sem duplicar: a chave primária é o `clientMessageId`, a mesma
 * chave estável de idempotência do item 024.
 *
 * Módulo puro: sem React e sem DOM obrigatório. O driver de persistência é
 * injetável — os testes usam o driver de memória e um IndexedDB de mentira
 * (`src/test/fakeIndexedDb.ts`), e a aba que roda em navegador sem IndexedDB
 * (modo privado, política de armazenamento) cai no driver de memória em vez de
 * quebrar o envio.
 */

import { offlineQueueDrainLock, type CrossTabDrainLock } from './crossTabDrainLock';

export const OFFLINE_QUEUE_DATABASE = 'zapp-offline-outbox';
export const OFFLINE_QUEUE_DATABASE_VERSION = 1;
export const OFFLINE_QUEUE_STORE = 'outbound_messages';

export interface OfflineQueuedMessage {
  /** Chave primária e chave de idempotência do envio (item 024). */
  clientMessageId: string;
  contactId: string;
  content: string;
  messageType: string;
  mediaUrl: string | null;
  caption: string | null;
  replyToId: string | null;
  whatsappConnectionId: string | null;
  /**
   * Atendente dono do item: a drenagem só processa mensagens do usuário atual. Item
   * sem dono (gravado antes deste campo existir) segue o comportamento antigo e drena.
   */
  userId?: string;
  /** Ordem de drenagem. Sempre único e crescente (a fila respeita a ordem de composição). */
  enqueuedAt: number;
  /** Tentativas de drenagem já feitas (decide quando o item desiste). */
  attempts: number;
  /**
   * E009: `falhou` = a entrega desistiu (erro permanente ou tentativas esgotadas).
   * O item CONTINUA na fila e é pulado na drenagem automática até o usuário
   * mandar "Reenviar" (`retry`) ou "Descartar" (remove). Nunca some sozinho.
   */
  failed?: boolean;
  /** E009: motivo da desistência, para o aviso ao usuário. */
  failureReason?: string;
}

export type OfflineQueueInput = Omit<OfflineQueuedMessage, 'enqueuedAt' | 'attempts'>;

export interface OfflineQueueDriver {
  /** E009: `true` quando o driver sobrevive ao reload da aba (IndexedDB). */
  readonly durable?: boolean;
  readAll(): Promise<OfflineQueuedMessage[]>;
  put(message: OfflineQueuedMessage): Promise<void>;
  remove(clientMessageId: string): Promise<void>;
  clear(): Promise<void>;
}

export interface OfflineQueueDrainResult {
  /** Mensagens entregues nesta drenagem. */
  sent: number;
  /** Mensagens que continuam na fila. */
  remaining: number;
  /**
   * PK-28: `true` quando OUTRA aba está drenando e esta não tocou a fila. A fila
   * é o mesmo IndexedDB para todas as abas: entregar em paralelo mandaria cada
   * mensagem duas vezes. A aba que perdeu a trava não entrega nada — e é o
   * `remaining` já conhecido que alimenta o aviso de pendentes.
   */
  outraAba?: boolean;
  /** E009: itens marcados como `falhou` nesta drenagem (ficam na fila, para o usuário). */
  failed?: number;
}

export interface OfflineQueueDrainOptions {
  /** Chamado quando a drenagem falha (sem mensagem quando a leitura da fila falha). */
  onError?: OfflineQueueErrorHandler;
  /**
   * Filtro de entrega: mensagem que NÃO passa fica intocada na fila (sem tentativa,
   * sem baixa, sem contar como enviada) e não interrompe as demais. É o que impede
   * o texto de um atendente de sair pela sessão de outro na mesma máquina.
   */
  shouldDeliver?: (message: OfflineQueuedMessage) => boolean;
  /**
   * E009: quantas tentativas um item com erro transitório suporta antes de virar
   * `falhou` (padrão `OFFLINE_QUEUE_MAX_ATTEMPTS`). Erro permanente desiste na hora.
   */
  maxAttempts?: number;
  /** E009: classifica o erro da entrega; padrão `isPermanentOfflineQueueError`. */
  isPermanentError?: (error: unknown) => boolean;
}

/** Handler de erro da fila: recebe a mensagem quando a falha foi da entrega dela. */
export type OfflineQueueErrorHandler = (error: unknown, message?: OfflineQueuedMessage) => void;

export interface OfflineQueue {
  enqueue(input: OfflineQueueInput): Promise<OfflineQueuedMessage>;
  list(): Promise<OfflineQueuedMessage[]>;
  remove(clientMessageId: string): Promise<void>;
  /** E009: volta um item `falhou` para a drenagem automática, zerando as tentativas. */
  retry(clientMessageId: string): Promise<void>;
  clear(): Promise<void>;
  /** Tamanho da fila como visto pela última operação — alimenta o aviso "N pendentes". */
  getSnapshot(): number;
  subscribe(listener: () => void): () => void;
  /** E009: `true` quando a fila sobrevive a fechar a aba (IndexedDB). */
  isDurable(): boolean;
  /** E009: itens da fila do usuário atual (leitura para o aviso/retentativa manual). */
  listForUser(userId: string): Promise<OfflineQueuedMessage[]>;
  drain(deliver: (message: OfflineQueuedMessage) => Promise<void>, options?: OfflineQueueDrainOptions): Promise<OfflineQueueDrainResult>;
}

export interface OfflineQueueOptions {
  driver?: OfflineQueueDriver;
  now?: () => number;
  /**
   * Trava de drenagem entre abas (PK-28). Padrão: `offlineQueueDrainLock`.
   * `null` desliga a coordenação (aba única / teste de regra da fila).
   */
  lock?: CrossTabDrainLock | null;
}

/**
 * E009: quantas tentativas de drenagem um item com erro transitório suporta antes de
 * ser marcado como `falhou` (continua na fila, mas para de atrapalhar os demais).
 */
export const OFFLINE_QUEUE_MAX_ATTEMPTS = 10;
/** E009: espera da primeira nova tentativa automática (dobra a cada falha). */
export const OFFLINE_QUEUE_RETRY_BASE_MS = 2_000;
/** E009: teto da espera entre novas tentativas automáticas. */
export const OFFLINE_QUEUE_RETRY_MAX_MS = 60_000;

/**
 * E009: erro que NÃO adianta repetir — o texto não vai sair nem na 10ª tentativa
 * (contato inexistente, permissão negada, payload recusado). O que não for
 * reconhecido como permanente é tratado como transitório (a fila existe para a
 * rede, que volta).
 */
const PERMANENT_ERROR_STATUS = new Set([400, 403, 404, 409, 410, 413, 422]);
const PERMANENT_ERROR_CODES = new Set([
  'VALIDATION_ERROR',
  'CONTACT_NOT_FOUND',
  'FORBIDDEN',
  'forbidden',
  'not_found',
  'CONNECTION_NOT_FOUND',
  'WHATSAPP_CONNECTION_NOT_FOUND',
  'OPTED_OUT',
]);

export function isPermanentOfflineQueueError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const detalhe = error as { status?: unknown; code?: unknown };
  if (typeof detalhe.status === 'number' && PERMANENT_ERROR_STATUS.has(detalhe.status)) return true;
  return typeof detalhe.code === 'string' && PERMANENT_ERROR_CODES.has(detalhe.code);
}

/**
 * E009: o servidor chegou a responder? Só resposta de erro gasta a cota de tentativas. Queda de
 * rede não gasta: a fila existe para ela, e meia hora sem internet não pode virar "não enviada".
 */
export function isServerResponseError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { status, code, context } = error as { status?: unknown; code?: unknown; context?: { status?: unknown } };
  return (typeof status === 'number' && status > 0)
    || (typeof code === 'string' && code !== '')
    || (typeof context?.status === 'number' && context.status > 0);
}

/**
 * E009: a fila só sobrevive a fechar a aba quando o driver grava em IndexedDB.
 * Com o driver de memória (navegador sem IndexedDB, modo privado), tudo que estiver
 * pendente some no reload — quem chama avisa "não feche esta aba".
 */
export function isDurableOfflineQueueDriver(driver: OfflineQueueDriver): boolean {
  return driver.durable === true;
}
/** Driver de memória: fallback de ambiente sem IndexedDB e base dos testes de regra. */
export function createMemoryOfflineQueueDriver(): OfflineQueueDriver {
  const store = new Map<string, OfflineQueuedMessage>();
  return {
    durable: false,
    async readAll() {
      return Array.from(store.values());
    },
    async put(message) {
      store.set(message.clientMessageId, message);
    },
    async remove(clientMessageId) {
      store.delete(clientMessageId);
    },
    async clear() {
      store.clear();
    },
  };
}

function requestError<T>(request: IDBRequest<T>, fallback: string): Error {
  return request.error ?? new Error(fallback);
}

/**
 * Driver em IndexedDB. Cada operação abre a conexão, usa e fecha: a fila é
 * pequena e de baixa frequência, e assim não há conexão pendurada sobrevivendo a
 * um reload ou a um `upgradeneeded` de outra versão.
 */
export function createIndexedDbOfflineQueueDriver(
  factory: IDBFactory,
  options: { databaseName?: string } = {},
): OfflineQueueDriver {
  const databaseName = options.databaseName ?? OFFLINE_QUEUE_DATABASE;

  function openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      let request: IDBOpenDBRequest;
      try {
        request = factory.open(databaseName, OFFLINE_QUEUE_DATABASE_VERSION);
      } catch (error) {
        reject(error instanceof Error ? error : new Error('IndexedDB indisponível.'));
        return;
      }
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(OFFLINE_QUEUE_STORE)) {
          database.createObjectStore(OFFLINE_QUEUE_STORE, { keyPath: 'clientMessageId' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(requestError(request, 'Falha ao abrir a fila offline.'));
      request.onblocked = () => reject(new Error('Fila offline bloqueada por outra aba.'));
    });
  }

  async function run<T>(
    mode: IDBTransactionMode,
    operation: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const database = await openDatabase();
    return new Promise<T>((resolve, reject) => {
      let result: T;
      const transaction = database.transaction(OFFLINE_QUEUE_STORE, mode);
      const request = operation(transaction.objectStore(OFFLINE_QUEUE_STORE));
      request.onsuccess = () => {
        result = request.result;
      };
      request.onerror = () => reject(requestError(request, 'Falha ao falar com a fila offline.'));
      transaction.oncomplete = () => {
        database.close();
        resolve(result);
      };
      transaction.onerror = () => {
        database.close();
        reject(transaction.error ?? new Error('Transação da fila offline falhou.'));
      };
      transaction.onabort = () => {
        database.close();
        reject(transaction.error ?? new Error('Transação da fila offline abortada.'));
      };
    });
  }

  return {
    durable: true,
    readAll: () => run('readonly', (store) => store.getAll() as IDBRequest<OfflineQueuedMessage[]>),
    put: (message) => run('readwrite', (store) => store.put(message) as IDBRequest<IDBValidKey>).then(() => undefined),
    remove: (clientMessageId) =>
      run('readwrite', (store) => store.delete(clientMessageId) as IDBRequest<undefined>).then(() => undefined),
    clear: () => run('readwrite', (store) => store.clear() as IDBRequest<undefined>).then(() => undefined),
  };
}

/** Driver padrão do navegador; sem IndexedDB a fila vive só enquanto a aba viver. */
export function resolveOfflineQueueDriver(): OfflineQueueDriver {
  try {
    if (typeof indexedDB !== 'undefined' && indexedDB) {
      return createIndexedDbOfflineQueueDriver(indexedDB);
    }
  } catch {
    // IndexedDB bloqueado pelo navegador: cai no driver de memória.
  }
  return createMemoryOfflineQueueDriver();
}

export function createOfflineQueue(options: OfflineQueueOptions = {}): OfflineQueue {
  const driver = options.driver ?? resolveOfflineQueueDriver();
  const now = options.now ?? (() => Date.now());
  const lock = options.lock !== undefined ? options.lock : offlineQueueDrainLock;
  const listeners = new Set<() => void>();
  let snapshot = 0;
  let draining: Promise<OfflineQueueDrainResult> | null = null;
  // Itens do usuário que ainda vão sair sozinhos: é o que decide reagendar.
  let aguardando = 0;
  // Incrementa em `clear()` (logout): a drenagem em voo confere antes de cada put/remove
  // para não ressuscitar item apagado.
  let generation = 0;
  // E009: retry automático com espera crescente depois de falha transitória.
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryDelayMs = OFFLINE_QUEUE_RETRY_BASE_MS;

  function commitSnapshot(next: number): void {
    if (next === snapshot) return;
    snapshot = next;
    listeners.forEach((listener) => listener());
  }

  function cancelarRetry(): void {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  async function list(): Promise<OfflineQueuedMessage[]> {
    const all = await driver.readAll();
    return all.sort((a, b) => a.enqueuedAt - b.enqueuedAt || a.clientMessageId.localeCompare(b.clientMessageId));
  }

  async function remove(clientMessageId: string): Promise<void> {
    await driver.remove(clientMessageId);
    commitSnapshot((await driver.readAll()).length);
  }

  /** Corpo da drenagem, sem coordenação entre abas: quem chama já é o dono. */
  async function executar(
    deliver: (message: OfflineQueuedMessage) => Promise<void>,
    drainOptions: OfflineQueueDrainOptions = {},
  ): Promise<OfflineQueueDrainResult> {
      let sent = 0;
      let failed = 0;
      const maxAttempts = drainOptions.maxAttempts ?? OFFLINE_QUEUE_MAX_ATTEMPTS;
      const isPermanent = drainOptions.isPermanentError ?? isPermanentOfflineQueueError;
      const startGeneration = generation;
      // Itens que `shouldDeliver` rejeita (outro usuário) não contam para o usuário atual.
      const mine = (all: OfflineQueuedMessage[]): number =>
        drainOptions.shouldDeliver ? all.filter((item) => drainOptions.shouldDeliver!(item)).length : all.length;
      let pending: OfflineQueuedMessage[];
      try {
        pending = await list();
      } catch (error) {
        drainOptions.onError?.(error);
        return { sent: 0, remaining: snapshot };
      }
      commitSnapshot(mine(pending));
      // Contato com mensagem que ainda vai sair: as seguintes DELE esperam, para o cliente
      // receber na ordem em que foram escritas. Os outros contatos não esperam.
      const contatosEmEspera = new Set<string>();
      for (const message of pending) {
        if (drainOptions.shouldDeliver && !drainOptions.shouldDeliver(message)) continue;
        if (generation !== startGeneration) break;
        // E009: item que já desistiu não para a fila nem consome tentativa: ele só
        // volta a andar quando o usuário manda "Reenviar" (`retry`).
        if (message.failed || contatosEmEspera.has(message.contactId)) continue;
        try {
          await driver.put({ ...message, attempts: message.attempts + 1 });
          if (generation !== startGeneration) {
            // `clear()` rodou durante o put: desfaz a ressurreição e não entrega.
            await driver.remove(message.clientMessageId);
            break;
          }
          await deliver(message);
        } catch (error) {
          // E009: falha transitória adia; falha permanente (ou tentativas esgotadas)
          // desiste. Nos dois casos o item que falhou não trava mais os seguintes.
          const tentativas = message.attempts + 1;
          drainOptions.onError?.(error, message);
          if (isPermanent(error) || (isServerResponseError(error) && tentativas >= maxAttempts)) {
            try {
              await driver.put({
                ...message,
                attempts: tentativas,
                failed: true,
                failureReason: error instanceof Error ? error.message : String(error),
              });
              failed += 1;
            } catch (erroAoMarcar) {
              // Sem conseguir marcar, a fila inteira fica intacta: a próxima
              // drenagem tenta de novo em vez de perder o item.
              drainOptions.onError?.(erroAoMarcar, message);
              break;
            }
          } else {
            contatosEmEspera.add(message.contactId);
          }
          continue;
        }
        // A entrega já aconteceu: conta como enviada mesmo se a baixa local falhar.
        sent += 1;
        if (generation !== startGeneration) break;
        try {
          await driver.remove(message.clientMessageId);
          commitSnapshot(mine(await driver.readAll()));
        } catch (error) {
          // A baixa local falhou depois da entrega: a mensagem fica na fila e a
          // próxima drenagem a reenvia — a chave `clientMessageId` (item 024)
          // faz o servidor descartar a duplicata. A drenagem para aqui, em
          // ordem, em vez de virar rejeição solta.
          drainOptions.onError?.(error, message);
          break;
        }
      }
      let remaining = snapshot;
      try {
        const restantes = await driver.readAll();
        remaining = mine(restantes);
        aguardando = mine(restantes.filter((item) => !item.failed));
      } catch (error) {
        drainOptions.onError?.(error);
      }
      return failed > 0 ? { sent, remaining, failed } : { sent, remaining };
  }

  /**
   * E009: falha transitória não pode depender do próximo evento `online` (que pode
   * nunca vir). Agenda uma nova drenagem com espera crescente e teto.
   */
  function agendarRetry(deliver: (message: OfflineQueuedMessage) => Promise<void>, drainOptions: OfflineQueueDrainOptions): void {
    if (retryTimer !== null) return;
    const espera = retryDelayMs;
    retryDelayMs = Math.min(retryDelayMs * 2, OFFLINE_QUEUE_RETRY_MAX_MS);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      // Sem rede não adianta tentar: o evento `online` drena quando ela voltar.
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void drain(deliver, drainOptions);
    }, espera);
  }

  /**
   * Uma drenagem por aba por vez E uma aba por vez (PK-28): a fila é o MESMO
   * IndexedDB para todas as abas da origem, então dois gatilhos de `online` em
   * abas diferentes entregariam as mesmas mensagens em dobro. Quem não pega a
   * trava devolve `outraAba: true` sem tocar na fila.
   */
  async function drain(
    deliver: (message: OfflineQueuedMessage) => Promise<void>,
    drainOptions: OfflineQueueDrainOptions = {},
  ): Promise<OfflineQueueDrainResult> {
    // Uma drenagem por vez NESTA aba: dois gatilhos de `online` próximos não
    // podem entregar a mesma mensagem duas vezes.
    if (draining) return draining;
    cancelarRetry();
    aguardando = 0;
    const run = (async (): Promise<OfflineQueueDrainResult> => {
      if (!lock) return executar(deliver, drainOptions);
      const resultado = await lock.runExclusive(() => executar(deliver, drainOptions));
      if (!resultado.ran) return { sent: 0, remaining: snapshot, outraAba: true };
      return resultado.value ?? { sent: 0, remaining: snapshot };
    })();
    draining = run;
    let resultado: OfflineQueueDrainResult;
    try {
      resultado = await run;
    } finally {
      draining = null;
    }
    // E009: sobrou item que NÃO desistiu => a falha foi transitória (ou a trava é
    // de outra aba, que cuida da própria drenagem). Retenta sozinho.
    if (!resultado.outraAba && aguardando > 0) agendarRetry(deliver, drainOptions);
    else retryDelayMs = OFFLINE_QUEUE_RETRY_BASE_MS;
    return resultado;
  }

  return {
    async enqueue(input: OfflineQueueInput): Promise<OfflineQueuedMessage> {
      const all = await driver.readAll();
      const anterior = all.find((message) => message.clientMessageId === input.clientMessageId);
      const maiorHorario = all.reduce((max, message) => Math.max(max, message.enqueuedAt), 0);
      const message: OfflineQueuedMessage = {
        ...input,
        // Já enfileirada (retry da mesma ação): mantém o lugar e as tentativas.
        enqueuedAt: anterior ? anterior.enqueuedAt : Math.max(now(), maiorHorario + 1),
        attempts: anterior ? anterior.attempts : 0,
      };
      // E009: item novo (ou reenfileirado) volta a ser elegível à drenagem automática.
      delete message.failed;
      delete message.failureReason;
      await driver.put(message);
      commitSnapshot(anterior ? all.length : all.length + 1);
      return message;
    },
    list,
    remove,
    /** E009: "Reenviar" de um item que desistiu — volta para a drenagem automática. */
    async retry(clientMessageId: string): Promise<void> {
      const all = await driver.readAll();
      const alvo = all.find((message) => message.clientMessageId === clientMessageId);
      if (!alvo) return;
      const { failed: _failed, failureReason: _motivo, ...resto } = alvo;
      await driver.put({ ...resto, attempts: 0 });
      retryDelayMs = OFFLINE_QUEUE_RETRY_BASE_MS;
    },
    async clear() {
      generation += 1;
      // E009: logout também cancela a nova tentativa agendada.
      cancelarRetry();
      retryDelayMs = OFFLINE_QUEUE_RETRY_BASE_MS;
      await driver.clear();
      commitSnapshot(0);
    },
    listForUser: async (userId: string) => (await list()).filter((message) => message.userId === userId),
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    drain,
    isDurable: () => isDurableOfflineQueueDriver(driver),
  };
}
/** Fila de envio da aba. Uma só: o dedupe entre abas cuida da concorrência. */
export const offlineSendQueue: OfflineQueue = createOfflineQueue();

export type OnlineScope = Pick<Window, 'addEventListener' | 'removeEventListener'>;

/**
 * Reconciliação ao reconectar: a fila drena no evento `online`. Devolve o
 * desligamento — quem instala (o dono do ciclo de vida da aba) desinstala.
 *
 * Exceção de leitura da fila não derruba o listener: a drenagem devolve
 * `sent: 0` e a próxima reconexão tenta de novo.
 */
export function drainOfflineQueueOnReconnect(
  queue: OfflineQueue,
  deliver: (message: OfflineQueuedMessage) => Promise<void>,
  options: {
    scope?: OnlineScope | null;
    onError?: OfflineQueueErrorHandler;
    shouldDeliver?: (message: OfflineQueuedMessage) => boolean;
  } = {},
): () => void {
  const scope = options.scope !== undefined ? options.scope : typeof window === 'undefined' ? null : window;
  if (!scope) return () => {};
  const handleOnline = () => {
    void queue.drain(deliver, { onError: options.onError, shouldDeliver: options.shouldDeliver });
  };
  scope.addEventListener('online', handleOnline);
  return () => scope.removeEventListener('online', handleOnline);
}

/**
 * Drenagem de ABERTURA (item 025): o cenário que o evento `online` não alcança
 * é o usuário que compõe offline, fecha a aba e reabre já com rede — nenhum
 * `online` dispara e a mensagem fica parada no IndexedDB até a próxima
 * queda/volta de rede. Quem chama é o efeito de sessão autenticada (a fila é
 * por usuário: nunca antes do login).
 *
 * Só drena quando a aba está online (`navigator.onLine !== false`): offline não
 * há o que tentar agora, e a drenagem de reconexão cuida disso. Ordem e dedupe
 * são os do `drain` — uma drenagem por vez e chave estável `clientMessageId`.
 * Devolve `null` quando não era hora de drenar.
 */
export function drainOfflineQueueOnOpen(
  queue: OfflineQueue,
  deliver: (message: OfflineQueuedMessage) => Promise<void>,
  options: {
    online?: boolean;
    onError?: OfflineQueueErrorHandler;
    shouldDeliver?: (message: OfflineQueuedMessage) => boolean;
  } = {},
): Promise<OfflineQueueDrainResult | null> {
  const online = options.online ?? (typeof navigator === 'undefined' ? true : navigator.onLine !== false);
  if (!online) return Promise.resolve(null);
  return queue.drain(deliver, { onError: options.onError, shouldDeliver: options.shouldDeliver });
}
