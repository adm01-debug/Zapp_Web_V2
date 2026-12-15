import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * Painel "Palavras de saída" (Configurações do Talk X).
 *
 * A tabela `talkx_optout_keywords` decide quem para de receber campanha ao escrever
 * "sair". Nenhuma tela lia nem escrevia: o checklist do Talk X só CONTAVA as palavras,
 * então o dono via "10 palavras-chave" sem saber quais eram nem poder corrigir uma.
 *
 * O que este teste trava:
 * 1. a lista mostra a palavra e o modo de comparação de cada linha;
 * 2. todas as ativas em `exact` (estado de produção) acende o aviso de que "quero parar"
 *    continua recebendo — o número do aviso vem das ATIVAS, não do total;
 * 3. lista vazia NÃO é "nada a mostrar": é o aviso de que ninguém sai escrevendo;
 * 4. trocar o interruptor manda `active` para a linha certa (UPDATE por `keyword`);
 * 5. adicionar normaliza o que foi digitado (minúsculas, espaços) e manda o modo escolhido;
 * 6. recusa do banco (`42501`) cai no estado "sem permissão" e nunca vira lista vazia;
 * 7. recusa na ESCRITA mostra a mensagem fixa de acesso negado, sem nome de tabela/policy.
 */

const h = vi.hoisted(() => ({
  linhas: [] as Record<string, unknown>[],
  erroLeitura: null as unknown,
  erroEscrita: null as unknown,
  inserts: [] as unknown[],
  updates: [] as Array<{ campos: unknown; keyword: unknown }>,
  deletes: [] as unknown[],
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      if (tabela !== 'talkx_optout_keywords') throw new Error(`tabela inesperada: ${tabela}`);
      return {
        select: () => ({
          order: () => Promise.resolve({ data: h.linhas, error: h.erroLeitura }),
        }),
        insert: (payload: unknown) => {
          h.inserts.push(payload);
          return Promise.resolve({ error: h.erroEscrita });
        },
        update: (campos: unknown) => ({
          eq: (_coluna: string, keyword: unknown) => {
            h.updates.push({ campos, keyword });
            return Promise.resolve({ error: h.erroEscrita });
          },
        }),
        delete: () => ({
          eq: (_coluna: string, keyword: unknown) => {
            h.deletes.push(keyword);
            return Promise.resolve({ error: h.erroEscrita });
          },
        }),
      };
    },
  },
}));

vi.mock('sonner', () => ({
  toast: { error: h.toastError, success: h.toastSuccess, warning: vi.fn(), info: vi.fn() },
}));

import { TalkXOptoutKeywordsCard } from '../tracking/TalkXOptoutKeywordsCard';
import { ACCESS_DENIED_MESSAGE } from '@/lib/rlsError';

function linha(keyword: string, match_mode = 'exact', active = true) {
  return { keyword, match_mode, active, created_at: '2026-10-02T18:14:42.396389+00:00' };
}

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TalkXOptoutKeywordsCard />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  h.linhas = [];
  h.erroLeitura = null;
  h.erroEscrita = null;
  h.inserts = [];
  h.updates = [];
  h.deletes = [];
  h.toastError.mockClear();
  h.toastSuccess.mockClear();
});

