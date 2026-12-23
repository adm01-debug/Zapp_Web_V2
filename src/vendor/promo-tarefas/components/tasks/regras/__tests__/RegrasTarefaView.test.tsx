/**
 * RG-01 — a tela de regras, pelo componente real.
 *
 * O que estes testes travam:
 *
 * 1. O VAZIO explica a consequência. Hoje `regras_tarefa` tem 0 linhas em
 *    produção e o efeito disso não é óbvio: o evento chega, fica registrado e
 *    nenhuma tarefa nasce. Uma lista vazia muda sem dizer isso seria pior que
 *    não ter tela.
 * 2. Quem não configura o time não vê botão. A decisão é do banco
 *    (`tarefas_pode_configurar`); a tela não pode oferecer o que será recusado.
 * 3. Apagar regra que já gerou tarefa mostra quantas e manda desligar, em vez
 *    de só falhar.
 * 4. Condição com grupos aninhados (feita por SQL) sai intacta do formulário.
 *    Achatar mudaria a regra em silêncio.
 * 5. ALTERAR não muda o time da regra. O módulo passa o time do quadro à vista;
 *    usá-lo ao alterar moveria para o quadro atual uma regra de outro time, e um
 *    coordenador com mando nos dois passaria pela checagem da RPC sem perceber.
 * 6. Sem quadro escolhido (`timeId` null) a tela é somente-leitura e diz o que
 *    fazer, em vez de oferecer um "Nova regra" que a RPC recusaria com
 *    `time_obrigatorio`.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { registrarAdaptadorTarefas } from '../../../../adapter';
import { RegrasTarefaView, resumoDaRegra } from '../RegrasTarefaView';
import type { FonteDeRegras, LinhaRegra } from '../../../../adapters/supabaseRegrasTarefa';

const regraBase: LinhaRegra = {
  id: 'r1',
  sistema: 'fin',
  nome: 'Pagar fornecedor',
  evento: 'pagamento.solicitado',
  condicao: [{ campo: 'valor', op: 'gt', valor: 100 }],
  tipo: 'pagar_fornecedor',
  titulo_modelo: 'Pagar {fornecedor}',
  descricao_modelo: null,
  time_id: 'fin',
  quadro_id: null,
  coluna_id: null,
  responsavel: { tipo: 'fila' },
  sla_horas_uteis: 24,
  prazo_campo: null,
  checklist_modelo: [],
  chave_negocio: null,
  conclusao: 'manual',
  evento_conclusao: null,
  prioridade: 'medium',
  campos_travados: [],
  ativa: true,
  criado_em: '2026-12-20T00:00:00Z',
  atualizado_em: '2026-12-20T00:00:00Z',
};

function montar(opcoes: {
  linhas?: LinhaRegra[];
  pode?: boolean;
  timeId?: string | null;
  salvar?: FonteDeRegras['salvar'];
  remover?: FonteDeRegras['remover'];
  erroLeitura?: boolean;
}) {
  const salvar = vi.fn(opcoes.salvar ?? (async () => ({ ok: true, id: 'r1' })));
  const remover = vi.fn(opcoes.remover ?? (async () => ({ ok: true, desligada: true })));
  const fonte: FonteDeRegras = {
    listar: async () => {
      if (opcoes.erroLeitura) throw new Error('rede');
      return opcoes.linhas ?? [];
    },
    salvar,
    remover,
    podeConfigurar: async () => opcoes.pode ?? true,
  };
  registrarAdaptadorTarefas({
    fonte: {} as never,
    useUsuarioId: () => 'u1',
    regras: fonte,
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={qc}>
      <RegrasTarefaView timeId={opcoes.timeId === undefined ? 'fin' : opcoes.timeId} />
    </QueryClientProvider>,
  );
  return { salvar, remover };
}

beforeEach(() => {
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(() => cleanup());

describe('lista', () => {
  it('no vazio, diz a consequência de não haver regra', async () => {
    montar({ linhas: [] });
    expect(await screen.findByText(/nenhuma regra neste time/i)).toBeTruthy();
    expect(screen.getByText(/ficam registrados mas não viram\s+tarefa/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /criar a primeira regra/i })).toBeTruthy();
  });

  it('mostra a regra com o resumo legível', async () => {
    montar({ linhas: [regraBase] });
    expect(await screen.findByText('Pagar fornecedor')).toBeTruthy();
    expect(screen.getByText(/quando pagamento\.solicitado/)).toBeTruthy();
    expect(screen.getByText(/SLA 24h úteis/)).toBeTruthy();
  });

  it('marca a regra desligada', async () => {
    montar({ linhas: [{ ...regraBase, ativa: false }] });
    expect(await screen.findByText(/desligada/i)).toBeTruthy();
  });

  it('avisa quando a leitura falha, sem fingir lista vazia', async () => {
    montar({ erroLeitura: true });
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toMatch(/não foi possível carregar/i);
    expect(screen.queryByText(/nenhuma regra neste time/i)).toBeNull();
  });
});

describe('permissão', () => {
  it('quem não configura o time não recebe nenhum botão de escrita', async () => {
    montar({ linhas: [regraBase], pode: false });
    await screen.findByText('Pagar fornecedor');
    expect(screen.queryByRole('button', { name: /nova regra/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /alterar/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /desligar/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /apagar/i })).toBeNull();
  });

  it('e no vazio explica de quem é a configuração', async () => {
    montar({ linhas: [], pode: false });
    expect(await screen.findByText(/quem configura as regras deste time é o coordenador/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /criar a primeira/i })).toBeNull();
  });
});

describe('desligar e apagar', () => {
  it('desligar chama a fonte sem apagar', async () => {
    const { remover } = montar({ linhas: [regraBase] });
    fireEvent.click(await screen.findByRole('button', { name: /desligar/i }));
    await waitFor(() => expect(remover).toHaveBeenCalledWith('r1', false));
  });

  it('apagar regra com tarefas mostra quantas e manda desligar', async () => {
    montar({
      linhas: [regraBase],
      remover: async () => ({ ok: false, error: 'regra_com_tarefas', tarefas: 7 }),
    });
    fireEvent.click(await screen.findByRole('button', { name: /^apagar$/i }));
    fireEvent.click(await screen.findByRole('button', { name: /^apagar$/i, hidden: false }));
    await waitFor(() => {
      const alertas = screen.getAllByRole('alert').map((n) => n.textContent ?? '');
      expect(alertas.some((t) => /já gerou 7 tarefas/i.test(t))).toBe(true);
      expect(alertas.some((t) => /desligue em vez de apagar/i.test(t))).toBe(true);
    });
  });
});

describe('formulário', () => {
  it('bloqueia salvar enquanto faltar campo obrigatório', async () => {
    montar({ linhas: [] });
    fireEvent.click(await screen.findByRole('button', { name: /criar a primeira regra/i }));
    const botao = await screen.findByRole('button', { name: /criar regra/i });
    expect((botao as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toMatch(/preencha sistema, nome, evento/i);
  });

  it('cobra a chave de negócio quando a conclusão é por evento', async () => {
    montar({ linhas: [{ ...regraBase, conclusao: 'por_evento', evento_conclusao: 'pagamento.efetuado', chave_negocio: null }] });
    fireEvent.click(await screen.findByRole('button', { name: /alterar/i }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toMatch(/chave de negócio/i),
    );
  });

  it('cobra o id do colaborador quando o responsável é pessoa fixa', async () => {
    montar({ linhas: [{ ...regraBase, responsavel: { tipo: 'fixo', colaborador_id: 'nao-e-uuid' } }] });
    fireEvent.click(await screen.findByRole('button', { name: /alterar/i }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toMatch(/id do colaborador/i),
    );
  });

  it('preserva condição aninhada que este editor não sabe montar', async () => {
    const aninhada = {
      todos: [
        { campo: 'valor', op: 'gt' as const, valor: 100 },
        { algum: [{ campo: 'uf', op: 'eq' as const, valor: 'SP' }] },
      ],
    };
    const { salvar } = montar({ linhas: [{ ...regraBase, condicao: aninhada }] });
    fireEvent.click(await screen.findByRole('button', { name: /alterar/i }));
    expect(await screen.findByText(/grupos aninhados/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));
    await waitFor(() => expect(salvar).toHaveBeenCalled());
    expect(salvar.mock.calls[0]?.[0]?.condicao).toEqual(aninhada);
  });

  it('grava condição simples como array quando o conector é "todas"', async () => {
    const { salvar } = montar({ linhas: [regraBase] });
    fireEvent.click(await screen.findByRole('button', { name: /alterar/i }));
    fireEvent.click(await screen.findByRole('button', { name: /salvar alterações/i }));
    await waitFor(() => expect(salvar).toHaveBeenCalled());
    expect(salvar.mock.calls[0]?.[0]?.condicao).toEqual([{ campo: 'valor', op: 'gt', valor: 100 }]);
  });

  it('grava como {algum:[...]} quando o conector vira "pelo menos uma"', async () => {
    const { salvar } = montar({ linhas: [regraBase] });
    fireEvent.click(await screen.findByRole('button', { name: /alterar/i }));
    fireEvent.change(await screen.findByLabelText(/conector da condição/i), { target: { value: 'algum' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));
    await waitFor(() => expect(salvar).toHaveBeenCalled());
    expect(salvar.mock.calls[0]?.[0]?.condicao).toEqual({ algum: [{ campo: 'valor', op: 'gt', valor: 100 }] });
  });

  it('"está entre" exige os dois valores antes de liberar o salvar', async () => {
    montar({ linhas: [regraBase] });
    fireEvent.click(await screen.findByRole('button', { name: /alterar/i }));
    fireEvent.change(await screen.findByLabelText(/operador da condição 1/i), { target: { value: 'entre' } });
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toMatch(/dois valores/i),
    );
    fireEvent.change(screen.getByLabelText(/primeiro valor da condição 1/i), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText(/segundo valor da condição 1/i), { target: { value: '20' } });
    await waitFor(() => {
      const botao = screen.getByRole('button', { name: /salvar alterações/i }) as HTMLButtonElement;
      expect(botao.disabled).toBe(false);
    });
  });

  it('operador sem valor não pede campo de valor', async () => {
    montar({ linhas: [regraBase] });
    fireEvent.click(await screen.findByRole('button', { name: /alterar/i }));
    fireEvent.change(await screen.findByLabelText(/operador da condição 1/i), { target: { value: 'vazio' } });
    await waitFor(() => expect(screen.queryByLabelText(/^valor da condição 1$/i)).toBeNull());
  });
});

describe('time da regra', () => {
  it('alterar mantém a regra no time dela, não no time do quadro à vista', async () => {
    const deOutroTime = { ...regraBase, time_id: 'compras' };
    const { salvar } = montar({ linhas: [deOutroTime], timeId: 'fin' });

    fireEvent.click(await screen.findByRole('button', { name: /alterar/i }));
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    await waitFor(() => expect(salvar).toHaveBeenCalled());
    expect(salvar.mock.calls[0]?.[0]?.time_id).toBe('compras');
  });

  it('sem quadro à vista, não oferece criar e diz o que fazer', async () => {
    montar({ linhas: [], timeId: null });
    expect(await screen.findByText(/escolha um quadro/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /nova regra/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /criar a primeira regra/i })).toBeNull();
  });
});

describe('resumoDaRegra', () => {
  it('conta as condições de um array', () => {
    expect(resumoDaRegra(regraBase)).toMatch(/1 condição/);
  });

  it('conta as condições dentro de {algum} e pluraliza certo', () => {
    const r = { ...regraBase, condicao: { algum: [{ campo: 'a', op: 'eq' as const }, { campo: 'b', op: 'eq' as const }] } };
    expect(resumoDaRegra(r)).toMatch(/2 condições/);
    expect(resumoDaRegra(r)).not.toMatch(/condiçãoões/);
  });

  it('não inventa condição quando não há nenhuma', () => {
    expect(resumoDaRegra({ ...regraBase, condicao: [] })).not.toMatch(/condi/);
  });
});
