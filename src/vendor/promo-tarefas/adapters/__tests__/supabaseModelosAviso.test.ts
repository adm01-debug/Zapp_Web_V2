/**
 * RG-04 — o adaptador de `tarefa_modelos_aviso`.
 *
 * O que estes testes travam, e por quê:
 *
 * 1. Gravar NUNCA passa por `.from(...)`: a tabela só tem GRANT de `select`
 *    para `authenticated`, e o comentário do modelo diz que quem aprova é
 *    decisão do dono. Um insert direto seria recusado em produção depois de a
 *    tela dizer "salvo".
 * 2. `listar` traz TUDO, inclusive o que espera aprovação: é lista de gestão,
 *    ao contrário de `robos.modelosAviso()`, que é lista de escolha e só traz
 *    ativo e aprovado.
 * 3. Aprovar e configurar são DUAS perguntas diferentes ao banco; as duas negam
 *    quando a pergunta falha, para a tela não oferecer o que será recusado.
 * 4. `aprovacao_caiu` chega inteiro à tela: é o aviso de que mexer no texto
 *    parou os robôs que usavam o modelo.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  CANAIS_AVISO,
  criarFonteDeAvisos,
  MAX_TEXTO_AVISO,
  mensagemDoMotivoAviso,
  MOTIVOS_AVISO,
  type RascunhoModeloAviso,
} from '../supabaseModelosAviso';
import type { ClienteSupabase } from '../supabaseConversationTasks';

const rascunho: RascunhoModeloAviso = {
  sistema: 'fin',
  nome: 'Cobrança de tarefa parada',
  canal: 'whatsapp',
  texto: 'A tarefa {titulo} está parada.',
};

function builderFake(resposta: { data?: unknown; error?: unknown }) {
  const chamadas: Array<[string, unknown[]]> = [];
  const builder: Record<string, unknown> = {};
  for (const metodo of ['select', 'eq', 'order']) {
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
  const rpc = vi.fn(opcoes.rpc ?? (async () => ({ data: { ok: true, id: 'm1' } })));
  const cliente = {
    from,
    channel: vi.fn(),
    removeChannel: vi.fn(),
    ...(opcoes.semRpc ? {} : { rpc }),
  } as unknown as ClienteSupabase;
  return { cliente, from, rpc, chamadasDoBuilder: chamadas };
}

describe('listar', () => {
  it('traz tudo, sem filtrar por aprovado: é lista de gestão', async () => {
    const { cliente, from, chamadasDoBuilder } = clienteFake({ linhas: [{ id: 'm1' }] });
    await criarFonteDeAvisos(cliente).listar();

    expect(from).toHaveBeenCalledWith('tarefa_modelos_aviso');
    const filtros = chamadasDoBuilder.filter(([m]) => m === 'eq').map(([, a]) => a);
    expect(filtros.some((a) => a[0] === 'ativo' || a[0] === 'aprovado_em')).toBe(false);
  });

  it('põe quem espera aprovação na frente, que é o que trava o robô', async () => {
    const { cliente, chamadasDoBuilder } = clienteFake({ linhas: [] });
    await criarFonteDeAvisos(cliente).listar();

    const ordens = chamadasDoBuilder.filter(([m]) => m === 'order').map(([, a]) => a);
    expect(ordens[0]).toEqual(['aprovado_em', { ascending: true }]);
    expect(ordens[1]).toEqual(['nome']);
  });

  it('filtra por sistema quando pedido', async () => {
    const { cliente, chamadasDoBuilder } = clienteFake({ linhas: [] });
    await criarFonteDeAvisos(cliente).listar({ sistema: 'fin' });
    expect(chamadasDoBuilder).toContainEqual(['eq', ['sistema', 'fin']]);
  });

  it('propaga erro de leitura, que é transporte e não regra de negócio', async () => {
    const { cliente } = clienteFake({ erroLeitura: new Error('rede caiu') });
    await expect(criarFonteDeAvisos(cliente).listar()).rejects.toThrow('rede caiu');
  });
});

describe('salvar', () => {
  it('grava pela RPC e nunca por insert direto na tabela', async () => {
    const { cliente, from, rpc } = clienteFake({});
    const r = await criarFonteDeAvisos(cliente).salvar(rascunho);

    expect(rpc).toHaveBeenCalledWith('tarefas_modelo_aviso_salvar', { p_modelo: rascunho });
    expect(from).not.toHaveBeenCalled();
    expect(r).toEqual({ ok: true, id: 'm1' });
  });

  it('entrega o aviso de que a aprovação caiu', async () => {
    const { cliente } = clienteFake({
      rpc: async () => ({ data: { ok: true, id: 'm1', aprovacao_caiu: true, aprovado: false } }),
    });
    const r = await criarFonteDeAvisos(cliente).salvar({ ...rascunho, id: 'm1' });
    expect(r.aprovacao_caiu).toBe(true);
    expect(r.aprovado).toBe(false);
  });

  it('devolve o motivo do banco sem lançar, para a tela traduzir', async () => {
    const { cliente } = clienteFake({ rpc: async () => ({ data: { ok: false, error: 'texto_longo_demais' } }) });
    const r = await criarFonteDeAvisos(cliente).salvar(rascunho);
    expect(mensagemDoMotivoAviso(r.error)).toBe(MOTIVOS_AVISO.texto_longo_demais);
  });

  it('transforma erro de transporte em {ok:false} em vez de estourar na tela', async () => {
    const { cliente } = clienteFake({ rpc: async () => ({ error: { message: 'timeout' } }) });
    expect(await criarFonteDeAvisos(cliente).salvar(rascunho)).toEqual({ ok: false, error: 'timeout' });
  });

  it('avisa claramente quando o hospedeiro não expõe rpc', async () => {
    const { cliente } = clienteFake({ semRpc: true });
    await expect(criarFonteDeAvisos(cliente).salvar(rascunho)).rejects.toThrow(/precisa expor `rpc`/);
  });
});

describe('aprovar e ligar', () => {
  it('aprova pela RPC própria, separada de salvar', async () => {
    const { cliente, rpc } = clienteFake({ rpc: async () => ({ data: { ok: true, aprovado: true } }) });
    const r = await criarFonteDeAvisos(cliente).aprovar('m1', true);

    expect(rpc).toHaveBeenCalledWith('tarefas_modelo_aviso_aprovar', { p_id: 'm1', p_aprovar: true });
    expect(r.aprovado).toBe(true);
  });

  it('traduz a recusa de quem não aprova sem dizer que foi falta de acesso à tela', async () => {
    const { cliente } = clienteFake({ rpc: async () => ({ data: { ok: false, error: 'sem_permissao_aprovar' } }) });
    const r = await criarFonteDeAvisos(cliente).aprovar('m1', true);
    expect(mensagemDoMotivoAviso(r.error)).toBe(MOTIVOS_AVISO.sem_permissao_aprovar);
  });

  it('liga e desliga sem tocar no texto', async () => {
    const { cliente, rpc } = clienteFake({ rpc: async () => ({ data: { ok: true, ativo: false } }) });
    const r = await criarFonteDeAvisos(cliente).ligar('m1', false);

    expect(rpc).toHaveBeenCalledWith('tarefas_modelo_aviso_ligar', { p_id: 'm1', p_ativo: false });
    expect(r.ativo).toBe(false);
  });

  it('não oferece apagar: modelo aprovado é histórico de robô que já avisou', () => {
    expect('remover' in criarFonteDeAvisos(clienteFake({}).cliente)).toBe(false);
  });
});

describe('permissões', () => {
  it('pergunta por configurar e por aprovar em funções diferentes', async () => {
    const { cliente, rpc } = clienteFake({ rpc: async () => ({ data: true }) });
    const fonte = criarFonteDeAvisos(cliente);

    expect(await fonte.podeConfigurar()).toBe(true);
    expect(await fonte.podeAprovar()).toBe(true);
    expect(rpc).toHaveBeenCalledWith('tarefas_pode_configurar_algum', {});
    expect(rpc).toHaveBeenCalledWith('tarefas_pode_aprovar_aviso', {});
  });

  it('nega as duas quando a pergunta falha', async () => {
    const { cliente } = clienteFake({ rpc: async () => ({ error: { message: 'off' } }) });
    const fonte = criarFonteDeAvisos(cliente);
    expect(await fonte.podeConfigurar()).toBe(false);
    expect(await fonte.podeAprovar()).toBe(false);
  });

  it('nega quando o retorno não é booleano verdadeiro', async () => {
    const { cliente } = clienteFake({ rpc: async () => ({ data: null }) });
    expect(await criarFonteDeAvisos(cliente).podeAprovar()).toBe(false);
  });
});

describe('contratos espelhados do banco', () => {
  it('lista os mesmos 3 canais do check da tabela', () => {
    expect([...CANAIS_AVISO]).toEqual(['interno', 'whatsapp', 'email']);
  });

  it('respeita o teto de 2000 caracteres do check do texto', () => {
    expect(MAX_TEXTO_AVISO).toBe(2000);
  });

  it('tem mensagem para todo motivo que as RPCs devolvem', () => {
    for (const motivo of Object.keys(MOTIVOS_AVISO)) {
      expect(mensagemDoMotivoAviso(motivo)).not.toBe(motivo);
    }
  });

  it('cai na própria chave, sem quebrar, diante de motivo desconhecido', () => {
    expect(mensagemDoMotivoAviso('motivo_novo')).toBe('motivo_novo');
    expect(mensagemDoMotivoAviso(undefined)).toMatch(/não foi possível/i);
  });
});