describe('TalkXOptoutKeywordsCard', () => {
  it('mostra cada palavra com o modo de comparação que o banco usa', async () => {
    h.linhas = [linha('sair'), linha('stop', 'contains')];
    montar();

    await waitFor(() => expect(screen.getByText('sair')).toBeInTheDocument());
    expect(screen.getByText('stop')).toBeInTheDocument();
    expect(screen.getByLabelText('Como comparar "sair"')).toHaveTextContent('Mensagem exata');
    expect(screen.getByLabelText('Como comparar "stop"')).toHaveTextContent('Palavra na frase');
  });

  it('todas as ativas em "mensagem exata" avisa que quem escreve uma frase continua recebendo', async () => {
    // 3 ativas em `exact` + 1 desligada: o aviso conta as ATIVAS (3), não o total (4).
    h.linhas = [linha('sair'), linha('parar'), linha('nao quero'), linha('stop', 'contains', false)];
    montar();

    await waitFor(() => expect(screen.getByText('sair')).toBeInTheDocument());
    const aviso = screen.getByText(/palavras ativas exigem a/i);
    expect(aviso).toHaveTextContent('As 3 palavras ativas exigem a');
    expect(aviso).toHaveTextContent('quero parar');
  });

  it('lista vazia avisa que ninguém sai escrevendo, em vez de mostrar "nada a mostrar"', async () => {
    h.linhas = [];
    montar();

    await waitFor(() => expect(screen.getByText(/Nenhuma palavra ativa/i)).toBeInTheDocument());
    expect(screen.getByLabelText('Nova palavra de saída')).toBeInTheDocument();
  });

  it('desligar uma palavra manda o UPDATE para aquela linha', async () => {
    h.linhas = [linha('sair'), linha('parar')];
    montar();

    await waitFor(() => expect(screen.getByText('parar')).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText('Desativar "parar"'));

    await waitFor(() => expect(h.updates).toHaveLength(1));
    expect(h.updates[0]).toEqual({ campos: { active: false }, keyword: 'parar' });
  });

  it('adicionar normaliza o texto digitado e envia o modo escolhido', async () => {
    h.linhas = [linha('sair')];
    montar();

    await waitFor(() => expect(screen.getByText('sair')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Nova palavra de saída'), { target: { value: '  Quero   SAIR  ' } });
    fireEvent.click(screen.getByRole('button', { name: /Adicionar/ }));

    await waitFor(() => expect(h.inserts).toHaveLength(1));
    // O padrão do formulário é "Palavra na frase": é o modo que faz a saída funcionar
    // quando o contato escreve uma frase.
    expect(h.inserts[0]).toEqual({ keyword: 'quero sair', match_mode: 'contains', active: true });
    expect(h.toastSuccess).toHaveBeenCalled();
  });

  it('palavra em branco não vai ao banco', async () => {
    h.linhas = [linha('sair')];
    montar();

    await waitFor(() => expect(screen.getByText('sair')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Nova palavra de saída'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /Adicionar/ }));

    expect(h.inserts).toHaveLength(0);
    expect(h.toastError).toHaveBeenCalled();
  });

  it('recusa de leitura (42501) cai no estado sem permissão, nunca em lista vazia', async () => {
    h.erroLeitura = { code: '42501', message: 'permission denied for table talkx_optout_keywords' };
    montar();

    await waitFor(() => expect(screen.getByText(/não tem permissão/i)).toBeInTheDocument());
    expect(screen.queryByLabelText('Nova palavra de saída')).not.toBeInTheDocument();
    expect(screen.queryByText(/Nenhuma palavra ativa/i)).not.toBeInTheDocument();
  });

  it('recusa na escrita mostra a mensagem fixa de acesso negado, sem citar tabela nem policy', async () => {
    h.linhas = [linha('sair')];
    h.erroEscrita = { code: '42501', message: 'new row violates row-level security policy for table "talkx_optout_keywords"' };
    montar();

    await waitFor(() => expect(screen.getByText('sair')).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText('Desativar "sair"'));

    await waitFor(() => expect(h.toastError).toHaveBeenCalledWith(ACCESS_DENIED_MESSAGE));
    expect(h.toastError.mock.calls.flat().join(' ')).not.toMatch(/talkx_optout_keywords|policy/);
  });

  it('excluir só vai ao banco depois da confirmação', async () => {
    h.linhas = [linha('sair')];
    montar();

    await waitFor(() => expect(screen.getByText('sair')).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText('Excluir "sair"'));

    expect(h.deletes).toHaveLength(0);
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir' }));

    await waitFor(() => expect(h.deletes).toEqual(['sair']));
  });
});
