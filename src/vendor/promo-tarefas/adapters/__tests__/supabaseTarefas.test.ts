import { describe, it, expect, vi } from 'vitest';
import { criarFonteTarefas, linhaDoBanco, patchParaBanco } from '../supabaseTarefas';
import type { ClienteSupabase } from '../supabaseConversationTasks';
import { criarPainelTarefas, nomeNoStorage, sha256Hex } from '../supabaseTarefasPainel';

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

// ---------------------------------------------------------------------------
// A-03 / A-05
// ---------------------------------------------------------------------------
/** Fake por tabela: cada `from(tabela)` resolve com o resultado daquela tabela. */
function clientePorTabela(resultados: Record<string, { data: unknown; error: unknown }>) {
  const chamadas: string[] = [];
  const from = vi.fn((tabela: string) => {
    const builder: Record<string, unknown> = {};
    for (const nome of ['select', 'eq', 'in', 'order', 'range', 'update', 'insert', 'single']) {
      builder[nome] = (...args: unknown[]) => {
        chamadas.push(`${tabela}.${nome}(${args.map((a) => JSON.stringify(a)).join(',')})`);
        return builder;
      };
    }
    (builder as { then: (fn: (r: unknown) => void) => void }).then = (fn) => fn(resultados[tabela] ?? { data: [], error: null });
    return builder;
  });
  const cliente: ClienteSupabase = { from, channel: vi.fn(), removeChannel: vi.fn() };
  return { cliente, chamadas };
}

describe('criarFonteTarefas — listarQuadros (A-03)', () => {
  it('lê os quadros ativos do sistema e as colunas deles; quem vê o quê é a RLS', async () => {
    const quadros = [{ id: 'q1', sistema: 'finance', time_id: 'financeiro', nome: 'Contas a Pagar', ativo: true, tipo: 'time', slug: 'contas-a-pagar', posicao: 0, limite_por_pessoa: null }];
    const colunas = [{ id: 'c1', quadro_id: 'q1', nome: 'A pagar', status: 'todo', posicao: 0, limite_cartoes: 5, ativo: true }];
    const { cliente, chamadas } = clientePorTabela({
      tarefa_quadros: { data: quadros, error: null },
      tarefa_colunas: { data: colunas, error: null },
    });
    const r = await criarFonteTarefas(cliente, { sistema: 'finance' }).listarQuadros!();
    expect(r).toEqual({ quadros, colunas });
    expect(chamadas).toContain('tarefa_quadros.eq("sistema","finance")');
    expect(chamadas).toContain('tarefa_colunas.in("quadro_id",["q1"])');
  });

  it('sem quadro visível não lê colunas', async () => {
    const { cliente, chamadas } = clientePorTabela({ tarefa_quadros: { data: [], error: null } });
    expect(await criarFonteTarefas(cliente, { sistema: 'finance' }).listarQuadros!()).toEqual({ quadros: [], colunas: [] });
    expect(chamadas.some((c) => c.startsWith('tarefa_colunas'))).toBe(false);
  });

  it('erro de leitura lança (o hook mostra o aviso), nunca devolve lista parcial', async () => {
    const { cliente } = clientePorTabela({ tarefa_quadros: { data: null, error: { message: 'rls' } } });
    await expect(criarFonteTarefas(cliente, { sistema: 'finance' }).listarQuadros!()).rejects.toThrow('rls');
  });
});

