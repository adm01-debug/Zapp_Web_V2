import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { TrainingMode } from '../TrainingMode';

// R2-AUTH-037 (#261) — Modo Treinamento.
// Antes: ao terminar o cenário o componente sorteava a nota
// (`60 + Math.round(secureRandomFloat() * 40)`, antes `Math.random()`) e gravava esse
// número em `training_sessions.score`, com um feedback que falava em "boa empatia e
// resolução" — como se fosse avaliação de desempenho do atendente. O mesmo texto podia
// tirar 60 ou 100. A nota tem de sair do que o atendente escreveu.

const estado = vi.hoisted(() => ({
  insercoes: 0,
  atualizacoes: [] as Record<string, unknown>[],
  sessoesAnteriores: [] as unknown[],
  // O que a RPC `complete_training_session` devolveria (nota calculada no servidor).
  notaDoServidor: null as { score: number; feedback: string } | null,
  erroDoServidor: null as Error | null,
  chamadasRpc: [] as { fn: string; args: Record<string, unknown> }[],
  // Mesmas regras da funcao SQL `training_session_score` (migration 20261223170000):
  // detalhe >= 60 caracteres, proximo passo e empatia pelo texto.
  calcularNota: (respostas: string[]) => {
    const RE_ACAO = /\b(vou|irei|vamos|encaminh\w*|verific\w*|resolv\w*|solucion\w*|providenci\w*|ajust\w*|chec\w*|analis\w*)\b/i;
    const RE_EMPATIA = /\b(entendo|entendi|compreendo|compreendi|desculpe|desculpa|sinto muito|lamento|imagino)\b/i;
    const FALTAS: Record<string, string> = {
      detalhe: 'detalhar mais a resposta (pelo menos 60 caracteres de contexto)',
      acao: 'declarar o próximo passo do atendimento',
      empatia: 'reconhecer a situação do cliente',
    };
    if (respostas.length === 0) {
      return { score: 40, feedback: 'Nenhuma resposta do atendente foi registrada nesta sessão.' };
    }
    const criterios = ['detalhe', 'acao', 'empatia'];
    const atende = (texto: string) => {
      const t = texto.trim();
      return [t.length >= 60, RE_ACAO.test(t), RE_EMPATIA.test(t)];
    };
    const atendidos = respostas.reduce((soma, r) => soma + atende(r).filter(Boolean).length, 0);
    const score = Math.min(100, Math.max(40, 40 + Math.round((60 * atendidos) / (3 * respostas.length))));
    if (score >= 80) {
      return { score, feedback: 'Excelente! Respostas completas, com empatia e próximo passo claro.' };
    }
    const faltando = criterios.filter((_: string, i: number) => !respostas.every(r => atende(r)[i])).map((c: string) => FALTAS[c]);
    const lista = faltando.length === 1 ? faltando[0] : `${faltando.slice(0, -1).join(', ')} e ${faltando[faltando.length - 1]}`;
    return { score, feedback: `${score >= 60 ? 'Bom, mas faltou' : 'Precisa melhorar: faltou'} ${lista}.` };
  },
}));

