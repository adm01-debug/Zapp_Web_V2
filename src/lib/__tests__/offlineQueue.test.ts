import { describe, expect, it, vi } from 'vitest';

import { createFakeIndexedDb } from '@/test/fakeIndexedDb';
import { createCrossTabDrainLock } from '../crossTabDrainLock';
import {
  createIndexedDbOfflineQueueDriver,
  createMemoryOfflineQueueDriver,
  createOfflineQueue,
  isPermanentOfflineQueueError,
  drainOfflineQueueOnReconnect,
  OFFLINE_QUEUE_STORE,
  type OfflineQueueDriver,
  type OfflineQueueInput,
} from '../offlineQueue';

function mensagem(indice: number, contactId = 'contato-1'): OfflineQueueInput {
  return {
    clientMessageId: `id-${indice}`,
    contactId,
    content: `mensagem ${indice}`,
    messageType: 'text',
    mediaUrl: null,
    caption: null,
    replyToId: null,
    whatsappConnectionId: null,
  };
}

describe('createOfflineQueue', () => {
  it('enfileira e drena na ordem de composição (3 mensagens offline, 3 na mesma ordem)', async () => {
    const queue = createOfflineQueue({ driver: createMemoryOfflineQueueDriver() });
    await queue.enqueue(mensagem(1));
    await queue.enqueue(mensagem(2));
    await queue.enqueue(mensagem(3));

    expect(queue.getSnapshot()).toBe(3);
    const entregues: string[] = [];
    const resultado = await queue.drain(async (item) => {
      entregues.push(item.content);
    });

    expect(entregues).toEqual(['mensagem 1', 'mensagem 2', 'mensagem 3']);
    expect(resultado).toEqual({ sent: 3, remaining: 0 });
    expect(queue.getSnapshot()).toBe(0);
  });

  it('não duplica o mesmo envio: a mesma chave continua sendo uma mensagem só', async () => {
    const queue = createOfflineQueue({ driver: createMemoryOfflineQueueDriver() });
    await queue.enqueue(mensagem(1));
    await queue.enqueue(mensagem(2));
    await queue.enqueue(mensagem(1));

    const fila = await queue.list();

    expect(fila.map((item) => item.clientMessageId)).toEqual(['id-1', 'id-2']);
    expect(queue.getSnapshot()).toBe(2);
  });

  it('E009: falha transitória segura só as mensagens do mesmo contato, na ordem', async () => {
    const queue = createOfflineQueue({ driver: createMemoryOfflineQueueDriver() });
    for (const indice of [1, 2, 3]) await queue.enqueue(mensagem(indice));
    await queue.enqueue(mensagem(4, 'contato-2'));

    const falhas: string[] = [];
    let deveFalhar = true;
    const primeira = await queue.drain(
      async (item) => {
        if (item.clientMessageId === 'id-2' && deveFalhar) throw new Error('rede caiu de novo');
        falhas.push(item.content);
      },
      { onError: (_erro, item) => falhas.push(`erro:${item?.clientMessageId}`) },
    );

    // A 3 é do mesmo cliente da 2: sair antes dela chegaria fora de ordem. A 4 é de outro e sai.
    expect(primeira).toEqual({ sent: 2, remaining: 2 });
    expect(falhas).toEqual(['mensagem 1', 'erro:id-2', 'mensagem 4']);
    deveFalhar = false;
    const segunda = await queue.drain(async (item) => {
      falhas.push(item.content);
    });

    expect(segunda).toEqual({ sent: 2, remaining: 0 });
    expect(falhas).toEqual(['mensagem 1', 'erro:id-2', 'mensagem 4', 'mensagem 2', 'mensagem 3']);
  });

  it('uma drenagem por vez: dois gatilhos próximos não entregam a mesma mensagem duas vezes', async () => {
    const queue = createOfflineQueue({ driver: createMemoryOfflineQueueDriver() });
    await queue.enqueue(mensagem(1));

    const entregues = vi.fn(async () => {
      await Promise.resolve();
    });
    const [primeira, segunda] = await Promise.all([queue.drain(entregues), queue.drain(entregues)]);

    expect(entregues).toHaveBeenCalledTimes(1);
    expect(primeira).toEqual(segunda);
  });

  it('falha ao dar baixa na mensagem entregue passa por onError, para a drenagem e não rejeita', async () => {
    const driver = createMemoryOfflineQueueDriver();
    const queue = createOfflineQueue({ driver });
    await queue.enqueue(mensagem(1));
    await queue.enqueue(mensagem(2));

    let removerQuebrado = true;
    const removerOriginal = driver.remove.bind(driver);
    driver.remove = async (clientMessageId: string) => {
      if (removerQuebrado) throw new Error('IndexedDB perdeu a transação');
      return removerOriginal(clientMessageId);
    };

    const onError = vi.fn();
    const entregues: string[] = [];
    const primeira = await queue.drain(async (item) => {
      entregues.push(item.clientMessageId);
    }, { onError });

    // A 1ª foi entregue mas não saiu da fila: a drenagem para de forma
    // controlada (a 2ª não sai na frente) e o drain resolve, não rejeita.
    expect(primeira).toEqual({ sent: 1, remaining: 2 });
    expect(onError).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ clientMessageId: 'id-1' }));

    removerQuebrado = false;
    const segunda = await queue.drain(async (item) => {
      entregues.push(item.clientMessageId);
    });

    // A 1ª é reenviada: quem impede a duplicata é a chave de idempotência
    // (`clientMessageId`, item 024), não a remoção local.
    expect(segunda).toEqual({ sent: 2, remaining: 0 });
    expect(entregues).toEqual(['id-1', 'id-1', 'id-2']);
  });

  it('falha de leitura da fila no meio da drenagem passa por onError e não vira rejeição solta', async () => {
    const driver = createMemoryOfflineQueueDriver();
    const queue = createOfflineQueue({ driver });
    await queue.enqueue(mensagem(1));
    await queue.enqueue(mensagem(2));

    // A listagem inicial do drain funciona; a releitura depois da entrega quebra.
    let leiturasNaDrenagem = 0;
    const lerOriginal = driver.readAll.bind(driver);
    driver.readAll = async () => {
      leiturasNaDrenagem += 1;
      if (leiturasNaDrenagem > 1) throw new Error('IndexedDB indisponível');
      return lerOriginal();
    };

    const onError = vi.fn();
    const entregues: string[] = [];
    const resultado = await queue.drain(async (item) => {
      entregues.push(item.clientMessageId);
    }, { onError });

    // A 1ª saiu, a 2ª ficou para a próxima: sem rejeição e com aviso no onError.
    expect(resultado).toEqual({ sent: 1, remaining: 2 });
    expect(entregues).toEqual(['id-1']);
    expect(onError).toHaveBeenCalled();
  });
});

