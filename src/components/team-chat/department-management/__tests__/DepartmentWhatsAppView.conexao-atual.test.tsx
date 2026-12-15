/**
 * A conexão ligada ao departamento aparece no seletor mesmo desconectada ou removida.
 *
 * A lista do seletor só traz conexões `connected`. Sem o nome vindo de
 * `get_department_whatsapp_connection_name`, o Select não achava o item e mostrava
 * "Nenhuma conexão": parecia sem número, e o admin podia trocar ou salvar achando
 * que estava vazio.
 */
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  instanceId: 'inst-1' as string | null,
  conexoes: [] as Array<{ id: string; name: string; instance_id: string | null }> | undefined,
  nome: { data: undefined as string | null | undefined, isLoading: false, isError: false },
  nomeArg: vi.fn(),
}));

vi.mock('@/hooks/team-chat/useDepartmentManagement', () => ({
  useDepartmentWhatsAppCredentials: () => ({
    data: { mode: 'evolution', instance_id: h.instanceId },
    isError: false,
  }),
  useDepartmentWhatsAppConnectionName: (id: string | null) => {
    h.nomeArg(id);
    return h.nome;
  },
  useSaveDepartmentWhatsApp: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock('@/hooks/integrations/useMultiplixSendConnections', () => ({
  useMultiplixSendConnections: () => ({ data: h.conexoes }),
}));

import { DepartmentWhatsAppView } from '../DepartmentWhatsAppView';

const renderizar = () =>
  render(<DepartmentWhatsAppView departmentId="dep-1" currentUserName="Ana" isAdmin />);

const seletor = () => screen.getByRole('combobox', { name: /Conexão de WhatsApp do departamento/ });

describe('DepartmentWhatsAppView — conexão atual fora da lista', () => {
  afterEach(() => {
    h.instanceId = 'inst-1';
    h.conexoes = [];
    h.nome = { data: undefined, isLoading: false, isError: false };
    vi.clearAllMocks();
  });

  it('conexão ligada e desconectada: mostra o nome com "(desconectada)", não "Nenhuma conexão"', () => {
    h.nome = { data: 'Comercial', isLoading: false, isError: false };
    renderizar();

    expect(h.nomeArg).toHaveBeenCalledWith('inst-1');
    expect(seletor()).toHaveTextContent('Comercial (desconectada)');
    expect(seletor()).not.toHaveTextContent('Nenhuma conexão');
  });

  it('RPC devolve NULL: mostra "Conexão removida" com o instance_id', () => {
    h.nome = { data: null, isLoading: false, isError: false };
    renderizar();

    expect(seletor()).toHaveTextContent('Conexão removida (inst-1)');
  });

  it('carregando o nome: mostra "Carregando…"', () => {
    h.nome = { data: undefined, isLoading: true, isError: false };
    renderizar();

    expect(seletor()).toHaveTextContent('Carregando…');
  });

  it('erro da RPC: avisa em alerta e mantém o instance_id no seletor', () => {
    h.nome = { data: undefined, isLoading: false, isError: true };
    renderizar();

    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível identificar a conexão atual.');
    expect(seletor()).toHaveTextContent('inst-1');
  });

  it('conexão ligada que está na lista: não consulta o nome', () => {
    h.conexoes = [{ id: 'c1', name: 'Vendas', instance_id: 'inst-1' }];
    renderizar();

    expect(h.nomeArg).toHaveBeenCalledWith(null);
    expect(seletor()).toHaveTextContent('Vendas');
  });

  it('sem conexão ligada: continua "Nenhuma conexão"', () => {
    h.instanceId = null;
    renderizar();

    expect(h.nomeArg).toHaveBeenCalledWith(null);
    expect(seletor()).toHaveTextContent('Nenhuma conexão');
  });

  it('lista ainda carregando: não consulta o nome', () => {
    h.conexoes = undefined;
    renderizar();

    expect(h.nomeArg).toHaveBeenCalledWith(null);
  });
});
