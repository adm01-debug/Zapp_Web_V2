/**
 * `entity_versions` existia no banco sem consumidor. Este teste trava a leitura do histórico
 * de playbooks (filtros e ordem), a lista de excluídos (só a última versão = DELETE, sem os
 * já recriados) e a restauração (UPDATE/INSERT normal em `playbooks`, com o mesmo id).
 */
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const db = vi.hoisted(() => ({
  chamadas: [] as { tabela: string; op: string; args: unknown[] }[],
  versoes: [] as Record<string, unknown>[],
  versoesErro: null as { message: string } | null,
  updateLinhas: [{ id: 'pb-1' }] as unknown[],
  writeError: null as { message: string } | null,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      const registrar = (op: string, ...args: unknown[]) => db.chamadas.push({ tabela, op, args });
      const leitura: Record<string, unknown> = {};
      const resolve = () => {
        if (tabela === 'profiles') return { data: [{ user_id: 'u1', name: 'Ana' }], error: null };
        return { data: db.versoesErro ? null : db.versoes, error: db.versoesErro };
      };
      for (const op of ['eq', 'order', 'limit', 'in']) {
        leitura[op] = (...args: unknown[]) => {
          registrar(op, ...args);
          return leitura;
        };
      }
      leitura.then = (ok: (v: unknown) => unknown) => ok(resolve());
      return {
        select: (...args: unknown[]) => {
          registrar('select', ...args);
          return leitura;
        },
        update: (patch: unknown) => {
          registrar('update', patch);
          const c: Record<string, unknown> = {};
          c.eq = (...args: unknown[]) => {
            registrar('eq', ...args);
            return c;
          };
          c.select = async () => ({ data: db.updateLinhas, error: db.writeError });
          return c;
        },
        insert: async (linha: unknown) => {
          registrar('insert', linha);
          return { error: db.writeError };
        },
      };
    },
  },
}));

import {
  playbookDaVersao,
  recriarPlaybookExcluido,
  restaurarVersaoDePlaybook,
  useDeletedEntities,
  useEntityVersions,
} from '../useEntityVersions';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const versao = (over: Record<string, unknown> = {}) => ({
  id: 'v-id',
  entity_type: 'playbooks',
  entity_id: 'pb-1',
  version_number: 1,
  data: { name: 'Boas-vindas', description: 'd', category: 'sales', steps: [{ order: 1, title: 'a' }], is_active: false },
  changed_by: 'u1',
  change_summary: 'Criado',
  created_at: '2026-12-09T10:00:00Z',
  ...over,
});

beforeEach(() => {
  db.chamadas = [];
  db.versoes = [];
  db.versoesErro = null;
  db.updateLinhas = [{ id: 'pb-1' }];
  db.writeError = null;
});

describe('useEntityVersions', () => {
  it('lê as versões do playbook, da mais nova para a mais antiga, e resolve o autor pelo user_id', async () => {
    db.versoes = [versao({ version_number: 2 }), versao()];
    const { result } = renderHook(() => useEntityVersions('playbooks', 'pb-1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.versions.map((v) => v.version_number)).toEqual([2, 1]);
    expect(result.current.data?.names).toEqual({ u1: 'Ana' });
    const ops = db.chamadas.filter((c) => c.tabela === 'entity_versions');
    expect(ops).toContainEqual({ tabela: 'entity_versions', op: 'eq', args: ['entity_type', 'playbooks'] });
    expect(ops).toContainEqual({ tabela: 'entity_versions', op: 'eq', args: ['entity_id', 'pb-1'] });
    expect(ops).toContainEqual({ tabela: 'entity_versions', op: 'order', args: ['version_number', { ascending: false }] });
    expect(ops).toContainEqual({ tabela: 'entity_versions', op: 'limit', args: [50] });
  });

  it('sem id não consulta nada', async () => {
    renderHook(() => useEntityVersions('playbooks', null), { wrapper });
    await new Promise((r) => setTimeout(r, 20));
    expect(db.chamadas).toHaveLength(0);
  });

  it('erro de leitura vira erro (nunca lista vazia)', async () => {
    db.versoesErro = { message: 'permission denied' };
    const { result } = renderHook(() => useEntityVersions('playbooks', 'pb-1'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });
});

describe('useDeletedEntities', () => {
  it('lista só versões de exclusão, uma por entidade, sem os playbooks que existem hoje', async () => {
    db.versoes = [
      versao({ id: 'x1', entity_id: 'pb-1', version_number: 3, change_summary: 'Excluído' }),
      versao({ id: 'x2', entity_id: 'pb-1', version_number: 1, change_summary: 'Excluído' }),
      versao({ id: 'x3', entity_id: 'pb-2', version_number: 2, change_summary: 'Excluído' }),
      versao({ id: 'x4', entity_id: 'pb-3', version_number: 2, change_summary: 'Excluído' }),
    ];
    const { result } = renderHook(() => useDeletedEntities('playbooks', ['pb-3']), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.versions.map((v) => v.id)).toEqual(['x1', 'x3']);
    expect(db.chamadas).toContainEqual({
      tabela: 'entity_versions',
      op: 'eq',
      args: ['change_summary', 'Excluído'],
    });
  });
});

describe('restauração', () => {
  it('playbookDaVersao ignora campos de controle e aplica padrões seguros', () => {
    expect(playbookDaVersao({ id: 'x', created_at: 'y', name: 'N' })).toEqual({
      name: 'N',
      description: null,
      category: 'general',
      steps: [],
      is_active: true,
    });
  });

  it('restaurar faz UPDATE em playbooks com o data da versão (sem id nem created_*)', async () => {
    await restaurarVersaoDePlaybook('pb-1', versao().data);
    expect(db.chamadas).toContainEqual({
      tabela: 'playbooks',
      op: 'update',
      args: [{ name: 'Boas-vindas', description: 'd', category: 'sales', steps: [{ order: 1, title: 'a' }], is_active: false }],
    });
    expect(db.chamadas).toContainEqual({ tabela: 'playbooks', op: 'eq', args: ['id', 'pb-1'] });
  });

  it('restaurar com 0 linhas afetadas (RLS) falha em vez de fingir sucesso', async () => {
    db.updateLinhas = [];
    await expect(restaurarVersaoDePlaybook('pb-1', versao().data)).rejects.toThrow('sem permissão');
  });

  it('recriar excluído faz INSERT com o MESMO id', async () => {
    await recriarPlaybookExcluido('pb-9', versao().data);
    const insert = db.chamadas.find((c) => c.tabela === 'playbooks' && c.op === 'insert');
    expect(insert?.args[0]).toMatchObject({ id: 'pb-9', name: 'Boas-vindas' });
  });

  it('erro do banco na escrita sobe', async () => {
    db.writeError = { message: 'boom' };
    await expect(recriarPlaybookExcluido('pb-9', versao().data)).rejects.toThrow('boom');
  });
});