describe('createOfflineQueue — logout e usuário atual', () => {
  it('clear() durante a drenagem em voo não ressuscita o item apagado', async () => {
    const queue = createOfflineQueue({ driver: createMemoryOfflineQueueDriver(), lock: null });
    await queue.enqueue(mensagem(1));
    await queue.enqueue(mensagem(2));
    let entregues = 0;
    const resultado = await queue.drain(async () => {
      entregues += 1;
      await queue.clear(); // logout no meio da entrega
    });

    expect(entregues).toBe(1);
    expect(resultado.sent).toBe(1);
    expect(await queue.list()).toEqual([]);
    expect(queue.getSnapshot()).toBe(0);
  });

  it('clear() durante o put da drenagem desfaz a ressurreição e não entrega', async () => {
    const base = createMemoryOfflineQueueDriver();
    const driver: OfflineQueueDriver = {
      ...base,
      put: async (message) => {
        await base.put(message);
        if (message.attempts > 0) await queue.clear();
      },
    };
    const queue = createOfflineQueue({ driver, lock: null });
    await queue.enqueue(mensagem(1));
    const deliver = vi.fn(async () => {});
    await queue.drain(deliver);

    expect(deliver).not.toHaveBeenCalled();
    expect(await queue.list()).toEqual([]);
  });

  it('itens que shouldDeliver rejeita não entram em remaining nem no snapshot', async () => {
    const queue = createOfflineQueue({ driver: createMemoryOfflineQueueDriver(), lock: null });
    await queue.enqueue({ ...mensagem(1), userId: 'a' });
    await queue.enqueue({ ...mensagem(2), userId: 'b' });
    await queue.enqueue({ ...mensagem(3), userId: 'b' });

    const resultado = await queue.drain(async () => {}, { shouldDeliver: (item) => item.userId === 'a' });

    expect(resultado).toEqual({ sent: 1, remaining: 0 });
    expect(queue.getSnapshot()).toBe(0);
    expect(await queue.list()).toHaveLength(2);
  });
});

