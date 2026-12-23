/**
 * RG-01 — o adaptador de `regras_tarefa`.
 *
 * O que estes testes travam, e por quê:
 *
 * 1. Gravar NUNCA passa por `.from(...)`. A tabela não tem policy de escrita para
 *    `authenticated`; se alguém trocar a RPC por um insert direto o teste quebra
 *    antes de o insert ser recusado silenciosamente em produção.
 * 2. Erro de negócio volta como `{ok:false, error}` — não lança. A tela precisa
 *    distinguir "sem permissão" de "caiu a rede".
 * 3. `podeConfigurar` devolve `false` quando a pergunta falha, para a tela
 *    esconder o botão por padrão em vez de deixar o usuário tentar e tomar erro.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  criarFonteDeRegras,
  mensagemDoMotivo,
  MOTIVOS_REGRA,
  OPERADORES_CONDICAO,
  TIPOS_RESPONSAVEL,
  type RascunhoRegra,
} from '../supabaseRegrasTarefa';
import type { ClienteSupabase } from '../supabaseConversationTasks';

const rascunho: RascunhoRegra = {
  sistema: 'fin',
  nome: 'Pagar fornecedor',
  evento: 'pagamento.solicitado',
  tipo: 'pagar_fornecedor',
  titulo_modelo: 'Pagar {fornecedor}',
  time_id: 'fin',
};

/** Builder encadeável que registra os filtros pedidos. */
function builderFake(resposta: { data?: unknown; error?: unknown }) {
  const chamadas: Array<[string, unknown[]]> = [];
  const builder: Record<string, unknown> = {};
  for (const metodo of ['select', 'eq', 'order']) {
    builder[metodo] = (...args: unknown[]) => {
      chamadas.push([metodo, args]);
      return builder;
    };
  }
  // `order` é o último elo da cadeia de leitura: ali a promessa resolve.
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
  const rpc = vi.fn(opcoes.rpc ?? (async () => ({ data: { ok: true, id: 'r1' } })));
  const cliente = {
    from,
    channel: vi.fn(),
    removeChannel: vi.fn(),
    ...(opcoes.semRpc ? {} : { rpc }),
  } as unknown as ClienteSupabase;
  return { cliente, from, rpc, chamadasDoBuilder: chamadas };
}

describe('listar', () => {
  it('lê por select e ordena ativas primeiro, depois por nome', async () => {
    const { cliente, from, chamadasDoBuilder } = clienteFake({ linhas: [{ id: 'r1', nome: 'A' }] });
    const regras = await criarFonteDeRegras(cliente).listar();

    expect(from).toHaveBeenCalledWith('regras_tarefa');
    expect(regras).toEqual([{ id: 'r1', nome: 'A' }]);
    const ordens = chamadasDoBuilder.filter(([m]) => m === 'order');
    expect(ordens[0][1]).toEqual(['ativa', { ascending: false }]);
    expect(ordens[1][1]).toEqual(['nome']);
  });

  it('filtra por time e por ativas quando pedido', async () => {
    const { cliente, chamadasDoBuilder } = clienteFake({ linhas: [] });
    await criarFonteDeRegras(cliente).listar({ timeId: 'fin', somenteAtivas: true });

    const filtros = chamadasDoBuilder.filter(([m]) => m === 'eq').map(([, args]) => args);
    expect(filtros).toContainEqual(['time_id', 'fin']);
    expect(filtros).toContainEqual(['ativa', true]);
  });

  it('propaga erro de leitura, que é falha de transporte e não regra de negócio', async () => {
    const { cliente } = clienteFake({ erroLeitura: new Error('rede caiu') });
    await expect(criarFonteDeRegras(cliente).listar()).rejects.toThrow('rede caiu');
  });
});

describe('salvar', () => {
  it('grava pela RPC e nunca por insert direto na tabela', async () => {
    const { cliente, from, rpc } = clienteFake({});
    const r = await criarFonteDeRegras(cliente).salvar(rascunho);

    expect(rpc).toHaveBeenCalledWith('tarefas_regra_salvar', { p_regra: rascunho });
    expect(from).not.toHaveBeenCalled();
    expect(r).toEqual({ ok: true, id: 'r1' });
  });

  it('devolve o motivo do banco sem lançar, para a tela traduzir', async () => {
    const { cliente } = clienteFake({
      rpc: async () => ({ data: { ok: false, error: 'sem_permissao' } }),
    });
    const r = await criarFonteDeRegras(cliente).salvar(rascunho);

    expect(r.ok).toBe(false);
    expect(r.error).toBe('sem_permissao');
    expect(mensagemDoMotivo(r.error)).toBe(MOTIVOS_REGRA.sem_permissao);
  });

  it('transforma erro de transporte em {ok:false} em vez de estourar na tela', async () => {
    const { cliente } = clienteFake({
      rpc: async () => ({ error: { message: 'timeout' } }),
    });
    const r = await criarFonteDeRegras(cliente).salvar(rascunho);
    expect(r).toEqual({ ok: false, error: 'timeout' });
  });

  it('aceita jsonb devolvido como texto, se o hospedeiro serializar assim', async () => {
    const { cliente } = clienteFake({ rpc: async () => ({ data: '{"ok":true,"id":"r9"}' }) });
    expect(await criarFonteDeRegras(cliente).salvar(rascunho)).toEqual({ ok: true, id: 'r9' });
  });

  it('avisa claramente quando o hospedeiro não expõe rpc', async () => {
    const { cliente } = clienteFake({ semRpc: true });
    await expect(criarFonteDeRegras(cliente).salvar(rascunho)).rejects.toThrow(/precisa expor `rpc`/);
  });
});

