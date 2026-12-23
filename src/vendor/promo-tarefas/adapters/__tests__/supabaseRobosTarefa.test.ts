/**
 * RG-02 — o adaptador de `tarefa_robos` e do histórico de execução.
 *
 * O que estes testes travam, e por quê:
 *
 * 1. Gravar NUNCA passa por `.from(...)`. `tarefa_robos` só tem GRANT de
 *    `select` para `authenticated` (o comentário da seção 8 do modelo diz que
 *    quem grava é o servidor); um insert direto seria recusado em produção
 *    depois de a tela já ter dito "salvo".
 * 2. Não existe `remover`. O motor conta com o histórico de versões e de
 *    execuções; apagar robô deixaria execução órfã. Desligar é a única saída.
 * 3. `modelosAviso` só traz modelo ativo E aprovado — a RPC recusa o resto com
 *    `modelo_nao_aprovado`, então oferecer na lista seria oferecer erro.
 * 4. Erro de negócio volta como `{ok:false, error}` sem lançar; erro de leitura
 *    propaga, porque é transporte e não regra.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  ACOES_ROBO,
  CAMPOS_MONITORAVEIS,
  COMPLEMENTO_DO_RESPONSAVEL,
  criarFonteDeRobos,
  GATILHOS_COM_COLUNA,
  GATILHOS_ROBO,
  MAX_ACOES,
  mensagemDoMotivoRobo,
  MOTIVOS_ROBO,
  TIPOS_RESPONSAVEL_ROBO,
  type RascunhoRobo,
} from '../supabaseRobosTarefa';
import type { ClienteSupabase } from '../supabaseConversationTasks';

const rascunho: RascunhoRobo = {
  sistema: 'fin',
  quadro_id: 'q1',
  nome: 'Avisar ao entrar em Conferência',
  gatilho: 'entrar_coluna',
  coluna_id: 'c1',
  acoes: [{ acao: 'avisar', modelo_id: 'm1', para: 'responsavel' }],
};

/** Builder encadeável que registra os filtros pedidos. */
function builderFake(resposta: { data?: unknown; error?: unknown }) {
  const chamadas: Array<[string, unknown[]]> = [];
  const builder: Record<string, unknown> = {};
  for (const metodo of ['select', 'eq', 'not', 'order', 'limit']) {
    builder[metodo] = (...args: unknown[]) => {
      chamadas.push([metodo, args]);
      return builder;
    };
  }
  builder.then = (resolve: (v: unknown) => unknown) => resolve(resposta);
  return { builder, chamadas };
}

function clienteFake(opcoes: {
  linhas?: unknown[];
  erroLeitura?: unknown;
  rpc?: (funcao: string, args?: Record<string, unknown>) => Promise<{ data?: unknown; error?: unknown }>;
  semRpc?: boolean;
}) {
  const { builder, chamadas } = builderFake({ data: opcoes.linhas ?? [], error: opcoes.erroLeitura });
  const from = vi.fn(() => builder);
  const rpc = vi.fn(opcoes.rpc ?? (async () => ({ data: { ok: true, id: 'b1' } })));
  const cliente = {
    from,
    channel: vi.fn(),
    removeChannel: vi.fn(),
    ...(opcoes.semRpc ? {} : { rpc }),
  } as unknown as ClienteSupabase;
  return { cliente, from, rpc, chamadasDoBuilder: chamadas };
}

describe('listar', () => {
  it('lê da tabela e ordena ligados primeiro, depois por nome', async () => {
    const { cliente, from, chamadasDoBuilder } = clienteFake({ linhas: [{ id: 'b1', nome: 'A' }] });
    const robos = await criarFonteDeRobos(cliente).listar();

    expect(from).toHaveBeenCalledWith('tarefa_robos');
    expect(robos).toEqual([{ id: 'b1', nome: 'A' }]);
    const ordens = chamadasDoBuilder.filter(([m]) => m === 'order');
    expect(ordens[0][1]).toEqual(['ativo', { ascending: false }]);
    expect(ordens[1][1]).toEqual(['nome']);
  });

  it('filtra por quadro e por ligados quando pedido', async () => {
    const { cliente, chamadasDoBuilder } = clienteFake({ linhas: [] });
    await criarFonteDeRobos(cliente).listar({ quadroId: 'q1', somenteAtivos: true });

    const filtros = chamadasDoBuilder.filter(([m]) => m === 'eq').map(([, args]) => args);
    expect(filtros).toContainEqual(['quadro_id', 'q1']);
    expect(filtros).toContainEqual(['ativo', true]);
  });

  it('propaga erro de leitura, que é falha de transporte e não regra de negócio', async () => {
    const { cliente } = clienteFake({ erroLeitura: new Error('rede caiu') });
    await expect(criarFonteDeRobos(cliente).listar()).rejects.toThrow('rede caiu');
  });
});