vi.mock('@/integrations/supabase/client', () => {
  type Resultado = { data: unknown; error: null };
  function criarChain(tabela: string) {
    const chain: Record<string, unknown> = {};
    chain.select = () => chain;
    chain.eq = () => chain;
    chain.order = () => chain;
    chain.limit = () => chain;
    chain.insert = () => {
      estado.insercoes += 1;
      return chain;
    };
    chain.update = (payload: Record<string, unknown>) => {
      estado.atualizacoes.push(payload);
      return chain;
    };
    chain.single = () =>
      Promise.resolve(
        tabela === 'profiles' ? { data: { id: 'perfil-1' }, error: null } : { data: { id: 'sessao-1' }, error: null },
      );
    chain.then = (onOk: (r: Resultado) => unknown, onErr?: (e: unknown) => unknown) =>
      Promise.resolve<Resultado>(
        tabela === 'profiles'
          ? { data: { id: 'perfil-1' }, error: null }
          : { data: estado.sessoesAnteriores, error: null },
      ).then(onOk, onErr);
    return chain;
  }
  return {
    supabase: {
      auth: { getUser: () => Promise.resolve({ data: { user: { id: 'usuario-1' } }, error: null }) },
      from: (tabela: string) => criarChain(tabela),
      rpc: (fn: string, args: Record<string, unknown>) => {
        estado.chamadasRpc.push({ fn, args });
        if (estado.erroDoServidor) {
          return Promise.resolve({ data: null, error: { message: estado.erroDoServidor.message } });
        }
        const gravadas = [...estado.atualizacoes].reverse().find(u => Array.isArray(u.messages));
        const respostas = ((gravadas?.messages as { role: string; content: string }[] | undefined) ?? [])
          .filter(m => m.role === 'agent')
          .map(m => m.content);
        const nota = estado.notaDoServidor ?? estado.calcularNota(respostas);
        return Promise.resolve({
          data: [
            {
              id: args.p_session_id,
              score: nota.score,
              feedback: nota.feedback,
              status: 'completed',
              completed_at: '2026-12-25T00:00:00.000Z',
            },
          ],
          error: null,
        });
      },
    },
  };
});

const SESSAO_ANTERIOR = {
  id: 'anterior-1',
  scenario_name: 'Sessão anterior de teste',
  status: 'completed',
  score: 90,
};

// Respostas que cobrem os três critérios (detalhe + próximo passo + empatia).
const COMPLETA = 'Entendo a sua situação, desculpe pela demora. Vou verificar agora o rastreio do pedido e retorno com o prazo.';

// Respostas longas (>= 60 caracteres) que NÃO declaram próximo passo nem reconhecem a
// situação do cliente: só o critério "detalhe" é atendido.
const SO_DETALHE = [
  'Certo, registrei aqui o seu caso sobre o pedido que ainda não chegou e o prazo que o senhor combinou.',
  'Anotei o relato do senhor aqui no sistema e o histórico do pedido já está aberto nesta tela.',
  'Segue o resumo do atendimento com os dados do pedido que o senhor informou nesta conversa de hoje.',
];

const VAZIA = 'ok';

async function abrirCenario(nome: string) {
  // A lista de sessões anteriores só aparece depois que o perfil carregou — é o
  // sinal de que `startScenario` já tem `profileId`.
  await screen.findByText(SESSAO_ANTERIOR.scenario_name);
  const insercoesAntes = estado.insercoes;
  fireEvent.click(screen.getByText(nome));
  await waitFor(() => expect(estado.insercoes).toBe(insercoesAntes + 1));
  // A sessão só fica utilizável quando o insert volta com o id (`setActiveSession`).
  await act(async () => {
    await Promise.resolve();
  });
}

function responder(respostas: string[]) {
  for (const texto of respostas) {
    const campo = screen.getByPlaceholderText('Responda como atendente...');
    fireEvent.change(campo, { target: { value: texto } });
    fireEvent.keyDown(campo, { key: 'Enter' });
  }
}

function conclusaoNoServidor() {
  const chamada = estado.chamadasRpc.filter(c => c.fn === 'complete_training_session').pop();
  expect(chamada, 'a conclusão da sessão tem de passar pela RPC complete_training_session').toBeDefined();
  return chamada as { fn: string; args: Record<string, unknown> };
}

const CENARIO = 'Reclamação sobre entrega';

beforeEach(() => {
  estado.insercoes = 0;
  estado.atualizacoes = [];
  estado.sessoesAnteriores = [SESSAO_ANTERIOR];
  estado.notaDoServidor = null;
  estado.erroDoServidor = null;
  estado.chamadasRpc = [];
});