describe('remover', () => {
  it('desliga por padrão, sem apagar', async () => {
    const { cliente, rpc } = clienteFake({ rpc: async () => ({ data: { ok: true, desligada: true } }) });
    const r = await criarFonteDeRegras(cliente).remover('r1');

    expect(rpc).toHaveBeenCalledWith('tarefas_regra_remover', { p_id: 'r1', p_apagar: false });
    expect(r.desligada).toBe(true);
  });

  it('só apaga quando pedido explicitamente', async () => {
    const { cliente, rpc } = clienteFake({ rpc: async () => ({ data: { ok: true, apagada: true } }) });
    await criarFonteDeRegras(cliente).remover('r1', true);
    expect(rpc).toHaveBeenCalledWith('tarefas_regra_remover', { p_id: 'r1', p_apagar: true });
  });

  it('devolve quantas tarefas impediram o apagar', async () => {
    const { cliente } = clienteFake({
      rpc: async () => ({ data: { ok: false, error: 'regra_com_tarefas', tarefas: 7 } }),
    });
    const r = await criarFonteDeRegras(cliente).remover('r1', true);

    expect(r.tarefas).toBe(7);
    expect(mensagemDoMotivo(r.error)).toBe(MOTIVOS_REGRA.regra_com_tarefas);
  });
});

describe('podeConfigurar', () => {
  it('repassa o true do banco', async () => {
    const { cliente, rpc } = clienteFake({ rpc: async () => ({ data: true }) });
    expect(await criarFonteDeRegras(cliente).podeConfigurar('fin')).toBe(true);
    expect(rpc).toHaveBeenCalledWith('tarefas_pode_configurar', { p_time_id: 'fin' });
  });

  it('nega quando a pergunta falha, para a tela não oferecer o que vai ser recusado', async () => {
    const { cliente } = clienteFake({ rpc: async () => ({ error: { message: 'off' } }) });
    expect(await criarFonteDeRegras(cliente).podeConfigurar('fin')).toBe(false);
  });

  it('nega quando o retorno não é booleano verdadeiro', async () => {
    const { cliente } = clienteFake({ rpc: async () => ({ data: null }) });
    expect(await criarFonteDeRegras(cliente).podeConfigurar('fin')).toBe(false);
  });
});

describe('contratos espelhados do banco', () => {
  it('lista os mesmos 14 operadores que tarefas_condicao_valida aceita', () => {
    // Fonte: sql/promo_tarefas_modelo.sql, tarefas_condicao_valida.
    expect([...OPERADORES_CONDICAO]).toEqual([
      'eq', 'neq', 'in', 'existe', 'gt', 'gte', 'lt', 'lte',
      'contem', 'comeca_com', 'vazio', 'antes_de', 'depois_de', 'entre',
    ]);
  });

  it('lista os mesmos 7 tipos de responsável que tarefas_responsavel_valido aceita', () => {
    expect([...TIPOS_RESPONSAVEL]).toEqual([
      'fila', 'fixo', 'campo', 'papel', 'chefe_imediato', 'rodizio', 'carteira',
    ]);
  });

  it('tem mensagem para todo motivo que as RPCs devolvem', () => {
    // Se uma RPC ganhar motivo novo sem entrar aqui, a tela mostraria a chave crua.
    for (const motivo of Object.keys(MOTIVOS_REGRA)) {
      expect(mensagemDoMotivo(motivo)).not.toBe(motivo);
    }
  });

  it('cai na própria chave, sem quebrar, diante de motivo desconhecido', () => {
    expect(mensagemDoMotivo('motivo_que_ainda_nao_existe')).toBe('motivo_que_ainda_nao_existe');
    expect(mensagemDoMotivo(undefined)).toMatch(/não foi possível/i);
  });
});
