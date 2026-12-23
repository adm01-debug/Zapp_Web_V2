import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { montarEcossistema } from '@/hooks/admin/useExternalEcosystem';

/**
 * O painel do ecossistema externo foi feito porque cinco tabelas com dado real em produção
 * (16 projetos, 7 chaves, 19 colaboradores, 5 grupos, 15 envios) não tinham tela nenhuma.
 * O que o teste protege: (1) projeto ativo SEM chave ativa aparece primeiro e marcado — é o
 * único estado que impede o sistema de mandar mensagem; (2) recusa de RLS vira erro, nunca
 * "nenhum sistema cadastrado".
 */

const estado = vi.hoisted(() => ({
  projetos: [] as unknown[],
  falhasRecentes: [] as unknown[],
  ativosSemChave: 0,
  loading: false,
  isError: false,
  erro: null as string | null,
}));

vi.mock('@/hooks/admin/useExternalEcosystem', async (importActual) => {
  const real = await importActual<typeof import('@/hooks/admin/useExternalEcosystem')>();
  return {
    ...real,
    useExternalEcosystem: () => ({
      ...estado,
      refetch: vi.fn(),
      isRefetching: false,
    }),
  };
});

const { ExternalEcosystemPanel } = await import('../ExternalEcosystemPanel');

function painel() {
  return document.querySelector('[data-external-ecosystem]');
}

beforeEach(() => {
  estado.projetos = [];
  estado.falhasRecentes = [];
  estado.ativosSemChave = 0;
  estado.loading = false;
  estado.isError = false;
  estado.erro = null;
});

describe('ExternalEcosystemPanel', () => {
  it('mostra o estado de carregamento', () => {
    estado.loading = true;
    render(<ExternalEcosystemPanel />);
    expect(painel()?.getAttribute('data-external-ecosystem')).toBe('carregando');
  });

  it('mostra a recusa de leitura sem fingir cadastro vazio', () => {
    estado.isError = true;
    estado.erro = 'Sem permissão para ler o ecossistema externo.';
    render(<ExternalEcosystemPanel />);
    expect(painel()?.getAttribute('data-external-ecosystem')).toBe('falha');
    expect(screen.getByText('Sem permissão para ler o ecossistema externo.')).toBeInTheDocument();
    expect(screen.queryByText('Nenhum sistema externo cadastrado.')).not.toBeInTheDocument();
  });

  it('mostra o estado vazio quando não há projeto cadastrado', () => {
    render(<ExternalEcosystemPanel />);
    expect(painel()?.getAttribute('data-external-ecosystem')).toBe('vazio');
    expect(screen.getByText('Nenhum sistema externo cadastrado.')).toBeInTheDocument();
  });

  it('avisa quantos projetos ativos estão sem chave e marca a linha', () => {
    estado.projetos = [
      {
        slug: 'promo_gifts',
        nome: 'Promo Gifts V4',
        ativo: true,
        temChaveAtiva: false,
        colaboradoresAtivos: 8,
        colaboradoresTotal: 8,
        gruposAtivos: 4,
        gruposTotal: 4,
        enviosOk: 9,
        enviosFalhos: 2,
        ultimoEnvioEm: '2026-12-17T00:26:38.556900+00:00',
      },
      {
        slug: 'singu',
        nome: 'Singu V2',
        ativo: true,
        temChaveAtiva: true,
        colaboradoresAtivos: 0,
        colaboradoresTotal: 0,
        gruposAtivos: 0,
        gruposTotal: 0,
        enviosOk: 0,
        enviosFalhos: 0,
        ultimoEnvioEm: null,
      },
    ];
    estado.ativosSemChave = 1;
    render(<ExternalEcosystemPanel />);

    expect(painel()?.getAttribute('data-external-ecosystem')).toBe('dados');
    expect(document.querySelector('[data-ativos-sem-chave="1"]')).not.toBeNull();
    expect(
      screen.getByText('1 projeto ativo está sem chave de API: ele não consegue mandar mensagem.'),
    ).toBeInTheDocument();
    expect(document.querySelectorAll('[data-sem-chave="sim"]')).toHaveLength(1);
    expect(screen.getByText('Promo Gifts V4')).toBeInTheDocument();
    expect(screen.getByText('nunca')).toBeInTheDocument();
  });

  it('lista as falhas de envio quando existem', () => {
    estado.projetos = [
      {
        slug: 'promo_supply',
        nome: 'Promo Supply V2',
        ativo: true,
        temChaveAtiva: true,
        colaboradoresAtivos: 0,
        colaboradoresTotal: 0,
        gruposAtivos: 1,
        gruposTotal: 1,
        enviosOk: 3,
        enviosFalhos: 1,
        ultimoEnvioEm: '2026-12-15T07:30:12.410162+00:00',
      },
    ];
    estado.falhasRecentes = [
      {
        id: 'f1',
        projeto: 'promo_supply',
        requestId: 'req-1',
        publico: 'grupo',
        canal: 'whatsapp',
        destino: 'compras',
        motivo: 'INSTANCE_OFFLINE',
        criadoEm: '2026-12-15T07:30:12.410162+00:00',
      },
    ];
    render(<ExternalEcosystemPanel />);

    expect(document.querySelector('[data-falhas-recentes="1"]')).not.toBeNull();
    expect(screen.getByText('INSTANCE_OFFLINE')).toBeInTheDocument();
    expect(screen.getByText('compras')).toBeInTheDocument();
  });
});