describe('salvar', () => {
  it('grava pela RPC e nunca por insert direto na tabela', async () => {
    const { cliente, from, rpc } = clienteFake({});
    const r = await criarFonteDeRobos(cliente).salvar(rascunho);

    expect(rpc).toHaveBeenCalledWith('tarefas_robo_salvar', { p_robo: rascunho });
    expect(from).not.toHaveBeenCalled();
    expect(r).toEqual({ ok: true, id: 'b1' });
  });

  it('devolve o motivo do banco sem lançar, para a tela traduzir', async () => {
    const { cliente } = clienteFake({
      rpc: async () => ({ data: { ok: false, error: 'modelo_nao_aprovado' } }),
    });
    const r = await criarFonteDeRobos(cliente).salvar(rascunho);

    expect(r.ok).toBe(false);
    expect(mensagemDoMotivoRobo(r.error)).toBe(MOTIVOS_ROBO.modelo_nao_aprovado);
  });

  it('devolve qual ação foi recusada, para a tela apontar a linha certa', async () => {
    const { cliente } = clienteFake({
      rpc: async () => ({ data: { ok: false, error: 'acao_invalida', acao: 'comentar' } }),
    });
    const r = await criarFonteDeRobos(cliente).salvar(rascunho);
    expect(r.acao).toBe('comentar');
  });

  it('transforma erro de transporte em {ok:false} em vez de estourar na tela', async () => {
    const { cliente } = clienteFake({ rpc: async () => ({ error: { message: 'timeout' } }) });
    expect(await criarFonteDeRobos(cliente).salvar(rascunho)).toEqual({ ok: false, error: 'timeout' });
  });

  it('aceita jsonb devolvido como texto, se o hospedeiro serializar assim', async () => {
    const { cliente } = clienteFake({ rpc: async () => ({ data: '{"ok":true,"id":"b9"}' }) });
    expect(await criarFonteDeRobos(cliente).salvar(rascunho)).toEqual({ ok: true, id: 'b9' });
  });

  it('avisa claramente quando o hospedeiro não expõe rpc', async () => {
    const { cliente } = clienteFake({ semRpc: true });
    await expect(criarFonteDeRobos(cliente).salvar(rascunho)).rejects.toThrow(/precisa expor `rpc`/);
  });
});

describe('ligar', () => {
  it('desliga pela RPC e devolve o estado que ficou', async () => {
    const { cliente, rpc } = clienteFake({ rpc: async () => ({ data: { ok: true, ativo: false } }) });
    const r = await criarFonteDeRobos(cliente).ligar('b1', false);

    expect(rpc).toHaveBeenCalledWith('tarefas_robo_ligar', { p_id: 'b1', p_ativo: false });
    expect(r.ativo).toBe(false);
  });

  it('não oferece apagar: o histórico de execução depende do robô existir', () => {
    expect('remover' in criarFonteDeRobos(clienteFake({}).cliente)).toBe(false);
  });
});

describe('histórico', () => {
  it('lê execuções do robô, mais recentes primeiro e com limite', async () => {
    const { cliente, from, chamadasDoBuilder } = clienteFake({ linhas: [{ id: 'e1' }] });
    await criarFonteDeRobos(cliente).execucoes('b1');

    expect(from).toHaveBeenCalledWith('tarefa_robo_execucoes');
    expect(chamadasDoBuilder).toContainEqual(['eq', ['robo_id', 'b1']]);
    expect(chamadasDoBuilder).toContainEqual(['order', ['criado_em', { ascending: false }]]);
    expect(chamadasDoBuilder).toContainEqual(['limit', [20]]);
  });

  it('lê passos na ordem em que rodaram, por tentativa', async () => {
    const { cliente, from, chamadasDoBuilder } = clienteFake({ linhas: [] });
    await criarFonteDeRobos(cliente).passos('e1');

    expect(from).toHaveBeenCalledWith('tarefa_robo_passos');
    expect(chamadasDoBuilder).toContainEqual(['eq', ['execucao_id', 'e1']]);
    const ordens = chamadasDoBuilder.filter(([m]) => m === 'order').map(([, a]) => a);
    expect(ordens).toEqual([['tentativa'], ['ordem']]);
  });
});