describe('driver em IndexedDB', () => {
  it('grava no store próprio e sobrevive a um reload da fila', async () => {
    const fake = createFakeIndexedDb();
    const driver = createIndexedDbOfflineQueueDriver(fake.factory as unknown as IDBFactory);
    const queue = createOfflineQueue({ driver });
    await queue.enqueue(mensagem(1));
    await queue.enqueue(mensagem(2));

    // "Reload": uma fila nova sobre o MESMO IndexedDB.
    const driverNovo = createIndexedDbOfflineQueueDriver(fake.factory as unknown as IDBFactory);
    const depoisDoReload = createOfflineQueue({ driver: driverNovo });
    const fila = await depoisDoReload.list();

    expect(fake.storeNames('zapp-offline-outbox')).toEqual([OFFLINE_QUEUE_STORE]);
    expect(fila.map((item) => item.content)).toEqual(['mensagem 1', 'mensagem 2']);
  });

  it('remove da fila o que já foi entregue', async () => {
    const fake = createFakeIndexedDb();
    const driver = createIndexedDbOfflineQueueDriver(fake.factory as unknown as IDBFactory);
    const queue = createOfflineQueue({ driver });
    await queue.enqueue(mensagem(1));

    await queue.drain(async () => {});

    expect(await queue.list()).toEqual([]);
  });
});

describe('drainOfflineQueueOnReconnect', () => {
  it('drena quando o navegador avisa que voltou a rede', async () => {
    const driver = createMemoryOfflineQueueDriver();
    const queue = createOfflineQueue({ driver });
    await queue.enqueue(mensagem(1));

    const ouvintes = new Map<string, EventListener>();
    const escopo = {
      addEventListener: (tipo: string, ouvinte: EventListener) => ouvintes.set(tipo, ouvinte),
      removeEventListener: (tipo: string) => ouvintes.delete(tipo),
    };
    const entregues: string[] = [];
    const desligar = drainOfflineQueueOnReconnect(
      queue,
      async (item) => {
        entregues.push(item.content);
      },
      { scope: escopo },
    );

    expect(entregues).toEqual([]);
    ouvintes.get('online')?.(new Event('online'));
    await vi.waitFor(() => expect(entregues).toEqual(['mensagem 1']));

    desligar();
    expect(ouvintes.has('online')).toBe(false);
  });

  it('falha de leitura da fila não vira entrega falsa', async () => {
    const driverQuebrado: OfflineQueueDriver = {
      readAll: async () => {
        throw new Error('IndexedDB indisponível');
      },
      put: async () => {},
      remove: async () => {},
      clear: async () => {},
    };
    const queue = createOfflineQueue({ driver: driverQuebrado });
    const onError = vi.fn();

    expect(await queue.drain(async () => {}, { onError })).toEqual({ sent: 0, remaining: 0 });
    expect(onError).toHaveBeenCalledOnce();
  });
});

/**
 * PK-28 · paridade doc 06: a fila é o MESMO IndexedDB para todas as abas da
 * origem e o evento `online` chega em todas elas. Sem coordenação, cada mensagem
 * da fila saía uma vez por aba.
 */
