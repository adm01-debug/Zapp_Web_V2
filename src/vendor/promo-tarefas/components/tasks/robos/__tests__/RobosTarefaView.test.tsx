/**
 * RG-02 — a tela de robôs, pelo componente real.
 *
 * O que estes testes travam:
 *
 * 1. O VAZIO diz a consequência. `tarefa_robos` tem 0 linhas em produção: sem
 *    robô, mover/avisar/cobrar continuam sendo trabalho de alguém. Uma lista
 *    vazia muda seria pior que não ter tela.
 * 2. Quem não configura o time não vê botão de escrita — a decisão é do banco
 *    (`tarefas_pode_configurar`) —, mas continua podendo LER o histórico, que é
 *    o que as policies de SELECT já permitem.
 * 3. Robô não se apaga: a tela oferece desligar, nunca apagar.
 * 4. O formulário antecipa as recusas da RPC (ação sem texto, aviso sem modelo
 *    aprovado) em vez de deixar o usuário tomar erro do banco.
 * 5. Ao ALTERAR, a condição feita por SQL sai intacta — achatar mudaria o robô
 *    em silêncio — e o `id` vai junto, senão alterar viraria criar.
 * 6. Sem quadro escolhido a tela não oferece criar: a policy de leitura exige
 *    `quadro_id is not null`, então robô sem quadro nasceria invisível.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { registrarAdaptadorTarefas } from '../../../../adapter';
import { RobosTarefaView, resumoDoRobo, ROTULO_STATUS } from '../RobosTarefaView';
import type { FonteDeAvisos } from '../../../../adapters/supabaseModelosAviso';
import type {
  FonteDeRobos,
  LinhaExecucao,
  LinhaPasso,
  LinhaRobo,
  ModeloAviso,
} from '../../../../adapters/supabaseRobosTarefa';

const roboBase: LinhaRobo = {
  id: 'b1',
  sistema: 'fin',
  quadro_id: 'q1',
  nome: 'Avisar ao entrar em Conferência',
  gatilho: 'entrar_coluna',
  coluna_id: 'c1',
  campo: null,
  evento: null,
  regra_id: null,
  chave_negocio: null,
  condicao: [],
  acoes: [{ acao: 'avisar', modelo_id: 'm1', para: 'responsavel' }],
  ativo: true,
  versao: 3,
  criado_em: '2026-12-20T00:00:00Z',
  atualizado_em: '2026-12-20T00:00:00Z',
};

const modeloAprovado: ModeloAviso = {
  id: 'm1',
  sistema: 'fin',
  nome: 'Chegou na conferência',
  canal: 'interno',
  texto: 'A tarefa {titulo} chegou.',
  ativo: true,
  aprovado_em: '2026-12-01T00:00:00Z',
};

function montar(opcoes: {
  linhas?: LinhaRobo[];
  pode?: boolean;
  quadroId?: string | null;
  modelos?: ModeloAviso[];
  execucoes?: LinhaExecucao[];
  passos?: LinhaPasso[];
  salvar?: FonteDeRobos['salvar'];
  ligar?: FonteDeRobos['ligar'];
  erroLeitura?: boolean;
  erroHistorico?: boolean;
  /** Registra também a capacidade RG-04, para o botão de modelos aparecer. */
  comAvisos?: boolean;
}) {
  const salvar = vi.fn(opcoes.salvar ?? (async () => ({ ok: true, id: 'b1' })));
  const ligar = vi.fn(opcoes.ligar ?? (async () => ({ ok: true, ativo: false })));
  const fonte: FonteDeRobos = {
    listar: async () => {
      if (opcoes.erroLeitura) throw new Error('rede');
      return opcoes.linhas ?? [];
    },
    salvar,
    ligar,
    execucoes: async () => {
      if (opcoes.erroHistorico) throw new Error('rede');
      return opcoes.execucoes ?? [];
    },
    passos: async () => opcoes.passos ?? [],
    modelosAviso: async () => opcoes.modelos ?? [modeloAprovado],
    podeConfigurar: async () => opcoes.pode ?? true,
  };
  const avisos: FonteDeAvisos = {
    listar: async () => [],
    salvar: vi.fn(async () => ({ ok: true, id: 'm1' })),
    aprovar: vi.fn(async () => ({ ok: true, aprovado: true })),
    ligar: vi.fn(async () => ({ ok: true, ativo: false })),
    podeConfigurar: async () => true,
    podeAprovar: async () => false,
  };
  registrarAdaptadorTarefas({
    fonte: {} as never,
    useUsuarioId: () => 'u1',
    robos: fonte,
    ...(opcoes.comAvisos ? { avisos } : {}),
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={qc}>
      <RobosTarefaView
        quadroId={opcoes.quadroId === undefined ? 'q1' : opcoes.quadroId}
        timeId="fin"
        sistema="fin"
        colunas={[{ id: 'c1', nome: 'A fazer' }, { id: 'c2', nome: 'Conferência' }]}
        regras={[{ id: 'r1', nome: 'Pagar fornecedor' }]}
      />
    </QueryClientProvider>,
  );
  return { salvar, ligar };
}

beforeEach(() => {
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(() => cleanup());

describe('lista', () => {
  it('no vazio, diz que sem robô o trabalho continua sendo de alguém', async () => {
    montar({ linhas: [] });
    expect(await screen.findByText(/nenhum robô neste quadro/i)).toBeTruthy();
    expect(screen.getByText(/continuam\s+sendo trabalho de alguém/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /criar o primeiro robô/i })).toBeTruthy();
  });

  it('mostra o robô com resumo legível e a versão', async () => {
    montar({ linhas: [roboBase] });
    expect(await screen.findByText('Avisar ao entrar em Conferência')).toBeTruthy();
    expect(screen.getByText(/quando a tarefa entrar numa coluna · avisar/)).toBeTruthy();
    expect(screen.getByText('v3')).toBeTruthy();
  });

  it('marca o robô desligado', async () => {
    montar({ linhas: [{ ...roboBase, ativo: false }] });
    expect(await screen.findByText(/desligado/i)).toBeTruthy();
  });

  it('avisa quando a leitura falha, sem fingir quadro sem robô', async () => {
    montar({ erroLeitura: true });
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toMatch(/não foi possível carregar/i);
    expect(screen.queryByText(/nenhum robô neste quadro/i)).toBeNull();
  });

  it('sem quadro escolhido, não oferece criar e diz o que fazer', async () => {
    montar({ linhas: [], quadroId: null });
    expect(await screen.findByText(/escolha um quadro para ver e configurar/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /robô/i })).toBeNull();
  });
});

describe('permissão', () => {
  it('quem não configura não recebe botão de escrita, mas lê o histórico', async () => {
    montar({ linhas: [roboBase], pode: false });
    await screen.findByText('Avisar ao entrar em Conferência');
    expect(screen.queryByRole('button', { name: /novo robô/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /alterar/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /desligar/i })).toBeNull();
    expect(screen.getByRole('button', { name: /histórico/i })).toBeTruthy();
  });

  it('e no vazio explica de quem é a configuração', async () => {
    montar({ linhas: [], pode: false });
    expect(await screen.findByText(/quem configura os robôs deste quadro é o coordenador/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /criar o primeiro/i })).toBeNull();
  });
});

