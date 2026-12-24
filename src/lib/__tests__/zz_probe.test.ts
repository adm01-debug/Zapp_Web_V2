import { it, vi } from 'vitest';
import { createMemoryOfflineQueueDriver, createOfflineQueue } from '../offlineQueue';

it('probe', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const q = createOfflineQueue({ driver: createMemoryOfflineQueueDriver(), lock: null });
  await q.enqueue({ clientMessageId: 'a', contactId: 'c', content: 'x', messageType: 'text', mediaUrl: null, caption: null, replyToId: null, whatsappConnectionId: null } as never);
  let n = 0;
  await q.drain(async () => { n += 1; throw new Error('boom'); });
  console.log('PROBE primeira n=', n);
  await vi.advanceTimersByTimeAsync(2100);
  console.log('PROBE depois n=', n);
  vi.useRealTimers();
}, 5000);