describe('patchParaBanco / inserir com quadro (A-03)', () => {
  it('coluna_id vai para o banco (mover entre colunas do quadro)', () => {
    expect(patchParaBanco({ status: 'doing', coluna_id: 'c2' })).toEqual({ status: 'doing', coluna_id: 'c2' });
  });

  it('inserir com quadro grava quadro_id e coluna_id; sem quadro, não manda as colunas', async () => {
    const { cliente, chamadas } = clientePorTabela({ tarefas: { data: { id: 'novo' }, error: null } });
    const fonte = criarFonteTarefas(cliente, { sistema: 'finance' });
    const base = {
      title: 'x', description: null, contact_id: null, created_by: 'eu', assigned_to: 'eu',
      priority: 'medium', status: 'backlog', position: 0, due_date: null, remind_at: null,
      waiting_reason: null, client_task_id: null,
    };
    await fonte.inserir({ ...base, quadro_id: 'q1', coluna_id: 'c1' });
    await fonte.inserir(base);
    const inserts = chamadas.filter((c) => c.startsWith('tarefas.insert('));
    expect(inserts[0]).toContain('"quadro_id":"q1"');
    expect(inserts[0]).toContain('"coluna_id":"c1"');
    expect(inserts[1]).not.toContain('quadro_id');
  });

  it('a chave do clique vai no espaço da tela (tela:<criado_por_id>:<clique>), que a policy aceita', async () => {
    const { cliente, chamadas } = clientePorTabela({ tarefas: { data: { id: 'novo' }, error: null } });
    const fonte = criarFonteTarefas(cliente, { sistema: 'finance' });
    const base = {
      title: 'x', description: null, contact_id: null, created_by: 'eu-1', assigned_to: 'eu-1',
      priority: 'medium', status: 'backlog', position: 0, due_date: null, remind_at: null,
      waiting_reason: null,
    };
    await fonte.inserir({ ...base, client_task_id: 'click-1' });
    await fonte.inserir({ ...base, client_task_id: null });
    const inserts = chamadas.filter((c) => c.startsWith('tarefas.insert('));
    expect(inserts[0]).toContain('"chave_idempotencia":"tela:eu-1:click-1"');
    expect(inserts[1]).toContain('"chave_idempotencia":null');
  });

  it('linhaDoBanco leva coluna_retida_id (cartão retido pela regra, A-05)', () => {
    expect(linhaDoBanco({ ...linhaBase, coluna_id: null, coluna_retida_id: 'c9' }).coluna_retida_id).toBe('c9');
  });
});

// ---------------------------------------------------------------------------
// A-04 / A-06
// ---------------------------------------------------------------------------
function clienteCompleto(resultados: Record<string, { data: unknown; error: unknown }>) {
  const base = clientePorTabela(resultados);
  // O fake por tabela não tem `is`, `or`, `gte`, `limit`: acrescenta sem mudar o resto.
  const fromOriginal = base.cliente.from;
  base.cliente.from = vi.fn((tabela: string) => {
    const b = (fromOriginal as (t: string) => Record<string, unknown>)(tabela);
    for (const nome of ['is', 'or', 'gte', 'limit']) {
      b[nome] = (...args: unknown[]) => {
        base.chamadas.push(`${tabela}.${nome}(${args.map((a) => JSON.stringify(a)).join(',')})`);
        return b;
      };
    }
    return b;
  });
  const upload = vi.fn(async () => ({ data: { path: 'p' }, error: null }));
  const rpc = vi.fn(async (): Promise<{ data: unknown; error: unknown }> => ({ data: {}, error: null }));
  base.cliente.storage = { from: vi.fn(() => ({ upload })) };
  base.cliente.rpc = rpc;
  return { ...base, upload, rpc };
}

describe('A-04 — motivos e canceladas na fonte `tarefas`', () => {
  it('quadro com lista própria devolve só ela; sem lista própria, a padrão', async () => {
    const linhas = [
      { motivo: 'Valor', quadro_id: null }, { motivo: 'Prazo', quadro_id: null },
      { motivo: 'Fornecedor sem estoque', quadro_id: 'q1' },
    ];
    const { cliente, chamadas } = clienteCompleto({ tarefa_motivos_cancelamento: { data: linhas, error: null } });
    const fonte = criarFonteTarefas(cliente, { sistema: 'finance' });
    expect(await fonte.motivosCancelamento!('q1')).toEqual(['Fornecedor sem estoque']);
    expect(await fonte.motivosCancelamento!('q-sem-lista')).toEqual(['Valor', 'Prazo']);
    expect(chamadas).toContain('tarefa_motivos_cancelamento.or("quadro_id.is.null,quadro_id.eq.q1")');
    await fonte.motivosCancelamento!(null);
    expect(chamadas).toContain('tarefa_motivos_cancelamento.is("quadro_id",null)');
  });

  it('canceladas: só cancelled do sistema desde a data, com o motivo mapeado', async () => {
    const { cliente, chamadas } = clienteCompleto({
      tarefas: { data: [{ ...linhaBase, status: 'cancelled', motivo_cancelamento: 'Valor' }], error: null },
    });
    const r = await criarFonteTarefas(cliente, { sistema: 'finance' }).listarCanceladas!('2026-11-13T00:00:00Z');
    expect(r[0]).toMatchObject({ status: 'cancelled', motivo_cancelamento: 'Valor' });
    expect(chamadas).toContain('tarefas.eq("status","cancelled")');
    expect(chamadas).toContain('tarefas.gte("concluida_em","2026-11-13T00:00:00Z")');
  });

  it('patch leva motivo_cancelamento e resultado com o nome do banco', () => {
    expect(patchParaBanco({ status: 'cancelled', motivo_cancelamento: 'Prazo' })).toEqual({ status: 'cancelled', motivo_cancelamento: 'Prazo' });
    expect(patchParaBanco({ resultado: 'Pago' })).toEqual({ resultado: 'Pago' });
  });
});