describe('createOfflineQueue — drenagem entre abas (PK-28)', () => {
  /** `LockManager` de mentira, só com a semântica de `ifAvailable`. */
  function fakeLockManager() {
    const tomadas = new Set<string>();
    return {
      request: async (
        name: string,
        options: { ifAvailable?: boolean } | undefined,
        callback: (lock: { name: string } | null) => Promise<unknown>,
      ) => {
        if (options?.ifAvailable && tomadas.has(name)) return callback(null);
        tomadas.add(name);
        try {
          return await callback({ name });
        } finally {
          tomadas.delete(name);
        }
      },
    } as unknown as LockManager;
  }

  it('duas abas sobre a MESMA fila: só a dona da trava entrega; a outra vê a fila intocada', async () => {
    const locks = fakeLockManager();
    const driver = createMemoryOfflineQueueDriver();
    const abaA = createOfflineQueue({ driver, lock: createCrossTabDrainLock({ locks, tabId: 'aba-a' }) });
    const abaB = createOfflineQueue({ driver, lock: createCrossTabDrainLock({ locks, tabId: 'aba-b' }) });
    await abaA.enqueue(mensagem(1));

    let liberarA: () => void = () => {};
    const Asegurou = new Promise<void>((resolve) => {
      liberarA = resolve;
    });
    const entreguesA: string[] = [];
    const entreguesB: string[] = [];

    const drenagemA = abaA.drain(async (item) => {
      entreguesA.push(item.content);
      await Asegurou;
    });
    // Dá tempo da aba A entrar na trava antes da aba B tentar drenar.
    await new Promise((resolve) => setTimeout(resolve, 0));

    const resultadoB = await abaB.drain(async (item) => {
      entreguesB.push(item.content);
    });

    expect(resultadoB).toMatchObject({ sent: 0, outraAba: true });
    expect(entreguesB).toEqual([]);

    liberarA();
    await expect(drenagemA).resolves.toEqual({ sent: 1, remaining: 0 });
    expect(entreguesA).toEqual(['mensagem 1']);
  });

  it('sem trava injetada a drenagem segue o caminho de sempre (aba única)', async () => {
    const queue = createOfflineQueue({ driver: createMemoryOfflineQueueDriver(), lock: null });
    await queue.enqueue(mensagem(1));

    const entregues: string[] = [];
    await expect(queue.drain(async (item) => {
      entregues.push(item.content);
    })).resolves.toEqual({ sent: 1, remaining: 0 });
    expect(entregues).toEqual(['mensagem 1']);
  });
});

