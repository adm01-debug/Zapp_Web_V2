/**
 * ES-30 — "Abrir no CRM" abre o CRM 360° já na aba Empresas filtrando pela empresa
 * da conversa. O recorte vem do campo `crmCompany` da URL e é aplicado uma única
 * vez, na montagem: limpar a busca depois não pode trazer o filtro de volta.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Building2 } from 'lucide-react';

const queryExternal = vi.fn();
vi.mock('@/services/crm/external-crm.service', () => ({
  ExternalCRMService: {
    queryExternal: (...args: unknown[]) => queryExternal(...args),
    callRPC: vi.fn(),
  },
}));

vi.mock('@/hooks/system/useCRMIntegrationEnabled', () => ({
  useCRMIntegrationEnabled: () => true,
}));

import { DataExplorerTable } from '../DataExplorerTable';
import type { TabConfig } from '../crm360TabsConfig';

const TAB: TabConfig = {
  id: 'companies',
  label: 'Empresas',
  icon: Building2,
  description: 'empresas do CRM externo',
  searchColumn: 'nome_fantasia',
  columns: [{ key: 'nome_fantasia', label: 'Nome' }],
};

let qc: QueryClient;

function renderCom(initialSearch?: string) {
  return render(
    <QueryClientProvider client={qc}>
      <DataExplorerTable tabConfig={TAB} initialSearch={initialSearch} />
    </QueryClientProvider>,
  );
}

const filtrosChamados = () => queryExternal.mock.calls.map(([arg]) => (arg as { filters?: unknown }).filters);

beforeEach(() => {
  vi.clearAllMocks();
  // Filtrado devolve só a ACME; sem filtro devolve a lista inteira.
  queryExternal.mockImplementation(async (arg: { filters?: unknown[] }) => {
    const filtrado = Array.isArray(arg?.filters) && arg.filters.length > 0;
    const data = filtrado
      ? [{ id: 'e-1', nome_fantasia: 'ACME Brindes' }]
      : [
          { id: 'e-1', nome_fantasia: 'ACME Brindes' },
          { id: 'e-2', nome_fantasia: 'Beta Eventos' },
        ];
    return { data, meta: { record_count: data.length, duration_ms: 10, severity: 'ok' } };
  });
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 0 } } });
});

describe('ES-30 — busca inicial vinda do deep link', () => {
  it('filtra pela empresa já na primeira consulta e preenche o campo', async () => {
    renderCom('ACME Brindes');

    await waitFor(() =>
      expect(filtrosChamados()).toContainEqual([
        { column: 'nome_fantasia', operator: 'ilike', value: '%ACME Brindes%' },
      ]),
    );
    expect(screen.getByPlaceholderText(/Buscar por nome_fantasia/i)).toHaveValue('ACME Brindes');
  });

  it('limpar a busca mantém a lista completa — o filtro inicial não volta', async () => {
    renderCom('ACME Brindes');
    await waitFor(() =>
      expect(filtrosChamados()).toContainEqual([
        { column: 'nome_fantasia', operator: 'ilike', value: '%ACME Brindes%' },
      ]),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Limpar busca' }));

    await waitFor(() => expect(screen.getByText('Beta Eventos')).toBeInTheDocument());
    expect(screen.getByText('ACME Brindes')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Buscar por nome_fantasia/i)).toHaveValue('');
  });

  it('sem busca inicial a consulta continua sem filtro', async () => {
    renderCom();
    await waitFor(() => expect(queryExternal).toHaveBeenCalled());
    expect(filtrosChamados().every(filtros => !filtros || (filtros as unknown[]).length === 0)).toBe(true);
  });
});