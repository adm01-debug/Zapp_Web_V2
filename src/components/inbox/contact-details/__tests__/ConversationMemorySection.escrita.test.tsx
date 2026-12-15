import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Accordion } from '@/components/ui/accordion';
import { ConversationMemorySection } from '../ConversationMemorySection';

/**
 * Escrita da memória da conversa — resgate do ConversationMemoryPanel da V3.
 *
 * Os dois primeiros casos são as GUARDAS: sem elas, uma resposta de leitura
 * atrasada (o atendente trocou de conversa) faria o UPDATE cair na linha de
 * OUTRO contato. Eram os dois casos que a `main` não tinha como testar, porque
 * não tinha escrita.
 *
 * O componente REAL é renderizado; só o cliente Supabase é mockado.
 */
const h = vi.hoisted(() => {
  const state = {
    row: null as Record<string, unknown> | null,
    error: null as { message: string } | null,
    erroAoGravar: null as { message: string } | null,
  };
  const maybeSingle = vi.fn(async () => ({ data: state.row, error: state.error }));
  const eqLeitura = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq: eqLeitura }));

  // update(...).eq(...).eq(...) — as duas chamadas de `eq` são registradas.
  const eqUpdate2 = vi.fn(async (_coluna: string, _valor: string) => ({ error: state.erroAoGravar }));
  const eqUpdate1 = vi.fn((_coluna: string, _valor: string) => ({ eq: eqUpdate2 }));
  const update = vi.fn((_payload: Record<string, unknown>) => ({ eq: eqUpdate1 }));
  const insert = vi.fn(async (_payload: Record<string, unknown>) => ({ error: state.erroAoGravar }));

  const from = vi.fn((_table: string) => ({ select, update, insert }));
  // IA-091: o autor é o PERFIL (`profiles.id`, alvo da FK de `updated_by`),
  // resolvido por `current_profile_id()` — não o id de auth, que é diferente.
  const rpc = vi.fn(async (_fn: string) => ({ data: 'perfil-1' as string | null, error: null as { message: string } | null }));
  const getUser = vi.fn(async () => ({ data: { user: { id: 'auth-uid-1' } } }));
  return { state, from, select, eqLeitura, maybeSingle, update, eqUpdate1, eqUpdate2, insert, rpc, getUser };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: h.from, rpc: h.rpc, auth: { getUser: h.getUser } },
}));

const declarado = (texto: string) => ({ texto, origem: 'humano', natureza: 'declarado', autor_profile_id: null, em: null });

vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() },
  getLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })),
}));

const ROW_DO_CONTATO = {
  id: 'mem-1',
  contact_id: 'c1',
  facts: ['Compra para revenda'],
  objections_handled: [],
  promises_made: [],
  pending_items: [],
  commercial_summary: null,
  cumulative_summary: null,
  updated_at: '2024-03-05T12:00:00.000Z',
};

function renderSection() {
  return render(
    <Accordion type="multiple" defaultValue={['memoria']}>
      <ConversationMemorySection contactId="c1" index={3} />
    </Accordion>,
  );
}

async function abrirEdicao(rotulo: RegExp) {
  await waitFor(() => expect(screen.getByRole('button', { name: rotulo })).toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: rotulo }));
}

beforeEach(() => {
  vi.clearAllMocks();
  h.state.row = null;
  h.state.error = null;
  h.state.erroAoGravar = null;
});

