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
 * E37: `instance_id` e o que liga o departamento ao numero — a tela grava
 * exatamente esse valor em `departments.whatsapp_instance_id`.
 */
const f = vi.hoisted(() => {
  const respostas: Record<string, unknown> = {
    get_department_whatsapp_config: [{ mode: 'evolution', instance_id: 'inst-1', has_api_key: true }],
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

import { useDepartmentWhatsAppConnectionName, useDepartmentWhatsAppCredentials } from '@/hooks/team-chat/useDepartmentManagement';

async function runQuery(): Promise<unknown> {
  renderHook(() => useDepartmentWhatsAppCredentials('dep-1'));
  let out: unknown;
  await act(async () => {
    out = await f.captured?.queryFn();
  });
  return out;
}

const RESPOSTA_PADRAO = [{ mode: 'evolution', instance_id: 'inst-1', has_api_key: true }];

describe('useDepartmentWhatsAppCredentials — contrato da RPC de configuracao', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    f.captured = undefined;
    f.respostas.get_department_whatsapp_config = RESPOSTA_PADRAO;
  });

  it('chama a RPC canonica com p_department_id (assinatura real do banco)', async () => {
    await runQuery();
    expect(f.rpc).toHaveBeenCalledWith('get_department_whatsapp_config', {
      p_department_id: 'dep-1',
    });
  });

  it('mapeia modo e conexao da RPC para o hook', async () => {
    const out = await runQuery();
    expect(out).toEqual({ mode: 'evolution', instance_id: 'inst-1' });
  });

  it('normaliza modo fora do enum para "none" (nao vaza valor cru)', async () => {
    f.respostas.get_department_whatsapp_config = [
      { mode: 'inventado', instance_id: null, has_api_key: false },
    ];
    const out = await runQuery();
    expect(out).toEqual({ mode: 'none', instance_id: null });
  });

  it('departamento inexistente (zero linhas) devolve o default "none"', async () => {
    f.respostas.get_department_whatsapp_config = [];
    const out = await runQuery();
    expect(out).toEqual({ mode: 'none', instance_id: null });
  });

  it('uma unica chamada de RPC por leitura (o nome da conexao nao custa outra RPC)', async () => {
    await runQuery();
    expect(f.rpc).toHaveBeenCalledTimes(1);
  });
});

describe('useDepartmentWhatsAppConnectionName — contrato da RPC', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    f.captured = undefined;
  });

  async function runNome(instanceId: string | null): Promise<unknown> {
    renderHook(() => useDepartmentWhatsAppConnectionName(instanceId));
    let out: unknown;
    await act(async () => {
      out = await f.captured?.queryFn();
    });
    return out;
  }

  it('chama get_department_whatsapp_connection_name com p_instance_id e devolve o nome', async () => {
    f.respostas.get_department_whatsapp_connection_name = 'Comercial';
    expect(await runNome('inst-1')).toBe('Comercial');
    expect(f.rpc).toHaveBeenCalledWith('get_department_whatsapp_connection_name', {
      p_instance_id: 'inst-1',
    });
  });

  it('conexão inexistente (NULL) vira null', async () => {
    f.respostas.get_department_whatsapp_connection_name = null;
    expect(await runNome('inst-x')).toBeNull();
  });

  it('erro da RPC (ex.: 42501) é lançado, não vira vazio', async () => {
    f.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'negado' } });
    await expect(runNome('inst-1')).rejects.toMatchObject({ code: '42501' });
  });
});