describe('TrainingMode — a nota do treinamento vem das respostas do atendente (R2-AUTH-037)', () => {
  it('respostas completas (detalhe + próximo passo + empatia) concluem com 100/100', async () => {
    render(<TrainingMode />);
    await abrirCenario(CENARIO);

    responder([COMPLETA, COMPLETA, COMPLETA]);

    expect(await screen.findByText('100/100')).toBeInTheDocument();
    expect(screen.getByText(/Excelente/i)).toBeInTheDocument();
    expect(screen.getByText(/calculada pelo servidor/i)).toBeInTheDocument();
    expect(conclusaoNoServidor().fn).toBe('complete_training_session');
  });

  it('respostas sem conteúdo concluem com a nota mínima (40/100), não com um sorteio', async () => {
    render(<TrainingMode />);
    await abrirCenario(CENARIO);

    responder([VAZIA, VAZIA, VAZIA]);

    expect(await screen.findByText('40/100')).toBeInTheDocument();
    const feedback = screen.getByText(/Precisa melhorar/i);
    expect(feedback).toHaveTextContent(/detalhar mais a resposta/i);
    expect(feedback).toHaveTextContent(/reconhecer a situação do cliente/i);
  });

  it('respostas detalhadas, mas sem próximo passo nem empatia, ficam na faixa intermediária (60/100)', async () => {
    render(<TrainingMode />);
    await abrirCenario(CENARIO);

    responder(SO_DETALHE);

    expect(await screen.findByText('60/100')).toBeInTheDocument();
    const feedback = screen.getByText(/^Bom, mas faltou/i);
    expect(feedback).toHaveTextContent(/declarar o próximo passo/i);
    expect(feedback).toHaveTextContent(/reconhecer a situação do cliente/i);
  });

  it('a mesma conversa produz sempre a mesma nota (não é sorteio)', async () => {
    const primeiro = render(<TrainingMode />);
    await abrirCenario(CENARIO);
    responder([VAZIA, VAZIA, VAZIA]);
    await screen.findByText('40/100');
    primeiro.unmount();

    render(<TrainingMode />);
    await abrirCenario(CENARIO);
    responder([VAZIA, VAZIA, VAZIA]);
    await waitFor(() => expect(estado.chamadasRpc).toHaveLength(2));

    expect(screen.getByText('40/100')).toBeInTheDocument();
    expect(estado.chamadasRpc[0].args).toEqual(estado.chamadasRpc[1].args);
  });

  it('nada do que a tela mostrava antes sumiu: sessões anteriores continuam listadas com a nota', async () => {
    render(<TrainingMode />);
    await abrirCenario(CENARIO);
    responder([COMPLETA, COMPLETA, COMPLETA]);
    await screen.findByText('100/100');

    fireEvent.click(screen.getByRole('button', { name: /novo cenário/i }));

    const listadas = await screen.findAllByText(SESSAO_ANTERIOR.scenario_name);
    expect(listadas.length).toBeGreaterThan(0);
    expect(screen.getByText('90/100')).toBeInTheDocument();
    expect(screen.getByText(CENARIO)).toBeInTheDocument();
  });

  it('a tela não conclui a sessão por UPDATE direto em score/status (só o servidor grava)', async () => {
    render(<TrainingMode />);
    await abrirCenario(CENARIO);
    responder([COMPLETA, COMPLETA, COMPLETA]);
    await screen.findByText('100/100');

    const conclusaoPeloCliente = estado.atualizacoes.filter(
      u => 'score' in u || 'status' in u || 'feedback' in u || 'completed_at' in u,
    );
    expect(conclusaoPeloCliente).toEqual([]);
  });

  it('quando o servidor recusa a conclusão, o erro aparece e a nota não é inventada', async () => {
    estado.erroDoServidor = new Error('training_session_already_completed');
    render(<TrainingMode />);
    await abrirCenario(CENARIO);

    responder([COMPLETA, COMPLETA, COMPLETA]);

    await waitFor(() => expect(estado.chamadasRpc).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText(/\/100$/)).not.toBeInTheDocument());
    // O campo continua disponível para o atendente tentar de novo.
    expect(screen.getByPlaceholderText('Responda como atendente...')).toBeInTheDocument();
  });
});