describe('E009 — a fila não perde nem trava mensagens', () => {
  it('item com erro permanente sai do caminho (marcado como falhou) e os demais seguem', async () => {
    const queue = createOfflineQueue({ driver: createMemoryOfflineQueueDriver() });
    for (const indice of [1, 2, 3]) await queue.enqueue(mensagem(indice));

    const entregues: string[] = [];
    const falhas: string[] = [];
    const resultado = await queue.drain(
      async (item) => {
        if (item.clientMessageId === 'id-1') throw Object.assign(new Error('contato inexistente'), { status: 404 });
        entregues.push(item.content);
      },
      { onError: (erro, item) => falhas.push(`${item?.clientMessageId}:${(erro as Error).message}`) },
    );

    expect(entregues).toEqual(['mensagem 2', 'mensagem 3']);
    expect(resultado).toEqual({ sent: 2, remaining: 1, failed: 1 });
    expect(falhas).toEqual(['id-1:contato inexistente']);

    const fila = await queue.list();
    expect(fila).toHaveLength(1);
    expect(fila[0]).toMatchObject({ clientMessageId: 'id-1', failed: true, failureReason: 'contato inexistente' });

    // Item falhado não consome nova tentativa nem é reenviado sozinho.
    const segunda = await queue.drain(async (item) => {
      entregues.push(item.content);
    });
    expect(segunda).toEqual({ sent: 0, remaining: 1 });
    expect(entregues).toEqual(['mensagem 2', 'mensagem 3']);
  });

  it('erro do servidor que esgota as tentativas é marcado como falhou em vez de travar a fila', async () => {
    const queue = createOfflineQueue({ driver: createMemoryOfflineQueueDriver() });
    await queue.enqueue(mensagem(1));
    await queue.enqueue(mensagem(2, 'contato-2'));

    const entregues: string[] = [];
    let resultado = await queue.drain(
      async (item) => {
        if (item.clientMessageId === 'id-1') throw Object.assign(new Error('servidor fora'), { status: 503 });
        entregues.push(item.content);
      },
      { maxAttempts: 2 },
    );
    expect(resultado).toEqual({ sent: 1, remaining: 1 });
    expect((await queue.list())[0]).not.toHaveProperty('failed', true);

    resultado = await queue.drain(async () => {
      throw Object.assign(new Error('servidor fora'), { status: 503 });
    }, { maxAttempts: 2 });
    expect(resultado).toEqual({ sent: 0, remaining: 1, failed: 1 });
    expect((await queue.list())[0]).toMatchObject({ failed: true, attempts: 2, failureReason: 'servidor fora' });
  });

  it('queda de rede não gasta a cota: a mensagem nunca vira "não enviada" sozinha', async () => {
    const queue = createOfflineQueue({ driver: createMemoryOfflineQueueDriver(), lock: null });
    await queue.enqueue(mensagem(1));
    for (let vez = 0; vez < 5; vez += 1) {
      await queue.drain(() => Promise.reject(new TypeError('Failed to fetch')), { maxAttempts: 2 });
    }
    expect((await queue.list())[0].failed).toBeUndefined();

    const entregues: string[] = [];
    await queue.drain(async (item) => { entregues.push(item.content); });
    expect(entregues).toEqual(['mensagem 1']);
  });

  it('só com item que desistiu, a fila não fica tentando à toa', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const queue = createOfflineQueue({ driver: createMemoryOfflineQueueDriver(), lock: null });
      await queue.enqueue(mensagem(1));
      await queue.drain(() => Promise.reject(Object.assign(new Error('x'), { status: 404 })));
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('retry devolve o item falhado para a fila com as tentativas zeradas', async () => {
    const queue = createOfflineQueue({ driver: createMemoryOfflineQueueDriver() });
    await queue.enqueue(mensagem(1));
    await queue.drain(() => Promise.reject(Object.assign(new Error('sem permissão'), { status: 403 })));

    expect((await queue.list())[0]).toMatchObject({ failed: true, attempts: 1 });

    await queue.retry('id-1');
    const depois = await queue.list();
    expect(depois[0].failed).toBeUndefined();
    expect(depois[0].failureReason).toBeUndefined();
    expect(depois[0].attempts).toBe(0);

    const entregues: string[] = [];
    await expect(queue.drain(async (item) => {
      entregues.push(item.content);
    })).resolves.toEqual({ sent: 1, remaining: 0 });
    expect(entregues).toEqual(['mensagem 1']);
  });

  it('falha transitória reagenda sozinha (espera crescente) sem depender do evento online', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      // `null` desliga a trava entre abas: a drenagem reagendada não pode depender
      // do `settle` da trava (que também usa setTimeout).
      const queue = createOfflineQueue({ driver: createMemoryOfflineQueueDriver(), lock: null });
      await queue.enqueue(mensagem(1));

      const entregues: string[] = [];
      let tentativas = 0;
      const deliver = async (item: { content: string }) => {
        tentativas += 1;
        if (tentativas === 1) throw new Error('rede oscilou');
        entregues.push(item.content);
      };

      await queue.drain(deliver);
      expect(entregues).toEqual([]);

      await vi.advanceTimersByTimeAsync(1_999);
      expect(tentativas).toBe(1);
      await vi.advanceTimersByTimeAsync(2);
      expect(entregues).toEqual(['mensagem 1']);
      expect(await queue.list()).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('clear cancela o reagendamento: nada sobra nem é entregue depois do logout', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const queue = createOfflineQueue({ driver: createMemoryOfflineQueueDriver(), lock: null });
      await queue.enqueue(mensagem(1));

      let tentativas = 0;
      await queue.drain(async () => {
        tentativas += 1;
        throw new Error('rede caiu');
      });
      expect(tentativas).toBe(1);

      await queue.clear();
      await vi.advanceTimersByTimeAsync(120_000);
      expect(tentativas).toBe(1);
      expect(await queue.list()).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reconhece o que não adianta repetir e o que é só rede', async () => {
    expect(isPermanentOfflineQueueError(Object.assign(new Error('x'), { status: 422 }))).toBe(true);
    expect(isPermanentOfflineQueueError(Object.assign(new Error('x'), { code: 'FORBIDDEN' }))).toBe(true);
    expect(isPermanentOfflineQueueError(new Error('Failed to fetch'))).toBe(false);
    expect(isPermanentOfflineQueueError(null)).toBe(false);
  });

  it('isDurable distingue memória de IndexedDB', async () => {
    expect(createOfflineQueue({ driver: createMemoryOfflineQueueDriver() }).isDurable()).toBe(false);
    const indexed = createIndexedDbOfflineQueueDriver(createFakeIndexedDb() as unknown as IDBFactory);
    expect(createOfflineQueue({ driver: indexed }).isDurable()).toBe(true);
  });
});
