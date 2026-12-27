import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * R2-AUTH-045 / item 269 — "CSAT carrega a configuração sem sincronizar o
 * formulário e pode sobrescrevê-la com defaults".
 *
 * Estado controlado pelos testes: a linha de `csat_auto_config` que o "banco"
 * devolve e o que o formulário manda de volta em update/insert.
 */
const banco = vi.hoisted(() => ({
  config: null as Record<string, unknown> | null,
  erroNaLeitura: null as { message: string } | null,
  updates: [] as Record<string, unknown>[],
  inserts: [] as Record<string, unknown>[],
}));

vi.mock('@/integrations/supabase/client', () => {
  const conexoes = [
    { id: 'conn-1', name: 'WhatsApp Vendas', status: 'connected' },
  ];
  const from = (table: string) => {
    if (table === 'whatsapp_connections') {
      return { select: () => Promise.resolve({ data: conexoes, error: null }) };
    }
    // csat_auto_config
    return {
      select: () => ({
        limit: () => ({
          maybeSingle: () => Promise.resolve(
            banco.erroNaLeitura ? { data: null, error: banco.erroNaLeitura } : { data: banco.config, error: null },
          ),
        }),
      }),
      update: (payload: Record<string, unknown>) => {
        banco.updates.push(payload);
        return { eq: () => Promise.resolve({ error: null }) };
      },
      insert: (payload: Record<string, unknown>) => {
        banco.inserts.push(payload);
        return Promise.resolve({ error: null });
      },
    };
  };
  return { supabase: { from } };
});

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: { id: 'user-1' } }),
}));

vi.mock('@/hooks/ui/use-toast', () => ({ toast: vi.fn() }));

import { toast } from '@/hooks/ui/use-toast';
import { CSATAutoConfig } from '../CSATAutoConfig';

const CONFIG_SALVA = {
  id: 'cfg-1',
  is_enabled: true,
  delay_minutes: 45,
  message_template: 'Olá {name}! Avalie de 1 a 5.',
  whatsapp_connection_id: 'conn-1',
  updated_at: '2026-10-01T10:00:00.000Z',
};

const renderConfig = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CSATAutoConfig />
    </QueryClientProvider>,
  );
};

describe('CSATAutoConfig — sincronização do formulário com a configuração carregada', () => {
  beforeEach(() => {
    banco.config = null;
    banco.erroNaLeitura = null;
    banco.updates = [];
    banco.inserts = [];
    vi.mocked(toast).mockClear();
  });

  it('leitura que falha avisa e bloqueia o salvar, para não criar outra configuração', async () => {
    banco.erroNaLeitura = { message: 'permission denied' };
    renderConfig();

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar a configuração salva');
    const salvar = screen.getByRole('button', { name: 'Salvar Configuração' });
    expect(salvar).toBeDisabled();

    banco.erroNaLeitura = null;
    banco.config = CONFIG_SALVA;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(salvar).toBeEnabled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(banco.inserts).toHaveLength(0);
  });

  it('mostra no formulário os valores da configuração carregada', async () => {
    banco.config = { ...CONFIG_SALVA };
    renderConfig();

    await waitFor(() => {
      expect(screen.getByRole('switch', { name: 'Ativar CSAT Automático' })).toHaveAttribute('aria-checked', 'true');
    });
    expect(screen.getByRole('spinbutton', { name: 'Atraso após resolução em minutos' })).toHaveValue(45);
    expect(screen.getByRole('textbox')).toHaveValue('Olá {name}! Avalie de 1 a 5.');
  });

  it('salva os valores carregados em vez dos padrões', async () => {
    banco.config = { ...CONFIG_SALVA };
    renderConfig();

    await waitFor(() => {
      expect(screen.getByRole('spinbutton', { name: 'Atraso após resolução em minutos' })).toHaveValue(45);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar Configuração' }));

    await waitFor(() => expect(banco.updates).toHaveLength(1));
    expect(banco.inserts).toHaveLength(0);
    expect(banco.updates[0]).toMatchObject({
      is_enabled: true,
      delay_minutes: 45,
      message_template: 'Olá {name}! Avalie de 1 a 5.',
      whatsapp_connection_id: 'conn-1',
      updated_by: 'user-1',
    });
  });

  it('mantém os padrões quando ainda não existe configuração salva', async () => {
    banco.config = null;
    renderConfig();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Salvar Configuração' })).toBeEnabled();
    });
    expect(screen.getByRole('switch', { name: 'Ativar CSAT Automático' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('spinbutton', { name: 'Atraso após resolução em minutos' })).toHaveValue(5);

    fireEvent.click(screen.getByRole('button', { name: 'Salvar Configuração' }));

    await waitFor(() => expect(banco.inserts).toHaveLength(1));
    expect(banco.updates).toHaveLength(0);
    expect(banco.inserts[0]).toMatchObject({
      is_enabled: false,
      delay_minutes: 5,
      whatsapp_connection_id: null,
    });
  });

  it('ligado sem conexão: mostra "Conexão obrigatória" e não deixa salvar', async () => {
    banco.config = { ...CONFIG_SALVA, whatsapp_connection_id: null };
    renderConfig();

    await waitFor(() => {
      expect(screen.getByRole('switch', { name: 'Ativar CSAT Automático' })).toHaveAttribute('aria-checked', 'true');
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Conexão obrigatória');
    const salvar = screen.getByRole('button', { name: 'Salvar Configuração' });
    expect(salvar).toBeDisabled();
    fireEvent.click(salvar);
    expect(banco.updates).toHaveLength(0);
    expect(banco.inserts).toHaveLength(0);
  });

  it('desligado sem conexão: não exige conexão e salva', async () => {
    banco.config = null;
    renderConfig();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Salvar Configuração' })).toBeEnabled();
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('o aviso do toast reflete se o envio automático está ligado', async () => {
    banco.config = { ...CONFIG_SALVA };
    renderConfig();
    await waitFor(() => {
      expect(screen.getByRole('spinbutton', { name: 'Atraso após resolução em minutos' })).toHaveValue(45);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar Configuração' }));
    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(toast).toHaveBeenLastCalledWith(
      expect.objectContaining({ description: 'As pesquisas de satisfação serão enviadas automaticamente.' }),
    );

    fireEvent.click(screen.getByRole('switch', { name: 'Ativar CSAT Automático' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar Configuração' }));
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(2));
    expect(toast).toHaveBeenLastCalledWith(
      expect.objectContaining({ description: 'O CSAT automático está desligado: nenhuma pesquisa será enviada.' }),
    );
  });

  it('o seletor de conexão WhatsApp é alcançável por nome', async () => {
    renderConfig();
    expect(screen.getByRole('combobox', { name: 'Conexão WhatsApp' })).toBeInTheDocument();
  });

  it('o axe não acusa violações de label na tela', async () => {
    renderConfig();
    const results = await axe(document.body, { rules: { region: { enabled: false } } });
    expect(results.violations.filter((v) => v.id === 'label')).toEqual([]);
  });
});
