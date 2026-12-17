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
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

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
  external_channel_routing: [
    { id: 'rota-1', project: 'promo_gifts', audience: 'collaborator', instance_id: 'PRINCIPAL', enabled: true, updated_at: '2026-12-16T11:00:00Z' },
    { id: 'rota-2', project: 'promo_champions', audience: 'group', instance_id: 'PRINCIPAL', enabled: false, updated_at: '2026-12-16T12:00:00Z' },
  ],
  whatsapp_connections: [
    { instance_id: 'PRINCIPAL', name: 'Promo Brindes WhatsApp', status: 'connected', is_default: true },
    { instance_id: 'E2E_FIXTURE', name: '[E2E] Conexão WhatsApp Teste', status: 'disconnected', is_default: false },
  ],
  external_message_log: [
    { id: 'm1', request_id: 'r1', project: 'promo_gifts', audience: 'colaborador', channel: 'whatsapp', status: 'sent', error_code: null, instance_id: 'PRINCIPAL', created_at: '2026-12-17T00:26:38Z', completed_at: '2026-12-17T00:26:40Z' },
    { id: 'm2', request_id: 'r2', project: 'promo_champions', audience: 'grupo', channel: 'whatsapp', status: 'failed', error_code: 'instance_offline', instance_id: 'PRINCIPAL', created_at: '2026-12-15T07:30:12Z', completed_at: null },
  ],
};

/** Escritas registradas pelo mock: o teste prova o que a tela MANDA para o banco. */
const escritas = { upsert: [] as { valores: Record<string, unknown>; opcoes?: { onConflict?: string } }[], remocoes: [] as unknown[][] };
/** Erro a devolver na próxima escrita (imita a recusa da RLS). */
let erroDaEscrita: { message: string } | null = null;

/** Imita o encadeamento select→order→limit do PostgREST: qualquer ordem resolve igual. */
function construtor(tabela: string) {
  const resultado = Promise.resolve({ data: DADOS[tabela] ?? [], error: null });
  const encadeado: Record<string, unknown> = {
    select: () => encadeado,
    order: () => encadeado,
    limit: () => resultado,
    eq: (...args: unknown[]) => { escritas.remocoes.push(args); return Promise.resolve({ error: erroDaEscrita }); },
    delete: () => encadeado,
    upsert: (valores: Record<string, unknown>, opcoes?: { onConflict?: string }) => {
      escritas.upsert.push({ valores, opcoes });
      return Promise.resolve({ error: erroDaEscrita });
    },
    then: resultado.then.bind(resultado),
  };
  return encadeado;
}

beforeEach(() => {
  vi.clearAllMocks();
  escritas.upsert.length = 0;
  escritas.remocoes.length = 0;
  erroDaEscrita = null;
  mockFrom.mockImplementation((tabela: string) => construtor(tabela));
});

/** Radix Tabs troca de aba no mouseDown, não no click. */
async function abrirRoteamento() {
  const gatilho = await screen.findByRole('tab', { name: /Roteamento/ });
  fireEvent.mouseDown(gatilho);
  return gatilho;
}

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

describe('EcossistemaTab — roteamento de canal', () => {
  it('lista as rotas cadastradas com instância e situação', async () => {
    montar();
    await abrirRoteamento();

    const linha = await screen.findByRole('row', { name: /promo_gifts/ });
    expect(within(linha).getByText('PRINCIPAL')).toBeInTheDocument();
    expect(within(linha).getByText('Ligada')).toBeInTheDocument();
    const desligada = screen.getByRole('row', { name: /promo_champions/ });
    expect(within(desligada).getByText('Desligada')).toBeInTheDocument();
  });

  it('oferece as instâncias do Zapp, marcando a padrão', async () => {
    montar();
    await abrirRoteamento();

    const seletor = await screen.findByLabelText('Instância da rota');
    expect(within(seletor).getByRole('option', { name: 'PRINCIPAL (padrão)' })).toBeInTheDocument();
    expect(within(seletor).getByRole('option', { name: /E2E_FIXTURE — disconnected/ })).toBeInTheDocument();
  });

  it('grava a rota nova com upsert pela chave única (projeto, público)', async () => {
    montar();
    await abrirRoteamento();

    fireEvent.change(await screen.findByLabelText('Projeto da rota'), { target: { value: 'promo_design' } });
    fireEvent.change(screen.getByLabelText('Público da rota'), { target: { value: 'group' } });
    fireEvent.change(screen.getByLabelText('Instância da rota'), { target: { value: 'PRINCIPAL' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar rota' }));

    await waitFor(() => expect(escritas.upsert).toHaveLength(1));
    expect(escritas.upsert[0].valores).toMatchObject({
      project: 'promo_design',
      audience: 'group',
      instance_id: 'PRINCIPAL',
      enabled: true,
    });
    expect(escritas.upsert[0].opcoes).toEqual({ onConflict: 'project,audience' });
  });

  it('o botão Ligar grava a MESMA rota só trocando o liga/desliga', async () => {
    montar();
    await abrirRoteamento();

    const desligada = await screen.findByRole('row', { name: /promo_champions/ });
    fireEvent.click(within(desligada).getByRole('button', { name: 'Ligar' }));

    await waitFor(() => expect(escritas.upsert).toHaveLength(1));
    expect(escritas.upsert[0].valores).toMatchObject({
      project: 'promo_champions',
      audience: 'group',
      instance_id: 'PRINCIPAL',
      enabled: true,
    });
  });

  it('remover apaga pelo id da rota', async () => {
    montar();
    await abrirRoteamento();

    const linha = await screen.findByRole('row', { name: /promo_gifts/ });
    fireEvent.click(within(linha).getByRole('button', { name: /^Remover rota de promo_gifts/ }));

    await waitFor(() => expect(escritas.remocoes).toContainEqual(['id', 'rota-1']));
  });

  it('recusa do banco vira aviso na tela, sem sumir em silêncio', async () => {
    erroDaEscrita = { message: 'new row violates row-level security policy for table "external_channel_routing"' };
    montar();
    await abrirRoteamento();

    const linha = await screen.findByRole('row', { name: /promo_gifts/ });
    fireEvent.click(within(linha).getByRole('button', { name: 'Desligar' }));

    expect(await screen.findByTestId('ecossistema-rota-erro')).toBeInTheDocument();
  });

  it('sem rota nenhuma a tela diz que tudo depende da instância padrão', async () => {
    mockFrom.mockImplementation((tabela: string) => construtor(tabela === 'external_channel_routing' ? 'vazio' : tabela));
    montar();
    await abrirRoteamento();

    expect(await screen.findByTestId('ecossistema-roteamento-vazio')).toBeInTheDocument();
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