describe('modelos de aviso', () => {
  it('só oferece modelo ativo e aprovado, que é o que a RPC aceita', async () => {
    const { cliente, from, chamadasDoBuilder } = clienteFake({ linhas: [{ id: 'm1' }] });
    await criarFonteDeRobos(cliente).modelosAviso();

    expect(from).toHaveBeenCalledWith('tarefa_modelos_aviso');
    expect(chamadasDoBuilder).toContainEqual(['eq', ['ativo', true]]);
    expect(chamadasDoBuilder).toContainEqual(['not', ['aprovado_em', 'is', null]]);
  });
});

describe('podeConfigurar', () => {
  it('pergunta ao banco pelo time do quadro', async () => {
    const { cliente, rpc } = clienteFake({ rpc: async () => ({ data: true }) });
    expect(await criarFonteDeRobos(cliente).podeConfigurar('fin')).toBe(true);
    expect(rpc).toHaveBeenCalledWith('tarefas_pode_configurar', { p_time_id: 'fin' });
  });

  it('nega quando a pergunta falha, para a tela não oferecer o que vai ser recusado', async () => {
    const { cliente } = clienteFake({ rpc: async () => ({ error: { message: 'off' } }) });
    expect(await criarFonteDeRobos(cliente).podeConfigurar('fin')).toBe(false);
  });
});

describe('contratos espelhados do banco', () => {
  it('lista os mesmos 7 gatilhos do check tarefa_robos_gatilho', () => {
    expect([...GATILHOS_ROBO]).toEqual([
      'entrar_coluna', 'sair_coluna', 'criada', 'comentario',
      'campo_mudou', 'prazo_vencido', 'evento',
    ]);
  });

  it('exige coluna só nos dois gatilhos que o banco exige', () => {
    expect([...GATILHOS_COM_COLUNA]).toEqual(['entrar_coluna', 'sair_coluna']);
  });

  it('lista os mesmos 10 campos monitoráveis do check do banco', () => {
    expect([...CAMPOS_MONITORAVEIS]).toEqual([
      'status', 'prioridade', 'responsavel_id', 'prazo', 'etiquetas',
      'titulo', 'descricao', 'coluna_id', 'motivo_espera', 'resultado',
    ]);
  });

  it('lista as mesmas 6 ações de tarefas_robo_acao_valida', () => {
    expect([...ACOES_ROBO]).toEqual([
      'mover', 'avisar', 'atribuir', 'comentar', 'cancelar', 'criar_tarefa',
    ]);
  });

  it('respeita o teto de 10 ações do check de acoes', () => {
    expect(MAX_ACOES).toBe(10);
  });

  it('usa os mesmos 7 tipos de responsável das regras, com os complementos certos', () => {
    expect([...TIPOS_RESPONSAVEL_ROBO]).toEqual([
      'fila', 'fixo', 'campo', 'papel', 'chefe_imediato', 'rodizio', 'carteira',
    ]);
    expect(COMPLEMENTO_DO_RESPONSAVEL).toEqual({
      fixo: 'colaborador_id', campo: 'campo', papel: 'papel',
    });
  });

  it('tem mensagem para todo motivo que as RPCs devolvem', () => {
    for (const motivo of Object.keys(MOTIVOS_ROBO)) {
      expect(mensagemDoMotivoRobo(motivo)).not.toBe(motivo);
    }
  });

  it('cai na própria chave, sem quebrar, diante de motivo desconhecido', () => {
    expect(mensagemDoMotivoRobo('motivo_que_ainda_nao_existe')).toBe('motivo_que_ainda_nao_existe');
    expect(mensagemDoMotivoRobo(undefined)).toMatch(/não foi possível/i);
  });
});