describe('montarEcossistema', () => {
  it('cruza as cinco tabelas e põe o projeto ativo sem chave na frente', () => {
    const resumo = montarEcossistema(
      [
        { slug: 'singu', nome: 'Singu V2', ativo: true },
        { slug: 'promo_gifts', nome: 'Promo Gifts V4', ativo: true },
      ],
      [{ project: 'singu', active: true }],
      [
        { project: 'promo_gifts', active: true },
        { project: 'promo_gifts', active: false },
      ],
      [{ project: 'promo_gifts', active: true }],
      [
        { project: 'promo_gifts', status: 'sent', created_at: '2026-12-17T00:00:00+00:00' },
        {
          project: 'promo_gifts',
          status: 'failed',
          error_code: 'X',
          recipient_ref: 'grupo-1',
          created_at: '2026-12-18T00:00:00+00:00',
        },
      ],
    );

    expect(resumo.ativosSemChave).toBe(1);
    expect(resumo.projetos[0].slug).toBe('promo_gifts');
    expect(resumo.projetos[0].temChaveAtiva).toBe(false);
    expect(resumo.projetos[0].colaboradoresAtivos).toBe(1);
    expect(resumo.projetos[0].colaboradoresTotal).toBe(2);
    expect(resumo.projetos[0].enviosOk).toBe(1);
    expect(resumo.projetos[0].enviosFalhos).toBe(1);
    expect(resumo.projetos[0].ultimoEnvioEm).toBe('2026-12-18T00:00:00+00:00');
    expect(resumo.falhasRecentes).toHaveLength(1);
    expect(resumo.falhasRecentes[0].destino).toBe('grupo-1');
  });

  it('conta status desconhecido como falha, para não esconder problema novo', () => {
    const resumo = montarEcossistema(
      [{ slug: 'p', nome: 'P', ativo: true }],
      [{ project: 'p', active: true }],
      [],
      [],
      [{ project: 'p', status: 'queued', created_at: '2026-12-19T00:00:00+00:00' }],
    );
    expect(resumo.projetos[0].enviosOk).toBe(0);
    expect(resumo.projetos[0].enviosFalhos).toBe(1);
  });

  it('ignora linha sem slug e aguenta payload não-array', () => {
    const resumo = montarEcossistema([{ nome: 'sem slug', ativo: true }, null], null, null, null, null);
    expect(resumo.projetos).toHaveLength(0);
    expect(resumo.ativosSemChave).toBe(0);
  });
});
