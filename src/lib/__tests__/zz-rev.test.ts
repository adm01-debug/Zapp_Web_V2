import { it, expect, vi } from 'vitest';
import { supabaseStorage as s } from '@/lib/safeStorage';
it('gravacao boa depois de falha vence a memoria',()=>{const sp=vi.spyOn(Storage.prototype,'setItem').mockImplementationOnce(()=>{throw new Error('quota')});s.setItem('k','velho');sp.mockRestore();s.setItem('k','novo');expect(localStorage.getItem('k')).toBe('novo');expect(s.getItem('k')).toBe('novo');});