describe('A-06 — painel na fonte `tarefas`', () => {
  it('anexar: SHA-256 do conteúdo, caminho <tarefa>/<hash>-<nome>, Storage e depois o registro', async () => {
    const { cliente, chamadas, upload } = clienteCompleto({ tarefa_anexos: { data: null, error: null } });
    const painel = criarPainelTarefas(cliente);
    const arquivo = new File(['abc'], 'nota fiscal/marco.pdf', { type: 'application/pdf' });
    await painel.anexar('t1', 'ana', arquivo);
    const hash = await sha256Hex(new TextEncoder().encode('abc').buffer as ArrayBuffer);
    expect(hash).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(upload).toHaveBeenCalledWith(`t1/${hash}-nota fiscal-marco.pdf`, arquivo, { upsert: false, contentType: 'application/pdf' });
    const insert = chamadas.find((c) => c.startsWith('tarefa_anexos.insert('))!;
    expect(insert).toContain(`"hash_sha256":"${hash}"`);
    expect(insert).toContain('"tamanho_bytes":3');
    expect(insert).toContain('"enviado_por_id":"ana"');
  });

  it('anexar acima de 25 MB nem chega ao Storage', async () => {
    const { cliente, upload } = clienteCompleto({});
    const grande = new File(['x'], 'g.zip');
    Object.defineProperty(grande, 'size', { value: 25 * 1024 * 1024 + 1 });
    await expect(criarPainelTarefas(cliente).anexar('t1', 'ana', grande)).rejects.toMatchObject({ hint: 'grande_demais' });
    expect(upload).not.toHaveBeenCalled();
  });

  it('cronômetro vai pelo RPC tarefas_cronometro; o erro do banco sobe com o hint', async () => {
    const { cliente, rpc } = clienteCompleto({});
    await criarPainelTarefas(cliente).cronometro('t1', 'lancar', 15);
    expect(rpc).toHaveBeenCalledWith('tarefas_cronometro', { p_tarefa_id: 't1', p_acao: 'lancar', p_minutos: 15 });
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'x', hint: 'tarefa_fechada' } });
    await expect(criarPainelTarefas(cliente).cronometro('t1', 'iniciar')).rejects.toMatchObject({ hint: 'tarefa_fechada' });
  });

  it('nome no Storage sem barra e com teto de tamanho', () => {
    expect(nomeNoStorage('a/b\\c  d.pdf')).toBe('a-b-c d.pdf');
    expect(nomeNoStorage('   ')).toBe('arquivo');
    expect(nomeNoStorage('x'.repeat(300))).toHaveLength(120);
  });

  it('colegas do hospedeiro viram listarColegas (para a @menção)', async () => {
    const { cliente } = clienteCompleto({});
    const colegas = vi.fn(async () => [{ id: 'c', nome: 'Carla' }]);
    expect(criarPainelTarefas(cliente).listarColegas).toBeUndefined();
    expect(await criarFonteTarefas(cliente, { sistema: 'finance', colegas }).painel!.listarColegas!()).toEqual([{ id: 'c', nome: 'Carla' }]);
  });
});