describe('ligar e desligar', () => {
  it('desliga em vez de apagar: não existe botão de apagar', async () => {
    const { ligar } = montar({ linhas: [roboBase] });
    const botao = await screen.findByRole('button', { name: /desligar/i });
    expect(screen.queryByRole('button', { name: /apagar|excluir/i })).toBeNull();

    fireEvent.click(botao);
    await waitFor(() => expect(ligar).toHaveBeenCalledWith('b1', false));
  });

  it('religa o robô desligado', async () => {
    const { ligar } = montar({ linhas: [{ ...roboBase, ativo: false }] });
    fireEvent.click(await screen.findByRole('button', { name: /^ligar$/i }));
    await waitFor(() => expect(ligar).toHaveBeenCalledWith('b1', true));
  });

  it('traduz a recusa do banco em vez de mostrar a chave crua', async () => {
    montar({ linhas: [roboBase], ligar: async () => ({ ok: false, error: 'sem_permissao' }) });
    fireEvent.click(await screen.findByRole('button', { name: /desligar/i }));
    await waitFor(() =>
      expect(screen.getByText(/você não configura os robôs deste quadro/i)).toBeTruthy(),
    );
  });
});

describe('histórico', () => {
  it('diz quando o robô nunca rodou, em vez de mostrar lista vazia', async () => {
    montar({ linhas: [roboBase], execucoes: [] });
    fireEvent.click(await screen.findByRole('button', { name: /histórico/i }));
    expect(await screen.findByTestId('robo-sem-execucao')).toBeTruthy();
  });

  it('mostra o status em português e abre os passos da execução', async () => {
    const execucao: LinhaExecucao = {
      id: 'e1',
      robo_id: 'b1',
      robo_versao: 3,
      tarefa_id: 't1',
      gatilho: 'entrar_coluna',
      profundidade: 0,
      status: 'morta',
      tentativas: 5,
      proxima_em: '2026-12-20T00:00:00Z',
      ultimo_erro: 'modelo sumiu',
      tarefa_alerta_id: 't9',
      criado_em: '2026-12-20T00:00:00Z',
      terminada_em: null,
    };
    const passo: LinhaPasso = {
      id: 1,
      execucao_id: 'e1',
      tentativa: 5,
      ordem: 0,
      acao: 'avisar',
      status: 'erro',
      detalhe: {},
      erro: 'modelo sumiu',
      criado_em: '2026-12-20T00:00:00Z',
    };
    montar({ linhas: [roboBase], execucoes: [execucao], passos: [passo] });

    fireEvent.click(await screen.findByRole('button', { name: /histórico/i }));
    // O rótulo tem parênteses, que em regex seriam grupo: compara o texto cru.
    const linha = await screen.findByRole('button', { name: /^parou/i });
    expect(linha.textContent).toContain(ROTULO_STATUS.morta);
    expect(linha.textContent).toMatch(/5 tentativas/);
    expect(linha.textContent).toMatch(/modelo sumiu/);

    fireEvent.click(linha);
    expect(await screen.findByText(/1\. avisar — erro: modelo sumiu/)).toBeTruthy();
  });

  it('avisa quando o histórico não pôde ser lido', async () => {
    montar({ linhas: [roboBase], erroHistorico: true });
    fireEvent.click(await screen.findByRole('button', { name: /histórico/i }));
    expect(await screen.findByText(/não foi possível ler o histórico/i)).toBeTruthy();
  });
});

