import { describe, it, expect, vi } from 'vitest';
import { createOfflineQueue, createMemoryOfflineQueueDriver } from '@/lib/offlineQueue';
const m=(id:string,c='c1')=>({clientMessageId:id,contactId:c,content:id,userId:'u'}) as never;
describe('rev',()=>{
 it('avisa a tela quando item desiste',async()=>{const q=createOfflineQueue({driver:createMemoryOfflineQueueDriver(),lock:null});await q.enqueue(m('a'));const l=vi.fn();q.subscribe(l);await q.drain(async()=>{throw Object.assign(new Error('x'),{status:404})});expect((await q.list())[0].failed).toBe(true);expect(l).toHaveBeenCalled();await q.clear();});
 it('mantem a ordem no mesmo contato',async()=>{const q=createOfflineQueue({driver:createMemoryOfflineQueueDriver(),lock:null});await q.enqueue(m('a'));await q.enqueue(m('b'));const s:string[]=[];let n=0;await q.drain(async(x)=>{if(n++===0)throw new Error('rede');s.push(x.clientMessageId)});expect(s).toEqual([]);await q.clear();});
 it('logout durante o envio nao ressuscita',async()=>{const q=createOfflineQueue({driver:createMemoryOfflineQueueDriver(),lock:null});await q.enqueue(m('a'));await q.drain(async()=>{await q.clear();throw Object.assign(new Error('x'),{status:404})});expect(await q.list()).toEqual([]);await q.clear();});
});
