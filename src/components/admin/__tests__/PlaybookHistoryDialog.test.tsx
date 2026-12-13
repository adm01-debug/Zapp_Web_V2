import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * Histórico de playbooks (`entity_versions`): lista, vazio, erro, comparação, restaurar
 * (UPDATE com o `data` da versão, depois de confirmar) e recriar excluído (INSERT com o
 * mesmo id). Os hooks de leitura são controlados; a escrita é a função real do hook
 * sobre um `supabase` de mentira.
 */

const { LEITURA, writes, toast } = vi.hoisted(() => ({
  LEITURA: {
    historico: {} as Record<string, unknown>,
    excluidos: {} as Record<string, unknown>,
  },
  writes: { updates: [] as unknown[], inserts: [] as unknown[], ids: [] as string[] },
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('sonner', () => ({ toast }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      update: (patch: unknown) => {
        writes.updates.push(patch);
        const c = {
          eq: (_c: string, id: string) => {
            writes.ids.push(id);
            return c;
          },
          select: async () => ({ data: [{ id: 'pb-1' }], error: null }),
        };
        return c;
      },
      insert: async (linha: unknown) => {
        writes.inserts.push(linha);
        return { error: null };
      },
    }),
  },
}));

vi.mock('@/hooks/admin/useEntityVersions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/admin/useEntityVersions')>()),
  useEntityVersions: () => LEITURA.historico,
  useDeletedEntities: () => LEITURA.excluidos,
}));

import { PlaybookHistoryDialog } from '@/components/admin/PlaybookHistoryDialog';
import { compararComAtual } from '@/hooks/admin/useEntityVersions';

const atual = {
  id: 'pb-1',
  name: 'Boas-vindas v2',
  description: null,
  category: 'support',
  steps: [{ order: 1, title: 'a' }, { order: 2, title: 'b' }],
  is_active: true,
};

const versao = (over: Record<string, unknown> = {}) => ({
  id: 'v-1',
  entity_type: 'playbooks',
  entity_id: 'pb-1',
  version_number: 1,
  data: { name: 'Boas-vindas', description: 'd', category: 'sales', steps: [{ order: 1, title: 'a' }], is_active: false },
  changed_by: 'u1',
  change_summary: 'Criado',
  created_at: new Date(Date.now() - 3600_000).toISOString(),
  ...over,
});

const pronto = (versions: unknown[]) => ({
  data: { versions, names: { u1: 'Ana Supervisora' } },
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
});

function montar(props: Partial<React.ComponentProps<typeof PlaybookHistoryDialog>> = {}) {
  const onRestored = vi.fn();
  const onOpenChange = vi.fn();
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <PlaybookHistoryDialog
        mode="historico"
        open
        onOpenChange={onOpenChange}
        playbook={atual}
        onRestored={onRestored}
        {...props}
      />
    </QueryClientProvider>,
  );
  return { onRestored, onOpenChange };
}

beforeEach(() => {
  vi.clearAllMocks();
  writes.updates = [];
  writes.inserts = [];
  writes.ids = [];
  LEITURA.historico = pronto([]);
  LEITURA.excluidos = pronto([]);
});

describe('compararComAtual', () => {
  it('marca o que mudou e conta os passos diferentes', () => {
    const v = { name: 'Boas-vindas', description: null, category: 'sales', steps: [{ order: 1, title: 'a' }], is_active: false };
    const linhas = compararComAtual(v, atual);
    expect(linhas.find((l) => l.campo === 'Nome')).toMatchObject({ versao: 'Boas-vindas', atual: 'Boas-vindas v2', mudou: true });
    expect(linhas.find((l) => l.campo === 'Categoria')).toMatchObject({ versao: 'Vendas', atual: 'Suporte' });
    expect(linhas.find((l) => l.campo === 'Passos')).toMatchObject({ versao: '1', atual: '2' });
    expect(linhas.find((l) => l.campo === 'Passos que mudaram')?.versao).toBe('1');
  });
});

describe('PlaybookHistoryDialog — histórico', () => {
  it('carregando mostra esqueleto', () => {
    LEITURA.historico = { ...pronto([]), data: undefined, isLoading: true };
    montar();
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('vazio mostra a mensagem de próximas edições', () => {
    montar();
    expect(screen.getByText('Sem histórico ainda — as próximas edições aparecem aqui')).toBeInTheDocument();
  });

  it('erro mostra alerta e "Tentar novamente" refaz a leitura', () => {
    const refetch = vi.fn();
    LEITURA.historico = { data: undefined, isLoading: false, isError: true, refetch };
    montar();
    expect(screen.getByRole('alert').textContent).toContain('Não foi possível carregar o histórico');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('lista versões com resumo e autor; escolher uma mostra a comparação com a atual', () => {
    LEITURA.historico = pronto([versao({ version_number: 2, change_summary: 'Editado: nome' }), versao()]);
    montar();
    expect(screen.getByText('Editado: nome')).toBeInTheDocument();
    expect(screen.getAllByText(/Ana Supervisora/).length).toBe(2);
    fireEvent.click(screen.getByText('Criado'));
    expect(screen.getByText('Esta versão')).toBeInTheDocument();
    expect(screen.getByText('Passos que mudaram')).toBeInTheDocument();
  });

  it('restaurar pede confirmação e depois faz UPDATE com o data da versão', async () => {
    LEITURA.historico = pronto([versao()]);
    const { onRestored, onOpenChange } = montar();
    fireEvent.click(screen.getByText('Criado'));
    fireEvent.click(screen.getByRole('button', { name: /Restaurar esta versão/ }));
    expect(writes.updates).toHaveLength(0);
    expect(screen.getByText(/não apaga o histórico/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar' }));
    await waitFor(() => expect(onRestored).toHaveBeenCalled());
    expect(writes.updates).toEqual([
      { name: 'Boas-vindas', description: 'd', category: 'sales', steps: [{ order: 1, title: 'a' }], is_active: false },
    ]);
    expect(writes.ids).toEqual(['pb-1']);
    expect(toast.success).toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('PlaybookHistoryDialog — excluídos', () => {
  it('vazio mostra "Nenhum playbook excluído"', () => {
    montar({ mode: 'lixeira', playbook: null });
    expect(screen.getByText('Nenhum playbook excluído')).toBeInTheDocument();
  });

  it('"Recriar" faz INSERT com o mesmo id da entidade excluída', async () => {
    LEITURA.excluidos = pronto([versao({ entity_id: 'pb-9', version_number: 4, change_summary: 'Excluído' })]);
    const { onRestored } = montar({ mode: 'lixeira', playbook: null });
    expect(screen.getByText('Boas-vindas')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Recriar' }));
    await waitFor(() => expect(onRestored).toHaveBeenCalled());
    expect(writes.inserts).toHaveLength(1);
    expect(writes.inserts[0]).toMatchObject({ id: 'pb-9', name: 'Boas-vindas' });
    expect(writes.updates).toHaveLength(0);
  });
});