describe('formulário', () => {
  async function abrirNovo(opcoes: Parameters<typeof montar>[0] = {}) {
    const r = montar({ linhas: [], ...opcoes });
    fireEvent.click(await screen.findByRole('button', { name: /criar o primeiro robô/i }));
    await screen.findByTestId('robo-form');
    return r;
  }

  it('não salva robô sem ação, e diz o mesmo que a RPC diria', async () => {
    await abrirNovo();
    fireEvent.change(screen.getByLabelText(/nome do robô/i), { target: { value: 'Cobrar' } });
    expect(screen.getByRole('alert').textContent).toMatch(/ao menos uma ação/i);
    expect((screen.getByRole('button', { name: /criar robô/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('não deixa escolher avisar quando nenhum modelo foi aprovado', async () => {
    await abrirNovo({ modelos: [] });
    const botao = screen.getByRole('button', { name: /\+ avisar/i }) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    expect(botao.title).toMatch(/nenhum modelo de aviso aprovado/i);
  });

  it('cobra o texto do comentário antes de deixar salvar', async () => {
    const { salvar } = await abrirNovo();
    fireEvent.change(screen.getByLabelText(/nome do robô/i), { target: { value: 'Cobrar' } });
    fireEvent.click(screen.getByRole('button', { name: /\+ comentar/i }));
    expect(screen.getByRole('alert').textContent).toMatch(/comentar precisa do texto/i);

    fireEvent.change(screen.getByLabelText(/texto do comentário da ação 1/i), {
      target: { value: 'Parado há 3 dias' },
    });
    fireEvent.click(screen.getByRole('button', { name: /criar robô/i }));

    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1));
    const enviado = salvar.mock.calls[0]?.[0];
    expect(enviado?.quadro_id).toBe('q1');
    expect(enviado?.acoes).toEqual([{ acao: 'comentar', texto: 'Parado há 3 dias' }]);
    expect(enviado?.condicao).toEqual([]);
    expect(enviado?.id).toBeUndefined();
  });

  it('exige a coluna nos gatilhos de entrar e sair', async () => {
    await abrirNovo();
    fireEvent.change(screen.getByLabelText(/nome do robô/i), { target: { value: 'Cobrar' } });
    fireEvent.change(screen.getByLabelText(/quando rodar/i), { target: { value: 'entrar_coluna' } });
    expect(screen.getByRole('alert').textContent).toMatch(/exigem a coluna/i);
  });

  it('exige evento, regra e chave no gatilho por evento', async () => {
    await abrirNovo();
    fireEvent.change(screen.getByLabelText(/nome do robô/i), { target: { value: 'Cobrar' } });
    fireEvent.change(screen.getByLabelText(/quando rodar/i), { target: { value: 'evento' } });
    expect(screen.getByRole('alert').textContent).toMatch(/exige o evento, a regra e a chave/i);
    expect(screen.getByRole('option', { name: 'Pagar fornecedor' })).toBeTruthy();
  });

  it('cobra o complemento do responsável que o banco exige', async () => {
    await abrirNovo();
    fireEvent.change(screen.getByLabelText(/nome do robô/i), { target: { value: 'Cobrar' } });
    fireEvent.click(screen.getByRole('button', { name: /\+ trocar o responsável/i }));
    fireEvent.change(screen.getByLabelText(/novo responsável da ação 1/i), { target: { value: 'papel' } });
    expect(screen.getByRole('alert').textContent).toMatch(/papel que assume/i);
  });

  it('ao alterar, manda o id e devolve a condição de SQL intacta', async () => {
    const condicao = { e: [{ campo: 'valor', op: 'gt', valor: 100 }] };
    const { salvar } = montar({
      linhas: [{ ...roboBase, condicao: condicao as never, acoes: [{ acao: 'comentar', texto: 'oi' }] }],
    });
    fireEvent.click(await screen.findByRole('button', { name: /alterar/i }));
    await screen.findByTestId('robo-condicao-travada');
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1));
    const enviado = salvar.mock.calls[0]?.[0];
    expect(enviado?.id).toBe('b1');
    expect(enviado?.condicao).toEqual(condicao);
  });
});

describe('modelos de aviso (RG-04)', () => {
  it('sem a capacidade, não oferece o botão de modelos', async () => {
    montar({ linhas: [roboBase] });
    await screen.findByText('Avisar ao entrar em Conferência');
    expect(screen.queryByRole('button', { name: /modelos de aviso/i })).toBeNull();
  });

  it('com a capacidade, oferece o botão e explica o que a falta de modelo trava', async () => {
    montar({ linhas: [roboBase], modelos: [], comAvisos: true });
    expect(await screen.findByRole('button', { name: /modelos de aviso/i })).toBeTruthy();
    expect(screen.getByText(/a ação .avisar. fica indisponível/i)).toBeTruthy();
  });

  it('o botão abre a lista de modelos', async () => {
    montar({ linhas: [roboBase], modelos: [], comAvisos: true });
    fireEvent.click(await screen.findByRole('button', { name: /modelos de aviso/i }));
    expect(await screen.findByTestId('modelos-aviso')).toBeTruthy();
  });
});

describe('resumoDoRobo', () => {
  it('conta as condições e lista as ações em português', () => {
    expect(resumoDoRobo({
      ...roboBase,
      condicao: [{ campo: 'a', op: 'eq', valor: 1 }, { campo: 'b', op: 'eq', valor: 2 }] as never,
      acoes: [{ acao: 'mover', coluna_id: 'c2' }, { acao: 'comentar', texto: 'x' }],
    })).toBe('quando a tarefa entrar numa coluna · 2 condições · mover de coluna, comentar');
  });

  it('conta condição em grupo aninhado, que é como o SQL grava', () => {
    expect(resumoDoRobo({
      ...roboBase,
      condicao: { e: [{ campo: 'a', op: 'eq', valor: 1 }] } as never,
    })).toMatch(/1 condição/);
  });
});
