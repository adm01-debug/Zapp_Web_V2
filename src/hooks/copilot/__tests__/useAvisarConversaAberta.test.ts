import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));

import { diaEmSaoPaulo, useAvisarConversaAberta } from '../useAvisarConversaAberta';

type Props = { contato: string; ativo?: boolean; ultima?: string; dono?: string | null; aoRegistrar?: () => void };
const montar = (inicial: Props) => renderHook(
  ({ contato, ativo = true, ultima, dono, aoRegistrar }: Props) =>
    useAvisarConversaAberta(contato, ativo, { lastContactMessageId: ultima, donoId: dono, aoRegistrar }),
  { initialProps: inicial },
);

describe('useAvisarConversaAberta', () => {
  beforeEach(() => { rpc.mockReset().mockResolvedValue({ error: null }); });
  afterEach(() => { vi.useRealTimers(); });

  it('avisa uma vez por conversa, mesmo com mensagens novas', () => {
    const { rerender } = montar({ contato: 'c1' });
    rerender({ contato: 'c1', ultima: 'm1' });
    rerender({ contato: 'c1', ultima: 'm2' });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('copilot_conversa_aberta', { p_contact_id: 'c1' });
    rerender({ contato: 'c2', ultima: 'm2' });
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('copiloto desligado pela pessoa: nenhum aviso', () => {
    montar({ contato: 'c1', ativo: false });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('tela que virou a noite avisa de novo na primeira mensagem do dia', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-28T02:30:00Z')); // 27/12, 23h30 em São Paulo
    const { rerender } = montar({ contato: 'c1', ultima: 'm1' });
    vi.setSystemTime(new Date('2026-12-28T11:00:00Z'));
    rerender({ contato: 'c1', ultima: 'm2' });
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('falhou: não quebra a tela e tenta de novo na próxima mensagem', async () => {
    rpc.mockResolvedValueOnce({ error: { message: 'fora' } });
    const { rerender } = montar({ contato: 'c1', ultima: 'm1' });
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    rerender({ contato: 'c1', ultima: 'm2' });
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
  });

  it('conversa ainda sem sessão: avisa de novo na mensagem seguinte', async () => {
    rpc.mockResolvedValueOnce({ data: 'sem_sessao', error: null }).mockResolvedValue({ data: 'pedida', error: null });
    const { rerender } = montar({ contato: 'c1' });
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    rerender({ contato: 'c1', ultima: 'm1' });
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    await Promise.resolve();
    rerender({ contato: 'c1', ultima: 'm2' });
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('assumir a conversa avisa na hora, sem esperar mensagem, e o painel recarrega', async () => {
    const aoRegistrar = vi.fn();
    rpc.mockResolvedValueOnce({ data: 'sem_sessao', error: null }).mockResolvedValue({ data: 'pedida', error: null });
    const { rerender } = montar({ contato: 'c1', dono: null, aoRegistrar });
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    expect(aoRegistrar).not.toHaveBeenCalled();
    rerender({ contato: 'c1', dono: 'p1', aoRegistrar });
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(aoRegistrar).toHaveBeenCalledTimes(1));
  });

  it('o dia é o de São Paulo', () => {
    expect(diaEmSaoPaulo(new Date('2026-12-28T02:30:00Z'))).toBe('2026-12-27');
  });
});
