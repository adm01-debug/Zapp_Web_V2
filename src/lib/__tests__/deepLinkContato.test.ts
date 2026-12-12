import { describe, it, expect, vi, beforeEach } from 'vitest';

const { getUser, conexoes, insertContato, contatoPorTelefone, perfil, invalidarAgregados } =
  vi.hoisted(() => ({
    getUser: vi.fn(),
    conexoes: vi.fn(),
    insertContato: vi.fn(),
    contatoPorTelefone: vi.fn(),
    perfil: vi.fn(),
    invalidarAgregados: vi.fn(),
  }));

/**
 * Client falso por tabela. Só as cadeias que o módulo usa:
 * - whatsapp_connections: select().eq('status','connected')
 * - contacts: insert().select('id').single() e select().eq('phone').maybeSingle()
 * - profiles: select('id').eq('user_id').maybeSingle()
 */
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser },
    from: (tabela: string) => {
      if (tabela === 'whatsapp_connections') {
        return { select: () => ({ eq: () => conexoes() }) };
      }
      if (tabela === 'contacts') {
        return {
          insert: (payload: unknown) => ({
            select: () => ({ single: () => insertContato(payload) }),
          }),
          select: () => ({ eq: () => ({ maybeSingle: () => contatoPorTelefone() }) }),
        };
      }
      if (tabela === 'profiles') {
        return { select: () => ({ eq: () => ({ maybeSingle: () => perfil() }) }) };
      }
      throw new Error(`tabela inesperada: ${tabela}`);
    },
  },
}));

vi.mock('@/lib/queryClient', () => ({ queryClient: { invalidateQueries: vi.fn() } }));
vi.mock('@/hooks/crm/contactsAggregates', () => ({
  invalidateContactsAggregates: invalidarAgregados,
}));
vi.mock('@/lib/logger', () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { criarContatoDoDeepLink, nomeDoContatoNovo } from '@/lib/deepLinkContato';

const CHAVE = '5511987654321';

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
  perfil.mockResolvedValue({ data: { id: 'perfil-1' }, error: null });
  conexoes.mockResolvedValue({
    data: [{ id: 'conn-1', name: 'Comercial', instance_id: 'i-1', is_default: false }],
    error: null,
  });
  insertContato.mockResolvedValue({ data: { id: 'c-novo' }, error: null });
  contatoPorTelefone.mockResolvedValue({ data: null, error: null });
});

describe('nomeDoContatoNovo', () => {
  it('usa o nome da origem quando vem preenchido', () => {
    expect(nomeDoContatoNovo('  Fornecedor Alfa  ', CHAVE)).toBe('Fornecedor Alfa');
  });

  it('cai no número quando a origem não manda nome', () => {
    expect(nomeDoContatoNovo(null, CHAVE)).toBe(CHAVE);
    expect(nomeDoContatoNovo('   ', CHAVE)).toBe(CHAVE);
  });

  it('corta nome absurdo vindo da URL em 120 caracteres', () => {
    expect(nomeDoContatoNovo('a'.repeat(300), CHAVE)).toHaveLength(120);
  });
});

describe('criarContatoDoDeepLink — caminho feliz', () => {
  it('cria com telefone, nome, conexão e assigned_to (exigência da RLS)', async () => {
    const r = await criarContatoDoDeepLink(CHAVE, 'Fornecedor Alfa');
    expect(r).toEqual({ ok: true, contactId: 'c-novo', criado: true });
    expect(insertContato).toHaveBeenCalledWith({
      name: 'Fornecedor Alfa',
      phone: CHAVE,
      whatsapp_connection_id: 'conn-1',
      assigned_to: 'perfil-1',
    });
  });

  it('invalida os contadores de CRM depois de criar', async () => {
    await criarContatoDoDeepLink(CHAVE, null);
    expect(invalidarAgregados).toHaveBeenCalledTimes(1);
  });

  it('a conexão marcada como padrão vence a primeira da lista (E41)', async () => {
    conexoes.mockResolvedValue({
      data: [
        { id: 'conn-1', name: 'Comercial', instance_id: 'i-1', is_default: false },
        { id: 'conn-2', name: 'Suporte', instance_id: 'i-2', is_default: true },
      ],
      error: null,
    });
    await criarContatoDoDeepLink(CHAVE, null);
    expect(insertContato).toHaveBeenCalledWith(
      expect.objectContaining({ whatsapp_connection_id: 'conn-2' }),
    );
  });

  it('ignora a conexão de teste do E2E (P0-1)', async () => {
    conexoes.mockResolvedValue({
      data: [
        { id: 'conn-e2e', name: '[E2E] fixture', instance_id: 'i-e2e', is_default: true },
        { id: 'conn-1', name: 'Comercial', instance_id: 'i-1', is_default: false },
      ],
      error: null,
    });
    await criarContatoDoDeepLink(CHAVE, null);
    expect(insertContato).toHaveBeenCalledWith(
      expect.objectContaining({ whatsapp_connection_id: 'conn-1' }),
    );
  });
});

