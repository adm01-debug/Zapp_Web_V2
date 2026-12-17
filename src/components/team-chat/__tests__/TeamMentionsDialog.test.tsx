/**
 * TC-79 — a tabela `public.team_message_mentions` passa a ter tela.
 *
 * Prova do defeito: antes desta entrega nenhum arquivo de `src/` lia a tabela (`grep` por
 * `team_message_mentions` só achava o teste da mutação que ESCREVE as menções). O aviso de menção
 * passava uma vez pelo sino de notificações e não havia onde reencontrar quem marcou seu nome.
 *
 * O que os casos travam: a consulta filtra pelo PRÓPRIO perfil (a policy devolve também as menções
 * dos colegas na mesma conversa — sem o filtro a tela viraria um mural das menções alheias), a
 * ordem é da mais recente para a mais antiga, e o clique abre a conversa da menção.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

const f = vi.hoisted(() => {
  type Op = { op: string; args: unknown[] };
  const consultas: { table: string; ops: Op[] }[] = [];
  let resposta: { data: unknown; error: unknown } = { data: [], error: null };

  function cadeia(table: string) {
    const ops: Op[] = [];
    consultas.push({ table, ops });
    const no: Record<string, unknown> = {};
    for (const op of ['select', 'eq', 'order', 'limit']) {
      no[op] = (...args: unknown[]) => { ops.push({ op, args }); return no; };
    }
    no.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
      Promise.resolve(resposta).then(resolve, reject);
    return no;
  }

  return {
    consultas,
    cadeia,
    responder: (nova: { data: unknown; error: unknown }) => { resposta = nova; },
    limpar: () => { consultas.length = 0; resposta = { data: [], error: null }; },
  };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => f.cadeia(table) },
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: { id: 'perfil-eu', name: 'Eu' }, user: { id: 'auth-eu' } }),
}));

vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() },
  getLogger: () => ({ error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() }),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })),
}));

import { TeamMentionsDialog } from '@/components/team-chat/TeamMentionsDialog';

const LINHA = {
  id: 'men-1',
  message_id: 'msg-1',
  conversation_id: 'conv-1',
  created_at: new Date().toISOString(),
  mensagem: { content: 'bom dia @Eu, confere o orçamento?', sender: { name: 'Ana' } },
  conversa: { name: 'Comercial', type: 'department' },
};

function abrir(onSelect = vi.fn()) {
  render(
    <TestQueryWrapper>
      <TeamMentionsDialog open onOpenChange={vi.fn()} onSelect={onSelect} />
    </TestQueryWrapper>
  );
  return onSelect;
}

describe('TeamMentionsDialog — menções ao usuário logado (TC-79)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    f.limpar();
  });

  it('pede ao banco só as menções do próprio perfil, da mais nova para a mais antiga', async () => {
    f.responder({ data: [LINHA], error: null });
    abrir();

    await waitFor(() => {
      expect(f.consultas.some(c => c.table === 'team_message_mentions')).toBe(true);
    });
    const consulta = f.consultas.find(c => c.table === 'team_message_mentions')!;
    const eq = consulta.ops.find(o => o.op === 'eq');
    expect(eq?.args).toEqual(['mentioned_profile_id', 'perfil-eu']);
    const order = consulta.ops.find(o => o.op === 'order');
    expect(order?.args).toEqual(['created_at', { ascending: false }]);
    expect(consulta.ops.find(o => o.op === 'limit')?.args).toEqual([50]);
  });

  it('mostra quem marcou, em qual conversa e o trecho da mensagem', async () => {
    f.responder({ data: [LINHA], error: null });
    abrir();

    expect(await screen.findByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('em Comercial')).toBeInTheDocument();
    expect(screen.getByText('bom dia @Eu, confere o orçamento?')).toBeInTheDocument();
  });

  it('clicar na menção abre a conversa dela', async () => {
    f.responder({ data: [LINHA], error: null });
    const onSelect = abrir();

    const linha = await screen.findByText('Ana');
    fireEvent.click(linha);
    expect(onSelect).toHaveBeenCalledWith('conv-1');
  });

  it('mensagem só de mídia aparece sem trecho inventado', async () => {
    f.responder({ data: [{ ...LINHA, mensagem: { content: null, sender: { name: 'Ana' } } }], error: null });
    abrir();

    expect(await screen.findByText('Mensagem sem texto')).toBeInTheDocument();
  });

  it('sem menção nenhuma a tela diz isso, em vez de ficar vazia', async () => {
    f.responder({ data: [], error: null });
    abrir();

    expect(await screen.findByText('Ninguém marcou o seu nome ainda.')).toBeInTheDocument();
  });

  it('recusa do banco vira aviso, não lista vazia silenciosa', async () => {
    f.responder({ data: null, error: { message: 'permission denied for table team_message_mentions' } });
    abrir();

    expect(await screen.findByText('Não foi possível carregar as menções.')).toBeInTheDocument();
  });
});
