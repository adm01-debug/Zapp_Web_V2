import { describe, expect, it, vi, beforeEach } from 'vitest';

const rpc = vi.fn();
const from = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpc(...args),
    from: (...args: unknown[]) => from(...args),
  },
}));

import {
  decideDataSubjectRequest,
  exportContactData,
  listDataSubjectRequests,
  requestContactErasure,
} from '@/lib/lgpd/dataSubjectRequests';

describe('dataSubjectRequests (LGPD-2)', () => {
  beforeEach(() => {
    rpc.mockReset();
    from.mockReset();
  });

  it('exporta pelo RPC com o id do contato e devolve o JSON', async () => {
    rpc.mockResolvedValue({ data: { messages: [{ id: 'm1' }], contact_notes: [] }, error: null });

    const result = await exportContactData('c1');

    expect(rpc).toHaveBeenCalledWith('export_contact_data', { p_contact_id: 'c1' });
    expect(result.messages).toHaveLength(1);
  });

  it('propaga o erro do banco em vez de devolver payload vazio', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'not_allowed' } });

    await expect(exportContactData('c1')).rejects.toThrow('not_allowed');
  });

  it('pede exclusão com motivo e devolve o id do pedido', async () => {
    rpc.mockResolvedValue({ data: 'req-1', error: null });

    await expect(requestContactErasure('c1', 'titular pediu por e-mail')).resolves.toBe('req-1');
    expect(rpc).toHaveBeenCalledWith('request_contact_erasure', {
      p_contact_id: 'c1',
      p_reason: 'titular pediu por e-mail',
    });
  });

  it('decisão vai com o status escolhido (anonimizar x recusar)', async () => {
    rpc.mockResolvedValue({ data: { request_id: 'req-1', status: 'completed', messages_anonymized: 3, notes_deleted: 1 }, error: null });

    const result = await decideDataSubjectRequest('req-1', 'completed');

    expect(rpc).toHaveBeenCalledWith('process_contact_data_subject_request', {
      p_request_id: 'req-1',
      p_decision: 'completed',
      p_decision_notes: null,
    });
    expect(result.messages_anonymized).toBe(3);
  });

  it('lista somente os pedidos do contato', async () => {
    const limit = vi.fn().mockResolvedValue({ data: [{ id: 'req-1' }], error: null });
    const order = vi.fn(() => ({ limit }));
    const eq = vi.fn(() => ({ order }));
    const select = vi.fn(() => ({ eq }));
    from.mockReturnValue({ select });

    const rows = await listDataSubjectRequests('c1');

    expect(from).toHaveBeenCalledWith('contact_data_subject_requests');
    expect(eq).toHaveBeenCalledWith('contact_id', 'c1');
    expect(rows).toHaveLength(1);
  });
});
