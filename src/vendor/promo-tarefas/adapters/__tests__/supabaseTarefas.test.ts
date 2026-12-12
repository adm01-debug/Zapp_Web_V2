import { describe, it, expect, vi } from 'vitest';
import { criarFonteTarefas, linhaDoBanco, patchParaBanco } from '../supabaseTarefas';
import type { ClienteSupabase } from '../supabaseConversationTasks';

const linhaBase = {
  id: 't1',
  titulo: 'Pagar fornecedor',
  descricao: null,
  status: 'todo',
  prioridade: 'high',
  prazo: '2026-12-15T00:00:00Z',
  lembrar_em: null,
  avisado_em: null,
  motivo_espera: null,
  posicao: 0,
  iniciada_em: null,
  status_mudou_em: '2026-12-12T00:00:00Z',
  concluida_em: null,
  criado_por_id: null,
  responsavel_id: 'resp-1',
  created_at: '2026-12-12T00:00:00Z',
  updated_at: '2026-12-12T00:00:00Z',
  quadro_id: 'q1',
  coluna_id: 'c1',
  time_id: 'financeiro',
  sla_horas_uteis: 24,
  campos_travados: ['prazo'],
};

describe('linhaDoBanco', () => {
  it('mapeia as colunas em português para o vocabulário do módulo', () => {
    const linha = linhaDoBanco({ ...linhaBase, criado_por_id: 'eu-1' });
    expect(linha).toMatchObject({
      id: 't1',
      title: 'Pagar fornecedor',
      status: 'todo',
      priority: 'high',
      due_date: '2026-12-15T00:00:00Z',
      created_by: 'eu-1',
      assigned_to: 'resp-1',
      contact_id: null,
      quadro_id: 'q1',
      coluna_id: 'c1',
      time_id: 'financeiro',
      sla_horas_uteis: 24,
      campos_travados: ['prazo'],
    });
  });

  it('tarefa de regra sem criador (criado_por_id null) vira created_by vazio, não um id inventado', () => {
    const linha = linhaDoBanco({ ...linhaBase, criado_por_id: null });
    expect(linha.created_by).toBe('');
  });

  it('responsável nulo (fila sem dono do time) continua nulo em assigned_to', () => {
    const linha = linhaDoBanco({ ...linhaBase, responsavel_id: null });
    expect(linha.assigned_to).toBeNull();
  });

  it('campos_travados nulo vira lista vazia, nunca null (a UI itera sem checar)', () => {
    const linha = linhaDoBanco({ ...linhaBase, campos_travados: null });
    expect(linha.campos_travados).toEqual([]);
  });
});

describe('patchParaBanco', () => {
  it('traduz os campos preenchidos e ignora contact_id (não existe em `tarefas`)', () => {
    expect(patchParaBanco({ status: 'done', completed_at: '2026-12-12T10:00:00Z', contact_id: 'c-1' } as never)).toEqual({
      status: 'done',
      concluida_em: '2026-12-12T10:00:00Z',
    });
  });

  it('campo ausente não entra no objeto (update parcial de verdade)', () => {
    expect(patchParaBanco({ title: 'Novo título' })).toEqual({ titulo: 'Novo título' });
  });

  it('null explícito é preservado (ex.: limpar waiting_reason ao saír de "aguardando")', () => {
    expect(patchParaBanco({ waiting_reason: null })).toEqual({ motivo_espera: null });
  });
});

/** Builder mínimo de `ClienteSupabase` fake: cada chamada encadeada vira um registro em `chamadas`. */
function clienteFake(resultado: { data: unknown; error: unknown }) {
  const chamadas: string[] = [];
  const builder: Record<string, unknown> = {};
  const metodos = ['select', 'eq', 'or', 'order', 'range', 'not', 'update', 'insert', 'upsert', 'single'];
  for (const nome of metodos) {
    builder[nome] = (...args: unknown[]) => {
      chamadas.push(`${nome}(${args.map((a) => JSON.stringify(a)).join(',')})`);
      return builder;
    };
  }
  // `range`/`single`/`select` final resolvem a promise (await no chamador).
  (builder as { then: (fn: (r: typeof resultado) => void) => void }).then = (fn) => fn(resultado);
  const from = vi.fn(() => builder);
  const cliente: ClienteSupabase = {
    from,
    channel: vi.fn(() => ({ on: vi.fn(() => ({ subscribe: vi.fn(() => 'canal') })) })),
    removeChannel: vi.fn(),
  };
  return { cliente, from, chamadas };
}

describe('criarFonteTarefas — listar', () => {
  it('filtra por sistema, não por usuário (RLS decide quem vê: nível P, chefe, fila do time)', async () => {
    const { cliente, chamadas, from } = clienteFake({ data: [linhaBase], error: null });
    const fonte = criarFonteTarefas(cliente, { sistema: 'promo-supply-v2' });
    const linhas = await fonte.listar({
      usuarioId: 'resp-1',
      includeCancelled: false,
      concluidasDesde: '2026-12-01T00:00:00Z',
    });
    expect(from).toHaveBeenCalledWith('tarefas');
    expect(chamadas.some((c) => c.startsWith('eq("sistema","promo-supply-v2")'))).toBe(true);
    expect(chamadas.some((c) => c.startsWith('eq("responsavel_id"') || c.startsWith('eq("criado_por_id"'))).toBe(false);
    expect(linhas).toHaveLength(1);
    expect(linhas[0].id).toBe('t1');
  });
});

describe('criarFonteTarefas — inserir', () => {
  it('chave idempotente repetida (23505) devolve null, não lança', async () => {
    const { cliente } = clienteFake({ data: null, error: { code: '23505', message: 'duplicado' } });
    const fonte = criarFonteTarefas(cliente, { sistema: 'promo-supply-v2' });
    await expect(
      fonte.inserir({
        title: 'x', description: null, contact_id: null, created_by: 'eu', assigned_to: 'eu',
        priority: 'medium', status: 'backlog', position: 0, due_date: null, remind_at: null,
        waiting_reason: null, client_task_id: 'click-1',
      }),
    ).resolves.toBeNull();
  });
});

describe('criarFonteTarefas — atualizar', () => {
  it('repassa o erro cru do PostgREST (preserva .hint, ex.: prazo_travado)', async () => {
    const erro = { message: 'prazo travado', hint: 'prazo_travado', code: '42501' };
    const { cliente } = clienteFake({ data: null, error: erro });
    const fonte = criarFonteTarefas(cliente, { sistema: 'promo-supply-v2' });
    await expect(fonte.atualizar('t1', { due_date: '2027-01-01T00:00:00Z' })).rejects.toMatchObject({
      hint: 'prazo_travado',
    });
  });
});
