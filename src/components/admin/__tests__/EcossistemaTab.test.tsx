/**
 * Aba Ecossistema — porta de mensagens do grupo Promo (`external_*`).
 *
 * O defeito: o Zapp já recebe pedidos de envio de 16 sistemas, com 7 chaves de API
 * ativas, 19 colaboradores espelhados e envios registrados em `external_message_log`
 * (3 com falha em 17/12/2026) — e NENHUMA tela mostrava isso. Antes da correção
 * (vermelho): `EcossistemaTab` não existia; projeto ligado sem chave, envio com falha
 * e espelho vazio só apareciam no SQL do banco.
 *
 * Mock só no limite (cliente Supabase): a tela e o hook reais rodam, com a forma exata
 * das linhas que o PostgREST devolve.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

const { mockFrom } = vi.hoisted(() => ({ mockFrom: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mockFrom } }));

import { EcossistemaTab } from '../EcossistemaTab';
import { mascararTelefone, montarProjetos } from '@/hooks/admin/useEcossistemaIntegracoes';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

const DADOS: Record<string, unknown[]> = {
  external_projects: [
    { slug: 'promo_gifts', nome: 'Promo Gifts V4', ativo: true },
    { slug: 'promo_champions', nome: 'Promo Champions V2.1', ativo: true },
    { slug: 'promo_design', nome: 'Promo Design V2', ativo: true },
  ],
  external_project_keys: [
    { project: 'promo_gifts', active: true, note: 'chave do coordenador', updated_at: '2026-12-16T10:00:00Z' },
  ],
  external_collaborators: [
    { id: 'c1', project: 'promo_gifts', full_name: 'Fulano', email: 'fulano@promobrindes.com.br', phone_e164: '5531988887777', active: true, updated_at: '2026-12-16T10:00:00Z' },
  ],
  external_groups: [
    { id: 'g1', project: 'promo_gifts', group_key: 'operacao', display_name: 'Operação Gifts', active: true, instance_id: 'PRINCIPAL' },
  ],
  external_message_log: [
    { id: 'm1', request_id: 'r1', project: 'promo_gifts', audience: 'colaborador', channel: 'whatsapp', status: 'sent', error_code: null, instance_id: 'PRINCIPAL', created_at: '2026-12-17T00:26:38Z', completed_at: '2026-12-17T00:26:40Z' },
    { id: 'm2', request_id: 'r2', project: 'promo_champions', audience: 'grupo', channel: 'whatsapp', status: 'failed', error_code: 'instance_offline', instance_id: 'PRINCIPAL', created_at: '2026-12-15T07:30:12Z', completed_at: null },
  ],
};

/** Imita o encadeamento select→order→limit do PostgREST: qualquer ordem resolve igual. */
function construtor(tabela: string) {
  const resultado = Promise.resolve({ data: DADOS[tabela] ?? [], error: null });
  const encadeado: Record<string, unknown> = {
    select: () => encadeado,
    order: () => encadeado,
    limit: () => resultado,
    then: resultado.then.bind(resultado),
  };
  return encadeado;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockFrom.mockImplementation((tabela: string) => construtor(tabela));
});

function montar() {
  return render(<TestQueryWrapper><EcossistemaTab /></TestQueryWrapper>);
}

describe('EcossistemaTab', () => {
  it('conta projetos, ligados sem chave e envios com falha', async () => {
    montar();
    expect(await screen.findByTestId('ecossistema-projetos')).toHaveTextContent('3');
    expect(screen.getByTestId('ecossistema-ativos')).toHaveTextContent('3');
    // Champions e Design estão ligados e sem chave: é o que impede o pedido de envio.
    expect(screen.getByTestId('ecossistema-sem-chave')).toHaveTextContent('2');
    expect(screen.getByTestId('ecossistema-falhas')).toHaveTextContent('1');
  });

  it('marca o projeto ligado que não tem chave de API', async () => {
    montar();
    const linha = await screen.findByRole('row', { name: /Promo Design V2/ });
    expect(within(linha).getByText('Sem chave')).toBeInTheDocument();
  });

  it('nunca pede o hash da chave ao banco', async () => {
    const selecionados: string[] = [];
    mockFrom.mockImplementation((tabela: string) => {
      const base = construtor(tabela) as Record<string, unknown>;
      return { ...base, select: (colunas: string) => { selecionados.push(colunas); return base; } };
    });
    montar();
    await screen.findByTestId('ecossistema-projetos');
    expect(selecionados.join(' ')).not.toMatch(/api_key_hash/);
  });

  it('mostra o envio com falha e o código do erro', async () => {
    montar();
    fireEvent.mouseDown(await screen.findByRole('tab', { name: /Envios/i }));
    expect(await screen.findByText('instance_offline')).toBeInTheDocument();
  });

  it('mostra o colaborador espelhado com telefone mascarado', async () => {
    montar();
    fireEvent.mouseDown(await screen.findByRole('tab', { name: /Pessoas e grupos/i }));
    expect(await screen.findByText('•••••••••7777')).toBeInTheDocument();
    expect(screen.queryByText(/5531988887777/)).not.toBeInTheDocument();
  });

  it('acesso negado vira a mensagem do helper, sem nome de tabela ou policy', async () => {
    mockFrom.mockImplementation(() => {
      const resultado = Promise.resolve({ data: null, error: Object.assign(new Error('permission denied for table external_projects'), { code: '42501' }) });
      const encadeado: Record<string, unknown> = {
        select: () => encadeado, order: () => encadeado, limit: () => resultado, then: resultado.then.bind(resultado),
      };
      return encadeado;
    });
    montar();
    const erro = await screen.findByTestId('ecossistema-erro');
    expect(erro.textContent ?? '').not.toMatch(/external_projects|policy/i);
  });

  it('sem projeto nenhum a tabela diz isso em vez de ficar vazia', async () => {
    // Zera TODAS as leituras: só sem log e sem chave é que não sobra projeto — um
    // envio órfão por si só já faz o hook criar linha (é o cadastro faltando).
    mockFrom.mockImplementation(() => construtor('vazio'));
    montar();
    expect(await screen.findByTestId('ecossistema-projetos-vazio')).toBeInTheDocument();
  });
});

describe('montarProjetos', () => {
  it('cria linha para projeto que só aparece no log ou na chave (cadastro faltando)', () => {
    const projetos = montarProjetos({
      projetos: [],
      chaves: [{ project: 'orfao', active: true }],
      colaboradores: [],
      grupos: [],
      envios: [{ project: 'orfao', status: 'sent', created_at: '2026-12-17T00:00:00Z' }],
    });
    expect(projetos).toHaveLength(1);
    expect(projetos[0]).toMatchObject({ slug: 'orfao', ativo: null, temChaveAtiva: true, enviados: 1 });
  });
});

describe('mascararTelefone', () => {
  it('deixa só os 4 últimos dígitos e trata valor curto ou ausente', () => {
    expect(mascararTelefone('5531988887777')).toBe('•••••••••7777');
    expect(mascararTelefone('123')).toBe('•••');
    expect(mascararTelefone(null)).toBeNull();
    expect(mascararTelefone('')).toBeNull();
  });
});
