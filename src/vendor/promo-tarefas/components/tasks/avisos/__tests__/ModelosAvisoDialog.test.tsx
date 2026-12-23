/**
 * RG-04 — a tela dos modelos de aviso, pelo componente real.
 *
 * O que estes testes travam:
 *
 * 1. O VAZIO diz a consequência: sem modelo aprovado, o robô move, atribui e
 *    comenta, mas não avisa ninguém. É o estado de hoje em produção.
 * 2. As DUAS permissões aparecem separadas: quem configura escreve e liga; quem
 *    não aprova não vê botão de aprovar, e a lista explica que aprovar é do
 *    dono — em vez de oferecer o que a RPC recusaria com
 *    `sem_permissao_aprovar`.
 * 3. Alterar o texto de um modelo aprovado AVISA antes de salvar e depois conta
 *    que a aprovação caiu: senão o coordenador pararia os robôs sem perceber.
 * 4. O limite de 2000 caracteres é cobrado aqui, com as mesmas palavras da RPC.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { registrarAdaptadorTarefas } from '../../../../adapter';
import { ModelosAvisoDialog, situacaoDoModelo } from '../ModelosAvisoDialog';
import type { FonteDeAvisos, LinhaModeloAviso } from '../../../../adapters/supabaseModelosAviso';

const aprovado: LinhaModeloAviso = {
  id: 'm1',
  sistema: 'fin',
  nome: 'Chegou na conferência',
  canal: 'whatsapp',
  texto: 'A tarefa {titulo} chegou.',
  ativo: true,
  aprovado_por_id: 'dono',
  aprovado_em: '2026-12-01T00:00:00Z',
  criado_em: '2026-11-01T00:00:00Z',
};
const pendente: LinhaModeloAviso = {
  ...aprovado,
  id: 'm2',
  nome: 'Cobrança de parado',
  aprovado_por_id: null,
  aprovado_em: null,
};

function montar(opcoes: {
  linhas?: LinhaModeloAviso[];
  pode?: boolean;
  aprova?: boolean;
  salvar?: FonteDeAvisos['salvar'];
  erroLeitura?: boolean;
}) {
  const salvar = vi.fn(opcoes.salvar ?? (async () => ({ ok: true, id: 'm1' })));
  const aprovar = vi.fn(async () => ({ ok: true, aprovado: true }));
  const ligar = vi.fn(async () => ({ ok: true, ativo: false }));
  const fonte: FonteDeAvisos = {
    listar: async () => {
      if (opcoes.erroLeitura) throw new Error('rede');
      return opcoes.linhas ?? [];
    },
    salvar,
    aprovar,
    ligar,
    podeConfigurar: async () => opcoes.pode ?? true,
    podeAprovar: async () => opcoes.aprova ?? false,
  };
  registrarAdaptadorTarefas({ fonte: {} as never, useUsuarioId: () => 'u1', avisos: fonte });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={qc}>
      <ModelosAvisoDialog sistema="fin" aberto onFechar={() => {}} />
    </QueryClientProvider>,
  );
  return { salvar, aprovar, ligar };
}

beforeEach(() => {
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(() => cleanup());

describe('lista', () => {
  it('no vazio, diz que o robô fica sem avisar', async () => {
    montar({ linhas: [] });
    expect(await screen.findByText(/nenhum modelo de aviso cadastrado/i)).toBeTruthy();
    expect(screen.getByText(/não avisa ninguém/i)).toBeTruthy();
  });

  it('mostra a situação de cada modelo e o canal por extenso', async () => {
    montar({ linhas: [aprovado, pendente] });
    expect(await screen.findByText('Chegou na conferência')).toBeTruthy();
    expect(screen.getAllByText('aprovado')).toHaveLength(1);
    expect(screen.getByText(/aguardando aprovação/i)).toBeTruthy();
    expect(screen.getAllByText('WhatsApp')).toHaveLength(2);
  });

  it('marca o modelo desligado', async () => {
    montar({ linhas: [{ ...aprovado, ativo: false }] });
    expect(await screen.findByText('desligado')).toBeTruthy();
  });

  it('avisa quando a leitura falha, sem fingir lista vazia', async () => {
    montar({ erroLeitura: true });
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toMatch(/não foi possível carregar/i);
    expect(screen.queryByText(/nenhum modelo de aviso cadastrado/i)).toBeNull();
  });
});

describe('as duas permissões', () => {
  it('quem configura escreve e liga, mas não aprova', async () => {
    montar({ linhas: [pendente], pode: true, aprova: false });
    await screen.findByText('Cobrança de parado');
    expect(screen.getByRole('button', { name: /alterar/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /desligar/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^aprovar$/i })).toBeNull();
    expect(screen.getByText(/quem aprova texto de aviso é o dono/i)).toBeTruthy();
  });

  it('quem aprova vê o botão de aprovar e o de tirar a aprovação', async () => {
    const { aprovar } = montar({ linhas: [aprovado], aprova: true });
    const botao = await screen.findByRole('button', { name: /tirar aprovação/i });
    fireEvent.click(botao);
    await waitFor(() => expect(aprovar).toHaveBeenCalledWith('m1', false));
  });

  it('quem não configura só lê', async () => {
    montar({ linhas: [aprovado], pode: false, aprova: false });
    await screen.findByText('Chegou na conferência');
    expect(screen.queryByRole('button', { name: /novo modelo/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /alterar/i })).toBeNull();
    expect(screen.getByText(/esta lista é só leitura/i)).toBeTruthy();
  });
});

describe('formulário', () => {
  async function abrirNovo(opcoes: Parameters<typeof montar>[0] = {}) {
    const r = montar({ linhas: [], ...opcoes });
    fireEvent.click(await screen.findByRole('button', { name: /novo modelo/i }));
    await screen.findByTestId('modelo-aviso-form');
    return r;
  }

  it('cobra nome e texto antes de deixar salvar', async () => {
    await abrirNovo();
    expect(screen.getByRole('alert').textContent).toMatch(/dê um nome/i);

    fireEvent.change(screen.getByLabelText(/nome do modelo/i), { target: { value: 'Cobrança' } });
    expect(screen.getByRole('alert').textContent).toMatch(/escreva o texto/i);
  });

  it('cobra o limite de 2000 caracteres com as mesmas palavras da RPC', async () => {
    await abrirNovo();
    fireEvent.change(screen.getByLabelText(/nome do modelo/i), { target: { value: 'Cobrança' } });
    fireEvent.change(screen.getByLabelText(/^texto$/i), { target: { value: 'x'.repeat(2001) } });
    expect(screen.getByRole('alert').textContent).toMatch(/até 2000 caracteres/i);
    expect((screen.getByRole('button', { name: /criar modelo/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('grava com o sistema do quadro à vista e sem id, que é criar', async () => {
    const { salvar } = await abrirNovo();
    fireEvent.change(screen.getByLabelText(/nome do modelo/i), { target: { value: 'Cobrança' } });
    fireEvent.change(screen.getByLabelText(/^texto$/i), { target: { value: 'A tarefa {titulo} parou.' } });
    fireEvent.change(screen.getByLabelText(/por onde vai/i), { target: { value: 'email' } });
    fireEvent.click(screen.getByRole('button', { name: /criar modelo/i }));

    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1));
    expect(salvar.mock.calls[0]?.[0]).toEqual({
      sistema: 'fin', nome: 'Cobrança', canal: 'email', texto: 'A tarefa {titulo} parou.',
    });
  });

  it('avisa ANTES de salvar que mexer no texto aprovado derruba a aprovação', async () => {
    montar({ linhas: [aprovado] });
    fireEvent.click(await screen.findByRole('button', { name: /alterar/i }));
    await screen.findByTestId('modelo-aviso-form');
    expect(screen.queryByRole('status')).toBeNull();

    fireEvent.change(screen.getByLabelText(/^texto$/i), { target: { value: 'Texto novo' } });
    expect(screen.getByRole('status').textContent).toMatch(/derruba a\s+aprovação/i);
  });

  it('e depois conta que ela caiu, com o efeito nos robôs', async () => {
    const { salvar } = montar({
      linhas: [aprovado],
      salvar: async () => ({ ok: true, id: 'm1', aprovacao_caiu: true, aprovado: false }),
    });
    fireEvent.click(await screen.findByRole('button', { name: /alterar/i }));
    await screen.findByTestId('modelo-aviso-form');
    fireEvent.change(screen.getByLabelText(/^texto$/i), { target: { value: 'Texto novo' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1));
    expect(salvar.mock.calls[0]?.[0]?.id).toBe('m1');
    expect(await screen.findByText(/param de avisar\s+até o dono aprovar de novo/i)).toBeTruthy();
  });

  it('traduz a recusa do banco em vez de mostrar a chave crua', async () => {
    const { salvar } = await abrirNovo({
      salvar: async () => ({ ok: false, error: 'sem_permissao' }),
    });
    fireEvent.change(screen.getByLabelText(/nome do modelo/i), { target: { value: 'Cobrança' } });
    fireEvent.change(screen.getByLabelText(/^texto$/i), { target: { value: 'oi' } });
    fireEvent.click(screen.getByRole('button', { name: /criar modelo/i }));

    await waitFor(() => expect(salvar).toHaveBeenCalled());
    expect(await screen.findByText(/você não configura os modelos de aviso/i)).toBeTruthy();
  });
});

describe('situacaoDoModelo', () => {
  it('diz desligado, aprovado ou aguardando', () => {
    expect(situacaoDoModelo({ ...aprovado, ativo: false })).toBe('desligado');
    expect(situacaoDoModelo(aprovado)).toBe('aprovado');
    expect(situacaoDoModelo(pendente)).toBe('aguardando aprovação');
  });
});