describe('memória da conversa — escrita', () => {
  it('o UPDATE sempre carrega o filtro por contact_id, nunca só por id', async () => {
    h.state.row = ROW_DO_CONTATO;
    renderSection();

    await abrirEdicao(/editar memória/i);
    fireEvent.change(screen.getByLabelText(/novo fato/i), { target: { value: 'Pediu nota fiscal' } });
    fireEvent.click(screen.getByRole('button', { name: /adicionar fato/i }));
    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => expect(h.update).toHaveBeenCalled());
    expect(h.insert).not.toHaveBeenCalled();
    expect(h.eqUpdate1).toHaveBeenCalledWith('id', 'mem-1');
    expect(h.eqUpdate2).toHaveBeenCalledWith('contact_id', 'c1');
    // O conteúdo digitado chega ao banco, junto do que já existia.
    const payload = h.update.mock.calls[0][0];
    expect(h.rpc).toHaveBeenCalledWith('current_profile_id');
    expect(payload).toMatchObject({ contact_id: 'c1', updated_by: 'perfil-1' });
    // Item legado não mexido segue sem autor; o novo leva o perfil e a hora.
    expect(payload.facts).toEqual([
      declarado('Compra para revenda'),
      { texto: 'Pediu nota fiscal', origem: 'humano', natureza: 'declarado', autor_profile_id: 'perfil-1', em: payload.updated_at },
    ]);
  });

  it('memória cujo contact_id não é o atual não é atualizada: grava INSERT, não UPDATE', async () => {
    // Linha de OUTRO contato (resposta atrasada): o id dela não pode virar alvo.
    h.state.row = { ...ROW_DO_CONTATO, id: 'mem-de-outro', contact_id: 'c99' };
    renderSection();

    await abrirEdicao(/editar memória/i);
    fireEvent.change(screen.getByLabelText(/novo fato/i), { target: { value: 'Fato do contato atual' } });
    fireEvent.click(screen.getByRole('button', { name: /adicionar fato/i }));
    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => expect(h.insert).toHaveBeenCalled());
    expect(h.update).not.toHaveBeenCalled();
    expect(h.insert.mock.calls[0][0]).toMatchObject({ contact_id: 'c1' });
  });

  it('contato sem memória: dá para registrar a primeira, e vira INSERT', async () => {
    h.state.row = null;
    renderSection();

    await abrirEdicao(/registrar memória/i);
    fireEvent.change(screen.getByLabelText(/nova pendência/i), { target: { value: 'Confirmar CNPJ' } });
    fireEvent.click(screen.getByRole('button', { name: /adicionar pendência/i }));
    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => expect(h.insert).toHaveBeenCalled());
    expect(h.insert.mock.calls[0][0]).toMatchObject({
      contact_id: 'c1',
      pending_items: [{ texto: 'Confirmar CNPJ', origem: 'humano', natureza: 'declarado', autor_profile_id: 'perfil-1' }],
    });
  });

  it('remover item tira da lista que vai ao banco', async () => {
    h.state.row = { ...ROW_DO_CONTATO, facts: ['Fica', 'Sai'] };
    renderSection();

    await abrirEdicao(/editar memória/i);
    fireEvent.click(screen.getByRole('button', { name: /remover fato: Sai/i }));
    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => expect(h.update).toHaveBeenCalled());
    expect(h.update.mock.calls[0][0]).toMatchObject({ facts: [declarado('Fica')] });
  });

  it('falha ao salvar mantém o que foi escrito na tela e avisa', async () => {
    h.state.row = ROW_DO_CONTATO;
    h.state.erroAoGravar = { message: 'RLS' };
    renderSection();

    await abrirEdicao(/editar memória/i);
    fireEvent.change(screen.getByLabelText(/novo fato/i), { target: { value: 'Não some' } });
    fireEvent.click(screen.getByRole('button', { name: /adicionar fato/i }));
    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => expect(screen.getByTestId('memoria-erro-salvar')).toBeInTheDocument());
    // Segue em edição, com o texto digitado ainda visível.
    expect(screen.getByText('Não some')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^salvar$/i })).toBeInTheDocument();
  });

  it('falha de LEITURA não abre edição: oferece tentar novamente', async () => {
    h.state.error = { message: 'permission denied' };
    renderSection();

    await waitFor(() => expect(screen.getByTestId('memoria-erro')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /editar memória|registrar memória/i })).toBeNull();

    const chamadasAntes = h.maybeSingle.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));
    await waitFor(() => expect(h.maybeSingle.mock.calls.length).toBeGreaterThan(chamadasAntes));
  });

  it('IA-091: sem perfil resolvido, salva com updated_by null (não usa o id de auth)', async () => {
    h.state.row = ROW_DO_CONTATO;
    h.rpc.mockResolvedValueOnce({ data: null, error: { message: 'rpc indisponível' } });
    renderSection();

    await abrirEdicao(/editar memória/i);
    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => expect(h.update).toHaveBeenCalled());
    expect(h.update.mock.calls[0][0]).toMatchObject({ updated_by: null });
    expect(h.getUser).not.toHaveBeenCalled();
  });

  it('IA-091: item novo marcado como hipótese vai ao banco como hipótese e aparece com selo', async () => {
    h.state.row = ROW_DO_CONTATO;
    renderSection();

    await abrirEdicao(/editar memória/i);
    fireEvent.change(screen.getByLabelText(/novo fato/i), { target: { value: 'Talvez revenda' } });
    fireEvent.click(screen.getByRole('button', { name: /marcar como hipótese: fato/i }));
    fireEvent.click(screen.getByRole('button', { name: /adicionar fato/i }));
    expect(screen.getByText('hipótese', { selector: '[data-testid="memoria-selo-origem"] span' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => expect(h.update).toHaveBeenCalled());
    expect((h.update.mock.calls[0][0].facts as unknown[])[1]).toMatchObject({ texto: 'Talvez revenda', natureza: 'hipotese', origem: 'humano' });
  });

  it('IA-091: item salvo preserva origem e autor originais ao salvar de novo', async () => {
    const daIa = { texto: 'Prefere boleto', origem: 'ia', natureza: 'hipotese', autor_profile_id: null, em: '2024-03-01T10:00:00.000Z' };
    const deOutro = { texto: 'Tem CNPJ', origem: 'humano', natureza: 'confirmado', autor_profile_id: 'perfil-9', em: '2024-03-02T10:00:00.000Z' };
    h.state.row = { ...ROW_DO_CONTATO, facts: [daIa, deOutro] };
    renderSection();

    await abrirEdicao(/editar memória/i);
    fireEvent.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => expect(h.update).toHaveBeenCalled());
    expect(h.update.mock.calls[0][0].facts).toEqual([daIa, deOutro]);
  });

  it('IA-094: "Criar tarefa" só aparece nas promessas salvas, e não no modo edição', async () => {
    h.state.row = { ...ROW_DO_CONTATO, promises_made: ['Enviar amostra'], pending_items: ['Confirmar CNPJ'] };
    renderSection();

    await waitFor(() => expect(screen.getByRole('button', { name: 'Criar tarefa: Enviar amostra' })).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /criar tarefa: compra para revenda/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /criar tarefa: confirmar cnpj/i })).toBeNull();
    // Abrir a seção não consulta tarefas: só a memória é lida.
    expect(h.from.mock.calls.every(([tabela]) => tabela === 'conversation_memory')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /editar memória/i }));
    expect(screen.queryByRole('button', { name: /criar tarefa/i })).toBeNull();
  });
});
