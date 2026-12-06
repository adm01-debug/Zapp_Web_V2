import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Contrato da RPC de configuracao do WhatsApp do departamento.
 *
 * A tela chamava `get_department_whatsapp_credentials` — service_role-only no
 * banco (REVOKE de PUBLIC/anon/authenticated), entao o usuario logado levava
 * 42501 e o modo salvo nunca carregava. Alem disso essa RPC devolve a chave da
 * API.
 *
 * Contrato vigente (migration 20261006213734, F10):
 * `get_department_whatsapp_config(p_department_id)` devolve
 * TABLE(mode, instance_id, has_api_key) sob `is_admin_or_supervisor`.
 *
 * E37: `instance_id` sozinho nao diz ao admin qual numero esta ligado ao
 * departamento. O nome da conexao vem da RPC irma
 * `get_department_whatsapp_connection_name(p_instance_id)`.
 */
const f = vi.hoisted(() => {
  const respostas: Record<string, unknown> = {
    get_department_whatsapp_config: [{ mode: 'evolution', instance_id: 'inst-1', has_api_key: true }],
    get_department_whatsapp_connection_name: 'Vendas',
  };
  return {
    respostas,
    rpc: vi.fn((name: string, _args?: unknown) =>
      Promise.resolve({ data: respostas[name] as unknown, error: null as unknown })),
    captured: undefined as undefined | { queryFn: () => Promise<unknown> },
  };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: f.rpc },
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: (config: { queryFn: () => Promise<unknown> }) => {
    f.captured = config;
    return { data: undefined, isLoading: true };
  },
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useMutation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
}));

import { useDepartmentWhatsAppCredentials } from '@/hooks/team-chat/useDepartmentManagement';

async function runQuery(): Promise<unknown> {
  renderHook(() => useDepartmentWhatsAppCredentials('dep-1'));
  let out: unknown;
  await act(async () => {
    out = await f.captured?.queryFn();
  });
  return out;
}

describe('useDepartmentWhatsAppCredentials — contrato da RPC de configuracao', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    f.captured = undefined;
  });

  it('chama a RPC canonica com p_department_id (assinatura real do banco)', async () => {
    await runQuery();
    expect(f.rpc).toHaveBeenCalledWith('get_department_whatsapp_config', {
      p_department_id: 'dep-1',
    });
  });

  it('mapeia modo e conexao da RPC para o hook, buscando o nome da conexao', async () => {
    const out = await runQuery();
    expect(f.rpc).toHaveBeenCalledWith('get_department_whatsapp_connection_name', {
      p_instance_id: 'inst-1',
    });
    expect(out).toEqual({ mode: 'evolution', instance_id: 'inst-1', connection_name: 'Vendas' });
  });

  it('normaliza modo fora do enum para "none" (nao vaza valor cru)', async () => {
    f.respostas.get_department_whatsapp_config = [
      { mode: 'inventado', instance_id: null, has_api_key: false },
    ];
    try {
      const out = await runQuery();
      expect(out).toEqual({ mode: 'none', instance_id: null, connection_name: null });
    } finally {
      f.respostas.get_department_whatsapp_config = [
        { mode: 'evolution', instance_id: 'inst-1', has_api_key: true },
      ];
    }
  });

  it('departamento inexistente (zero linhas) devolve o default "none"', async () => {
    f.respostas.get_department_whatsapp_config = [];
    try {
      const out = await runQuery();
      expect(out).toEqual({ mode: 'none', instance_id: null, connection_name: null });
    } finally {
      f.respostas.get_department_whatsapp_config = [
        { mode: 'evolution', instance_id: 'inst-1', has_api_key: true },
      ];
    }
  });

  it('sem conexao ligada nao consulta o nome (instancia vazia)', async () => {
    f.respostas.get_department_whatsapp_config = [
      { mode: 'official', instance_id: null, has_api_key: true },
    ];
    try {
      const out = await runQuery();
      expect(f.rpc).not.toHaveBeenCalledWith('get_department_whatsapp_connection_name', expect.anything());
      expect(out).toEqual({ mode: 'official', instance_id: null, connection_name: null });
    } finally {
      f.respostas.get_department_whatsapp_config = [
        { mode: 'evolution', instance_id: 'inst-1', has_api_key: true },
      ];
    }
  });

  it('falha ao ler o nome da conexao nao derruba a tela (nome fica nulo)', async () => {
    f.rpc.mockImplementationOnce(() => Promise.resolve({
      data: [{ mode: 'evolution', instance_id: 'inst-1', has_api_key: true }],
      error: null,
    }));
    f.rpc.mockImplementationOnce(() => Promise.resolve({ data: null, error: { message: 'boom' } }));
    const out = await runQuery();
    expect(out).toEqual({ mode: 'evolution', instance_id: 'inst-1', connection_name: null });
  });
});