describe('criarContatoDoDeepLink — recusa antes de criar', () => {
  it('não cria sem nenhuma conexão conectada', async () => {
    conexoes.mockResolvedValue({ data: [], error: null });
    expect(await criarContatoDoDeepLink(CHAVE, null)).toEqual({ ok: false, motivo: 'sem_conexao' });
    expect(insertContato).not.toHaveBeenCalled();
  });

  it('não cria quando a leitura das conexões falha', async () => {
    conexoes.mockResolvedValue({ data: null, error: { message: 'rls' } });
    expect(await criarContatoDoDeepLink(CHAVE, null)).toEqual({ ok: false, motivo: 'sem_conexao' });
    expect(insertContato).not.toHaveBeenCalled();
  });

  it('não cria sem sessão', async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect(await criarContatoDoDeepLink(CHAVE, null)).toEqual({ ok: false, motivo: 'sem_perfil' });
    expect(insertContato).not.toHaveBeenCalled();
  });

  it('não cria quando o perfil não existe', async () => {
    perfil.mockResolvedValue({ data: null, error: null });
    expect(await criarContatoDoDeepLink(CHAVE, null)).toEqual({ ok: false, motivo: 'sem_perfil' });
    expect(insertContato).not.toHaveBeenCalled();
  });
});

describe('criarContatoDoDeepLink — telefone já existia', () => {
  it('abre o contato que já existia quando o insert bate no unique', async () => {
    insertContato.mockResolvedValue({ data: null, error: { code: '23505', message: 'duplicate' } });
    contatoPorTelefone.mockResolvedValue({ data: { id: 'c-antigo', deleted_at: null }, error: null });
    expect(await criarContatoDoDeepLink(CHAVE, null)).toEqual({
      ok: true,
      contactId: 'c-antigo',
      criado: false,
    });
    expect(invalidarAgregados).not.toHaveBeenCalled();
  });

  it('não ressuscita contato na lixeira', async () => {
    insertContato.mockResolvedValue({ data: null, error: { code: '23505', message: 'duplicate' } });
    contatoPorTelefone.mockResolvedValue({
      data: { id: 'c-apagado', deleted_at: '2026-01-01T00:00:00Z' },
      error: null,
    });
    expect(await criarContatoDoDeepLink(CHAVE, null)).toEqual({ ok: false, motivo: 'na_lixeira' });
  });

  it('reporta erro quando o duplicado não é legível', async () => {
    insertContato.mockResolvedValue({ data: null, error: { code: '23505', message: 'duplicate' } });
    contatoPorTelefone.mockResolvedValue({ data: null, error: { message: 'rls' } });
    expect(await criarContatoDoDeepLink(CHAVE, null)).toEqual({ ok: false, motivo: 'erro' });
  });

  it('reporta erro em falha que não é duplicidade', async () => {
    insertContato.mockResolvedValue({ data: null, error: { code: '42501', message: 'rls' } });
    expect(await criarContatoDoDeepLink(CHAVE, null)).toEqual({ ok: false, motivo: 'erro' });
    expect(contatoPorTelefone).not.toHaveBeenCalled();
  });
});
