import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ImportarPromessasBanner } from '../ImportarPromessasBanner';
import type { MemoryItem } from '@/hooks/crm/useConversationMemory';

const h = vi.hoisted(() => ({
  memory: vi.fn(),
  mutate: vi.fn(),
  pending: { value: false },
  isError: { value: false },
}));

vi.mock('@/hooks/crm/useConversationMemory', () => ({
  useConversationMemory: () => h.memory(),
}));
vi.mock('@/hooks/crm/useSincronizarPromessas', () => ({
  useSincronizarPromessas: () => ({ mutate: h.mutate, isPending: h.pending.value, isError: h.isError.value }),
}));

const item = (texto: string): MemoryItem => ({ texto, origem: 'ia', natureza: 'declarado', autorProfileId: null, em: null });

function memoria(promessas: string[]) {
  h.memory.mockReturnValue({
    memory: { promisesMade: promessas.map(item), facts: [], objectionsHandled: [], pendingItems: [], commercialSummary: null, cumulativeSummary: null, updatedAt: null },
    status: 'ok',
  });
}

describe('ImportarPromessasBanner (IA-093)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.pending.value = false;
    h.isError.value = false;
  });

  it('aparece só com promessa da memória que ainda não está registrada e importa ao clicar', () => {
    memoria(['Enviar catálogo', ' Ligar amanhã ']);
    render(<ImportarPromessasBanner contactId="c1" promessasRegistradas={['Enviar catálogo']} />);

    expect(screen.getByTestId('importar-promessas-banner')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Importar 1 promessa' }));
    expect(h.mutate).toHaveBeenCalledTimes(1);
  });

  it('some quando todas as promessas da memória já estão registradas', () => {
    memoria(['Enviar catálogo']);
    render(<ImportarPromessasBanner contactId="c1" promessasRegistradas={['  Enviar catálogo ']} />);

    expect(screen.queryByTestId('importar-promessas-banner')).toBeNull();
  });

  it('não aparece sem memória (vazio ou erro de leitura)', () => {
    h.memory.mockReturnValue({ memory: null, status: 'error' });
    render(<ImportarPromessasBanner contactId="c1" promessasRegistradas={[]} />);

    expect(screen.queryByTestId('importar-promessas-banner')).toBeNull();
  });

  it('desabilita o botão enquanto importa e oferece nova tentativa após erro', () => {
    memoria(['A', 'B']);
    h.pending.value = true;
    const { rerender } = render(<ImportarPromessasBanner contactId="c1" promessasRegistradas={[]} />);
    expect(screen.getByRole('button', { name: 'Importar 2 promessas' })).toBeDisabled();

    h.pending.value = false;
    h.isError.value = true;
    rerender(<ImportarPromessasBanner contactId="c1" promessasRegistradas={[]} />);
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeEnabled();
  });
});
